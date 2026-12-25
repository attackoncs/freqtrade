"""In-memory TTL cache with asyncio single-flight for market browser."""

from __future__ import annotations

import asyncio
import time
import weakref
from collections import OrderedDict
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any


@dataclass
class CacheEntry[T]:
    value: T
    fetched_at: float
    last_success_at: float | None
    error: str | None = None

    def age_sec(self, now: float | None = None) -> float:
        return (now or time.time()) - self.fetched_at

    def retention_age_sec(self, now: float | None = None) -> float:
        """Age for max-stale eviction: prefer last success so failures cannot extend life."""
        ts = now or time.time()
        if self.last_success_at is not None:
            return ts - self.last_success_at
        return ts - self.fetched_at

    def is_fresh(self, ttl_sec: float, now: float | None = None) -> bool:
        return self.age_sec(now) <= ttl_sec and self.error is None

    def is_negative_fresh(self, negative_ttl_sec: float, now: float | None = None) -> bool:
        """True when a recent error should suppress another upstream attempt."""
        return self.error is not None and self.age_sec(now) <= negative_ttl_sec


class TtlCache:
    """Async dict cache with optional stale retention, LRU capacity, and max age."""

    def __init__(
        self,
        *,
        max_entries: int | None = None,
        max_stale_sec: float | None = None,
    ) -> None:
        self._lock = asyncio.Lock()
        self._store: OrderedDict[str, CacheEntry[Any]] = OrderedDict()
        self._inflight: dict[str, asyncio.Future[Any]] = {}
        self._tasks: set[asyncio.Task[Any]] = set()
        self._max_entries = max_entries
        self._max_stale_sec = max_stale_sec
        self._generation = 0

    def __len__(self) -> int:
        return len(self._store)

    def _touch(self, key: str) -> None:
        if key in self._store:
            self._store.move_to_end(key)

    def _evict_expired(self, now: float) -> None:
        if self._max_stale_sec is None:
            return
        dead: list[str] = []
        for key, entry in self._store.items():
            if key in self._inflight:
                continue
            if entry.retention_age_sec(now) > self._max_stale_sec:
                dead.append(key)
        for key in dead:
            self._store.pop(key, None)

    def _evict_overflow(self) -> None:
        if self._max_entries is None:
            return
        while len(self._store) > self._max_entries:
            # Prefer evicting non-inflight LRU keys.
            victim = None
            for key in self._store:
                if key not in self._inflight:
                    victim = key
                    break
            if victim is None:
                break
            self._store.pop(victim, None)

    async def get(self, key: str) -> CacheEntry[Any] | None:
        async with self._lock:
            now = time.time()
            self._evict_expired(now)
            entry = self._store.get(key)
            if entry is not None:
                self._touch(key)
            return entry

    async def set_success(
        self,
        key: str,
        value: Any,
        *,
        now: float | None = None,
        generation: int | None = None,
    ) -> CacheEntry[Any] | None:
        ts = now or time.time()
        entry = CacheEntry(value=value, fetched_at=ts, last_success_at=ts, error=None)
        async with self._lock:
            if generation is not None and generation != self._generation:
                return None
            self._store[key] = entry
            self._touch(key)
            self._evict_expired(ts)
            self._evict_overflow()
        return entry

    async def set_error(
        self,
        key: str,
        error: str,
        *,
        keep_value: bool = True,
        now: float | None = None,
        generation: int | None = None,
    ) -> CacheEntry[Any] | None:
        ts = now or time.time()
        async with self._lock:
            if generation is not None and generation != self._generation:
                return None
            prev = self._store.get(key)
            retain = keep_value and prev is not None and prev.value is not None
            if (
                retain
                and prev is not None
                and self._max_stale_sec is not None
                and prev.retention_age_sec(ts) > self._max_stale_sec
            ):
                # Do not keep snapshots that already exceed max_stale retention.
                retain = False
            if retain and prev is not None:
                entry = CacheEntry(
                    value=prev.value,
                    fetched_at=ts,
                    last_success_at=prev.last_success_at,
                    error=error,
                )
            else:
                # Discard expired/unretained values cleanly so negative cache works.
                entry = CacheEntry(
                    value=None,
                    fetched_at=ts,
                    last_success_at=None,
                    error=error,
                )
            self._store[key] = entry
            self._touch(key)
            # Evict while not inflight — caller still holds inflight until finally.
            if key not in self._inflight:
                self._evict_expired(ts)
            self._evict_overflow()
            return entry

    async def _run_fetch[T](
        self,
        key: str,
        fetcher: Callable[[], Awaitable[T]],
        inflight: asyncio.Future[Any],
        existing: CacheEntry[Any] | None,
        allow_stale_on_error: bool,
        generation: int,
    ) -> None:
        try:
            value = await fetcher()
            entry = await self.set_success(key, value, generation=generation)
            if entry is None:
                # Cache was cleared mid-flight — still resolve waiters with the value.
                entry = CacheEntry(
                    value=value, fetched_at=time.time(), last_success_at=time.time(), error=None
                )
            if not inflight.done():
                inflight.set_result(entry)
        except Exception as exc:
            if allow_stale_on_error and existing is not None and existing.value is not None:
                entry = await self.set_error(key, str(exc), keep_value=True, generation=generation)
            else:
                entry = await self.set_error(key, str(exc), keep_value=False, generation=generation)
            if entry is None:
                now_ts = time.time()
                can_keep = (
                    allow_stale_on_error
                    and existing is not None
                    and existing.value is not None
                    and (
                        self._max_stale_sec is None
                        or existing.retention_age_sec(now_ts) <= self._max_stale_sec
                    )
                )
                entry = CacheEntry(
                    value=existing.value if (can_keep and existing) else None,
                    fetched_at=now_ts,
                    last_success_at=existing.last_success_at if (can_keep and existing) else None,
                    error=str(exc),
                )
            if not inflight.done():
                inflight.set_result(entry)
        except BaseException as exc:
            # CancelledError etc.: resolve waiters so they never deadlock,
            # but do not write CancelledError back into a cleared generation.
            entry = await self.set_error(
                key,
                str(exc) or type(exc).__name__,
                keep_value=allow_stale_on_error,
                generation=generation,
            )
            if entry is None:
                entry = CacheEntry(
                    value=None,
                    fetched_at=time.time(),
                    last_success_at=None,
                    error=str(exc) or type(exc).__name__,
                )
            if not inflight.done():
                inflight.set_result(entry)
            raise
        finally:
            async with self._lock:
                if self._inflight.get(key) is inflight:
                    self._inflight.pop(key, None)

    async def get_or_fetch[T](
        self,
        key: str,
        ttl_sec: float,
        fetcher: Callable[[], Awaitable[T]],
        *,
        allow_stale_on_error: bool = True,
        negative_ttl_sec: float = 8.0,
    ) -> CacheEntry[T]:
        """Fresh cache or single-flight fetch; waiter cancel keeps shared task alive."""
        now = time.time()
        existing = await self.get(key)
        if existing is not None and existing.is_fresh(ttl_sec, now):
            return existing
        # Non-429 / transient failures: short negative cache to protect shared IP weight.
        if (
            existing is not None
            and negative_ttl_sec > 0
            and existing.is_negative_fresh(negative_ttl_sec, now)
        ):
            return existing

        async with self._lock:
            self._evict_expired(now)
            existing = self._store.get(key)
            if existing is not None and existing.is_fresh(ttl_sec, now):
                self._touch(key)
                return existing
            if (
                existing is not None
                and negative_ttl_sec > 0
                and existing.is_negative_fresh(negative_ttl_sec, now)
            ):
                self._touch(key)
                return existing
            inflight = self._inflight.get(key)
            generation = self._generation
            if inflight is None:
                loop = asyncio.get_running_loop()
                inflight = loop.create_future()
                self._inflight[key] = inflight
                task = loop.create_task(
                    self._run_fetch(
                        key, fetcher, inflight, existing, allow_stale_on_error, generation
                    )
                )
                self._tasks.add(task)
                task.add_done_callback(self._tasks.discard)

        # Caller cancel must not cancel the shared upstream Future.
        return await asyncio.shield(inflight)

    async def clear(self) -> None:
        async with self._lock:
            self._generation += 1
            self._store.clear()
            pending = list(self._inflight.values())
            self._inflight.clear()
            tasks = list(self._tasks)
            for task in tasks:
                task.cancel()
            self._tasks.clear()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)
        # Resolve any futures whose task was cancelled before entering _run_fetch's try block.
        now_ts = time.time()
        for fut in pending:
            if not fut.done():
                fut.set_result(
                    CacheEntry(value=None, fetched_at=now_ts, last_success_at=None, error="cleared")
                )


# Module-level caches used by the service layer.
ticker_cache = TtlCache(max_entries=16, max_stale_sec=3600.0)
# Candles: many (instrument, timeframe) keys — bound capacity + max retention.
candle_cache = TtlCache(max_entries=64, max_stale_sec=3600.0)
exchange_info_cache = TtlCache(max_entries=8, max_stale_sec=86400.0)

# Per-event-loop candle concurrency semaphore (safe across API reloads/test loops).
_candle_semaphores: weakref.WeakKeyDictionary[asyncio.AbstractEventLoop, asyncio.Semaphore] = (
    weakref.WeakKeyDictionary()
)


def get_candle_fetch_semaphore() -> asyncio.Semaphore:
    loop = asyncio.get_running_loop()
    sem = _candle_semaphores.get(loop)
    if sem is None:
        sem = asyncio.Semaphore(3)
        _candle_semaphores[loop] = sem
    return sem


async def clear_all_caches() -> None:
    await ticker_cache.clear()
    await candle_cache.clear()
    await exchange_info_cache.clear()

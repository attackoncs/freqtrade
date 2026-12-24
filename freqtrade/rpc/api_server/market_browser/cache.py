"""In-memory TTL cache with asyncio single-flight for market browser."""

from __future__ import annotations

import asyncio
import time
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
        self, key: str, value: Any, *, now: float | None = None
    ) -> CacheEntry[Any]:
        ts = now or time.time()
        entry = CacheEntry(value=value, fetched_at=ts, last_success_at=ts, error=None)
        async with self._lock:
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
    ) -> CacheEntry[Any]:
        ts = now or time.time()
        async with self._lock:
            prev = self._store.get(key)
            if keep_value and prev is not None:
                entry = CacheEntry(
                    value=prev.value,
                    fetched_at=ts,
                    last_success_at=prev.last_success_at,
                    error=error,
                )
            else:
                # First failure must not invent a fake last_success_at.
                entry = CacheEntry(
                    value=None,
                    fetched_at=ts,
                    last_success_at=prev.last_success_at if prev else None,
                    error=error,
                )
            self._store[key] = entry
            self._touch(key)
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
    ) -> None:
        try:
            value = await fetcher()
            entry = await self.set_success(key, value)
            if not inflight.done():
                inflight.set_result(entry)
        except Exception as exc:
            if allow_stale_on_error and existing is not None and existing.value is not None:
                entry = await self.set_error(key, str(exc), keep_value=True)
            else:
                entry = await self.set_error(key, str(exc), keep_value=False)
            if not inflight.done():
                inflight.set_result(entry)
        except BaseException as exc:
            # CancelledError etc.: still resolve waiters so they never deadlock.
            entry = await self.set_error(key, str(exc) or type(exc).__name__, keep_value=True)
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
    ) -> CacheEntry[T]:
        """Fresh cache or single-flight fetch; waiter cancel keeps shared task alive."""
        now = time.time()
        existing = await self.get(key)
        if existing is not None and existing.is_fresh(ttl_sec, now):
            return existing

        async with self._lock:
            self._evict_expired(now)
            existing = self._store.get(key)
            if existing is not None and existing.is_fresh(ttl_sec, now):
                self._touch(key)
                return existing
            inflight = self._inflight.get(key)
            if inflight is None:
                loop = asyncio.get_running_loop()
                inflight = loop.create_future()
                self._inflight[key] = inflight
                task = loop.create_task(
                    self._run_fetch(key, fetcher, inflight, existing, allow_stale_on_error)
                )
                self._tasks.add(task)
                task.add_done_callback(self._tasks.discard)

        # Caller cancel must not cancel the shared upstream Future.
        return await asyncio.shield(inflight)

    async def clear(self) -> None:
        async with self._lock:
            self._store.clear()
            self._inflight.clear()
            for task in list(self._tasks):
                task.cancel()
            self._tasks.clear()


# Module-level caches used by the service layer.
ticker_cache = TtlCache(max_entries=16, max_stale_sec=3600.0)
# Candles: many (instrument, timeframe) keys — bound capacity + max retention.
candle_cache = TtlCache(max_entries=64, max_stale_sec=3600.0)
exchange_info_cache = TtlCache(max_entries=8, max_stale_sec=86400.0)


async def clear_all_caches() -> None:
    await ticker_cache.clear()
    await candle_cache.clear()
    await exchange_info_cache.clear()

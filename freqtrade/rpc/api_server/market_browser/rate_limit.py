"""Weight-budget rate limiter with cooldown for market browser upstream calls."""

from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass, field


@dataclass
class RateLimitSnapshot:
    allowed: bool
    cooldown_until: float | None = None
    reason: str | None = None
    used_weight: int | None = None
    weight_limit: int | None = None
    ttl_multiplier: float = 1.0
    reserved: int = 0
    # Window identity at reservation time — observe/release must match.
    window_started_at: float | None = None


@dataclass
class MarketRateState:
    used_weight: int = 0
    reserved_weight: int = 0
    weight_limit: int = 1200
    window_started_at: float = field(default_factory=time.time)
    window_sec: float = 60.0
    # Upstream 429/418 hard cooldown (Retry-After) — never auto-clear on window roll.
    upstream_cooldown_until: float | None = None
    backoff_sec: float = 15.0
    updated_at: float = field(default_factory=time.time)


class WeightBudgetRateLimiter:
    """Track Binance request-weight budget and hard cooldown after 429/418.

    Local weight budget rolls with the upstream REQUEST_WEIGHT minute window.
    Upstream 429/418 cooldown is separate and always honored while active.
    """

    def __init__(
        self,
        *,
        default_weight_limit: int = 1200,
        safety_ratio: float = 0.70,
        default_backoff_sec: float = 15.0,
        max_backoff_sec: float = 120.0,
        window_sec: float = 60.0,
        time_fn=None,
    ) -> None:
        self.default_weight_limit = default_weight_limit
        self.safety_ratio = safety_ratio
        self.default_backoff_sec = default_backoff_sec
        self.max_backoff_sec = max_backoff_sec
        self.window_sec = window_sec
        self._time = time_fn or time.time
        self._lock = asyncio.Lock()
        self._states: dict[str, MarketRateState] = {}

    def _now(self) -> float:
        return float(self._time())

    def _state(self, key: str) -> MarketRateState:
        if key not in self._states:
            self._states[key] = MarketRateState(
                weight_limit=self.default_weight_limit,
                window_sec=self.window_sec,
                window_started_at=self._now(),
            )
        return self._states[key]

    def _roll_window_if_needed(self, state: MarketRateState, now: float) -> None:
        elapsed = now - state.window_started_at
        if elapsed < state.window_sec:
            return
        # Advance by whole windows so long sleeps fully reset.
        windows = int(elapsed // state.window_sec)
        if windows <= 0:
            return
        state.window_started_at += windows * state.window_sec
        state.used_weight = 0
        state.reserved_weight = 0

    def _effective_used(self, state: MarketRateState) -> int:
        return state.used_weight + state.reserved_weight

    def _ttl_multiplier(self, state: MarketRateState) -> float:
        ratio = self._effective_used(state) / max(state.weight_limit, 1)
        return 2.0 if ratio >= self.safety_ratio else 1.0

    async def peek(self, key: str, *, estimated_weight: int = 1) -> RateLimitSnapshot:
        """Read-only budget check (no reservation) — for TTL / cooldown gating."""
        return await self.check(key, estimated_weight=estimated_weight, reserve=False)

    async def check(
        self, key: str, *, estimated_weight: int = 1, reserve: bool = True
    ) -> RateLimitSnapshot:
        """Check budget; when allowed and reserve=True, atomically reserve weight."""
        now = self._now()
        async with self._lock:
            state = self._state(key)
            self._roll_window_if_needed(state, now)

            if state.upstream_cooldown_until and state.upstream_cooldown_until > now:
                return RateLimitSnapshot(
                    False,
                    state.upstream_cooldown_until,
                    "cooldown",
                    self._effective_used(state),
                    state.weight_limit,
                    self._ttl_multiplier(state),
                    reserved=0,
                    window_started_at=state.window_started_at,
                )

            remaining = state.weight_limit - self._effective_used(state)
            if remaining < estimated_weight and self._effective_used(state) > 0:
                # Soft local exhaustion: reject until window rolls — do NOT extend
                # upstream_cooldown_until (that would permanently stick).
                until = state.window_started_at + state.window_sec
                return RateLimitSnapshot(
                    False,
                    until,
                    "weight_exhausted",
                    self._effective_used(state),
                    state.weight_limit,
                    2.0,
                    reserved=0,
                    window_started_at=state.window_started_at,
                )

            reserved = 0
            window_at = state.window_started_at
            if reserve:
                reserved = max(0, estimated_weight)
                state.reserved_weight += reserved
            state.updated_at = now
            ratio = self._effective_used(state) / max(state.weight_limit, 1)
            soft = ratio >= self.safety_ratio
            return RateLimitSnapshot(
                True,
                None,
                "budget_soft" if soft else None,
                self._effective_used(state),
                state.weight_limit,
                2.0 if soft else 1.0,
                reserved=reserved,
                window_started_at=window_at,
            )

    async def release_reservation(
        self,
        key: str,
        reserved: int,
        *,
        window_started_at: float | None = None,
    ) -> None:
        if reserved <= 0:
            return
        async with self._lock:
            state = self._state(key)
            now = self._now()
            self._roll_window_if_needed(state, now)
            # Old-window reservation must not free budget in a rolled window.
            if (
                window_started_at is not None
                and abs(state.window_started_at - window_started_at) > 1e-9
            ):
                return
            state.reserved_weight = max(0, state.reserved_weight - reserved)

    async def observe_headers(
        self,
        key: str,
        *,
        used_weight: int | None = None,
        weight_limit: int | None = None,
        reserved: int = 0,
        window_started_at: float | None = None,
    ) -> None:
        async with self._lock:
            state = self._state(key)
            now = self._now()
            self._roll_window_if_needed(state, now)
            same_window = (
                window_started_at is None
                or abs(state.window_started_at - window_started_at) <= 1e-9
            )
            if reserved > 0 and same_window:
                state.reserved_weight = max(0, state.reserved_weight - reserved)
            if used_weight is not None and same_window:
                # Ignore out-of-order regressions within the same window.
                state.used_weight = max(used_weight, state.used_weight)
            if weight_limit is not None and weight_limit > 0:
                state.weight_limit = weight_limit
            state.updated_at = now

    async def apply_rate_limits_from_exchange_info(self, key: str, exchange_info: dict) -> None:
        limit = None
        interval_sec = None
        for item in exchange_info.get("rateLimits") or []:
            if not isinstance(item, dict):
                continue
            if item.get("rateLimitType") != "REQUEST_WEIGHT":
                continue
            raw_limit = item.get("limit")
            if raw_limit is None:
                continue
            try:
                limit = int(raw_limit)
            except (TypeError, ValueError):
                continue
            interval = str(item.get("interval") or "").upper()
            raw_interval_num = item.get("intervalNum")
            try:
                num = int(1 if raw_interval_num is None else raw_interval_num)
            except (TypeError, ValueError):
                num = 1
            if interval == "SECOND":
                interval_sec = float(num)
            elif interval == "MINUTE":
                interval_sec = float(num) * 60.0
            elif interval == "HOUR":
                interval_sec = float(num) * 3600.0
            break
        async with self._lock:
            state = self._state(key)
            if limit and limit > 0:
                state.weight_limit = limit
            if interval_sec and interval_sec > 0:
                state.window_sec = interval_sec
            state.updated_at = self._now()

    async def trip_cooldown(
        self,
        key: str,
        *,
        retry_after: float | None = None,
        status_code: int | None = None,
    ) -> float:
        """Extend upstream cooldown only — never shorten an active deadline."""
        now = self._now()
        async with self._lock:
            state = self._state(key)
            if retry_after is not None and retry_after > 0:
                delay = retry_after
            else:
                delay = state.backoff_sec
                state.backoff_sec = min(self.max_backoff_sec, state.backoff_sec * 2)
            until = now + delay
            prev = state.upstream_cooldown_until
            if prev is not None and prev > until:
                until = prev
            state.upstream_cooldown_until = until
            state.updated_at = now
            return until

    async def cooldown_until(self, key: str) -> float | None:
        now = self._now()
        async with self._lock:
            state = self._state(key)
            self._roll_window_if_needed(state, now)
            candidates: list[float] = []
            if state.upstream_cooldown_until and state.upstream_cooldown_until > now:
                candidates.append(state.upstream_cooldown_until)
            remaining = state.weight_limit - self._effective_used(state)
            if remaining <= 0 and self._effective_used(state) > 0:
                candidates.append(state.window_started_at + state.window_sec)
            return max(candidates) if candidates else None

    async def reset_backoff(self, key: str) -> None:
        async with self._lock:
            state = self._state(key)
            state.backoff_sec = self.default_backoff_sec


# Shared limiter for Binance market browser traffic (spot + usdm keys).
binance_limiter = WeightBudgetRateLimiter()

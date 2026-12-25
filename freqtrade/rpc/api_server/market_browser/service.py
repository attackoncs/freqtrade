"""Market browser service: capabilities, tickers (with bot overlay), candles."""

from __future__ import annotations

import asyncio
import logging
import math
import time
import weakref
from datetime import UTC, datetime
from typing import Any

from freqtrade.enums import TradingMode
from freqtrade.exchange import timeframe_to_seconds
from freqtrade.persistence import Trade
from freqtrade.rpc.api_server.market_browser.cache import candle_cache, ticker_cache
from freqtrade.rpc.api_server.market_browser.providers.binance import (
    CANDLE_TTL,
    WEIGHT_TICKER_SPOT,
    WEIGHT_TICKER_USDM,
    BinanceMarketProvider,
    klines_weight,
    ticker_ttl,
)
from freqtrade.rpc.api_server.market_browser.proxy import (
    ProxyConfigError,
    UpstreamError,
    get_shared_proxy,
)
from freqtrade.rpc.api_server.market_browser.rate_limit import binance_limiter
from freqtrade.rpc.api_server.market_browser.schemas import (
    ALLOWED_TIMEFRAMES,
    BotContext,
    MarketCandlesResponse,
    MarketCapabilitiesResponse,
    MarketCapability,
    MarketTickerItem,
    MarketTickersResponse,
    SourceCapability,
)
from freqtrade.rpc.rpc import RPC


logger = logging.getLogger(__name__)

CONVERSION_PAIRS = ("BTCUSDT", "ETHUSDT", "BNBUSDT", "USDCUSDT")
CANDLE_FETCH_LIMIT = 1000
# Max age for spot FX rates used by futures conversion (seconds).
FX_MAX_AGE_SEC = 120.0
NEGATIVE_CACHE_SEC = 8.0


class MarketBrowserService:
    def __init__(self, rpc: RPC, provider: BinanceMarketProvider | None = None) -> None:
        self.rpc = rpc
        self.bot = rpc._freqtrade
        exchange_conf = (self.bot.config.get("exchange") or {}) if self.bot else {}
        self._proxy_config_error: ProxyConfigError | None = None
        # Shared process-level client — never create a new AsyncClient per request.
        # SOCKS-without-socksio raises ProxyConfigError; keep bot startable and fail
        # market-browser requests closed (no silent direct HTTP).
        if provider is not None:
            self.provider = provider
        else:
            try:
                proxy = get_shared_proxy(exchange_conf)
                self.provider = BinanceMarketProvider(
                    proxy=proxy, limiter=binance_limiter, exchange_conf=exchange_conf
                )
            except ProxyConfigError as exc:
                self._proxy_config_error = exc
                # Placeholder; _ensure_proxy_ok() gates all upstream use.
                self.provider = None  # type: ignore[assignment]

    def _ensure_proxy_ok(self) -> None:
        if self._proxy_config_error is not None:
            raise self._proxy_config_error

    def bot_context(self) -> BotContext:
        config = self.bot.config
        strategy = getattr(self.bot, "strategy", None)
        strategy_name = config.get("strategy")
        if strategy is not None and hasattr(strategy, "get_strategy_name"):
            try:
                strategy_name = strategy.get_strategy_name()
            except Exception:
                strategy_name = getattr(strategy, "__class__", type("x", (), {})).__name__
        return BotContext(
            bot_name=str(config.get("bot_name") or "freqtrade"),
            exchange=str((config.get("exchange") or {}).get("name") or ""),
            trading_mode=str(config.get("trading_mode") or TradingMode.SPOT),
            margin_mode=config.get("margin_mode"),
            stake_currency=str(config.get("stake_currency") or "USDT"),
            strategy=strategy_name,
            strategy_timeframe=getattr(strategy, "timeframe", None) or config.get("timeframe"),
            dry_run=bool(config.get("dry_run", True)),
        )

    def capabilities(self) -> MarketCapabilitiesResponse:
        tfs = list(ALLOWED_TIMEFRAMES)
        return MarketCapabilitiesResponse(
            bot_context=self.bot_context(),
            conversion_currency="USDT",
            sources=[
                SourceCapability(
                    source="binance",
                    markets=[
                        MarketCapability(
                            asset_class="crypto",
                            market_type="usdm",
                            enabled=True,
                            candles=True,
                            quotes=["USDT", "USDC", "ALL"],
                            timeframes=tfs,
                        ),
                        MarketCapability(
                            asset_class="crypto",
                            market_type="spot",
                            enabled=True,
                            candles=True,
                            quotes=["USDT", "USDC", "BTC", "ALL"],
                            timeframes=tfs,
                        ),
                    ],
                )
            ],
        )

    def _market_matches_bot(self, market_type: str) -> bool:
        ctx = self.bot_context()
        if ctx.exchange.lower() != "binance":
            return False
        trading_mode = str(ctx.trading_mode).lower()
        if market_type == "spot":
            return trading_mode in ("spot", TradingMode.SPOT.value)
        if market_type == "usdm":
            return trading_mode in ("futures", TradingMode.FUTURES.value)
        return False

    def _open_trades_by_pair(self) -> dict[str, dict[str, Any]]:
        """Query open trades in a self-contained worker thread and return plain snapshots."""
        result: dict[str, dict[str, Any]] = {}
        has_session = getattr(Trade, "session", None) is not None
        try:
            if has_session:
                try:
                    Trade.rollback()
                except Exception:
                    logger.debug("Trade.rollback skipped", exc_info=True)
            trades = Trade.get_open_trades()
            for trade in trades:
                pair = getattr(trade, "pair", None)
                if not pair or pair in result:
                    continue
                result[pair] = {
                    "is_short": bool(getattr(trade, "is_short", False)),
                    "open_rate": getattr(trade, "open_rate", None),
                    "leverage": getattr(trade, "leverage", None) or 1.0,
                }
        except Exception:
            logger.debug("get_open_trades failed", exc_info=True)
        finally:
            if has_session:
                try:
                    Trade.session.remove()
                except Exception:
                    logger.debug("Trade.session.remove skipped", exc_info=True)
        return result

    def _has_strategy_data(self, pair: str, strategy_tf: str | None) -> bool:
        if not strategy_tf:
            return False
        whitelist = getattr(self.bot, "active_pair_whitelist", None) or []
        if pair not in whitelist:
            return False
        dp = getattr(self.bot, "dataprovider", None)
        if dp is None:
            return False
        try:
            dataframe, last_analyzed = dp.get_analyzed_dataframe(pair, strategy_tf)
        except Exception:
            return False
        if dataframe is None or getattr(dataframe, "empty", True):
            return False
        if last_analyzed is None:
            return False
        try:
            tf_sec = timeframe_to_seconds(strategy_tf)
        except Exception:
            tf_sec = 300
        max_age = max(2 * tf_sec, 300)
        now = datetime.now(UTC)
        if getattr(last_analyzed, "tzinfo", None) is None:
            last_analyzed = last_analyzed.replace(tzinfo=UTC)
        age = (now - last_analyzed).total_seconds()
        return age <= max_age

    def _overlay_bot_state(
        self,
        item: dict[str, Any],
        *,
        market_type: str,
        include_bot_state: bool,
        open_trades: dict[str, Any],
        strategy_tf: str | None,
        snapshot_ts_ms: int,
        whitelist: frozenset[str] | None = None,
        pool_set: frozenset[str] | None = None,
        has_pool: bool | None = None,
        market_matches: bool | None = None,
    ) -> dict[str, Any]:
        # Shallow copy — never mutate shared cache objects.
        out = dict(item)
        defaults = {
            "in_active_whitelist": False,
            "in_pairlist_pool": None,
            "has_open_trade": False,
            "open_trade_side": None,
            "open_trade_profit_pct": None,
            "position_updated_at": None,
            "has_strategy_data": False,
            "strategy_timeframe": strategy_tf,
        }
        out.update(defaults)
        matches = (
            self._market_matches_bot(market_type) if market_matches is None else market_matches
        )
        if not include_bot_state or not matches:
            return out
        # Delivery / options must never inherit perpetual/spot bot state by pair collision.
        if out.get("contract_type") not in ("spot", "perpetual"):
            return out

        pair = out.get("pair")
        wl = (
            whitelist
            if whitelist is not None
            else frozenset(getattr(self.bot, "active_pair_whitelist", None) or [])
        )
        in_whitelist = bool(pair and pair in wl)
        out["in_active_whitelist"] = in_whitelist
        if has_pool is None:
            pool = getattr(self.bot, "_pairlist_pool_snapshot", None)
            has_pool = pool is not None
            pool_set = frozenset(pool) if pool is not None else None
        if not has_pool:
            out["in_pairlist_pool"] = None
        else:
            out["in_pairlist_pool"] = bool(pair and pool_set is not None and pair in pool_set)

        trade = open_trades.get(pair) if pair else None
        if trade is not None:
            out["has_open_trade"] = True
            if isinstance(trade, dict):
                is_short = bool(trade.get("is_short", False))
                open_rate = trade.get("open_rate")
                leverage = trade.get("leverage") or 1.0
            else:
                is_short = bool(getattr(trade, "is_short", False))
                open_rate = getattr(trade, "open_rate", None)
                leverage = getattr(trade, "leverage", None) or 1.0
            out["open_trade_side"] = "short" if is_short else "long"
            out["position_updated_at"] = snapshot_ts_ms
            last = out.get("last")
            if last is not None and open_rate:
                try:
                    lev = float(leverage)
                    if is_short:
                        pct = (float(open_rate) - float(last)) / float(open_rate) * lev * 100
                    else:
                        pct = (float(last) - float(open_rate)) / float(open_rate) * lev * 100
                    out["open_trade_profit_pct"] = pct
                except (TypeError, ValueError, ZeroDivisionError):
                    out["open_trade_profit_pct"] = None

        out["has_strategy_data"] = (
            self._has_strategy_data(pair, strategy_tf) if (in_whitelist and pair) else False
        )
        return out

    def _conversion_rates_from_spot_rows(
        self, rows: list[dict[str, Any]]
    ) -> tuple[dict[str, float], dict[str, int | None]]:
        """Build FX rates and per-quote closeTime (ms) from spot 24h ticker rows."""
        rates: dict[str, float] = {"USDT": 1.0}
        rates_ts: dict[str, int | None] = {"USDT": None}
        by_symbol = {str(r.get("symbol")): r for r in rows if isinstance(r, dict)}
        for symbol in CONVERSION_PAIRS:
            row = by_symbol.get(symbol)
            if not row:
                continue
            last = row.get("lastPrice")
            if last is None:
                continue
            try:
                price = float(last)
            except (TypeError, ValueError):
                continue
            if not math.isfinite(price) or price <= 0:
                continue
            quote_asset = symbol.replace("USDT", "")
            rates[quote_asset] = price
            close_time = row.get("closeTime")
            ts_val: int | None = None
            if close_time is not None:
                try:
                    ts_val = int(close_time)
                except (TypeError, ValueError):
                    ts_val = None
            rates_ts[quote_asset] = ts_val
        return rates, rates_ts

    def _apply_conversion(self, item: dict[str, Any], rates: dict[str, float]) -> dict[str, Any]:
        out = dict(item)
        quote = out.get("quote")
        last = out.get("last")
        vol = out.get("quote_volume_24h")
        rate = rates.get(quote) if quote else None
        if quote == "USDT":
            rate = 1.0
        if rate is None or not math.isfinite(float(rate)):
            out["last_converted"] = None
            out["quote_volume_24h_converted"] = None
            return out
        out["last_converted"] = None if last is None else float(last) * float(rate)
        out["quote_volume_24h_converted"] = None if vol is None else float(vol) * float(rate)
        return out

    @staticmethod
    def _fx_expires_for_quote(
        *,
        last_success_at: float | None,
        conversion_ts: int | None,
        now: float | None = None,
    ) -> float:
        """Absolute expiry for one quote — always honor closeTime when present (B5)."""
        ts_now = now if now is not None else time.time()
        candidates: list[float] = []
        if last_success_at is not None:
            candidates.append(float(last_success_at) + FX_MAX_AGE_SEC)
        if conversion_ts is not None:
            try:
                candidates.append(int(conversion_ts) / 1000.0 + FX_MAX_AGE_SEC)
            except (TypeError, ValueError):
                pass
        if not candidates:
            return ts_now
        return min(candidates)

    @classmethod
    def _fx_expires_by_quote(
        cls,
        rates_ts: dict[str, int | None],
        *,
        last_success_at: float | None,
        now: float | None = None,
    ) -> dict[str, float]:
        ts_now = now if now is not None else time.time()
        out: dict[str, float] = {}
        for quote, ct in rates_ts.items():
            if quote == "USDT":
                continue
            out[quote] = cls._fx_expires_for_quote(
                last_success_at=last_success_at,
                conversion_ts=ct,
                now=ts_now,
            )
        return out

    @staticmethod
    def _filter_rates_by_age(
        rates: dict[str, float],
        *,
        fx_expires_by_quote: dict[str, float] | None,
        rates_ts: dict[str, int | None] | None = None,
        now_ms: int,
    ) -> tuple[dict[str, float], int | None]:
        """Keep only non-USDT quotes whose per-quote fx_expires_at is still valid.

        ``conversion_rate_ts`` is the latest still-valid closeTime (not expiry).
        """
        now = now_ms / 1000.0
        expires = fx_expires_by_quote or {}
        ts_map = rates_ts or {}
        out: dict[str, float] = {"USDT": 1.0}
        newest_ts: int | None = None
        for quote, rate in (rates or {}).items():
            if quote == "USDT":
                continue
            if not math.isfinite(float(rate)):
                continue
            exp = expires.get(quote)
            if exp is None or now >= float(exp):
                continue
            out[quote] = rate
            ct = ts_map.get(quote)
            if ct is not None:
                try:
                    ct_i = int(ct)
                except (TypeError, ValueError):
                    continue
                newest_ts = ct_i if newest_ts is None else max(newest_ts, ct_i)
        return out, newest_ts

    @staticmethod
    def _validate_ticker_query(source: str, market_type: str, quote: str) -> None:
        if source != "binance":
            raise ValueError("unsupported source")
        if market_type not in ("spot", "usdm"):
            raise ValueError("unsupported market_type")
        if quote not in ("USDT", "USDC", "BTC", "ALL"):
            raise ValueError("unsupported quote")
        if market_type == "usdm" and quote == "BTC":
            raise ValueError("unsupported quote for usdm")

    @staticmethod
    def _empty_ticker_bundle() -> dict[str, Any]:
        return {
            "items_by_symbol": {},
            "conversion_rates": {"USDT": 1.0},
            "conversion_rates_ts": {"USDT": None},
            "fx_expires_by_quote": {},
            "meta": {},
        }

    async def _fetch_ticker_bundle(self, market_type: str) -> dict[str, Any]:
        catalog = await self.provider.get_catalog(market_type)
        rows, meta = await self.provider.fetch_tickers_raw(market_type)
        if meta.get("blocked") or meta.get("failed"):
            raise RuntimeError(meta.get("error") or "upstream_unavailable")
        items_by_symbol: dict[str, dict[str, Any]] = {}
        for row in rows:
            if not isinstance(row, dict):
                continue
            symbol = str(row.get("symbol") or "")
            meta_inst = catalog.get(symbol)
            if meta_inst is None:
                continue
            items_by_symbol[symbol] = self.provider.map_ticker_row(meta_inst, row)
        conversion_rates: dict[str, float] = {"USDT": 1.0}
        conversion_rates_ts: dict[str, int | None] = {"USDT": None}
        fx_expires_by_quote: dict[str, float] = {}
        now = time.time()
        if market_type == "spot":
            conversion_rates, conversion_rates_ts = self._conversion_rates_from_spot_rows(rows)
            fx_expires_by_quote = self._fx_expires_by_quote(
                conversion_rates_ts, last_success_at=now, now=now
            )
        else:
            # Prefer cached spot rates; inherit per-quote FX expiry (do not reset clock).
            (
                conversion_rates,
                conversion_rates_ts,
                fx_expires_by_quote,
            ) = await self._spot_fx_rates_if_fresh()
        return {
            "items_by_symbol": items_by_symbol,
            "conversion_rates": conversion_rates,
            "conversion_rates_ts": conversion_rates_ts,
            "fx_expires_by_quote": fx_expires_by_quote,
            "meta": meta,
        }

    async def _spot_fx_rates_if_fresh(
        self, *, now: float | None = None
    ) -> tuple[dict[str, float], dict[str, int | None], dict[str, float]]:
        """Return still-valid spot FX rates with per-quote expiry (B5).

        Copying into a futures bundle must inherit original expiries — never reset.
        """
        ts_now = now if now is not None else time.time()
        empty: tuple[dict[str, float], dict[str, int | None], dict[str, float]] = (
            {"USDT": 1.0},
            {"USDT": None},
            {},
        )
        spot_entry = await ticker_cache.get("binance:tickers:spot")
        if not spot_entry or not isinstance(spot_entry.value, dict):
            return empty
        if spot_entry.error is not None:
            return empty
        if not spot_entry.last_success_at:
            return empty
        rates = dict(spot_entry.value.get("conversion_rates") or {"USDT": 1.0})
        rates.setdefault("USDT", 1.0)
        rates_ts_raw = spot_entry.value.get("conversion_rates_ts") or {}
        rates_ts: dict[str, int | None] = {"USDT": None}
        for q, v in rates_ts_raw.items():
            try:
                rates_ts[str(q)] = int(v) if v is not None else None
            except (TypeError, ValueError):
                rates_ts[str(q)] = None
        inherited = spot_entry.value.get("fx_expires_by_quote")
        if isinstance(inherited, dict) and inherited:
            fx_expires_by_quote = {str(k): float(v) for k, v in inherited.items() if k != "USDT"}
        else:
            fx_expires_by_quote = self._fx_expires_by_quote(
                rates_ts,
                last_success_at=spot_entry.last_success_at,
                now=ts_now,
            )
        # Drop quotes that are already expired at copy time.
        kept_rates: dict[str, float] = {"USDT": 1.0}
        kept_ts: dict[str, int | None] = {"USDT": None}
        kept_exp: dict[str, float] = {}
        for quote, rate in rates.items():
            if quote == "USDT":
                continue
            exp = fx_expires_by_quote.get(quote)
            if exp is None or ts_now >= float(exp):
                continue
            kept_rates[quote] = rate
            kept_ts[quote] = rates_ts.get(quote)
            kept_exp[quote] = float(exp)
        return kept_rates, kept_ts, kept_exp

    async def get_tickers(
        self,
        *,
        source: str,
        market_type: str,
        quote: str = "USDT",
        include_bot_state: bool = True,
    ) -> MarketTickersResponse:
        self._ensure_proxy_ok()
        self._validate_ticker_query(source, market_type, quote)
        limiter = self.provider.limiter
        rate_key = f"binance:{market_type}"
        weight = WEIGHT_TICKER_SPOT if market_type == "spot" else WEIGHT_TICKER_USDM
        snap = await limiter.peek(rate_key, estimated_weight=weight)
        ttl = ticker_ttl(market_type, snap.ttl_multiplier)
        cache_key = f"binance:tickers:{market_type}"

        # Cooldown / local weight exhaustion: do not penetrate upstream.
        cooldown = await limiter.cooldown_until(rate_key, estimated_weight=weight)
        if not snap.allowed and snap.cooldown_until:
            cooldown = max(cooldown or 0.0, snap.cooldown_until)
        now = time.time()
        entry = await ticker_cache.get(cache_key)
        if cooldown and cooldown > now:
            if entry and entry.value:
                bundle = entry.value
                last_success_at = (
                    int(entry.last_success_at * 1000) if entry.last_success_at else None
                )
            else:
                bundle = self._empty_ticker_bundle()
                last_success_at = None
            return await self._build_tickers_response(
                market_type=market_type,
                quote=quote,
                include_bot_state=include_bot_state,
                bundle=bundle,
                fetched_at=int(now * 1000),
                last_success_at=last_success_at,
                is_stale=True,
                cooldown_until=int(cooldown * 1000),
                error=snap.reason or "cooldown",
            )

        # Warm spot FX via single-flight only when USDM caller actually needs non-USDT conversion.
        if market_type == "usdm" and quote != "USDT":
            spot_rates, _, _ = await self._spot_fx_rates_if_fresh()
            if len(spot_rates) <= 1:
                spot_snap = await limiter.peek("binance:spot", estimated_weight=WEIGHT_TICKER_SPOT)
                if spot_snap.allowed:
                    await ticker_cache.get_or_fetch(
                        "binance:tickers:spot",
                        ticker_ttl("spot", spot_snap.ttl_multiplier),
                        lambda: self._fetch_ticker_bundle("spot"),
                        negative_ttl_sec=NEGATIVE_CACHE_SEC,
                    )

        entry = await ticker_cache.get_or_fetch(
            cache_key,
            ttl,
            lambda: self._fetch_ticker_bundle(market_type),
            negative_ttl_sec=NEGATIVE_CACHE_SEC,
        )
        bundle = entry.value or self._empty_ticker_bundle()
        if (
            market_type == "usdm"
            and quote != "USDT"
            and len(bundle.get("conversion_rates") or {}) <= 1
        ):
            fx_rates, fx_ts, fx_exp = await self._spot_fx_rates_if_fresh()
            if len(fx_rates) > 1:
                bundle = {
                    **bundle,
                    "conversion_rates": fx_rates,
                    "conversion_rates_ts": fx_ts,
                    "fx_expires_by_quote": fx_exp,
                }
        cooldown2 = await limiter.cooldown_until(rate_key, estimated_weight=weight)
        return await self._build_tickers_response(
            market_type=market_type,
            quote=quote,
            include_bot_state=include_bot_state,
            bundle=bundle,
            fetched_at=int(entry.fetched_at * 1000),
            last_success_at=(int(entry.last_success_at * 1000) if entry.last_success_at else None),
            is_stale=entry.error is not None,
            cooldown_until=int(cooldown2 * 1000) if cooldown2 else None,
            error=entry.error,
        )

    async def _build_tickers_response(
        self,
        *,
        market_type: str,
        quote: str,
        include_bot_state: bool,
        bundle: dict[str, Any],
        fetched_at: int,
        last_success_at: int | None,
        is_stale: bool,
        cooldown_until: int | None,
        error: str | None,
    ) -> MarketTickersResponse:
        items_by_symbol: dict[str, dict[str, Any]] = bundle.get("items_by_symbol") or {}
        rates: dict[str, float] = bundle.get("conversion_rates") or {"USDT": 1.0}
        rates_ts: dict[str, int | None] = bundle.get("conversion_rates_ts") or {"USDT": None}
        # Re-validate per-quote FX age at response time (B5).
        rates, conversion_ts = self._filter_rates_by_age(
            rates,
            fx_expires_by_quote=bundle.get("fx_expires_by_quote"),
            rates_ts=rates_ts,
            now_ms=int(time.time() * 1000),
        )
        # DB work off the event loop (H8).
        if include_bot_state:
            open_trades = await asyncio.to_thread(self._open_trades_by_pair)
        else:
            open_trades = {}
        ctx = self.bot_context()
        strategy_tf = ctx.strategy_timeframe
        whitelist = frozenset(getattr(self.bot, "active_pair_whitelist", None) or [])
        pool = getattr(self.bot, "_pairlist_pool_snapshot", None)
        has_pool = pool is not None
        pool_set = frozenset(pool) if pool is not None else None
        market_matches = self._market_matches_bot(market_type)
        # Position PnL must use last successful market snapshot time, not error retry time.
        snapshot_ts = last_success_at if last_success_at is not None else fetched_at

        items: list[MarketTickerItem] = []
        for raw in items_by_symbol.values():
            if quote != "ALL" and raw.get("quote") != quote:
                continue
            converted = self._apply_conversion(raw, rates)
            overlaid = self._overlay_bot_state(
                converted,
                market_type=market_type,
                include_bot_state=include_bot_state,
                open_trades=open_trades,
                strategy_tf=strategy_tf,
                snapshot_ts_ms=snapshot_ts,
                whitelist=whitelist,
                pool_set=pool_set,
                has_pool=has_pool,
                market_matches=market_matches,
            )
            items.append(MarketTickerItem.model_validate(overlaid))

        return MarketTickersResponse(
            source="binance",
            market_type=market_type,
            quote=quote,
            conversion_currency="USDT",
            conversion_rate_source="binance:spot",
            conversion_rate_ts=conversion_ts,
            fetched_at=fetched_at,
            last_success_at=last_success_at,
            is_stale=is_stale,
            cooldown_until=cooldown_until,
            error=error,
            items=items,
        )

    async def get_candles(
        self,
        *,
        instrument_id: str,
        timeframe: str,
        limit: int = 300,
    ) -> MarketCandlesResponse:
        if timeframe not in ALLOWED_TIMEFRAMES:
            raise ValueError("invalid timeframe")
        if limit < 1 or limit > 1000:
            raise ValueError("invalid limit")
        self._ensure_proxy_ok()

        now = time.time()
        try:
            # Validate instrument against catalog (422 for unknown id).
            meta = await self.provider.resolve_instrument(instrument_id)
        except UpstreamError as exc:
            parsed_mt = instrument_id.split(":")[1] if ":" in instrument_id else "spot"
            cd_err = await self.provider.limiter.cooldown_until(f"binance:{parsed_mt}")
            return MarketCandlesResponse(
                instrument_id=instrument_id,
                timeframe=timeframe,
                limit=limit,
                is_readonly=True,
                data_ts=None,
                fetched_at=int(now * 1000),
                last_success_at=None,
                is_stale=True,
                cooldown_until=int(cd_err * 1000) if cd_err else None,
                is_last_closed=False,
                data=[],
                error=str(exc),
            )

        cache_key = f"binance:candles:{meta.instrument_id}:{timeframe}:{CANDLE_FETCH_LIMIT}"
        rate_key = f"binance:{meta.market_type}"
        limiter = self.provider.limiter
        req_weight = klines_weight(meta.market_type, CANDLE_FETCH_LIMIT)

        async def fetch() -> dict[str, Any]:
            rows, meta_info = await self.provider.fetch_klines(
                meta.instrument_id, timeframe, CANDLE_FETCH_LIMIT
            )
            if meta_info.get("blocked") or meta_info.get("failed"):
                raise RuntimeError(meta_info.get("error") or "upstream_unavailable")
            return {"rows": rows, "meta": meta_info}

        snap = await limiter.peek(rate_key, estimated_weight=req_weight)
        ttl = CANDLE_TTL * max(1.0, snap.ttl_multiplier)
        cooldown = await limiter.cooldown_until(rate_key, estimated_weight=req_weight)
        if not snap.allowed and snap.cooldown_until:
            cooldown = max(cooldown or 0.0, snap.cooldown_until)
        if cooldown and cooldown > now:
            entry = await candle_cache.get(cache_key)
            rows = (entry.value or {}).get("rows", []) if entry else []
            data_ts = rows[-1][0] if rows else None
            sliced = rows[-limit:] if rows else []
            return MarketCandlesResponse(
                instrument_id=meta.instrument_id,
                timeframe=timeframe,
                limit=limit,
                is_readonly=True,
                data_ts=data_ts,
                fetched_at=int(now * 1000),
                last_success_at=(
                    int(entry.last_success_at * 1000) if entry and entry.last_success_at else None
                ),
                is_stale=True,
                cooldown_until=int(cooldown * 1000),
                is_last_closed=False,
                data=sliced,
                error=snap.reason or "cooldown",
            )

        entry = await candle_cache.get_or_fetch(
            cache_key, ttl, fetch, negative_ttl_sec=NEGATIVE_CACHE_SEC
        )
        payload = entry.value or {"rows": [], "meta": {}}
        rows = list(payload.get("rows") or [])
        meta_info = payload.get("meta") or {}
        sliced = rows[-limit:] if rows else []
        cooldown2 = await limiter.cooldown_until(rate_key, estimated_weight=req_weight)
        last_close_time = meta_info.get("last_close_time")
        is_last_closed = (
            bool(last_close_time < int(time.time() * 1000))
            if isinstance(last_close_time, int)
            else bool(meta_info.get("is_last_closed", False))
        )
        return MarketCandlesResponse(
            instrument_id=meta.instrument_id,
            timeframe=timeframe,
            limit=limit,
            is_readonly=True,
            data_ts=meta_info.get("data_ts") or (sliced[-1][0] if sliced else None),
            fetched_at=int(entry.fetched_at * 1000),
            last_success_at=(int(entry.last_success_at * 1000) if entry.last_success_at else None),
            is_stale=entry.error is not None,
            cooldown_until=int(cooldown2 * 1000) if cooldown2 else None,
            is_last_closed=is_last_closed,
            data=sliced,
            error=entry.error,
        )


# Store service directly on rpc instance (tracked via WeakSet) so bot+rpc+service GC cleanly (M8).
_registered_rpcs: weakref.WeakSet[Any] = weakref.WeakSet()


def get_service(rpc: RPC) -> MarketBrowserService:
    """Reuse one service instance per RPC object without preventing GC."""
    svc = getattr(rpc, "_market_browser_service", None)
    if isinstance(svc, MarketBrowserService) and svc.rpc is rpc:
        return svc
    svc = MarketBrowserService(rpc)
    rpc._market_browser_service = svc  # type: ignore[attr-defined]
    try:
        _registered_rpcs.add(rpc)
    except TypeError:
        pass
    return svc


def clear_service_cache() -> None:
    for rpc in list(_registered_rpcs):
        if hasattr(rpc, "_market_browser_service"):
            delattr(rpc, "_market_browser_service")
    _registered_rpcs.clear()

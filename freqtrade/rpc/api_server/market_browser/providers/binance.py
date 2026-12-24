"""Binance spot + USDM futures market data provider (independent httpx client)."""

from __future__ import annotations

import logging
import time
from dataclasses import dataclass
from typing import Any, Literal

from freqtrade.rpc.api_server.market_browser.cache import exchange_info_cache
from freqtrade.rpc.api_server.market_browser.proxy import MarketHttpProxy, UpstreamError
from freqtrade.rpc.api_server.market_browser.rate_limit import (
    WeightBudgetRateLimiter,
    binance_limiter,
)
from freqtrade.rpc.api_server.market_browser.schemas import ALLOWED_TIMEFRAMES


logger = logging.getLogger(__name__)

SPOT_BASE = "https://api.binance.com"
USDM_BASE = "https://fapi.binance.com"

TIMEFRAME_TO_INTERVAL = {
    "1m": "1m",
    "5m": "5m",
    "15m": "15m",
    "30m": "30m",
    "1h": "1h",
    "2h": "2h",
    "4h": "4h",
    "6h": "6h",
    "12h": "12h",
    "1d": "1d",
    "1w": "1w",
}

TICKER_TTL_SPOT = 25.0
TICKER_TTL_USDM = 18.0
EXCHANGE_INFO_TTL = 45 * 60.0
CANDLE_TTL = 15.0

WEIGHT_TICKER_SPOT = 80
WEIGHT_TICKER_USDM = 40
WEIGHT_KLINES = 5
WEIGHT_EXCHANGE_INFO = 10


@dataclass(frozen=True)
class InstrumentMeta:
    instrument_id: str
    source: str
    exchange: str
    asset_class: str
    market_type: str
    contract_type: Literal["spot", "perpetual", "delivery"]
    symbol: str
    pair: str
    base: str
    quote: str
    settle: str | None
    expiry: int | None
    contract_size: float | None
    status: str


def _ms_now() -> int:
    return int(time.time() * 1000)


def _safe_float(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _parse_used_weight(headers: dict[str, str]) -> int | None:
    for key in (
        "X-MBX-USED-WEIGHT-1M",
        "x-mbx-used-weight-1m",
        "X-MBX-USED-WEIGHT",
        "x-mbx-used-weight",
    ):
        raw = headers.get(key)
        if raw is None:
            continue
        try:
            return int(raw)
        except ValueError:
            continue
    return None


class BinanceMarketProvider:
    """Fetch Binance spot / USDM catalog, tickers and klines via independent HTTP."""

    source = "binance"

    def __init__(
        self,
        proxy: MarketHttpProxy | None = None,
        limiter: WeightBudgetRateLimiter | None = None,
    ) -> None:
        # Caller should pass get_shared_proxy(...); avoid eager module-level clients.
        self.proxy = proxy if proxy is not None else MarketHttpProxy(proxy_url=None)
        self.limiter = limiter or binance_limiter

    def _rate_key(self, market_type: str) -> str:
        return f"binance:{market_type}"

    def _base_url(self, market_type: str) -> str:
        if market_type == "spot":
            return SPOT_BASE
        if market_type == "usdm":
            return USDM_BASE
        raise ValueError(f"unsupported market_type: {market_type}")

    def parse_instrument_id(self, instrument_id: str) -> tuple[str, str, str]:
        parts = instrument_id.split(":", 2)
        if len(parts) != 3 or parts[0] != self.source:
            raise ValueError("invalid instrument_id")
        source, market_type, symbol = parts
        if market_type not in ("spot", "usdm"):
            raise ValueError("unsupported market_type")
        if not symbol:
            raise ValueError("invalid symbol")
        return source, market_type, symbol

    async def _get(
        self,
        market_type: str,
        path: str,
        *,
        params: dict[str, Any] | None = None,
        estimated_weight: int = 1,
    ) -> tuple[Any, dict[str, str], float | None]:
        rate_key = self._rate_key(market_type)
        snap = await self.limiter.check(rate_key, estimated_weight=estimated_weight)
        if not snap.allowed:
            raise UpstreamError(
                snap.reason or "cooldown",
                status_code=429,
                retry_after=(snap.cooldown_until or 0) - time.time(),
            )
        url = f"{self._base_url(market_type)}{path}"
        try:
            data, headers = await self.proxy.get_json(url, params=params)
        except UpstreamError as exc:
            await self.limiter.release_reservation(
                rate_key,
                snap.reserved,
                window_started_at=snap.window_started_at,
            )
            if exc.status_code in (418, 429):
                await self.limiter.trip_cooldown(
                    rate_key,
                    retry_after=exc.retry_after,
                    status_code=exc.status_code,
                )
            raise
        except BaseException:
            # CancelledError / other base exceptions must not leak reserved weight.
            await self.limiter.release_reservation(
                rate_key,
                snap.reserved,
                window_started_at=snap.window_started_at,
            )
            raise

        used = _parse_used_weight(headers)
        await self.limiter.observe_headers(
            rate_key,
            used_weight=used,
            reserved=snap.reserved,
            window_started_at=snap.window_started_at,
        )
        await self.limiter.reset_backoff(rate_key)
        cooldown = await self.limiter.cooldown_until(rate_key)
        return data, headers, cooldown

    def _spot_pair(self, base: str, quote: str) -> str:
        return f"{base}/{quote}"

    def _usdm_pair(
        self,
        base: str,
        quote: str,
        settle: str,
        *,
        contract_type: Literal["spot", "perpetual", "delivery"],
        symbol: str,
        expiry: int | None,
    ) -> str:
        pair = f"{base}/{quote}:{settle}"
        if contract_type != "delivery":
            return pair
        # Disambiguate from perpetual (same base/quote/settle) for bot overlay + routing.
        if "_" in symbol:
            return f"{pair}-{symbol.split('_', 1)[1]}"
        if expiry is not None:
            try:
                from datetime import UTC, datetime

                suffix = datetime.fromtimestamp(expiry / 1000, tz=UTC).strftime("%y%m%d")
                return f"{pair}-{suffix}"
            except (OverflowError, OSError, ValueError):
                pass
        return f"{pair}-delivery"

    def _build_spot_meta(self, symbol_info: dict[str, Any]) -> InstrumentMeta | None:
        status = str(symbol_info.get("status") or "")
        if status != "TRADING":
            return None
        symbol = str(symbol_info.get("symbol") or "")
        base = str(symbol_info.get("baseAsset") or "")
        quote = str(symbol_info.get("quoteAsset") or "")
        if not symbol or not base or not quote:
            return None
        return InstrumentMeta(
            instrument_id=f"binance:spot:{symbol}",
            source="binance",
            exchange="binance",
            asset_class="crypto",
            market_type="spot",
            contract_type="spot",
            symbol=symbol,
            pair=self._spot_pair(base, quote),
            base=base,
            quote=quote,
            settle=None,
            expiry=None,
            contract_size=None,
            status="open",
        )

    def _build_usdm_meta(self, symbol_info: dict[str, Any]) -> InstrumentMeta | None:
        status = str(symbol_info.get("status") or "")
        if status != "TRADING":
            return None
        symbol = str(symbol_info.get("symbol") or "")
        base = str(symbol_info.get("baseAsset") or "")
        quote = str(symbol_info.get("quoteAsset") or "")
        settle = str(symbol_info.get("marginAsset") or quote or "")
        contract_type_raw = str(symbol_info.get("contractType") or "").upper()
        if not symbol or not base or not quote:
            return None
        if contract_type_raw == "PERPETUAL":
            contract_type: Literal["spot", "perpetual", "delivery"] = "perpetual"
            expiry = None
        else:
            # Delivery / current quarter / next quarter etc.
            contract_type = "delivery"
            expiry = None
            raw_expiry = symbol_info.get("deliveryDate")
            if raw_expiry is not None:
                try:
                    expiry = int(raw_expiry)
                except (TypeError, ValueError):
                    expiry = None
        contract_size = _safe_float(symbol_info.get("contractSize"))
        return InstrumentMeta(
            instrument_id=f"binance:usdm:{symbol}",
            source="binance",
            exchange="binance",
            asset_class="crypto",
            market_type="usdm",
            contract_type=contract_type,
            symbol=symbol,
            pair=self._usdm_pair(
                base,
                quote,
                settle,
                contract_type=contract_type,
                symbol=symbol,
                expiry=expiry,
            ),
            base=base,
            quote=quote,
            settle=settle,
            expiry=expiry,
            contract_size=contract_size,
            status="open",
        )

    async def get_catalog(self, market_type: str) -> dict[str, InstrumentMeta]:
        cache_key = f"binance:exchangeInfo:{market_type}"

        async def fetch() -> dict[str, InstrumentMeta]:
            if market_type == "spot":
                path = "/api/v3/exchangeInfo"
            else:
                path = "/fapi/v1/exchangeInfo"
            data, _headers, _cd = await self._get(
                market_type, path, estimated_weight=WEIGHT_EXCHANGE_INFO
            )
            await self.limiter.apply_rate_limits_from_exchange_info(
                self._rate_key(market_type), data if isinstance(data, dict) else {}
            )
            catalog: dict[str, InstrumentMeta] = {}
            symbols = data.get("symbols") if isinstance(data, dict) else None
            if not isinstance(symbols, list):
                return catalog
            for item in symbols:
                if not isinstance(item, dict):
                    continue
                meta = (
                    self._build_spot_meta(item)
                    if market_type == "spot"
                    else self._build_usdm_meta(item)
                )
                if meta is not None:
                    catalog[meta.symbol] = meta
            return catalog

        entry = await exchange_info_cache.get_or_fetch(cache_key, EXCHANGE_INFO_TTL, fetch)
        if entry.value is None:
            raise UpstreamError(entry.error or "exchangeInfo_unavailable")
        return entry.value

    async def resolve_instrument(self, instrument_id: str) -> InstrumentMeta:
        _source, market_type, symbol = self.parse_instrument_id(instrument_id)
        catalog = await self.get_catalog(market_type)
        meta = catalog.get(symbol)
        if meta is None:
            raise ValueError("unknown instrument_id")
        return meta

    async def fetch_tickers_raw(self, market_type: str) -> tuple[list[dict[str, Any]], dict]:
        """Return raw ticker rows plus metadata (fetched_at, cooldown, error, etc.)."""
        if market_type == "spot":
            path = "/api/v3/ticker/24hr"
            weight = WEIGHT_TICKER_SPOT
        else:
            path = "/fapi/v1/ticker/24hr"
            weight = WEIGHT_TICKER_USDM

        rate_key = self._rate_key(market_type)
        cooldown = await self.limiter.cooldown_until(rate_key)
        now = time.time()
        if cooldown and cooldown > now:
            return [], {
                "fetched_at": int(now * 1000),
                "is_stale": True,
                "cooldown_until": int(cooldown * 1000),
                "error": "cooldown",
                "blocked": True,
            }

        try:
            data, headers, _cd = await self._get(market_type, path, estimated_weight=weight)
        except UpstreamError as exc:
            cooldown2 = await self.limiter.cooldown_until(rate_key)
            return [], {
                "fetched_at": int(time.time() * 1000),
                "is_stale": True,
                "cooldown_until": int(cooldown2 * 1000) if cooldown2 else None,
                "error": str(exc),
                "blocked": False,
                "failed": True,
            }

        rows = data if isinstance(data, list) else []
        return rows, {
            "fetched_at": _ms_now(),
            "is_stale": False,
            "cooldown_until": None,
            "error": None,
            "blocked": False,
            "used_weight": _parse_used_weight(headers),
        }

    def map_ticker_row(self, meta: InstrumentMeta, row: dict[str, Any]) -> dict[str, Any]:
        last = _safe_float(row.get("lastPrice") if "lastPrice" in row else row.get("last"))
        if last is None:
            last = _safe_float(row.get("weightedAvgPrice"))
        quote_volume = _safe_float(row.get("quoteVolume"))
        change_pct = _safe_float(row.get("priceChangePercent"))
        data_ts = None
        for key in ("closeTime", "time", "timestamp"):
            if key in row and row[key] is not None:
                try:
                    data_ts = int(row[key])
                except (TypeError, ValueError):
                    data_ts = None
                break
        return {
            "instrument_id": meta.instrument_id,
            "source": meta.source,
            "exchange": meta.exchange,
            "asset_class": meta.asset_class,
            "market_type": meta.market_type,
            "contract_type": meta.contract_type,
            "symbol": meta.symbol,
            "pair": meta.pair,
            "base": meta.base,
            "quote": meta.quote,
            "settle": meta.settle,
            "expiry": meta.expiry,
            "contract_size": meta.contract_size,
            "strike": None,
            "option_type": None,
            "last": last,
            "last_converted": None,
            "quote_volume_24h": quote_volume,
            "quote_volume_24h_converted": None,
            "change_24h_pct": change_pct,
            "change_basis": "rolling_24h",
            "market_status": meta.status,
            "data_ts": data_ts,
        }

    async def fetch_klines(
        self,
        instrument_id: str,
        timeframe: str,
        limit: int,
    ) -> tuple[list[list[Any]], dict]:
        if timeframe not in ALLOWED_TIMEFRAMES:
            raise ValueError("invalid timeframe")
        meta = await self.resolve_instrument(instrument_id)
        interval = TIMEFRAME_TO_INTERVAL[timeframe]
        market_type = meta.market_type
        path = "/api/v3/klines" if market_type == "spot" else "/fapi/v1/klines"
        rate_key = self._rate_key(market_type)
        cooldown = await self.limiter.cooldown_until(rate_key)
        now = time.time()
        if cooldown and cooldown > now:
            return [], {
                "fetched_at": int(now * 1000),
                "is_stale": True,
                "cooldown_until": int(cooldown * 1000),
                "error": "cooldown",
                "blocked": True,
                "instrument_id": meta.instrument_id,
            }

        try:
            data, _headers, _cd = await self._get(
                market_type,
                path,
                params={"symbol": meta.symbol, "interval": interval, "limit": limit},
                estimated_weight=WEIGHT_KLINES,
            )
        except UpstreamError as exc:
            cooldown2 = await self.limiter.cooldown_until(rate_key)
            return [], {
                "fetched_at": int(time.time() * 1000),
                "is_stale": True,
                "cooldown_until": int(cooldown2 * 1000) if cooldown2 else None,
                "error": str(exc),
                "failed": True,
                "instrument_id": meta.instrument_id,
            }

        rows: list[list[Any]] = []
        if isinstance(data, list):
            for candle in data:
                if not isinstance(candle, (list, tuple)) or len(candle) < 6:
                    continue
                try:
                    open_time = int(candle[0])
                    o = float(candle[1])
                    h = float(candle[2])
                    lo = float(candle[3])
                    c = float(candle[4])
                    v = float(candle[5])
                except (TypeError, ValueError):
                    continue
                rows.append([open_time, o, h, lo, c, v])
        rows.sort(key=lambda x: x[0])
        data_ts = rows[-1][0] if rows else None
        is_last_closed = False
        if rows and timeframe in TIMEFRAME_TO_INTERVAL:
            # Heuristic: if close time of last candle is in the past relative to now for full bar.
            last_open = rows[-1][0]
            # Binance kline open_time; partial candle is still last row.
            # Mark closed when next expected open is already past.
            tf_ms = {
                "1m": 60_000,
                "5m": 300_000,
                "15m": 900_000,
                "30m": 1_800_000,
                "1h": 3_600_000,
                "2h": 7_200_000,
                "4h": 14_400_000,
                "6h": 21_600_000,
                "12h": 43_200_000,
                "1d": 86_400_000,
                "1w": 604_800_000,
            }.get(timeframe, 60_000)
            is_last_closed = (last_open + tf_ms) <= _ms_now()

        return rows, {
            "fetched_at": _ms_now(),
            "is_stale": False,
            "cooldown_until": None,
            "error": None,
            "data_ts": data_ts,
            "is_last_closed": is_last_closed,
            "instrument_id": meta.instrument_id,
        }


def ticker_ttl(market_type: str, ttl_multiplier: float = 1.0) -> float:
    base = TICKER_TTL_SPOT if market_type == "spot" else TICKER_TTL_USDM
    return base * max(1.0, ttl_multiplier)

"""Pydantic schemas for the market browser API."""

from __future__ import annotations

from enum import StrEnum
from typing import Any, Literal

from pydantic import BaseModel, Field


class MarketSource(StrEnum):
    binance = "binance"


class MarketType(StrEnum):
    spot = "spot"
    usdm = "usdm"


class QuoteFilter(StrEnum):
    USDT = "USDT"
    USDC = "USDC"
    BTC = "BTC"
    ALL = "ALL"


ALLOWED_TIMEFRAMES = (
    "1m",
    "5m",
    "15m",
    "30m",
    "1h",
    "2h",
    "4h",
    "6h",
    "12h",
    "1d",
    "1w",
)


class BotContext(BaseModel):
    bot_name: str
    exchange: str
    trading_mode: str
    margin_mode: str | None = None
    stake_currency: str
    strategy: str | None = None
    strategy_timeframe: str | None = None
    dry_run: bool = True


class MarketCapability(BaseModel):
    asset_class: str
    market_type: str
    enabled: bool
    candles: bool
    quotes: list[str]
    timeframes: list[str]


class SourceCapability(BaseModel):
    source: str
    markets: list[MarketCapability]


class MarketCapabilitiesResponse(BaseModel):
    bot_context: BotContext
    conversion_currency: str = "USDT"
    sources: list[SourceCapability]


class MarketTickerItem(BaseModel):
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
    settle: str | None = None
    expiry: int | None = None
    contract_size: float | None = None
    strike: float | None = None
    option_type: str | None = None
    last: float | None = None
    last_converted: float | None = None
    quote_volume_24h: float | None = None
    quote_volume_24h_converted: float | None = None
    change_24h_pct: float | None = None
    change_basis: str = "rolling_24h"
    market_status: str = "open"
    data_ts: int | None = None
    in_active_whitelist: bool = False
    in_pairlist_pool: bool | None = None
    has_open_trade: bool = False
    open_trade_side: Literal["long", "short"] | None = None
    open_trade_profit_pct: float | None = None
    position_updated_at: int | None = None
    has_strategy_data: bool = False
    strategy_timeframe: str | None = None


class MarketTickersResponse(BaseModel):
    source: str
    market_type: str
    quote: str
    conversion_currency: str = "USDT"
    conversion_rate_source: str = "binance:spot"
    conversion_rate_ts: int | None = None
    fetched_at: int
    last_success_at: int | None = None
    is_stale: bool = False
    cooldown_until: int | None = None
    error: str | None = None
    items: list[MarketTickerItem] = Field(default_factory=list)


class MarketCandlesResponse(BaseModel):
    instrument_id: str
    timeframe: str
    limit: int
    is_readonly: bool = True
    data_ts: int | None = None
    fetched_at: int
    last_success_at: int | None = None
    is_stale: bool = False
    cooldown_until: int | None = None
    is_last_closed: bool = False
    columns: list[str] = Field(
        default_factory=lambda: ["open_time", "open", "high", "low", "close", "volume"]
    )
    data: list[list[Any]] = Field(default_factory=list)
    error: str | None = None

"""FastAPI routes for the market browser (trading mode only)."""

from __future__ import annotations

from collections.abc import AsyncIterator

from fastapi import APIRouter, Depends, HTTPException, Query

from freqtrade.rpc.api_server.deps import get_rpc_optional
from freqtrade.rpc.api_server.market_browser.proxy import ProxyConfigError, UpstreamError
from freqtrade.rpc.api_server.market_browser.schemas import (
    ALLOWED_TIMEFRAMES,
    MarketCandlesResponse,
    MarketCapabilitiesResponse,
    MarketSource,
    MarketTickersResponse,
    MarketType,
    QuoteFilter,
)
from freqtrade.rpc.api_server.market_browser.service import get_service
from freqtrade.rpc.rpc import RPC, RPCException


router = APIRouter()


def _proxy_http_detail(exc: ProxyConfigError) -> str:
    # Return static code only — keep redacted host/port in server logs.
    return "proxy_config_error"


def _upstream_http_detail(exc: UpstreamError) -> str:
    # Stable codes only — never raw httpx / proxy text.
    msg = str(exc) or "upstream_error"
    if len(msg) > 120:
        msg = msg[:120]
    return msg


async def get_rpc_light() -> AsyncIterator[RPC]:
    """RPC without holding a DB session across upstream network I/O."""
    rpc = get_rpc_optional()
    if not rpc:
        raise RPCException("Bot is not in the correct state")
    yield rpc


@router.get("/market_capabilities", response_model=MarketCapabilitiesResponse)
async def market_capabilities(rpc: RPC = Depends(get_rpc_light)) -> MarketCapabilitiesResponse:
    return get_service(rpc).capabilities()


@router.get("/market_tickers", response_model=MarketTickersResponse)
async def market_tickers(
    source: MarketSource = Query(MarketSource.binance),
    market_type: MarketType = Query(...),
    quote: QuoteFilter = Query(QuoteFilter.USDT),
    include_bot_state: bool = Query(True),
    rpc: RPC = Depends(get_rpc_light),
) -> MarketTickersResponse:
    service = get_service(rpc)
    try:
        return await service.get_tickers(
            source=source.value,
            market_type=market_type.value,
            quote=quote.value,
            include_bot_state=include_bot_state,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ProxyConfigError as exc:
        raise HTTPException(status_code=503, detail=_proxy_http_detail(exc)) from exc
    except UpstreamError as exc:
        raise HTTPException(status_code=503, detail=_upstream_http_detail(exc)) from exc


@router.get("/market_candles", response_model=MarketCandlesResponse)
async def market_candles(
    instrument_id: str = Query(..., min_length=3),
    timeframe: str = Query(...),
    limit: int = Query(300, ge=1, le=1000),
    rpc: RPC = Depends(get_rpc_light),
) -> MarketCandlesResponse:
    if timeframe not in ALLOWED_TIMEFRAMES:
        raise HTTPException(status_code=422, detail="invalid timeframe")
    service = get_service(rpc)
    try:
        return await service.get_candles(
            instrument_id=instrument_id,
            timeframe=timeframe,
            limit=limit,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ProxyConfigError as exc:
        raise HTTPException(status_code=503, detail=_proxy_http_detail(exc)) from exc
    except UpstreamError as exc:
        raise HTTPException(status_code=503, detail=_upstream_http_detail(exc)) from exc

"""FastAPI routes for the market browser (trading mode only)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query

from freqtrade.rpc.api_server.deps import get_rpc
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
from freqtrade.rpc.rpc import RPC


router = APIRouter()


def _proxy_http_detail(exc: ProxyConfigError) -> str:
    # Never leak credentials — only redacted scheme/host/port.
    return f"proxy_config_error:{exc.redacted}"


@router.get("/market_capabilities", response_model=MarketCapabilitiesResponse)
async def market_capabilities(rpc: RPC = Depends(get_rpc)) -> MarketCapabilitiesResponse:
    return get_service(rpc).capabilities()


@router.get("/market_tickers", response_model=MarketTickersResponse)
async def market_tickers(
    source: MarketSource = Query(MarketSource.binance),
    market_type: MarketType = Query(...),
    quote: QuoteFilter = Query(QuoteFilter.USDT),
    include_bot_state: bool = Query(True),
    rpc: RPC = Depends(get_rpc),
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
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.get("/market_candles", response_model=MarketCandlesResponse)
async def market_candles(
    instrument_id: str = Query(..., min_length=3),
    timeframe: str = Query(...),
    limit: int = Query(300, ge=1, le=1000),
    rpc: RPC = Depends(get_rpc),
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

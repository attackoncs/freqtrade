"""Tests for market browser API (Phase 1)."""

from __future__ import annotations

import asyncio
import time
from datetime import UTC, datetime
from unittest.mock import MagicMock

import pandas as pd
import pytest
from fastapi.testclient import TestClient
from requests.auth import _basic_auth_str

from freqtrade.enums import RunMode, TradingMode
from freqtrade.loggers import setup_logging, setup_logging_pre
from freqtrade.persistence import Trade
from freqtrade.rpc import RPC
from freqtrade.rpc.api_server import ApiServer
from freqtrade.rpc.api_server.api_auth import create_token
from freqtrade.rpc.api_server.market_browser.cache import (
    TtlCache,
    candle_cache,
    exchange_info_cache,
    ticker_cache,
)
from freqtrade.rpc.api_server.market_browser.providers.binance import BinanceMarketProvider
from freqtrade.rpc.api_server.market_browser.proxy import (
    MarketHttpProxy,
    ProxyConfigError,
    redact_proxy_url,
    resolve_proxy_url,
    sanitize_proxy_url,
)
from freqtrade.rpc.api_server.market_browser.rate_limit import (
    WeightBudgetRateLimiter,
    binance_limiter,
)
from freqtrade.rpc.api_server.market_browser.service import (
    FX_MAX_AGE_SEC,
    MarketBrowserService,
    clear_service_cache,
)
from tests.conftest import get_patched_freqtradebot


BASE_URI = "/api/v1"
_TEST_USER = "FreqTrader"
_TEST_PASS = "SuperSecurePassword1!"
_JWT_SECRET_KEY = "99980ff8fcf77f21ef610adb46b788c505b8483897bc26203b5591eefe0d15"


def _auth_headers(basic: bool = True, token: str | None = None):
    if token:
        return {
            "Authorization": f"Bearer {token}",
            "Origin": "http://example.com",
        }
    return {
        "Authorization": _basic_auth_str(_TEST_USER, _TEST_PASS),
        "Origin": "http://example.com",
    }


@pytest.fixture
def mb_client(default_conf, mocker):
    setup_logging_pre()
    setup_logging(default_conf)
    default_conf["runmode"] = RunMode.DRY_RUN
    default_conf["trading_mode"] = TradingMode.FUTURES
    default_conf["margin_mode"] = "isolated"
    default_conf["exchange"]["name"] = "binance"
    default_conf["stake_currency"] = "USDT"
    default_conf.update(
        {
            "api_server": {
                "enabled": True,
                "listen_ip_address": "127.0.0.1",
                "listen_port": 8080,
                "CORS_origins": ["http://example.com"],
                "jwt_secret_key": _JWT_SECRET_KEY,
                "username": _TEST_USER,
                "password": _TEST_PASS,
                "ws_token": "secret",
            }
        }
    )
    ftbot = get_patched_freqtradebot(mocker, default_conf)
    ftbot.active_pair_whitelist = ["BTC/USDT:USDT", "ETH/USDT:USDT"]
    ftbot._pairlist_pool_snapshot = ("BTC/USDT:USDT",)
    rpc = RPC(ftbot)
    mocker.patch("freqtrade.rpc.api_server.ApiServer.start_api", MagicMock())
    apiserver = None
    try:
        apiserver = ApiServer(default_conf)
        apiserver.add_rpc_handler(rpc)
        with TestClient(apiserver.app) as client:
            yield ftbot, client, rpc
    finally:
        if apiserver:
            apiserver.cleanup()
        ApiServer.shutdown()
        clear_service_cache()

        # Reset shared caches / limiter between tests.
        async def _reset() -> None:
            await ticker_cache.clear()
            await candle_cache.clear()
            await exchange_info_cache.clear()
            await binance_limiter.reset_all()

        asyncio.run(_reset())


def _sample_catalog_spot():
    return {
        "BTCUSDT": _meta("spot", "BTCUSDT", "BTC", "USDT", "BTC/USDT"),
        "ETHUSDT": _meta("spot", "ETHUSDT", "ETH", "USDT", "ETH/USDT"),
        "BNBUSDT": _meta("spot", "BNBUSDT", "BNB", "USDT", "BNB/USDT"),
        "USDCUSDT": _meta("spot", "USDCUSDT", "USDC", "USDT", "USDC/USDT"),
        "ETHBTC": _meta("spot", "ETHBTC", "ETH", "BTC", "ETH/BTC"),
    }


def _meta(market_type, symbol, base, quote, pair, contract_type=None, settle=None):
    from freqtrade.rpc.api_server.market_browser.providers.binance import InstrumentMeta

    if market_type == "spot":
        ct = "spot"
    else:
        ct = contract_type or "perpetual"
    return InstrumentMeta(
        instrument_id=f"binance:{market_type}:{symbol}",
        source="binance",
        exchange="binance",
        asset_class="crypto",
        market_type=market_type,
        contract_type=ct,
        symbol=symbol,
        pair=pair,
        base=base,
        quote=quote,
        settle=settle,
        expiry=None,
        contract_size=None,
        status="open",
    )


def _sample_catalog_usdm():
    return {
        "BTCUSDT": _meta("usdm", "BTCUSDT", "BTC", "USDT", "BTC/USDT:USDT", "perpetual", "USDT"),
        "ETHUSDT": _meta("usdm", "ETHUSDT", "ETH", "USDT", "ETH/USDT:USDT", "perpetual", "USDT"),
    }


def _now_ms() -> int:
    return int(time.time() * 1000)


def _ticker_rows_spot():
    # closeTime must be relative to now so FX TTL (B5) does not wipe fresh fixtures.
    ct = _now_ms()
    return [
        {
            "symbol": "BTCUSDT",
            "lastPrice": "50000",
            "quoteVolume": "1000",
            "priceChangePercent": "1.5",
            "closeTime": ct,
        },
        {
            "symbol": "ETHUSDT",
            "lastPrice": "3000",
            "quoteVolume": "2000",
            "priceChangePercent": "-2.0",
            "closeTime": ct,
        },
        {
            "symbol": "BNBUSDT",
            "lastPrice": "400",
            "quoteVolume": "500",
            "priceChangePercent": "0.0",
            "closeTime": ct,
        },
        {
            "symbol": "USDCUSDT",
            "lastPrice": "1.0",
            "quoteVolume": "10",
            "priceChangePercent": "0.0",
            "closeTime": ct,
        },
        {
            "symbol": "ETHBTC",
            "lastPrice": "0.06",
            "quoteVolume": "0",
            "priceChangePercent": "0.5",
            "closeTime": ct,
        },
    ]


def _ticker_rows_usdm():
    ct = _now_ms()
    return [
        {
            "symbol": "BTCUSDT",
            "lastPrice": "50100",
            "quoteVolume": "9000",
            "priceChangePercent": "2.0",
            "closeTime": ct,
        },
        {
            "symbol": "ETHUSDT",
            "lastPrice": "3100",
            "quoteVolume": "8000",
            "priceChangePercent": "-1.0",
            "closeTime": ct,
        },
    ]


@pytest.fixture
def mock_binance(mocker):
    async def get_catalog(market_type):
        return _sample_catalog_spot() if market_type == "spot" else _sample_catalog_usdm()

    async def fetch_tickers_raw(market_type):
        rows = _ticker_rows_spot() if market_type == "spot" else _ticker_rows_usdm()
        return rows, {
            "fetched_at": int(time.time() * 1000),
            "is_stale": False,
            "cooldown_until": None,
            "error": None,
            "blocked": False,
        }

    async def fetch_klines(instrument_id, timeframe, limit):
        base = 1700000000000
        rows = [[base + i * 60_000, 1.0, 2.0, 0.5, 1.5, float(i)] for i in range(limit)]
        return rows, {
            "fetched_at": int(time.time() * 1000),
            "is_stale": False,
            "cooldown_until": None,
            "error": None,
            "data_ts": rows[-1][0],
            "is_last_closed": False,
            "instrument_id": instrument_id,
        }

    async def resolve_instrument(instrument_id):
        parts = instrument_id.split(":")
        mt = parts[1]
        catalog = await get_catalog(mt)
        meta = catalog.get(parts[2])
        if meta is None:
            raise ValueError("unknown instrument_id")
        return meta

    from freqtrade.rpc.api_server.market_browser.providers.binance import (
        BinanceMarketProvider,
    )
    from freqtrade.rpc.api_server.market_browser.rate_limit import binance_limiter

    provider = MagicMock()
    provider.get_catalog = get_catalog
    provider.fetch_tickers_raw = fetch_tickers_raw
    provider.fetch_klines = fetch_klines
    provider.resolve_instrument = resolve_instrument
    provider.map_ticker_row = lambda meta, row: BinanceMarketProvider.map_ticker_row(
        provider, meta, row
    )
    provider.limiter = binance_limiter
    return provider


def test_market_capabilities_auth_and_mode(mb_client, mock_binance, mocker):
    _ftbot, client, _rpc = mb_client
    mocker.patch(
        "freqtrade.rpc.api_server.market_browser.service.BinanceMarketProvider",
        return_value=mock_binance,
    )
    # Anonymous
    rc = client.get(f"{BASE_URI}/market_capabilities", headers={"Origin": "http://example.com"})
    assert rc.status_code == 401
    # Invalid basic
    rc = client.get(
        f"{BASE_URI}/market_capabilities",
        headers={
            "Authorization": _basic_auth_str("bad", "bad"),
            "Origin": "http://example.com",
        },
    )
    assert rc.status_code == 401
    # Valid basic
    rc = client.get(f"{BASE_URI}/market_capabilities", headers=_auth_headers())
    assert rc.status_code == 200
    body = rc.json()
    assert body["bot_context"]["exchange"] == "binance"
    assert body["sources"][0]["source"] == "binance"
    markets = {m["market_type"]: m for m in body["sources"][0]["markets"]}
    assert markets["usdm"]["enabled"] is True
    assert markets["spot"]["enabled"] is True
    # Valid JWT
    token = create_token(
        {"identity": {"u": _TEST_USER}},
        _JWT_SECRET_KEY,
        token_type="access",
    )
    rc = client.get(f"{BASE_URI}/market_capabilities", headers=_auth_headers(token=token))
    assert rc.status_code == 200


def test_market_capabilities_webserver_503(default_conf, mocker):
    setup_logging_pre()
    default_conf["runmode"] = RunMode.WEBSERVER
    default_conf.update(
        {
            "api_server": {
                "enabled": True,
                "listen_ip_address": "127.0.0.1",
                "listen_port": 8080,
                "CORS_origins": ["http://example.com"],
                "jwt_secret_key": _JWT_SECRET_KEY,
                "username": _TEST_USER,
                "password": _TEST_PASS,
                "ws_token": "secret",
            }
        }
    )
    mocker.patch("freqtrade.rpc.api_server.ApiServer.start_api", MagicMock())
    apiserver = ApiServer(default_conf)
    try:
        with TestClient(apiserver.app) as client:
            rc = client.get(f"{BASE_URI}/market_capabilities", headers=_auth_headers())
            assert rc.status_code == 503
    finally:
        apiserver.cleanup()
        ApiServer.shutdown()


def test_pairlist_pool_overlay_and_zero_get_rate(mb_client, mock_binance, mocker):
    ftbot, client, _rpc = mb_client
    get_rate = mocker.patch.object(ftbot.exchange, "get_rate", autospec=True)
    get_tickers = mocker.patch.object(ftbot.exchange, "get_tickers", autospec=True)
    fetch_bids = mocker.patch.object(ftbot.exchange, "fetch_bids_asks", autospec=True)

    # Open trades: BTC + ETH
    t_btc = MagicMock()
    t_btc.pair = "BTC/USDT:USDT"
    t_btc.is_short = False
    t_btc.open_rate = 48000.0
    t_btc.leverage = 2.0
    t_btc.open_date_utc = datetime.now(UTC)
    t_eth = MagicMock()
    t_eth.pair = "ETH/USDT:USDT"
    t_eth.is_short = True
    t_eth.open_rate = 3200.0
    t_eth.leverage = 1.0
    t_eth.open_date_utc = datetime.now(UTC)
    mocker.patch.object(Trade, "get_open_trades", return_value=[t_btc, t_eth])

    def fake_get_service(rpc_obj):
        return MarketBrowserService(rpc_obj, provider=mock_binance)

    mocker.patch(
        "freqtrade.rpc.api_server.market_browser.router.get_service",
        side_effect=fake_get_service,
    )

    rc = client.get(
        f"{BASE_URI}/market_tickers?source=binance&market_type=usdm&quote=USDT&include_bot_state=true",
        headers=_auth_headers(),
    )
    assert rc.status_code == 200
    body = rc.json()
    by_pair = {i["pair"]: i for i in body["items"]}
    btc = by_pair["BTC/USDT:USDT"]
    eth = by_pair["ETH/USDT:USDT"]
    assert btc["in_active_whitelist"] is True
    assert eth["in_active_whitelist"] is True
    assert btc["has_open_trade"] is True
    assert eth["has_open_trade"] is True
    assert btc["in_pairlist_pool"] is True
    assert eth["in_pairlist_pool"] is False
    assert btc["open_trade_side"] == "long"
    assert eth["open_trade_side"] == "short"
    assert btc["open_trade_profit_pct"] is not None

    # Snapshot update
    ftbot._pairlist_pool_snapshot = ("ETH/USDT:USDT",)
    # Clear ticker cache so rebuild uses new overlay (overlay is applied after cache).
    rc = client.get(
        f"{BASE_URI}/market_tickers?source=binance&market_type=usdm&quote=USDT&include_bot_state=true",
        headers=_auth_headers(),
    )
    by_pair = {i["pair"]: i for i in rc.json()["items"]}
    assert by_pair["BTC/USDT:USDT"]["in_pairlist_pool"] is False
    assert by_pair["ETH/USDT:USDT"]["in_pairlist_pool"] is True

    assert get_rate.call_count == 0
    assert get_tickers.call_count == 0
    assert fetch_bids.call_count == 0


def test_candles_validation_and_singleflight(mb_client, mock_binance, mocker):
    _ftbot, client, rpc = mb_client
    calls = {"n": 0}

    async def fetch_klines(instrument_id, timeframe, limit):
        calls["n"] += 1
        await asyncio.sleep(0.05)
        base = 1700000000000
        rows = [[base + i * 60_000, 1.0, 2.0, 0.5, 1.5, float(i)] for i in range(limit)]
        return rows, {
            "fetched_at": int(time.time() * 1000),
            "is_stale": False,
            "cooldown_until": None,
            "error": None,
            "data_ts": rows[-1][0],
            "is_last_closed": True,
            "instrument_id": instrument_id,
        }

    mock_binance.fetch_klines = fetch_klines

    def fake_get_service(rpc_obj):
        return MarketBrowserService(rpc_obj, provider=mock_binance)

    mocker.patch(
        "freqtrade.rpc.api_server.market_browser.router.get_service",
        side_effect=fake_get_service,
    )

    # Invalid params
    rc = client.get(
        f"{BASE_URI}/market_candles?instrument_id=binance:usdm:BTCUSDT&timeframe=3m&limit=10",
        headers=_auth_headers(),
    )
    assert rc.status_code == 422
    rc = client.get(
        f"{BASE_URI}/market_candles?instrument_id=binance:usdm:BTCUSDT&timeframe=1h&limit=0",
        headers=_auth_headers(),
    )
    assert rc.status_code == 422
    rc = client.get(
        f"{BASE_URI}/market_candles?instrument_id=binance:usdm:BTCUSDT&timeframe=1h&limit=1001",
        headers=_auth_headers(),
    )
    assert rc.status_code == 422
    rc = client.get(
        f"{BASE_URI}/market_candles?instrument_id=binance:usdm:UNKNOWN&timeframe=1h&limit=10",
        headers=_auth_headers(),
    )
    assert rc.status_code == 422

    # Concurrent different limits → one upstream fetch of 1000, sliced responses
    async def parallel():
        service = MarketBrowserService(rpc, provider=mock_binance)
        r100, r1000 = await asyncio.gather(
            service.get_candles(instrument_id="binance:usdm:BTCUSDT", timeframe="1h", limit=100),
            service.get_candles(instrument_id="binance:usdm:BTCUSDT", timeframe="1h", limit=1000),
        )
        return r100, r1000

    r100, r1000 = asyncio.run(parallel())
    assert calls["n"] == 1
    assert len(r100.data) == 100
    assert len(r1000.data) == 1000
    times = [row[0] for row in r1000.data]
    assert times == sorted(times)


def test_cooldown_returns_stale_without_upstream(mb_client, mock_binance, mocker):
    _ftbot, client, _rpc = mb_client
    calls = {"n": 0}

    async def fetch_tickers_raw(market_type):
        calls["n"] += 1
        rows = _ticker_rows_usdm()
        return rows, {
            "fetched_at": int(time.time() * 1000),
            "is_stale": False,
            "cooldown_until": None,
            "error": None,
            "blocked": False,
        }

    mock_binance.fetch_tickers_raw = fetch_tickers_raw

    def fake_get_service(rpc_obj):
        return MarketBrowserService(rpc_obj, provider=mock_binance)

    mocker.patch(
        "freqtrade.rpc.api_server.market_browser.router.get_service",
        side_effect=fake_get_service,
    )

    rc = client.get(
        f"{BASE_URI}/market_tickers?source=binance&market_type=usdm&quote=USDT",
        headers=_auth_headers(),
    )
    assert rc.status_code == 200
    assert rc.json()["last_success_at"] is not None
    # USDM fetch may also warm spot FX (extra fetch_tickers_raw) when spot cache is cold.
    assert calls["n"] >= 1
    calls_after_warm = calls["n"]

    # Trip cooldown on provider limiter (service uses self.provider.limiter).
    limiter = WeightBudgetRateLimiter()
    mock_binance.limiter = limiter
    asyncio.run(limiter.trip_cooldown("binance:usdm", retry_after=60))

    # Need to clear nothing — cooldown path should skip fetch
    def fake_get_service2(rpc_obj):
        return MarketBrowserService(rpc_obj, provider=mock_binance)

    mocker.patch(
        "freqtrade.rpc.api_server.market_browser.router.get_service",
        side_effect=fake_get_service2,
    )
    # Seed cache with previous success under service cache key
    from freqtrade.rpc.api_server.market_browser import cache as cache_mod

    async def seed():
        await cache_mod.ticker_cache.set_success(
            "binance:tickers:usdm",
            {
                "items_by_symbol": {
                    "BTCUSDT": mock_binance.map_ticker_row(
                        (await mock_binance.get_catalog("usdm"))["BTCUSDT"],
                        _ticker_rows_usdm()[0],
                    )
                },
                "conversion_rates": {"USDT": 1.0},
                "conversion_rates_ts": {"USDT": None},
                "fx_expires_by_quote": {},
                "meta": {},
            },
            now=time.time() - 1,
        )

    asyncio.run(seed())
    # Preserve last_success_at from seed
    entry = asyncio.run(cache_mod.ticker_cache.get("binance:tickers:usdm"))
    preserved = entry.last_success_at

    rc = client.get(
        f"{BASE_URI}/market_tickers?source=binance&market_type=usdm&quote=USDT",
        headers=_auth_headers(),
    )
    assert rc.status_code == 200
    body = rc.json()
    assert body["is_stale"] is True
    assert body["cooldown_until"] is not None
    assert body["error"] == "cooldown"
    # Upstream not called again while cooling down.
    assert calls["n"] == calls_after_warm
    assert abs(body["last_success_at"] / 1000 - preserved) < 0.01


def test_conversion_quote_all_and_proxy_priority(mb_client, mock_binance, mocker):
    _ftbot, client, _rpc = mb_client

    def fake_get_service(rpc_obj):
        return MarketBrowserService(rpc_obj, provider=mock_binance)

    mocker.patch(
        "freqtrade.rpc.api_server.market_browser.router.get_service",
        side_effect=fake_get_service,
    )
    rc = client.get(
        f"{BASE_URI}/market_tickers?source=binance&market_type=spot&quote=ALL",
        headers=_auth_headers(),
    )
    assert rc.status_code == 200
    body = rc.json()
    by_symbol = {i["symbol"]: i for i in body["items"]}
    assert by_symbol["BTCUSDT"]["last_converted"] == 50000.0
    # ETHBTC quote=BTC → converted via BTCUSDT rate 50000 * 0.06
    assert by_symbol["ETHBTC"]["last_converted"] == pytest.approx(0.06 * 50000)
    # Real zero volume preserved
    assert by_symbol["ETHBTC"]["quote_volume_24h"] == 0.0
    assert by_symbol["ETHBTC"]["quote_volume_24h_converted"] == 0.0

    # Proxy priority
    assert (
        resolve_proxy_url(
            {
                "ccxt_async_config": {"aiohttp_proxy": "http://async-proxy:1"},
                "ccxt_config": {"proxies": {"https": "http://sync-proxy:1"}},
            }
        )
        == "http://async-proxy:1"
    )
    assert (
        resolve_proxy_url({"ccxt_config": {"proxies": {"https": "http://sync-proxy:2"}}})
        == "http://sync-proxy:2"
    )
    # ccxt-style httpsProxy (used by this project's config.json)
    assert (
        resolve_proxy_url({"ccxt_async_config": {"httpsProxy": "http://127.0.0.1:7890"}})
        == "http://127.0.0.1:7890"
    )


def test_has_strategy_data_overlay(mb_client, mock_binance, mocker):
    ftbot, client, _rpc = mb_client
    df = pd.DataFrame({"close": [1, 2, 3]})
    mocker.patch.object(
        ftbot.dataprovider,
        "get_analyzed_dataframe",
        return_value=(df, datetime.now(UTC)),
    )
    ftbot.strategy.timeframe = "1h"

    def fake_get_service(rpc_obj):
        return MarketBrowserService(rpc_obj, provider=mock_binance)

    mocker.patch(
        "freqtrade.rpc.api_server.market_browser.router.get_service",
        side_effect=fake_get_service,
    )
    rc = client.get(
        f"{BASE_URI}/market_tickers?source=binance&market_type=usdm&quote=USDT",
        headers=_auth_headers(),
    )
    by_pair = {i["pair"]: i for i in rc.json()["items"]}
    assert by_pair["BTC/USDT:USDT"]["has_strategy_data"] is True


def test_ui_market_script_cache_header():
    from pathlib import Path

    src = Path(__file__).resolve().parents[2] / "freqtrade/rpc/api_server/web_ui.py"
    text = src.read_text(encoding="utf-8")
    assert "ft-market-selector.js" in text


def test_ttl_cache_singleflight_cancel_waiter():
    cache = TtlCache()
    started = asyncio.Event()
    release = asyncio.Event()
    calls = {"n": 0}

    async def fetcher():
        calls["n"] += 1
        started.set()
        await release.wait()
        return {"ok": True}

    async def run():
        t1 = asyncio.create_task(cache.get_or_fetch("k", 30, fetcher))
        await started.wait()
        t2 = asyncio.create_task(cache.get_or_fetch("k", 30, fetcher))
        t2.cancel()
        with pytest.raises(asyncio.CancelledError):
            await t2
        release.set()
        entry = await t1
        assert entry.value == {"ok": True}
        assert calls["n"] == 1

    asyncio.run(run())


def test_ttl_cache_owner_cancel_does_not_deadlock():
    cache = TtlCache()
    started = asyncio.Event()
    release = asyncio.Event()
    calls = {"n": 0}

    async def fetcher():
        calls["n"] += 1
        started.set()
        await release.wait()
        return {"ok": True}

    async def run():
        t1 = asyncio.create_task(cache.get_or_fetch("k2", 30, fetcher))
        await started.wait()
        t1.cancel()
        with pytest.raises(asyncio.CancelledError):
            await t1
        release.set()
        # Shared background fetch must still complete for later waiters.
        entry = await cache.get_or_fetch("k2", 30, fetcher)
        assert entry.value == {"ok": True}
        assert calls["n"] == 1

    asyncio.run(run())


def test_ttl_cache_first_error_last_success_none():
    cache = TtlCache()

    async def run():
        entry = await cache.set_error("e1", "boom", keep_value=False)
        assert entry.last_success_at is None
        assert entry.error == "boom"

    asyncio.run(run())


def test_delivery_pair_not_colliding_with_perpetual():
    provider = BinanceMarketProvider(proxy=MarketHttpProxy(proxy_url=None))
    perp = provider._build_usdm_meta(
        {
            "status": "TRADING",
            "symbol": "BTCUSDT",
            "baseAsset": "BTC",
            "quoteAsset": "USDT",
            "marginAsset": "USDT",
            "contractType": "PERPETUAL",
        }
    )
    delivery = provider._build_usdm_meta(
        {
            "status": "TRADING",
            "symbol": "BTCUSDT_260626",
            "baseAsset": "BTC",
            "quoteAsset": "USDT",
            "marginAsset": "USDT",
            "contractType": "CURRENT_QUARTER",
            "deliveryDate": 1782451200000,
        }
    )
    assert perp is not None and delivery is not None
    assert perp.pair == "BTC/USDT:USDT"
    assert delivery.pair == "BTC/USDT:USDT-260626"
    assert delivery.contract_type == "delivery"
    assert perp.pair != delivery.pair


def test_delivery_overlay_skipped(mb_client, mock_binance, mocker):
    ftbot, _client, rpc = mb_client
    ftbot.active_pair_whitelist = ["BTC/USDT:USDT"]
    ftbot._pairlist_pool_snapshot = ("BTC/USDT:USDT",)
    t_btc = MagicMock()
    t_btc.pair = "BTC/USDT:USDT"
    t_btc.is_short = False
    t_btc.open_rate = 48000.0
    t_btc.leverage = 1.0
    mocker.patch.object(Trade, "get_open_trades", return_value=[t_btc])

    delivery_item = {
        "instrument_id": "binance:usdm:BTCUSDT_260626",
        "source": "binance",
        "exchange": "binance",
        "asset_class": "crypto",
        "market_type": "usdm",
        "contract_type": "delivery",
        "symbol": "BTCUSDT_260626",
        "pair": "BTC/USDT:USDT-260626",
        "base": "BTC",
        "quote": "USDT",
        "settle": "USDT",
        "expiry": 1782451200000,
        "contract_size": None,
        "strike": None,
        "option_type": None,
        "last": 50000.0,
        "last_converted": 50000.0,
        "quote_volume_24h": 1.0,
        "quote_volume_24h_converted": 1.0,
        "change_24h_pct": 1.0,
        "change_basis": "rolling_24h",
        "market_status": "open",
        "data_ts": 1,
    }
    service = MarketBrowserService(rpc, provider=mock_binance)
    overlaid = service._overlay_bot_state(
        delivery_item,
        market_type="usdm",
        include_bot_state=True,
        open_trades={"BTC/USDT:USDT": t_btc},
        strategy_tf="1h",
        snapshot_ts_ms=1,
    )
    assert overlaid["in_active_whitelist"] is False
    assert overlaid["has_open_trade"] is False
    assert overlaid["has_strategy_data"] is False


def test_market_tickers_candles_auth_modes(mb_client, mock_binance, mocker):
    _ftbot, client, _rpc = mb_client

    def fake_get_service(rpc_obj):
        return MarketBrowserService(rpc_obj, provider=mock_binance)

    mocker.patch(
        "freqtrade.rpc.api_server.market_browser.router.get_service",
        side_effect=fake_get_service,
    )
    for path in (
        f"{BASE_URI}/market_tickers?source=binance&market_type=usdm&quote=USDT",
        f"{BASE_URI}/market_candles?instrument_id=binance:usdm:BTCUSDT&timeframe=1h&limit=10",
    ):
        assert client.get(path, headers={"Origin": "http://example.com"}).status_code == 401
        assert (
            client.get(
                path,
                headers={
                    "Authorization": _basic_auth_str("bad", "bad"),
                    "Origin": "http://example.com",
                },
            ).status_code
            == 401
        )
        assert client.get(path, headers=_auth_headers()).status_code == 200


def test_market_tickers_webserver_503(default_conf, mocker):
    setup_logging_pre()
    default_conf["runmode"] = RunMode.WEBSERVER
    default_conf.update(
        {
            "api_server": {
                "enabled": True,
                "listen_ip_address": "127.0.0.1",
                "listen_port": 8080,
                "CORS_origins": ["http://example.com"],
                "jwt_secret_key": _JWT_SECRET_KEY,
                "username": _TEST_USER,
                "password": _TEST_PASS,
                "ws_token": "secret",
            }
        }
    )
    mocker.patch("freqtrade.rpc.api_server.ApiServer.start_api", MagicMock())
    apiserver = ApiServer(default_conf)
    try:
        with TestClient(apiserver.app) as client:
            rc = client.get(
                f"{BASE_URI}/market_tickers?source=binance&market_type=usdm&quote=USDT",
                headers=_auth_headers(),
            )
            assert rc.status_code == 503
            rc2 = client.get(
                f"{BASE_URI}/market_candles?instrument_id=binance:usdm:BTCUSDT"
                f"&timeframe=1h&limit=10",
                headers=_auth_headers(),
            )
            assert rc2.status_code == 503
    finally:
        apiserver.cleanup()
        ApiServer.shutdown()
        clear_service_cache()


def test_proxy_trust_env_false_and_socks_fail_closed(monkeypatch):
    # Isolate from host HTTP(S)_PROXY so ALL_PROXY is the only candidate.
    for key in (
        "HTTPS_PROXY",
        "HTTP_PROXY",
        "https_proxy",
        "http_proxy",
        "ALL_PROXY",
        "all_proxy",
    ):
        monkeypatch.delenv(key, raising=False)

    # No proxy configured → direct client with trust_env=False, no redirects.
    assert resolve_proxy_url(None) is None
    direct = MarketHttpProxy(proxy_url=None)
    assert direct._client is not None
    assert direct._client._trust_env is False
    assert direct._client.follow_redirects is False

    # HTTP proxy still works.
    http_url = "http://127.0.0.1:7890"
    assert sanitize_proxy_url(http_url) == http_url

    # Unsupported schemes fail closed (no httpx ValueError leak).
    with pytest.raises(ProxyConfigError):
        sanitize_proxy_url("socks4://127.0.0.1:1080")
    with pytest.raises(ProxyConfigError):
        sanitize_proxy_url("127.0.0.1:7890")

    # Credentials must never appear in redacted form.
    secret = "socks5h://user:s3cret@127.0.0.1:7890"
    redacted = redact_proxy_url(secret)
    assert "s3cret" not in redacted
    assert "user" not in redacted
    assert "127.0.0.1" in redacted

    monkeypatch.setenv("ALL_PROXY", secret)
    try:
        import socksio  # noqa: F401

        socks_ok = True
    except ImportError:
        socks_ok = False

    if not socks_ok:
        # Fail-closed: do not silently fall back to direct HTTP.
        with pytest.raises(ProxyConfigError) as ei:
            resolve_proxy_url(None)
        assert "s3cret" not in str(ei.value)
        assert "s3cret" not in ei.value.redacted
        with pytest.raises(ProxyConfigError):
            sanitize_proxy_url(secret)
    else:
        resolved = resolve_proxy_url(None)
        assert resolved == secret
        proxy = MarketHttpProxy(proxy_url=resolved)
        assert proxy._client._trust_env is False
        assert proxy._client.follow_redirects is False


def test_rate_limit_hard_before_soft():
    async def run():
        limiter = WeightBudgetRateLimiter(default_weight_limit=100, safety_ratio=0.70)
        await limiter.observe_headers("binance:usdm", used_weight=95, weight_limit=100)
        # Remaining 5 < estimated 40 → hard reject (not soft allow).
        snap = await limiter.check("binance:usdm", estimated_weight=40)
        assert snap.allowed is False
        assert snap.reason == "weight_exhausted"

    asyncio.run(run())


def test_rate_limit_window_roll_and_upstream_priority():
    """R03: local weight exhaustion recovers on window roll; upstream cooldown wins."""

    class Clock:
        def __init__(self) -> None:
            self.t = 1_000_000.0

        def __call__(self) -> float:
            return self.t

        def advance(self, sec: float) -> None:
            self.t += sec

    async def run():
        clock = Clock()
        limiter = WeightBudgetRateLimiter(
            default_weight_limit=6000,
            safety_ratio=0.70,
            window_sec=60.0,
            time_fn=clock,
        )
        await limiter.observe_headers("binance:usdm", used_weight=5999, weight_limit=6000)
        snap = await limiter.check("binance:usdm", estimated_weight=80)
        assert snap.allowed is False
        assert snap.reason == "weight_exhausted"

        clock.advance(65.0)
        snap2 = await limiter.check("binance:usdm", estimated_weight=80)
        assert snap2.allowed is True
        assert snap2.reserved == 80
        await limiter.release_reservation("binance:usdm", snap2.reserved)

        # Upstream 429 cooldown survives window rolls.
        await limiter.observe_headers("binance:usdm", used_weight=0, weight_limit=6000)
        until = await limiter.trip_cooldown("binance:usdm", retry_after=120.0, status_code=429)
        clock.advance(65.0)
        snap3 = await limiter.check("binance:usdm", estimated_weight=1)
        assert snap3.allowed is False
        assert snap3.reason == "cooldown"
        assert snap3.cooldown_until == until

        clock.advance(60.0)
        snap4 = await limiter.check("binance:usdm", estimated_weight=1)
        assert snap4.allowed is True

        # Concurrent reserve must not oversubscribe (hard_budget_ratio=0.75 → cap 4500).
        await limiter.observe_headers(
            "binance:usdm", used_weight=4450, weight_limit=6000, reserved=0
        )
        # Clear residual reserved from previous check.
        state_key = "binance:usdm"
        a = await limiter.check(state_key, estimated_weight=40)
        b = await limiter.check(state_key, estimated_weight=40)
        allowed = sum(1 for s in (a, b) if s.allowed)
        assert allowed == 1
        if a.allowed:
            await limiter.release_reservation(state_key, a.reserved)
        if b.allowed:
            await limiter.release_reservation(state_key, b.reserved)

        # peek must not reserve.
        peek = await limiter.peek(state_key, estimated_weight=40)
        assert peek.allowed is True
        assert peek.reserved == 0

    asyncio.run(run())


def test_fx_rates_expire_for_futures_conversion(mb_client, mock_binance):
    """B5/R07: per-quote FX expiry inherited; stale closeTime drops non-USDT rates."""
    _ftbot, _client, rpc = mb_client
    service = MarketBrowserService(rpc, provider=mock_binance)

    async def run():
        await ticker_cache.clear()
        old = time.time() - FX_MAX_AGE_SEC - 10
        await ticker_cache.set_success(
            "binance:tickers:spot",
            {
                "items_by_symbol": {},
                "conversion_rates": {"USDT": 1.0, "USDC": 0.99, "BTC": 50000.0},
                "conversion_rates_ts": {
                    "USDT": None,
                    "USDC": int(old * 1000),
                    "BTC": int(old * 1000),
                },
                "fx_expires_by_quote": {
                    "USDC": old + FX_MAX_AGE_SEC,
                    "BTC": old + FX_MAX_AGE_SEC,
                },
                "meta": {},
            },
            now=old,
        )
        rates, rates_ts, exp = await service._spot_fx_rates_if_fresh()
        assert rates == {"USDT": 1.0}
        assert rates_ts == {"USDT": None}
        assert exp == {}

        # Fresh spot FX is usable (per-quote).
        now = time.time()
        await ticker_cache.set_success(
            "binance:tickers:spot",
            {
                "items_by_symbol": {},
                "conversion_rates": {"USDT": 1.0, "USDC": 0.99},
                "conversion_rates_ts": {"USDT": None, "USDC": int(now * 1000)},
                "fx_expires_by_quote": {"USDC": now + FX_MAX_AGE_SEC},
                "meta": {},
            },
            now=now,
        )
        rates2, rates_ts2, exp2 = await service._spot_fx_rates_if_fresh()
        assert rates2.get("USDC") == 0.99
        assert rates_ts2.get("USDC") == int(now * 1000)
        assert exp2.get("USDC") == now + FX_MAX_AGE_SEC

        # B5: copying near-expiry FX must not reset the clock.
        almost_gone = time.time() - FX_MAX_AGE_SEC + 11
        exp_usdc = almost_gone + FX_MAX_AGE_SEC
        await ticker_cache.set_success(
            "binance:tickers:spot",
            {
                "items_by_symbol": {},
                "conversion_rates": {"USDT": 1.0, "USDC": 0.99},
                "conversion_rates_ts": {"USDT": None, "USDC": int(almost_gone * 1000)},
                "fx_expires_by_quote": {"USDC": exp_usdc},
                "meta": {},
            },
            now=almost_gone,
        )
        rates3, _ts3, exp3 = await service._spot_fx_rates_if_fresh()
        assert rates3.get("USDC") == 0.99
        assert exp3.get("USDC") == exp_usdc
        # After inherited expiry, filter drops USDC.
        filtered, _ = service._filter_rates_by_age(
            {"USDT": 1.0, "USDC": 0.99},
            fx_expires_by_quote={"USDC": exp_usdc},
            now_ms=int((exp_usdc + 1) * 1000),
        )
        assert filtered == {"USDT": 1.0}

        # Ancient closeTime must expire even if last_success is "now" (no bypass).
        ancient = int((time.time() - 86400) * 1000)
        exp_ancient = service._fx_expires_for_quote(
            last_success_at=time.time(),
            conversion_ts=ancient,
            now=time.time(),
        )
        assert exp_ancient < time.time()

        # USDT identity and true zero remain correct after apply.
        item = {
            "quote": "USDT",
            "last": 0.0,
            "quote_volume_24h": 0.0,
        }
        converted = service._apply_conversion(item, {"USDT": 1.0})
        assert converted["last_converted"] == 0.0
        assert converted["quote_volume_24h_converted"] == 0.0

        item_usdc = {"quote": "USDC", "last": 10.0, "quote_volume_24h": 5.0}
        missing = service._apply_conversion(item_usdc, {"USDT": 1.0})
        assert missing["last_converted"] is None
        assert missing["quote_volume_24h_converted"] is None
        assert missing["last"] == 10.0

    asyncio.run(run())


def test_candle_cache_capacity_and_stale_eviction():
    """R11: candle cache is capacity-bounded; inflight keys are protected."""

    async def run():
        cache = TtlCache(max_entries=3, max_stale_sec=30.0)
        for i in range(5):
            await cache.set_success(f"c{i}", {"i": i})
        assert len(cache) <= 3
        # Most recently written keys remain.
        assert await cache.get("c4") is not None
        assert await cache.get("c3") is not None

        # Expired entries are dropped on access.
        old = time.time() - 100
        await cache.set_success("old", {"x": 1}, now=old)
        assert await cache.get("old") is None

        # Single-flight: waiter cancel does not cancel shared fetch.
        release = asyncio.Event()
        calls = {"n": 0}

        async def slow():
            calls["n"] += 1
            await release.wait()
            return {"ok": True}

        t1 = asyncio.create_task(cache.get_or_fetch("shared", 30, slow))
        await asyncio.sleep(0.01)
        t2 = asyncio.create_task(cache.get_or_fetch("shared", 30, slow))
        t1.cancel()
        with pytest.raises(asyncio.CancelledError):
            await t1
        release.set()
        entry = await t2
        assert entry.value == {"ok": True}
        assert calls["n"] == 1

        await cache.clear()
        assert len(cache) == 0

    asyncio.run(run())


def test_has_strategy_data_badge_semantics(mb_client, mocker):
    """R12: has_strategy_data means analyzed dataframe present (not buy/sell signals)."""
    ftbot, _client, rpc = mb_client
    ftbot.active_pair_whitelist = ["BTC/USDT:USDT"]
    df = pd.DataFrame({"close": [1.0, 2.0], "enter_long": [0, 0], "exit_long": [0, 0]})
    dp = MagicMock()
    dp.get_analyzed_dataframe.return_value = (df, datetime.now(UTC))
    ftbot.dataprovider = dp
    service = MarketBrowserService(rpc, provider=MagicMock())
    assert service._has_strategy_data("BTC/USDT:USDT", "1h") is True
    # Expired analysis → false.
    dp.get_analyzed_dataframe.return_value = (
        df,
        datetime.now(UTC).replace(year=2020),
    )
    assert service._has_strategy_data("BTC/USDT:USDT", "1h") is False


def test_rate_limit_monotonic_cooldown_and_weight():
    """A3: cooldown only extends; used_weight never regresses within a window."""

    class Clock:
        def __init__(self) -> None:
            self.t = 2_000_000.0

        def __call__(self) -> float:
            return self.t

        def advance(self, sec: float) -> None:
            self.t += sec

    async def run():
        clock = Clock()
        limiter = WeightBudgetRateLimiter(
            default_weight_limit=6000,
            window_sec=60.0,
            time_fn=clock,
        )
        until120 = await limiter.trip_cooldown("binance:usdm", retry_after=120.0, status_code=429)
        clock.advance(1.0)
        until15 = await limiter.trip_cooldown("binance:usdm", retry_after=15.0, status_code=429)
        assert until15 == until120
        clock.advance(16.0)
        snap = await limiter.check("binance:usdm", estimated_weight=1)
        assert snap.allowed is False
        assert snap.reason == "cooldown"

        clock.advance(110.0)
        snap_ok = await limiter.check("binance:usdm", estimated_weight=1, reserve=False)
        assert snap_ok.allowed is True

        # Within-window weight must not regress (out-of-order headers).
        await limiter.observe_headers("binance:spot", used_weight=5999, weight_limit=6000)
        await limiter.observe_headers("binance:spot", used_weight=5900, weight_limit=6000)
        snap2 = await limiter.check("binance:spot", estimated_weight=80)
        assert snap2.allowed is False
        assert snap2.reason == "weight_exhausted"

        # Cross-window: old reservation release must not free new-window budget.
        clock.advance(65.0)
        snap3 = await limiter.check("binance:spot", estimated_weight=80)
        assert snap3.allowed is True
        old_window = snap3.window_started_at
        clock.advance(65.0)
        # Release against the rolled window — reserved in new window stays 0.
        await limiter.release_reservation(
            "binance:spot", snap3.reserved, window_started_at=old_window
        )
        snap4 = await limiter.check("binance:spot", estimated_weight=80)
        assert snap4.allowed is True

    asyncio.run(run())


def test_cache_retention_uses_last_success_not_error_retries():
    """B7: consecutive failures must not extend max retention of a success snapshot."""

    async def run():
        cache = TtlCache(max_entries=8, max_stale_sec=3600.0)
        t0 = 3_000_000.0
        await cache.set_success("k", {"v": 1}, now=t0)
        # Failure inside retention window keeps value; fetched_at moves forward.
        await cache.set_error("k", "e1", keep_value=True, now=t0 + 3500)
        async with cache._lock:
            assert "k" in cache._store
            assert cache._store["k"].last_success_at == t0
            assert cache._store["k"].fetched_at == t0 + 3500
            cache._evict_expired(t0 + 3500)
            assert "k" in cache._store
        # Failure past max retention discards stale snapshot cleanly while allowing negative cache.
        await cache.set_error("k", "e2", keep_value=True, now=t0 + 7000)
        async with cache._lock:
            assert "k" in cache._store
            assert cache._store["k"].value is None
            assert cache._store["k"].last_success_at is None
            assert cache._store["k"].is_negative_fresh(8.0, t0 + 7001) is True

        # Never-succeeded error entries age from fetched_at.
        await cache.set_error("e", "boom", keep_value=False, now=t0)
        async with cache._lock:
            cache._evict_expired(t0 + 100)
            assert "e" in cache._store
            cache._evict_expired(t0 + 3601)
            assert "e" not in cache._store

    asyncio.run(run())


@pytest.mark.asyncio
async def test_binance_provider_catalog_and_klines_via_proxy(mocker):
    """L4: exercise real BinanceMarketProvider paths (not MagicMock provider)."""
    from freqtrade.rpc.api_server.market_browser.proxy import UpstreamError

    await exchange_info_cache.clear()
    await binance_limiter.reset_all()

    proxy = MarketHttpProxy(proxy_url=None)
    provider = BinanceMarketProvider(proxy=proxy, limiter=WeightBudgetRateLimiter())

    async def empty_exchange_info(url, params=None):
        return {"symbols": []}, {"x-mbx-used-weight-1m": "1"}

    mocker.patch.object(proxy, "get_json", side_effect=empty_exchange_info)
    with pytest.raises(UpstreamError, match=r"empty_exchange_info|exchangeInfo"):
        await provider.get_catalog("spot")

    await exchange_info_cache.clear()

    async def ok_exchange_info(url, params=None):
        return {
            "symbols": [
                {
                    "status": "TRADING",
                    "symbol": "BTCUSDT",
                    "baseAsset": "BTC",
                    "quoteAsset": "USDT",
                    "isSpotTradingAllowed": True,
                }
            ]
        }, {"x-mbx-used-weight-1m": "20"}

    mocker.patch.object(proxy, "get_json", side_effect=ok_exchange_info)
    catalog = await provider.get_catalog("spot")
    assert "BTCUSDT" in catalog
    assert catalog["BTCUSDT"].pair == "BTC/USDT"

    now_ms = int(time.time() * 1000)
    open_closed = now_ms - 120_000
    close_closed = now_ms - 60_000
    open_forming = now_ms - 30_000
    close_forming = now_ms + 30_000

    async def klines_closed(url, params=None):
        return [
            [open_closed, "1", "2", "0.5", "1.5", "10", close_closed],
        ], {"x-mbx-used-weight-1m": "22"}

    mocker.patch.object(proxy, "get_json", side_effect=klines_closed)
    rows, meta = await provider.fetch_klines("binance:spot:BTCUSDT", "1h", 10)
    assert len(rows) == 1
    assert meta["is_last_closed"] is True
    assert meta["data_ts"] == open_closed

    async def klines_forming(url, params=None):
        return [
            [open_forming, "1", "2", "0.5", "1.5", "10", close_forming],
        ], {"x-mbx-used-weight-1m": "24"}

    mocker.patch.object(proxy, "get_json", side_effect=klines_forming)
    _rows2, meta2 = await provider.fetch_klines("binance:spot:BTCUSDT", "1h", 10)
    assert meta2["is_last_closed"] is False

    await proxy.aclose()
    await exchange_info_cache.clear()
    await binance_limiter.reset_all()


@pytest.mark.asyncio
async def test_cache_clear_resolves_unstarted_waiter_without_deadlock():
    """N1: clear() before _run_fetch enters try block must not deadlock waiters."""
    cache = TtlCache(max_entries=8, max_stale_sec=60.0)

    async def slow_fetch():
        await asyncio.sleep(10)
        return {"ok": True}

    waiter = asyncio.create_task(cache.get_or_fetch("k", 10.0, slow_fetch))
    await asyncio.sleep(0)
    await cache.clear()
    entry = await asyncio.wait_for(waiter, timeout=1.0)
    assert entry.value is None
    assert entry.error is not None


@pytest.mark.asyncio
async def test_rate_limiter_counts_estimated_weight_when_header_missing():
    """H7/H10: missing X-MBX-USED-WEIGHT must still credit reserved weight."""
    now = [120.0]
    limiter = WeightBudgetRateLimiter(
        default_weight_limit=10,
        hard_budget_ratio=1.0,
        time_fn=lambda: now[0],
    )
    snap1 = await limiter.check("k", estimated_weight=5, reserve=True)
    assert snap1.allowed is True
    await limiter.observe_headers(
        "k", used_weight=None, reserved=5, window_started_at=snap1.window_started_at
    )
    snap2 = await limiter.check("k", estimated_weight=5, reserve=True)
    assert snap2.allowed is True
    await limiter.observe_headers(
        "k", used_weight=None, reserved=5, window_started_at=snap2.window_started_at
    )
    snap3 = await limiter.check("k", estimated_weight=5, reserve=True)
    assert snap3.allowed is False
    cd = await limiter.cooldown_until("k", estimated_weight=5)
    assert cd is not None and cd > now[0]


@pytest.mark.asyncio
async def test_provider_recreates_proxy_preserving_exchange_conf(mocker):
    """M8/H9: recreating a closed proxy must retain exchange_conf, not fall back to direct."""
    from freqtrade.rpc.api_server.market_browser.proxy import (
        aclose_shared_proxies,
        get_shared_proxy,
    )

    exchange_conf = {"ccxt_async_config": {"aiohttp_proxy": "http://127.0.0.1:7890"}}
    proxy = get_shared_proxy(exchange_conf)
    provider = BinanceMarketProvider(proxy=proxy, exchange_conf=exchange_conf)
    assert provider.proxy.proxy_url == "http://127.0.0.1:7890"
    await aclose_shared_proxies()
    assert provider.proxy.proxy_url == "http://127.0.0.1:7890"
    await aclose_shared_proxies()

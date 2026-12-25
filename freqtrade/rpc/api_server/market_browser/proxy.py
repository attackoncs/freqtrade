"""Independent HTTP client for market browser upstream calls.

Proxy resolution priority (mirrors exchange ccxt config merge):
1. exchange.ccxt_async_config (aiohttp_proxy / proxies)
2. exchange.ccxt_config.proxies
3. environment HTTPS_PROXY / HTTP_PROXY / ALL_PROXY

This intentionally does NOT go through Freqtrade's Exchange / get_rate path.
"""

from __future__ import annotations

import logging
import math
import os
import threading
from typing import Any
from urllib.parse import urlparse

import httpx


logger = logging.getLogger(__name__)

DEFAULT_TIMEOUT = httpx.Timeout(8.0, connect=4.0)
DEFAULT_HEADERS = {
    "User-Agent": "freqtrade-market-browser/1.0",
    "Accept": "application/json",
}

# Explicit scheme whitelist — rejects socks4 / bare host that would raise in httpx.
_ALLOWED_PROXY_SCHEMES = frozenset({"http", "https", "socks5", "socks5h"})
_MAX_RETRY_AFTER_SEC = 86400.0


class UpstreamError(Exception):
    """Raised when an upstream market data request fails."""

    def __init__(
        self,
        message: str,
        *,
        status_code: int | None = None,
        retry_after: float | None = None,
        used_weight: int | None = None,
        headers: dict[str, str] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.retry_after = retry_after
        self.used_weight = used_weight
        self.headers = headers or {}


class ProxyConfigError(Exception):
    """Configured proxy is unusable (e.g. SOCKS without socksio) — fail closed."""

    def __init__(self, message: str, *, redacted: str | None = None) -> None:
        super().__init__(message)
        self.redacted = redacted or message


def _first_proxy_from_mapping(proxies: Any) -> str | None:
    """Only accept well-known proxy mapping keys — never arbitrary values()."""
    if not isinstance(proxies, dict):
        return None
    for key in ("https", "http", "all", "https://", "http://", "all://"):
        value = proxies.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
    return None


def _socksio_available() -> bool:
    try:
        import socksio  # noqa: F401

        return True
    except ImportError:
        return False


def redact_proxy_url(proxy_url: str | None) -> str:
    """Return scheme://***@host:port without password or query secrets."""
    if not proxy_url:
        return ""
    raw = proxy_url.strip()
    if "://" not in raw:
        return "<unparseable-proxy>"
    try:
        parsed = urlparse(raw)
        scheme = parsed.scheme or "proxy"
        host = parsed.hostname or "?"
        port = f":{parsed.port}" if parsed.port else ""
    except Exception:
        return "<unparseable-proxy>"
    if parsed.username is not None:
        return f"{scheme}://***@{host}{port}"
    return f"{scheme}://{host}{port}"


def _is_socks_url(proxy_url: str) -> bool:
    lowered = proxy_url.strip().lower()
    return lowered.startswith(("socks://", "socks5://", "socks5h://", "socks4://", "socks4a://"))


def sanitize_proxy_url(proxy_url: str | None) -> str | None:
    """Validate proxy URL. Unknown schemes / SOCKS without socksio → ProxyConfigError."""
    if not proxy_url:
        return None
    cleaned = proxy_url.strip()
    if not cleaned:
        return None

    try:
        parsed = urlparse(cleaned)
        scheme = (parsed.scheme or "").lower()
        _hostname = parsed.hostname
        _port = parsed.port
    except Exception as exc:
        raise ProxyConfigError("invalid_proxy_url", redacted="<unparseable-proxy>") from exc

    if not scheme or scheme not in _ALLOWED_PROXY_SCHEMES:
        redacted = redact_proxy_url(cleaned)
        raise ProxyConfigError(
            f"unsupported_proxy_scheme:{redacted}",
            redacted=redacted,
        )
    if not _hostname:
        raise ProxyConfigError("invalid_proxy_url", redacted=redact_proxy_url(cleaned))

    if _is_socks_url(cleaned) and not _socksio_available():
        redacted = redact_proxy_url(cleaned)
        logger.error(
            "SOCKS proxy %s configured but socksio is not installed; "
            "market browser will not fall back to direct HTTP.",
            redacted,
        )
        raise ProxyConfigError(
            f"socks_proxy_unavailable:{redacted}",
            redacted=redacted,
        )
    return cleaned


def _proxy_from_ccxt_conf(conf: dict[str, Any] | None) -> str | None:
    """Read proxy from a ccxt_*_config dict (aiohttp_proxy / proxies / httpsProxy)."""
    if not isinstance(conf, dict):
        return None
    for key in (
        "aiohttp_proxy",
        "httpsProxy",
        "httpProxy",
        "socksProxy",
        "proxy",
    ):
        value = conf.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
    found = _first_proxy_from_mapping(conf.get("proxies"))
    if found:
        return found
    return None


def resolve_proxy_url(exchange_conf: dict[str, Any] | None = None) -> str | None:
    """Resolve outbound HTTP(S) proxy URL from exchange config then env.

    Priority:
    1. exchange.ccxt_async_config (aiohttp_proxy / httpsProxy / proxies)
    2. exchange.ccxt_config (same keys)
    3. environment HTTPS_PROXY / HTTP_PROXY / ALL_PROXY

    Raises ProxyConfigError when a SOCKS proxy is configured but socksio is missing,
    or when the scheme is not in the allowlist.
    """
    conf = exchange_conf or {}
    for section in ("ccxt_async_config", "ccxt_config"):
        found = _proxy_from_ccxt_conf(conf.get(section))
        if found:
            return sanitize_proxy_url(found)

    env_keys = (
        "HTTPS_PROXY",
        "HTTP_PROXY",
        "ALL_PROXY",
        "https_proxy",
        "http_proxy",
        "all_proxy",
    )
    for env_key in env_keys:
        value = os.environ.get(env_key)
        if value and value.strip():
            return sanitize_proxy_url(value.strip())
    return None


def _parse_retry_after(headers: httpx.Headers) -> float | None:
    raw = headers.get("Retry-After") or headers.get("retry-after")
    if not raw:
        return None
    try:
        val = float(raw)
    except ValueError:
        return None
    if not math.isfinite(val) or val <= 0:
        return None
    return min(val, _MAX_RETRY_AFTER_SEC)


def _parse_used_weight(headers: httpx.Headers) -> int | None:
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


class MarketHttpProxy:
    """Thin wrapper around a shared httpx.AsyncClient."""

    def __init__(
        self,
        *,
        proxy_url: str | None = None,
        timeout: httpx.Timeout | None = None,
        client: httpx.AsyncClient | None = None,
    ) -> None:
        self._owns_client = client is None
        # sanitize may raise ProxyConfigError — do not silently drop to direct.
        safe_proxy = sanitize_proxy_url(proxy_url) if proxy_url else None
        self._proxy_url = safe_proxy
        kwargs: dict[str, Any] = {
            "timeout": timeout or DEFAULT_TIMEOUT,
            "headers": DEFAULT_HEADERS,
            # Public Binance APIs must not follow redirects (SSRF via hijacked proxy).
            "follow_redirects": False,
            # Proxy is resolved explicitly; never inherit env (avoids SOCKS ImportError).
            "trust_env": False,
        }
        if safe_proxy:
            kwargs["proxy"] = safe_proxy
        try:
            self._client = client or httpx.AsyncClient(**kwargs)
        except (ValueError, TypeError) as exc:
            redacted = redact_proxy_url(safe_proxy)
            raise ProxyConfigError(
                f"proxy_client_init_failed:{redacted}",
                redacted=redacted,
            ) from exc

    @classmethod
    def from_exchange_conf(cls, exchange_conf: dict[str, Any] | None = None) -> MarketHttpProxy:
        return cls(proxy_url=resolve_proxy_url(exchange_conf))

    @property
    def proxy_url(self) -> str | None:
        return self._proxy_url

    @property
    def is_closed(self) -> bool:
        return bool(getattr(self._client, "is_closed", False))

    async def get_json(
        self,
        url: str,
        *,
        params: dict[str, Any] | None = None,
    ) -> tuple[Any, dict[str, str]]:
        if self.is_closed:
            raise UpstreamError("proxy_client_closed", status_code=503)
        try:
            response = await self._client.get(url, params=params)
        except httpx.TimeoutException as exc:
            raise UpstreamError("timeout") from exc
        except httpx.HTTPError as exc:
            # Never forward raw exception text (may include proxy host/credentials).
            raise UpstreamError("http_error") from exc
        except RuntimeError as exc:
            raise UpstreamError("proxy_client_closed", status_code=503) from exc
        except ValueError as exc:
            redacted = redact_proxy_url(self._proxy_url)
            raise ProxyConfigError(
                f"proxy_request_failed:{redacted}",
                redacted=redacted,
            ) from exc

        header_map = {k: v for k, v in response.headers.items()}
        used_weight = _parse_used_weight(response.headers)
        retry_after = _parse_retry_after(response.headers)

        if response.status_code in (418, 429):
            raise UpstreamError(
                "rate_limited_by_upstream",
                status_code=response.status_code,
                retry_after=retry_after,
                used_weight=used_weight,
                headers=header_map,
            )
        if response.status_code >= 400:
            raise UpstreamError(
                f"upstream_status_{response.status_code}",
                status_code=response.status_code,
                used_weight=used_weight,
                headers=header_map,
            )
        try:
            return response.json(), header_map
        except ValueError as exc:
            raise UpstreamError("invalid_json", headers=header_map) from exc

    async def aclose(self) -> None:
        if self._owns_client and not self.is_closed:
            await self._client.aclose()


_proxy_lock = threading.Lock()
_proxy_registry: dict[str, MarketHttpProxy] = {}


def get_shared_proxy(exchange_conf: dict[str, Any] | None = None) -> MarketHttpProxy:
    """Reuse one AsyncClient per sanitized proxy URL for the process lifetime.

    Raises ProxyConfigError when a configured SOCKS proxy cannot be used.
    """
    proxy_url = resolve_proxy_url(exchange_conf)
    key = proxy_url or ""
    with _proxy_lock:
        existing = _proxy_registry.get(key)
        if existing is not None and not existing.is_closed:
            return existing
        proxy = MarketHttpProxy(proxy_url=proxy_url)
        _proxy_registry[key] = proxy
        return proxy


async def aclose_shared_proxies() -> None:
    """Close all shared clients (call from app lifespan shutdown)."""
    with _proxy_lock:
        proxies = list(_proxy_registry.values())
        _proxy_registry.clear()
    for proxy in proxies:
        try:
            await proxy.aclose()
        except Exception:
            logger.debug("Failed to close market browser proxy", exc_info=True)

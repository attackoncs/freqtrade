/**
 * Readonly Binance-like market selector + canvas candle overlay for FreqUI.
 * Does not mutate trading config / whitelist / strategy timeframe.
 */
(function () {
  'use strict';

  const API = '/api/v1';
  const ROOT_ID = 'ft-market-selector-root';
  const OVERLAY_ID = 'ft-market-readonly-overlay';
  const STYLE_ID = 'ft-market-selector-style';
  const FAV_SPOT_KEY = 'ftMarketFavSpot';
  const FAV_USDM_KEY = 'ftMarketFavUsdm';
  const TIMEFRAMES = ['1m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '12h', '1d', '1w'];
  const ROW_H = 32;
  const POLL_LIST_MS = 20000;
  const POLL_CANDLE_MS = 8000;

  let listSeq = 0;
  let candleSeq = 0;
  let listAbort = null;
  let candleAbort = null;
  let listTimer = null;
  let candleTimer = null;
  let mounted = false;
  let popoverOpen = false;
  let freezeOrder = false;
  let hoverIdx = -1;
  let keyboardIdx = -1;
  let keyboardId = null; // instrument_id — stable across refreshes (B3)
  let sortKey = 'quote_volume_24h_converted';
  let sortDir = 'desc'; // desc | asc | default(=volume desc)
  let activeTab = 'usdm'; // favorites | usdm | spot
  let favSub = 'positions'; // positions | strategy | spotFav | usdmFav
  let quoteFilter = 'USDT';
  let sideFilter = 'all'; // all | long | short
  let searchText = '';
  let items = [];
  // Keep per-market rows so tab switches / cooldown do not blank the other market (M9).
  let itemsByMarket = { spot: [], usdm: [] };
  let displayIds = [];
  let capabilities = null;
  let capsSeq = 0;
  const QUOTE_WHITELIST = { USDT: 1, USDC: 1, BTC: 1, ALL: 1 };
  const MAX_READONLY_CANDLES = 2000;
  // Per-market snapshot meta so one market's cooldown cannot block another (B4).
  let tickerMetaByMarket = {
    spot: emptyTickerMeta(),
    usdm: emptyTickerMeta(),
  };
  let authError = '';
  let authDead = false;
  let authDeadToken = null; // token that caused authDead — new token can recover (A2)
  let authDeadBotId = null;
  let candleLastSuccessAt = null;
  let readonlyOpen = false;
  let readonlyInstrument = null;
  let readonlyTf = '1h';
  let readonlyCandles = [];
  let candleIdentity = '';
  let candleReplaceOnce = false;
  let candleLoadMsg = '';
  let savedMultiPairs = null;
  let chartState = null;
  let unsubPair = null;
  let unsubBotId = null;
  let unsubSelectedBot = null;
  let lastSelectedPair = '';
  let lastBotId = null;
  let lastDark = null;
  let scrollTop = 0;
  let prefsLoadedFor = null;
  let forceTickerRefresh = false;

  function emptyTickerMeta() {
    return { is_stale: false, error: null, last_success_at: null, cooldown_until: null };
  }

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }

  function piniaStores() {
    try {
      const map = document.querySelector('#app')?.__vue_app__?.config?.globalProperties?.$pinia?._s;
      if (!map) return null;
      return {
        botStore: map.get('ftbot-wrapper') || null,
        uiSettings: map.get('uiSettings') || null,
      };
    } catch (e) {
      return null;
    }
  }

  function activeBot() {
    const stores = piniaStores();
    if (!stores || !stores.botStore) return null;
    const wrap = stores.botStore;
    // FreqUI v3.3.1: use activeBot / botStores[id] — availableBots[id] is metadata only.
    if (wrap.activeBot && typeof wrap.activeBot === 'object') return wrap.activeBot;
    const id = wrap.selectedBot;
    if (!id) return null;
    if (wrap.botStores && wrap.botStores[id]) return wrap.botStores[id];
    if (wrap.bots && wrap.bots[id] && wrap.bots[id].availablePairs) return wrap.bots[id];
    return null;
  }

  function selectedBotId() {
    const stores = piniaStores();
    return stores && stores.botStore ? stores.botStore.selectedBot : null;
  }

  function isMultiPairMode() {
    const stores = piniaStores();
    return !!(stores && stores.uiSettings && stores.uiSettings.multiPairSelection);
  }

  function prefsKey() {
    const ctx = capabilities && capabilities.bot_context;
    const ex = (ctx && ctx.exchange) || 'binance';
    return 'ftMarketPrefs:' + ex;
  }

  function loadPrefs() {
    const key = prefsKey();
    if (prefsLoadedFor === key) return;
    prefsLoadedFor = key;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return;
      const p = JSON.parse(raw);
      if (p.activeTab) activeTab = p.activeTab;
      if (p.quoteFilter && Object.hasOwn(QUOTE_WHITELIST, p.quoteFilter)) {
        quoteFilter = p.quoteFilter;
      }
      if (p.sortKey) sortKey = p.sortKey;
      if (p.sortDir) sortDir = p.sortDir;
    } catch (e) {}
  }

  function savePrefs() {
    try {
      localStorage.setItem(
        prefsKey(),
        JSON.stringify({ activeTab, quoteFilter, sortKey, sortDir })
      );
    } catch (e) {}
  }

  function readAuthForSelectedBot() {
    const stores = piniaStores();
    if (!stores || !stores.botStore) return null;
    const botId = stores.botStore.selectedBot;
    if (!botId) return null;
    const bot = activeBot();
    if (bot && bot.isBotLoggedIn === false) return null;
    try {
      const raw = localStorage.getItem('ftAuthLoginInfo');
      if (!raw) return null;
      const all = JSON.parse(raw);
      const info = all[botId];
      if (!info) return null;
      const token = info.accessToken || info.access_token || '';
      if (!token) return null;
      return {
        botId,
        token,
        apiUrl: (info.apiUrl || info.url || '').replace(/\/$/, ''),
      };
    } catch (e) {
      return null;
    }
  }

  function apiBase(auth) {
    // Always prefer the selected bot apiUrl (keeps path prefix on same host).
    if (auth && auth.apiUrl) {
      const base = String(auth.apiUrl).replace(/\/$/, '');
      if (base.endsWith('/api/v1')) return base;
      return base + API;
    }
    return API;
  }

  function bumpListSeq() {
    listSeq += 1;
    if (listAbort) {
      try {
        listAbort.abort();
      } catch (e) {}
    }
    listAbort = typeof AbortController !== 'undefined' ? new AbortController() : null;
    return listSeq;
  }

  function bumpCandleSeq() {
    candleSeq += 1;
    if (candleAbort) {
      try {
        candleAbort.abort();
      } catch (e) {}
    }
    candleAbort = typeof AbortController !== 'undefined' ? new AbortController() : null;
    return candleSeq;
  }

  function bumpAllSeq() {
    capsSeq += 1;
    bumpListSeq();
    bumpCandleSeq();
  }

  function isRequestCurrent(kind, seq, botId) {
    if (botId !== selectedBotId()) return false;
    const curSeq = kind === 'candle' ? candleSeq : listSeq;
    return seq === curSeq;
  }

  function markAuthDead(botId, kind, seq, token, msg) {
    // Late 401 from another bot / stale seq must not kill the current session (A2).
    if (!isRequestCurrent(kind, seq, botId)) return;
    authDead = true;
    authDeadBotId = botId;
    authDeadToken = token || null;
    authError = msg || '当前机器人凭据失效，请重连';
    stopListPoll();
    stopCandlePoll();
    bumpAllSeq();
    syncAuthError();
    syncOverlayAuth();
  }

  function clearAuthDead() {
    authDead = false;
    authDeadToken = null;
    authDeadBotId = null;
    authError = '';
  }

  function tryRecoverAuth() {
    const auth = readAuthForSelectedBot();
    if (!auth) return null;
    if (authDead) {
      // Same bot with a newer access token → resume; identical dead token stays dead.
      if (auth.botId === authDeadBotId && auth.token === authDeadToken) return null;
      clearAuthDead();
    }
    return auth;
  }

  function canRequest() {
    if (tryRecoverAuth()) return true;
    if (authDead) return false;
    // Missing credentials: surface reconnect hint without spinning retries.
    authError = authError || '当前机器人凭据失效，请重连';
    return false;
  }

  async function apiFetch(path, kind, seq, botId) {
    if (!isRequestCurrent(kind, seq, botId)) {
      const err = new Error('stale');
      err.stale = true;
      throw err;
    }
    if (authDead && botId === selectedBotId() && !tryRecoverAuth()) {
      authError = authError || '当前机器人凭据失效，请重连';
      throw new Error(authError);
    }
    const auth = readAuthForSelectedBot();
    if (!auth) {
      if (isRequestCurrent(kind, seq, botId)) {
        markAuthDead(botId, kind, seq, null, '当前机器人凭据失效，请重连');
      }
      throw new Error(authError || '当前机器人凭据失效，请重连');
    }
    // Bot switched after we captured botId — abort before borrowing new credentials.
    if (botId !== selectedBotId()) {
      const err = new Error('stale');
      err.stale = true;
      throw err;
    }
    const usedToken = auth.token;
    const ctrl = kind === 'candle' ? candleAbort : listAbort;
    const res = await fetch(apiBase(auth) + path, {
      headers: { Authorization: 'Bearer ' + usedToken, Accept: 'application/json' },
      signal: ctrl ? ctrl.signal : undefined,
    });
    // Validate bot/seq before applying 401 so late errors cannot kill a new session.
    if (!isRequestCurrent(kind, seq, botId)) {
      const err = new Error('stale');
      err.stale = true;
      throw err;
    }
    if (res.status === 401) {
      markAuthDead(botId, kind, seq, usedToken, '当前机器人凭据失效，请重连');
      throw new Error(authError);
    }
    if (!res.ok) {
      let detail = res.statusText;
      try {
        const body = await res.json();
        detail = body.detail || body.error || JSON.stringify(body);
      } catch (e) {}
      throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail));
    }
    const data = await res.json();
    if (!isRequestCurrent(kind, seq, botId)) {
      const err = new Error('stale');
      err.stale = true;
      throw err;
    }
    if (!authDead) authError = '';
    return data;
  }

  function isDark() {
    const stores = piniaStores();
    if (stores && stores.uiSettings && typeof stores.uiSettings.isDarkTheme === 'boolean') {
      return stores.uiSettings.isDarkTheme;
    }
    return document.documentElement.classList.contains('dark') ||
      !!document.querySelector('body.dark, html.dark, .theme--dark');
  }

  function routePath() {
    return String(location.pathname || '') + String(location.hash || '');
  }

  function isTradeChartRoute() {
    const p = routePath();
    if (/\/(backtest|pairlist_config)(\/|$|\?|#)/.test(p)) return false;
    const bot = activeBot();
    // Must know bot mode; undefined must not pass as "not webserver".
    if (!bot) return false;
    if (bot.isWebserverMode === true) return false;
    if (/\/(trade|dashboard|open_trades)(\/|$|\?|#)/.test(p)) return true;
    // Live /graph only when explicitly not webserver.
    if (/\/graph(\/|$|\?|#)/.test(p)) return bot.isWebserverMode === false;
    // Root / home in trading bot
    if (p === '' || p === '/' || p === '#/' || p === '#') return bot.isWebserverMode === false;
    return false;
  }

  function hasLiveChartChrome() {
    return !!(
      document.querySelector('button[title="Refresh chart"]') ||
      document.querySelector('button[title="刷新图表"]')
    );
  }

  function loadFav(key) {
    try {
      const raw = localStorage.getItem(key);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function saveFav(key, ids) {
    try {
      localStorage.setItem(key, JSON.stringify(ids.slice(0, 500)));
    } catch (e) {}
  }

  function toggleFav(instrumentId, marketType) {
    const key = marketType === 'spot' ? FAV_SPOT_KEY : FAV_USDM_KEY;
    const list = loadFav(key);
    const i = list.indexOf(instrumentId);
    if (i >= 0) list.splice(i, 1);
    else list.push(instrumentId);
    saveFav(key, list);
    // Only refresh star glyphs — do not refetch or clear the ticker cache.
    renderList();
  }

  function isFav(instrumentId, marketType) {
    const key = marketType === 'spot' ? FAV_SPOT_KEY : FAV_USDM_KEY;
    return loadFav(key).indexOf(instrumentId) >= 0;
  }

  function normSearch(s) {
    return String(s || '')
      .toUpperCase()
      .replace(/[\/:_-]/g, '');
  }

  function matchSearch(item, q) {
    if (!q) return true;
    const nq = normSearch(q);
    return (
      normSearch(item.symbol).includes(nq) ||
      normSearch(item.pair).includes(nq) ||
      normSearch(item.base).includes(nq) ||
      normSearch(item.instrument_id).includes(nq)
    );
  }

  function cmpNullable(a, b, dir) {
    const aMissing = a === null || a === undefined || Number.isNaN(a);
    const bMissing = b === null || b === undefined || Number.isNaN(b);
    if (aMissing && bMissing) return 0;
    if (aMissing) return 1;
    if (bMissing) return -1;
    if (a === b) return 0;
    if (dir === 'asc') return a < b ? -1 : 1;
    return a > b ? -1 : 1;
  }

  function useConvertedDisplay() {
    // Favorites and ALL quote mix units → always USDT-converted display/sort.
    if (activeTab === 'favorites') return true;
    return quoteFilter === 'ALL';
  }

  function displayUnit() {
    if (useConvertedDisplay()) return 'USDT';
    return quoteFilter || 'USDT';
  }

  function displayPrice(it) {
    if (useConvertedDisplay()) return it.last_converted;
    return it.last;
  }

  function displayVolume(it) {
    if (useConvertedDisplay()) return it.quote_volume_24h_converted;
    return it.quote_volume_24h;
  }

  function sortItems(list) {
    const out = list.slice();
    // "default" = volume desc (spec); never mix raw quote volumes across quotes.
    const dir = sortDir === 'default' ? 'desc' : sortDir;
    const key = sortDir === 'default' ? 'quote_volume_24h_converted' : sortKey;
    const converted = useConvertedDisplay();
    out.sort((a, b) => {
      let av;
      let bv;
      if (key === 'name') {
        av = a.symbol;
        bv = b.symbol;
      } else if (key === 'quote_volume_24h_converted') {
        av = converted ? a.quote_volume_24h_converted : a.quote_volume_24h;
        bv = converted ? b.quote_volume_24h_converted : b.quote_volume_24h;
      } else if (key === 'last_converted') {
        av = converted ? a.last_converted : a.last;
        bv = converted ? b.last_converted : b.last;
      } else if (key === 'change_24h_pct') {
        av = a.change_24h_pct;
        bv = b.change_24h_pct;
      } else {
        av = a[key];
        bv = b[key];
      }
      const c = cmpNullable(av, bv, dir);
      if (c !== 0) return c;
      return String(a.instrument_id).localeCompare(String(b.instrument_id));
    });
    return out;
  }

  function filteredItems() {
    let list = items.slice();
    if (activeTab === 'usdm' || activeTab === 'spot') {
      list = list.filter((x) => x.market_type === activeTab);
      if (quoteFilter !== 'ALL') list = list.filter((x) => x.quote === quoteFilter);
    } else if (activeTab === 'favorites') {
      if (favSub === 'positions') {
        list = list.filter((x) => x.has_open_trade);
        if (sideFilter === 'long') list = list.filter((x) => x.open_trade_side === 'long');
        if (sideFilter === 'short') list = list.filter((x) => x.open_trade_side === 'short');
      } else if (favSub === 'strategy') {
        list = list.filter((x) => x.in_active_whitelist);
      } else if (favSub === 'spotFav') {
        const fav = new Set(loadFav(FAV_SPOT_KEY));
        list = list.filter((x) => x.market_type === 'spot' && fav.has(x.instrument_id));
      } else if (favSub === 'usdmFav') {
        const fav = new Set(loadFav(FAV_USDM_KEY));
        list = list.filter((x) => x.market_type === 'usdm' && fav.has(x.instrument_id));
      }
    }
    list = list.filter((x) => matchSearch(x, searchText));
    // Frozen order with an empty displayIds (hovered while still loading) must rebuild.
    if (!freezeOrder || !displayIds.length) {
      list = sortItems(list);
      displayIds = list.map((x) => x.instrument_id);
    } else {
      const map = {};
      list.forEach((x) => {
        map[x.instrument_id] = x;
      });
      const kept = displayIds.map((id) => map[id]).filter(Boolean);
      kept.forEach((x) => {
        delete map[x.instrument_id];
      });
      // Append newly appeared ids at end without reshuffling.
      Object.keys(map).forEach((id) => kept.push(map[id]));
      list = kept;
    }
    return list;
  }

  function fmtNum(v, digits) {
    if (v === null || v === undefined || Number.isNaN(v)) return '--';
    const n = Number(v);
    if (!Number.isFinite(n)) return '--';
    if (n === 0) return '0';
    const abs = Math.abs(n);
    if (abs >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: digits || 2 });
    if (digits != null) return n.toFixed(digits);
    // Significant digits so 0.00000123 is not rounded to 0.0000.
    if (abs >= 1) return n.toFixed(4);
    if (abs >= 0.0001) return n.toFixed(6);
    return n.toPrecision(4);
  }

  function botDryRunSuffix() {
    // Prefer capabilities (authoritative); preserve boolean false via nullish coalescing.
    const ctx = capabilities && capabilities.bot_context;
    if (ctx && typeof ctx.dry_run === 'boolean') {
      return ctx.dry_run ? '·模拟' : '·实盘';
    }
    const bot = activeBot();
    if (bot && bot.botState && typeof bot.botState.dry_run === 'boolean') {
      return bot.botState.dry_run ? '·模拟' : '·实盘';
    }
    if (bot && typeof bot.isDryRun === 'boolean') {
      return bot.isDryRun ? '·模拟' : '·实盘';
    }
    return '·未知';
  }

  function fmtPct(v) {
    if (v === null || v === undefined || Number.isNaN(v)) return '--';
    const n = Number(v);
    const s = (n >= 0 ? '+' : '') + n.toFixed(2) + '%';
    return s;
  }

  function ensureStyles(force) {
    const dark = isDark();
    if (!force && document.getElementById(STYLE_ID) && lastDark === dark) return;
    lastDark = dark;
    const prev = document.getElementById(STYLE_ID);
    if (prev) prev.remove();
    const css = `
#${ROOT_ID}{position:relative;display:inline-flex;align-items:center;margin-left:8px;z-index:30;font-family:inherit}
#${ROOT_ID} .ft-ms-btn{border:1px solid ${dark ? '#555' : '#ccc'};background:${dark ? '#1e1e1e' : '#fff'};color:inherit;border-radius:4px;padding:2px 10px;cursor:pointer;font-size:12px;line-height:22px}
#${ROOT_ID} .ft-ms-pop{position:absolute;right:0;top:28px;width:min(740px,92vw);height:560px;max-height:70vh;display:flex;flex-direction:column;background:${dark ? '#121212' : '#fff'};color:inherit;border:1px solid ${dark ? '#333' : '#ddd'};border-radius:8px;box-shadow:0 8px 28px rgba(0,0,0,.25);overflow:hidden}
#${ROOT_ID} .ft-ms-head{padding:8px;border-bottom:1px solid ${dark ? '#333' : '#eee'};display:flex;gap:8px;flex-wrap:wrap;align-items:center}
#${ROOT_ID} .ft-ms-head input{flex:1;min-width:140px;padding:4px 8px;border:1px solid ${dark ? '#444' : '#ccc'};border-radius:4px;background:${dark ? '#1a1a1a' : '#fff'};color:inherit}
#${ROOT_ID} .ft-ms-tabs,#${ROOT_ID} .ft-ms-sub{display:flex;gap:4px;flex-wrap:wrap}
#${ROOT_ID} .ft-ms-tabs button,#${ROOT_ID} .ft-ms-sub button,#${ROOT_ID} .ft-ms-quotes button{border:0;background:transparent;color:inherit;opacity:.7;padding:4px 8px;border-radius:4px;cursor:pointer;font-size:12px}
#${ROOT_ID} .ft-ms-tabs button.on,#${ROOT_ID} .ft-ms-sub button.on,#${ROOT_ID} .ft-ms-quotes button.on{opacity:1;background:${dark ? '#2a2a2a' : '#eee'}}
#${ROOT_ID} .ft-ms-cols{display:grid;grid-template-columns:28px 1.4fr .9fr .9fr .9fr;gap:4px;padding:4px 8px;font-size:11px;opacity:.75;border-bottom:1px solid ${dark ? '#333' : '#eee'};position:sticky;top:0;background:inherit}
#${ROOT_ID} .ft-ms-cols span{cursor:pointer;user-select:none}
#${ROOT_ID} .ft-ms-body{flex:1;overflow:auto;position:relative}
#${ROOT_ID} .ft-ms-row{display:grid;grid-template-columns:28px 1.4fr .9fr .9fr .9fr;gap:4px;align-items:center;padding:0 8px;height:${ROW_H}px;font-size:12px;cursor:pointer;box-sizing:border-box}
#${ROOT_ID} .ft-ms-row:hover,#${ROOT_ID} .ft-ms-row.kb{background:${dark ? '#1f1f1f' : '#f5f5f5'}}
#${ROOT_ID} .ft-ms-row .up{color:#0ecb81}#${ROOT_ID} .ft-ms-row .dn{color:#f6465d}
#${ROOT_ID} .ft-ms-badge{display:inline-block;font-size:10px;padding:0 4px;margin-left:4px;border-radius:3px;background:${dark ? '#333' : '#e8e8e8'}}
#${ROOT_ID} .ft-ms-foot{padding:6px 8px;font-size:11px;opacity:.75;border-top:1px solid ${dark ? '#333' : '#eee'}}
#${ROOT_ID} .ft-ms-err{color:#f6465d;padding:8px;font-size:12px}
#${OVERLAY_ID}{position:absolute;inset:0;z-index:20;pointer-events:auto;display:flex;flex-direction:column;background:${dark ? 'rgba(18,18,18,.97)' : 'rgba(255,255,255,.97)'}}
#${OVERLAY_ID} .ft-ro-bar{display:flex;gap:8px;align-items:center;padding:6px 10px;border-bottom:1px solid ${dark ? '#333' : '#ddd'};font-size:12px;flex-wrap:wrap}
#${OVERLAY_ID} .ft-ro-tag{background:#f0b90b;color:#111;font-weight:700;padding:2px 6px;border-radius:3px}
#${OVERLAY_ID} .ft-ro-why{opacity:.8;font-size:11px;max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#${OVERLAY_ID} .ft-ro-bar select,#${OVERLAY_ID} .ft-ro-bar button{font-size:12px;padding:2px 8px}
#${OVERLAY_ID} canvas{flex:1;width:100%;display:block}
`;
    const el = document.createElement('style');
    el.id = STYLE_ID;
    el.textContent = css;
    document.head.appendChild(el);
  }

  function findPairDropdownHost() {
    // Prefer near refresh-chart button (right chart chrome).
    const btn =
      document.querySelector('button[title="Refresh chart"]') ||
      document.querySelector('button[title="刷新图表"]');
    if (!btn) return null;
    let p = btn.parentElement;
    for (let i = 0; i < 5 && p; i++) {
      if (p.querySelector && p.querySelector('select, .multiselect, [class*="pair"]')) return p;
      p = p.parentElement;
    }
    return btn.parentElement;
  }

  function ensureRoot() {
    let root = document.getElementById(ROOT_ID);
    if (root) return root;
    const host = findPairDropdownHost();
    if (!host) return null;
    root = document.createElement('div');
    root.id = ROOT_ID;
    root.setAttribute('translate', 'no');
    host.appendChild(root);
    return root;
  }

  function cycleSort(key) {
    if (sortKey !== key) {
      sortKey = key;
      sortDir = 'desc';
    } else if (sortDir === 'desc') sortDir = 'asc';
    else if (sortDir === 'asc') sortDir = 'default';
    else sortDir = 'desc';
    freezeOrder = false;
    savePrefs();
    updateSortHeaders();
    renderList();
  }

  function updateSortHeaders() {
    const root = document.getElementById(ROOT_ID);
    const pop = root && root.querySelector('.ft-ms-pop');
    if (!pop) return;
    const unit = displayUnit();
    const cols = {
      name: '名称',
      quote_volume_24h_converted: '成交额(' + unit + ')',
      last_converted: '最新价(' + unit + ')',
      change_24h_pct: '24h涨跌',
    };
    pop.querySelectorAll('.ft-ms-cols [data-sort]').forEach((el) => {
      const k = el.getAttribute('data-sort');
      el.textContent = (cols[k] || k) + sortMark(k);
    });
  }

  function sortMark(key) {
    if (sortKey !== key || sortDir === 'default') return '';
    return sortDir === 'desc' ? ' ↓' : ' ↑';
  }

  function renderPopover(root) {
    if (!popoverOpen) {
      const pop = root.querySelector('.ft-ms-pop');
      if (pop) pop.remove();
      return;
    }
    let pop = root.querySelector('.ft-ms-pop');
    if (!pop) {
      pop = document.createElement('div');
      pop.className = 'ft-ms-pop';
      root.appendChild(pop);
      pop.addEventListener('mouseenter', () => {
        freezeOrder = true;
      });
      pop.addEventListener('mouseleave', () => {
        freezeOrder = false;
        hoverIdx = -1;
        // Re-sort only when keyboard nav is also idle.
        if (keyboardIdx < 0) {
          displayIds = [];
          renderList();
        }
      });
      // Bind once on the pop shell — not after each innerHTML rebuild.
      pop.addEventListener('keydown', onKeyNav);
    }
    const prevSearch = pop.querySelector('[data-role="search"]');
    const hadSearchFocus = !!(prevSearch && document.activeElement === prevSearch);
    const prevSelStart = hadSearchFocus ? prevSearch.selectionStart : null;
    const prevSelEnd = hadSearchFocus ? prevSearch.selectionEnd : null;
    const bot = activeBot();
    const botName = (bot && (bot.botName || bot.name)) || selectedBotId() || '';
    const drySuffix = botDryRunSuffix();
    const unit = displayUnit();
    pop.innerHTML =
      '<div class="ft-ms-head">' +
      '<input type="search" placeholder="搜索 BTC / BTCUSDT / BTC/USDT" value="' +
      escapeAttr(searchText) +
      '" data-role="search"/>' +
      '<div class="ft-ms-tabs">' +
      tabBtn('favorites', '自选') +
      tabBtn('usdm', 'U本位合约') +
      tabBtn('spot', '现货') +
      '</div></div>' +
      '<div class="ft-ms-head">' +
      (activeTab === 'favorites'
        ? '<div class="ft-ms-sub">' +
          subBtn('positions', '持仓(' + botName + drySuffix + ')') +
          subBtn('strategy', '策略交易对') +
          subBtn('spotFav', '现货收藏') +
          subBtn('usdmFav', '合约收藏') +
          (favSub === 'positions'
            ? '<div class="ft-ms-quotes">' +
              qBtn('all', '全部', 'side') +
              qBtn('long', '多', 'side') +
              qBtn('short', '空', 'side') +
              '</div>'
            : '') +
          '</div>'
        : '<div class="ft-ms-quotes">' +
          (activeTab === 'spot'
            ? qBtn('USDT', 'USDT') + qBtn('USDC', 'USDC') + qBtn('BTC', 'BTC') + qBtn('ALL', 'ALL')
            : qBtn('USDT', 'USDT') + qBtn('USDC', 'USDC') + qBtn('ALL', 'ALL')) +
          '</div>') +
      '</div>' +
      '<div class="ft-ms-err" data-role="err"' +
      (authError ? '' : ' hidden') +
      '>' +
      escapeHtml(authError || '') +
      '</div>' +
      '<div class="ft-ms-cols">' +
      '<span></span>' +
      '<span data-sort="name">名称' +
      sortMark('name') +
      '</span>' +
      '<span data-sort="quote_volume_24h_converted">成交额(' +
      unit +
      ')' +
      sortMark('quote_volume_24h_converted') +
      '</span>' +
      '<span data-sort="last_converted">最新价(' +
      unit +
      ')' +
      sortMark('last_converted') +
      '</span>' +
      '<span data-sort="change_24h_pct">24h涨跌' +
      sortMark('change_24h_pct') +
      '</span></div>' +
      '<div class="ft-ms-body" data-role="body"></div>' +
      '<div class="ft-ms-foot" data-role="foot"></div>';

    const search = pop.querySelector('[data-role="search"]');
    if (hadSearchFocus && search) {
      search.focus();
      try {
        if (prevSelStart != null && prevSelEnd != null) {
          search.setSelectionRange(prevSelStart, prevSelEnd);
        }
      } catch (e) {}
    }
    search.addEventListener('input', () => {
      searchText = search.value;
      resetListInteractionState();
      renderList();
    });
    // Keyboard nav is handled once on pop (bubbles from search); do not rebind here.
    pop.querySelectorAll('.ft-ms-tabs button').forEach((b) =>
      b.addEventListener('click', () => {
        activeTab = b.getAttribute('data-tab');
        quoteFilter = 'USDT';
        syncItemsFromMarketCache();
        resetListInteractionState();
        savePrefs();
        renderPopover(root);
        loadTickers();
      })
    );
    pop.querySelectorAll('.ft-ms-sub button').forEach((b) =>
      b.addEventListener('click', () => {
        favSub = b.getAttribute('data-sub');
        resetListInteractionState();
        renderPopover(root);
      })
    );
    pop.querySelectorAll('.ft-ms-quotes button').forEach((b) =>
      b.addEventListener('click', () => {
        const kind = b.getAttribute('data-kind');
        if (kind === 'side') sideFilter = b.getAttribute('data-q');
        else quoteFilter = b.getAttribute('data-q');
        resetListInteractionState();
        savePrefs();
        renderPopover(root);
        if (kind !== 'side') loadTickers();
      })
    );
    pop.querySelectorAll('.ft-ms-cols [data-sort]').forEach((el) =>
      el.addEventListener('click', () => cycleSort(el.getAttribute('data-sort')))
    );
    syncAuthError();
    renderList();
  }

  function syncAuthError() {
    const root = document.getElementById(ROOT_ID);
    const err = root && root.querySelector('[data-role="err"]');
    if (!err) return;
    if (authError) {
      err.hidden = false;
      err.textContent = authError;
    } else {
      err.hidden = true;
      err.textContent = '';
    }
  }

  function syncOverlayAuth() {
    const overlay = document.getElementById(OVERLAY_ID);
    if (!overlay) return;
    let banner = overlay.querySelector('[data-role="auth"]');
    if (authError || authDead) {
      if (!banner) {
        banner = document.createElement('div');
        banner.setAttribute('data-role', 'auth');
        banner.className = 'ft-ro-why';
        banner.style.cssText = 'padding:6px 10px;color:#f6465d;font-size:12px';
        const bar = overlay.querySelector('.ft-ro-bar');
        if (bar) bar.insertAdjacentElement('afterend', banner);
        else overlay.prepend(banner);
      }
      banner.textContent = authError || '当前机器人凭据失效，请重连';
    } else if (banner) {
      banner.remove();
    }
  }

  function resetListInteractionState() {
    freezeOrder = false;
    displayIds = [];
    scrollTop = 0;
    hoverIdx = -1;
    keyboardIdx = -1;
    keyboardId = null;
    const root = document.getElementById(ROOT_ID);
    const body = root && root.querySelector('[data-role="body"]');
    if (body) body.scrollTop = 0;
  }

  function syncKeyboardSelection(list) {
    if (!keyboardId) {
      keyboardIdx = -1;
      return;
    }
    const idx = list.findIndex((x) => x.instrument_id === keyboardId);
    if (idx < 0) {
      keyboardId = null;
      keyboardIdx = -1;
      return;
    }
    keyboardIdx = idx;
  }

  function footerTickerMeta() {
    if (activeTab === 'favorites') {
      const a = tickerMetaByMarket.usdm;
      const b = tickerMetaByMarket.spot;
      return {
        is_stale: !!(a.is_stale || b.is_stale),
        error: a.error || b.error,
        last_success_at: Math.max(a.last_success_at || 0, b.last_success_at || 0) || null,
        cooldown_until: Math.max(a.cooldown_until || 0, b.cooldown_until || 0) || null,
      };
    }
    const mt = activeTab === 'spot' ? 'spot' : 'usdm';
    return tickerMetaByMarket[mt] || emptyTickerMeta();
  }

  function tabBtn(id, label) {
    return (
      '<button type="button" data-tab="' +
      id +
      '" class="' +
      (activeTab === id ? 'on' : '') +
      '">' +
      label +
      '</button>'
    );
  }
  function subBtn(id, label) {
    return (
      '<button type="button" data-sub="' +
      id +
      '" class="' +
      (favSub === id ? 'on' : '') +
      '">' +
      escapeHtml(label) +
      '</button>'
    );
  }
  function qBtn(id, label, kind) {
    const on = kind === 'side' ? sideFilter === id : quoteFilter === id;
    return (
      '<button type="button" data-q="' +
      id +
      '" data-kind="' +
      (kind || 'quote') +
      '" class="' +
      (on ? 'on' : '') +
      '">' +
      label +
      '</button>'
    );
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function escapeAttr(s) {
    return escapeHtml(s).replace(/'/g, '&#39;');
  }

  function renderList() {
    const root = document.getElementById(ROOT_ID);
    if (!root) return;
    const body = root.querySelector('[data-role="body"]');
    const foot = root.querySelector('[data-role="foot"]');
    if (!body) return;
    const list = filteredItems();
    syncKeyboardSelection(list);
    const viewH = body.clientHeight || 400;
    const total = list.length;
    // B2: clamp scroll when the filtered list shrinks (deep scroll + search).
    const maxScroll = Math.max(0, total * ROW_H - viewH);
    if (scrollTop > maxScroll) {
      scrollTop = maxScroll;
      body.scrollTop = scrollTop;
    }
    const start = Math.max(0, Math.floor(scrollTop / ROW_H) - 5);
    const visible = Math.ceil(viewH / ROW_H) + 10;
    const end = Math.min(total, start + visible);
    let html = '<div style="height:' + total * ROW_H + 'px;position:relative">';
    for (let i = start; i < end; i++) {
      const it = list[i];
      const ch = it.change_24h_pct;
      const chCls = ch == null ? '' : ch >= 0 ? 'up' : 'dn';
      const badges = [];
      if (it.contract_type === 'delivery') badges.push('交割');
      if (it.contract_type === 'perpetual') badges.push('永续');
      if (it.in_pairlist_pool) badges.push('选币池');
      if (it.has_open_trade) badges.push(it.open_trade_side === 'short' ? '持仓空' : '持仓多');
      if (it.has_strategy_data) badges.push('已分析');
      const star = isFav(it.instrument_id, it.market_type) ? '★' : '☆';
      const previewBtn = it.has_strategy_data
        ? '<button type="button" data-preview="1" title="行情预览" style="margin-left:4px;font-size:10px;padding:0 4px;cursor:pointer">预览</button>'
        : '';
      html +=
        '<div class="ft-ms-row' +
        (i === keyboardIdx ? ' kb' : '') +
        '" data-idx="' +
        i +
        '" data-id="' +
        escapeAttr(it.instrument_id) +
        '" style="position:absolute;left:0;right:0;top:' +
        i * ROW_H +
        'px">' +
        '<span data-fav="1" title="收藏">' +
        star +
        '</span>' +
        '<span>' +
        escapeHtml(it.symbol) +
        badges.map((b) => '<span class="ft-ms-badge">' + b + '</span>').join('') +
        previewBtn +
        '</span>' +
        '<span>' +
        fmtNum(displayVolume(it), 2) +
        '</span>' +
        '<span>' +
        fmtNum(displayPrice(it)) +
        '</span>' +
        '<span class="' +
        chCls +
        '">' +
        fmtPct(ch) +
        '</span></div>';
    }
    html += '</div>';
    body.innerHTML = html;
    // innerHTML resets scroll — restore so the virtual window stays aligned.
    if (scrollTop > 0) body.scrollTop = scrollTop;
    if (!body._ftBound) {
      body._ftBound = true;
      body.addEventListener('scroll', () => {
        scrollTop = body.scrollTop;
        freezeOrder = true;
        renderList();
      });
      body.addEventListener('mousemove', (e) => {
        const row = e.target.closest('.ft-ms-row');
        if (!row) return;
        freezeOrder = true;
        hoverIdx = Number(row.getAttribute('data-idx'));
      });
      body.addEventListener('click', (e) => {
        const fav = e.target.closest('[data-fav]');
        const preview = e.target.closest('[data-preview]');
        const row = e.target.closest('.ft-ms-row');
        if (!row) return;
        e.preventDefault();
        e.stopPropagation();
        const id = row.getAttribute('data-id');
        const it = items.find((x) => x.instrument_id === id);
        if (!it) return;
        if (fav) {
          toggleFav(it.instrument_id, it.market_type);
          return;
        }
        if (preview) {
          openReadonlyOverlay(it, botStrategyTf());
          popoverOpen = false;
          render();
          return;
        }
        onSelectInstrument(it);
      });
    }
    if (foot) {
      const bits = [total + ' 标的'];
      if (capabilities && capabilities.bot_context) {
        bits.push(
          (capabilities.bot_context.strategy || '') +
            ' / ' +
            (capabilities.bot_context.strategy_timeframe || '')
        );
      }
      const tickerMeta = footerTickerMeta();
      if (tickerMeta.is_stale) bits.push('过期快照');
      if (tickerMeta.error) bits.push(String(tickerMeta.error));
      if (tickerMeta.last_success_at) {
        bits.push('成功 ' + new Date(tickerMeta.last_success_at).toLocaleTimeString());
      }
      if (tickerMeta.cooldown_until && tickerMeta.cooldown_until > Date.now()) {
        bits.push('冷却中');
      }
      foot.textContent = bits.filter(Boolean).join(' · ');
    }
  }

  function ensureKeyboardIdxVisible() {
    const root = document.getElementById(ROOT_ID);
    const body = root && root.querySelector('[data-role="body"]');
    if (!body || keyboardIdx < 0) return;
    const top = keyboardIdx * ROW_H;
    if (top < body.scrollTop) body.scrollTop = top;
    else if (top + ROW_H > body.scrollTop + body.clientHeight) {
      body.scrollTop = top + ROW_H - body.clientHeight;
    }
    scrollTop = body.scrollTop;
  }

  function onKeyNav(e) {
    if (!popoverOpen) return;
    const list = filteredItems();
    syncKeyboardSelection(list);
    if (e.key === 'Escape') {
      keyboardIdx = -1;
      keyboardId = null;
      freezeOrder = false;
      displayIds = [];
      popoverOpen = false;
      render();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!list.length) return;
      freezeOrder = true;
      keyboardIdx = Math.min(list.length - 1, Math.max(0, keyboardIdx + 1));
      keyboardId = list[keyboardIdx] ? list[keyboardIdx].instrument_id : null;
      ensureKeyboardIdxVisible();
      renderList();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!list.length) return;
      freezeOrder = true;
      keyboardIdx = Math.max(0, keyboardIdx <= 0 ? 0 : keyboardIdx - 1);
      keyboardId = list[keyboardIdx] ? list[keyboardIdx].instrument_id : null;
      ensureKeyboardIdxVisible();
      renderList();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      // B3: require a still-present instrument_id — never fall through to another row.
      if (!keyboardId) return;
      const it = list.find((x) => x.instrument_id === keyboardId);
      if (!it) {
        keyboardId = null;
        keyboardIdx = -1;
        return;
      }
      onSelectInstrument(it);
    }
  }

  function botAvailablePairs() {
    const bot = activeBot();
    if (!bot) return [];
    return bot.availablePairs || bot.whitelist || [];
  }

  function botStrategyTf() {
    const bot = activeBot();
    if (capabilities && capabilities.bot_context) return capabilities.bot_context.strategy_timeframe;
    return (bot && bot.timeframe) || '1h';
  }

  function readonlyReason(it) {
    const ctx = capabilities && capabilities.bot_context;
    const tradingMode = ctx ? String(ctx.trading_mode).toLowerCase() : '';
    const pairs = botAvailablePairs();
    if (it.market_type === 'spot' && tradingMode === 'futures') {
      return '跨市场：现货预览（机器人当前是 U 本位合约）';
    }
    if (it.market_type === 'usdm' && tradingMode === 'spot') {
      return '跨市场：合约预览（机器人当前是现货）';
    }
    if (it.contract_type === 'delivery') {
      return '交割合约仅支持只读行情';
    }
    if (pairs.indexOf(it.pair) < 0) {
      return '不在当前策略交易对中，仅预览行情';
    }
    if (!it.has_strategy_data) {
      return '该标的暂无策略分析数据，仅预览行情';
    }
    return '只读行情预览';
  }

  function onSelectInstrument(it) {
    const pairs = botAvailablePairs();
    const bot = activeBot();
    const sameExchange =
      (
        (capabilities && capabilities.bot_context && capabilities.bot_context.exchange) ||
        ''
      ).toLowerCase() === 'binance';
    const tradingMode =
      capabilities && capabilities.bot_context
        ? String(capabilities.bot_context.trading_mode).toLowerCase()
        : '';
    const marketOk =
      sameExchange &&
      ((it.market_type === 'spot' && tradingMode === 'spot') ||
        (it.market_type === 'usdm' && tradingMode === 'futures'));
    const inNative = pairs.indexOf(it.pair) >= 0;
    const tf = botStrategyTf();
    const multi = isMultiPairMode();

    if (marketOk && inNative && it.has_strategy_data) {
      try {
        if (bot && Array.isArray(bot.plotMultiPairs)) {
          if (multi) {
            const cur = bot.plotMultiPairs.slice();
            const idx = cur.indexOf(it.pair);
            if (idx >= 0) cur.splice(idx, 1);
            else cur.push(it.pair);
            bot.plotMultiPairs = cur;
            closeReadonlyOverlay(false);
            // Keep popover open in multi-select mode.
            render();
            return;
          }
          if ('selectedPair' in bot) bot.selectedPair = it.pair;
          bot.plotMultiPairs = [it.pair];
        }
      } catch (e) {}
      closeReadonlyOverlay(false);
      popoverOpen = false;
      render();
      return;
    }

    // Cross-market / missing strategy data → readonly overlay.
    openReadonlyOverlay(it, tf);
    popoverOpen = false;
    render();
  }

  function findChartContainer() {
    // Mount overlay on the chart surface only — never a parent that also wraps
    // the pair toolbar / 行情 button (H6), and avoid ECharts internal div (N11).
    const refresh =
      document.querySelector('button[title="Refresh chart"]') ||
      document.querySelector('button[title="刷新图表"]');
    const rootBtn = document.getElementById(ROOT_ID);
    const wrapsToolbar = (el) =>
      !!((refresh && el.contains(refresh)) || (rootBtn && el.contains(rootBtn)));
    const canvases = document.querySelectorAll(
      'canvas, svg.echarts, div[_echarts_instance_], [class*="candle"] canvas'
    );
    let best = null;
    canvases.forEach((node) => {
      if (node.closest('#' + OVERLAY_ID)) return;
      let p = node.parentElement;
      let candidate = null;
      for (let i = 0; i < 8 && p; i++) {
        if (wrapsToolbar(p)) break;
        if (p.clientHeight > 200) {
          // Climb to highest chart host below toolbar so ECharts re-init won't wipe overlay.
          candidate = p;
        }
        p = p.parentElement;
      }
      if (candidate && (!best || candidate.clientHeight > best.clientHeight)) {
        best = candidate;
      }
    });
    if (best) return best;
    // Fallback for "No pair selected" (no canvas yet): sibling chart area next to toolbar.
    if (refresh) {
      let row = refresh.parentElement;
      for (let i = 0; i < 4 && row && row.parentElement; i++) {
        const sibs = row.parentElement.children;
        for (let j = 0; j < sibs.length; j++) {
          const s = sibs[j];
          if (s === row || wrapsToolbar(s)) continue;
          if (s.clientHeight > 180 && (!best || s.clientHeight > best.clientHeight)) best = s;
        }
        if (best) return best;
        row = row.parentElement;
      }
    }
    const nodes = document.querySelectorAll('[class*="candle"], [class*="Candle"], [class*="chart"]');
    nodes.forEach((n) => {
      if (n.closest('#' + OVERLAY_ID) || n.clientHeight <= 180 || wrapsToolbar(n)) return;
      if (!best || n.clientHeight > best.clientHeight) best = n;
    });
    return best;
  }

  function openReadonlyOverlay(it, fallbackTf) {
    const host = findChartContainer();
    if (!host) return;
    const bot = activeBot();
    if (bot && Array.isArray(bot.plotMultiPairs) && savedMultiPairs == null) {
      savedMultiPairs = bot.plotMultiPairs.slice();
    }
    readonlyInstrument = it;
    readonlyTf = fallbackTf && TIMEFRAMES.indexOf(fallbackTf) >= 0 ? fallbackTf : '1h';
    readonlyOpen = true;
    let overlay = document.getElementById(OVERLAY_ID);
    if (!overlay) {
      const style = getComputedStyle(host);
      if (style.position === 'static') host.style.position = 'relative';
      overlay = document.createElement('div');
      overlay.id = OVERLAY_ID;
      overlay.setAttribute('translate', 'no');
      host.appendChild(overlay);
    }
    const reason = readonlyReason(it);
    overlay.innerHTML =
      '<div class="ft-ro-bar">' +
      '<span class="ft-ro-tag">只读行情</span>' +
      '<span data-role="roid">' +
      escapeHtml(it.instrument_id) +
      '</span>' +
      (reason ? '<span class="ft-ro-why" title="' + escapeAttr(reason) + '">' + escapeHtml(reason) + '</span>' : '') +
      '<select data-role="tf">' +
      TIMEFRAMES.map(
        (t) =>
          '<option value="' + t + '"' + (t === readonlyTf ? ' selected' : '') + '>' + t + '</option>'
      ).join('') +
      '</select>' +
      '<span data-role="ts"></span>' +
      '<button type="button" data-role="retry">重试</button>' +
      '<button type="button" data-role="back">返回策略图</button></div>' +
      '<canvas data-role="cv"></canvas>';
    overlay.querySelector('[data-role="tf"]').addEventListener('change', (e) => {
      readonlyTf = e.target.value;
      resetCandleView('切换周期…');
      loadCandles(true);
    });
    overlay.querySelector('[data-role="retry"]').addEventListener('click', () => {
      // Allow manual retry after FreqUI refreshed the access token (H6 / N10).
      tryRecoverAuth();
      if (authDead) clearAuthDead();
      const btn = overlay.querySelector('[data-role="retry"]');
      if (btn && btn.disabled) return;
      loadCandles(true);
      startCandlePoll();
    });
    overlay.querySelector('[data-role="back"]').addEventListener('click', () => closeReadonlyOverlay(true));
    setupCanvas(overlay.querySelector('canvas'));
    resetCandleView('加载中…');
    loadCandles(true);
    startCandlePoll();
  }

  function currentCandleIdentity() {
    return (
      String(selectedBotId() || '') +
      '|' +
      String((readonlyInstrument && readonlyInstrument.instrument_id) || '') +
      '|' +
      String(readonlyTf || '')
    );
  }

  function resetCandleView(msg) {
    bumpCandleSeq();
    readonlyCandles = [];
    candleIdentity = '';
    candleReplaceOnce = true;
    candleLastSuccessAt = null;
    candleLoadMsg = msg || '加载中…';
    if (chartState) {
      chartState.cross = null;
      chartState.offset = 0;
    }
    // A1: clear stale timeframe timestamp immediately on chart identity change.
    const overlay = document.getElementById(OVERLAY_ID);
    const ts = overlay && overlay.querySelector('[data-role="ts"]');
    if (ts) ts.textContent = '';
    drawChart();
  }

  function updateCandleTs(data) {
    const overlay = document.getElementById(OVERLAY_ID);
    if (!overlay) return;
    const ts = overlay.querySelector('[data-role="ts"]');
    const retry = overlay.querySelector('[data-role="retry"]');
    if (data && data.last_success_at) candleLastSuccessAt = data.last_success_at;
    if (ts) {
      const showTs =
        data && data.is_stale && (data.last_success_at || candleLastSuccessAt)
          ? data.last_success_at || candleLastSuccessAt
          : data && data.fetched_at;
      ts.textContent =
        (data && data.is_stale ? '过期 · ' : '') +
        (data && data.error ? data.error + ' · ' : '') +
        (showTs ? new Date(showTs).toLocaleTimeString() : '');
    }
    if (retry) {
      const cooling = data && data.cooldown_until && data.cooldown_until > Date.now();
      // Keep retry clickable on authDead so a refreshed token can resume.
      retry.disabled = !!cooling;
      retry.title = authDead
        ? '凭据曾失效 — 点击将检测新 Token'
        : cooling
          ? '冷却中，请稍后再试'
          : '重试';
    }
  }

  function closeReadonlyOverlay(restore) {
    stopCandlePoll();
    bumpCandleSeq();
    const overlay = document.getElementById(OVERLAY_ID);
    if (overlay) overlay.remove();
    if (chartState) {
      if (chartState.ro) {
        try {
          chartState.ro.disconnect();
        } catch (e) {}
      }
      if (chartState.onMouseUp) {
        try {
          window.removeEventListener('mouseup', chartState.onMouseUp);
        } catch (e) {}
      }
    }
    chartState = null;
    readonlyOpen = false;
    readonlyInstrument = null;
    readonlyCandles = [];
    candleIdentity = '';
    candleReplaceOnce = false;
    candleLoadMsg = '';
    candleLastSuccessAt = null;
    if (restore && savedMultiPairs) {
      const bot = activeBot();
      try {
        if (bot && Array.isArray(bot.plotMultiPairs)) bot.plotMultiPairs = savedMultiPairs.slice();
      } catch (e) {}
    }
    savedMultiPairs = null;
  }

  function setupCanvas(cv) {
    if (!cv) return;
    // Tear down previous listeners / ResizeObserver before rebinding (M9).
    if (chartState) {
      if (chartState.ro) {
        try {
          chartState.ro.disconnect();
        } catch (e) {}
      }
      if (chartState.onMouseUp) {
        try {
          window.removeEventListener('mouseup', chartState.onMouseUp);
        } catch (e) {}
      }
    }
    let dragging = false;
    let lastX = 0;
    const onMouseUp = () => {
      dragging = false;
    };
    chartState = {
      cv,
      ctx: cv.getContext('2d'),
      scaleX: 1,
      offset: 0,
      cross: null,
      ro: null,
      onMouseUp,
    };
    const resize = () => {
      const parent = cv.parentElement;
      if (!parent || !chartState) return;
      const dpr = window.devicePixelRatio || 1;
      const w = parent.clientWidth;
      const h = Math.max(120, parent.clientHeight - 36);
      cv.width = Math.floor(w * dpr);
      cv.height = Math.floor(h * dpr);
      cv.style.width = w + 'px';
      cv.style.height = h + 'px';
      chartState.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawChart();
    };
    chartState.ro = new ResizeObserver(resize);
    chartState.ro.observe(cv.parentElement);
    resize();
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (!chartState) return;
      const factor = e.deltaY > 0 ? 0.9 : 1.1;
      chartState.scaleX = Math.min(8, Math.max(0.3, chartState.scaleX * factor));
      drawChart();
    });
    cv.addEventListener('mousedown', (e) => {
      dragging = true;
      lastX = e.clientX;
    });
    window.addEventListener('mouseup', onMouseUp);
    cv.addEventListener('mousemove', (e) => {
      if (!chartState) return;
      const rect = cv.getBoundingClientRect();
      chartState.cross = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      if (dragging) {
        chartState.offset += e.clientX - lastX;
        lastX = e.clientX;
      }
      drawChart();
    });
    cv.addEventListener('mouseleave', () => {
      if (!chartState) return;
      chartState.cross = null;
      drawChart();
    });
  }

  function drawChart() {
    if (!chartState || !chartState.ctx) return;
    const ctx = chartState.ctx;
    const cv = chartState.cv;
    const dpr = window.devicePixelRatio || 1;
    const w = cv.width / dpr;
    const h = cv.height / dpr;
    ctx.clearRect(0, 0, w, h);
    const data = readonlyCandles;
    if (!data.length) {
      ctx.fillStyle = isDark() ? '#aaa' : '#666';
      ctx.fillText(candleLoadMsg || '暂无K线数据', 16, 24);
      return;
    }
    const volH = Math.floor(h * 0.22);
    const mainH = h - volH - 8;
    const n = data.length;
    const candleW = Math.max(3, (w / n) * chartState.scaleX);
    const totalW = candleW * n;
    let x0 = w - totalW + chartState.offset;
    let min = Infinity;
    let max = -Infinity;
    let maxVol = 0;
    for (let i = 0; i < n; i++) {
      min = Math.min(min, data[i][3]);
      max = Math.max(max, data[i][2]);
      maxVol = Math.max(maxVol, data[i][5] || 0);
    }
    if (!(max > min)) {
      max = min + 1;
    }
    const pad = (max - min) * 0.05;
    min -= pad;
    max += pad;
    const yOf = (price) => ((max - price) / (max - min)) * (mainH - 10) + 5;
    for (let i = 0; i < n; i++) {
      const c = data[i];
      const x = x0 + i * candleW + candleW * 0.5;
      const up = c[4] >= c[1];
      ctx.strokeStyle = up ? '#0ecb81' : '#f6465d';
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.moveTo(x, yOf(c[2]));
      ctx.lineTo(x, yOf(c[3]));
      ctx.stroke();
      const y1 = yOf(Math.max(c[1], c[4]));
      const y2 = yOf(Math.min(c[1], c[4]));
      const bw = Math.max(1, candleW * 0.6);
      ctx.fillRect(x - bw / 2, y1, bw, Math.max(1, y2 - y1));
      if (maxVol > 0) {
        const vh = ((c[5] || 0) / maxVol) * (volH - 4);
        ctx.globalAlpha = 0.55;
        ctx.fillRect(x - bw / 2, h - vh, bw, vh);
        ctx.globalAlpha = 1;
      }
    }
    if (chartState.cross) {
      const { x, y } = chartState.cross;
      ctx.strokeStyle = isDark() ? '#666' : '#999';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
      ctx.setLineDash([]);
      const idx = Math.round((x - x0 - candleW * 0.5) / candleW);
      if (idx >= 0 && idx < n) {
        const c = data[idx];
        const label =
          'O ' +
          fmtNum(c[1]) +
          ' H ' +
          fmtNum(c[2]) +
          ' L ' +
          fmtNum(c[3]) +
          ' C ' +
          fmtNum(c[4]) +
          ' V ' +
          fmtNum(c[5], 2);
        ctx.fillStyle = isDark() ? 'rgba(0,0,0,.75)' : 'rgba(255,255,255,.9)';
        ctx.fillRect(8, 8, Math.min(w - 16, 420), 20);
        ctx.fillStyle = isDark() ? '#eee' : '#222';
        ctx.fillText(label, 12, 22);
      }
    }
  }

  async function loadCandles(force) {
    if (!readonlyInstrument) return;
    if (!canRequest()) {
      candleLoadMsg = authError || '当前机器人凭据失效，请重连';
      syncAuthError();
      syncOverlayAuth();
      drawChart();
      return;
    }
    const id = currentCandleIdentity();
    if (force || id !== candleIdentity) {
      readonlyCandles = [];
      candleIdentity = id;
      candleReplaceOnce = true;
      candleLastSuccessAt = null;
      candleLoadMsg = '加载中…';
      if (chartState) {
        chartState.cross = null;
        chartState.offset = 0;
      }
      const overlay = document.getElementById(OVERLAY_ID);
      const tsEl = overlay && overlay.querySelector('[data-role="ts"]');
      if (tsEl) tsEl.textContent = '';
      drawChart();
    }
    // A1: every in-flight request gets a unique seq so only the latest may apply.
    const seq = bumpCandleSeq();
    const botId = selectedBotId();
    try {
      const q =
        '/market_candles?instrument_id=' +
        encodeURIComponent(readonlyInstrument.instrument_id) +
        '&timeframe=' +
        encodeURIComponent(readonlyTf) +
        '&limit=300';
      const data = await apiFetch(q, 'candle', seq, botId);
      // Identity / seq may have changed while in-flight.
      if (id !== currentCandleIdentity() || seq !== candleSeq || botId !== selectedBotId()) {
        return;
      }
      const rows = data.data || [];
      if (candleReplaceOnce || !readonlyCandles.length) {
        readonlyCandles = rows.slice(-MAX_READONLY_CANDLES);
        candleReplaceOnce = false;
      } else {
        const map = {};
        readonlyCandles.forEach((r) => {
          map[r[0]] = r;
        });
        rows.forEach((r) => {
          map[r[0]] = r;
        });
        readonlyCandles = Object.keys(map)
          .map((k) => map[k])
          .sort((a, b) => a[0] - b[0])
          .slice(-MAX_READONLY_CANDLES);
      }
      candleLoadMsg = readonlyCandles.length ? '' : '暂无K线数据';
      updateCandleTs(data);
      syncOverlayAuth();
      drawChart();
    } catch (e) {
      if (e && e.stale) return;
      if (id === currentCandleIdentity() && seq === candleSeq) {
        candleLoadMsg = authDead
          ? authError || '当前机器人凭据失效，请重连'
          : (e && e.message) || '加载失败';
        // Keep empty on identity mismatch / init failure — do not keep old TF candles.
        if (candleReplaceOnce) {
          readonlyCandles = [];
        }
        updateCandleTs({
          is_stale: true,
          error: candleLoadMsg,
          last_success_at: candleLastSuccessAt,
          cooldown_until: null,
        });
        syncOverlayAuth();
        drawChart();
      }
    }
  }

  function startCandlePoll() {
    stopCandlePoll();
    candleTimer = setInterval(() => {
      if (document.hidden) return;
      if (!readonlyOpen) return;
      if (authDead) return;
      loadCandles(false);
    }, POLL_CANDLE_MS);
  }
  function stopCandlePoll() {
    if (candleTimer) clearInterval(candleTimer);
    candleTimer = null;
  }

  async function loadCapabilities() {
    // Independent capsSeq so tab/ticker bumps cannot abort capabilities (M9).
    if (!canRequest()) {
      syncAuthError();
      return false;
    }
    const seq = ++capsSeq;
    const botId = selectedBotId();
    try {
      // Use a dedicated kind that only checks botId via custom guard below.
      const auth = readAuthForSelectedBot();
      if (!auth) {
        markAuthDead(botId, 'list', listSeq, null, '当前机器人凭据失效，请重连');
        return false;
      }
      const res = await fetch(apiBase(auth) + '/market_capabilities', {
        headers: { Authorization: 'Bearer ' + auth.token, Accept: 'application/json' },
      });
      if (seq !== capsSeq || botId !== selectedBotId()) return false;
      if (res.status === 401) {
        markAuthDead(botId, 'list', listSeq, auth.token, '当前机器人凭据失效，请重连');
        return false;
      }
      if (!res.ok) {
        if (seq === capsSeq && botId === selectedBotId()) {
          capabilities = null;
          syncAuthError();
        }
        return false;
      }
      const capsData = await res.json();
      if (seq !== capsSeq || botId !== selectedBotId()) return false;
      capabilities = capsData;
      loadPrefs();
      syncAuthError();
      if (popoverOpen) {
        const root = document.getElementById(ROOT_ID);
        if (root) renderPopover(root);
      }
      return true;
    } catch (e) {
      if (seq === capsSeq && botId === selectedBotId()) {
        capabilities = null;
        syncAuthError();
      }
      return false;
    }
  }

  function marketCooling(mt) {
    const meta = tickerMetaByMarket[mt];
    return !!(meta && meta.cooldown_until && meta.cooldown_until > Date.now());
  }

  function applyTickerResult(mt, r) {
    tickerMetaByMarket[mt] = {
      is_stale: !!r.is_stale,
      error: r.error || null,
      last_success_at: r.last_success_at || null,
      cooldown_until: r.cooldown_until || null,
    };
    return r.items || [];
  }

  function syncItemsFromMarketCache() {
    if (activeTab === 'favorites') {
      const seen = new Set();
      const merged = [];
      itemsByMarket.usdm.concat(itemsByMarket.spot).forEach((it) => {
        if (seen.has(it.instrument_id)) return;
        seen.add(it.instrument_id);
        merged.push(it);
      });
      items = merged;
    } else {
      const mt = activeTab === 'spot' ? 'spot' : 'usdm';
      items = itemsByMarket[mt].slice();
    }
    if (!freezeOrder) displayIds = [];
  }

  async function loadTickers() {
    if (!canRequest()) {
      syncAuthError();
      renderList();
      return;
    }
    const seq = bumpListSeq();
    const botId = selectedBotId();
    const quote = activeTab === 'favorites' ? 'ALL' : quoteFilter;
    try {
      const jobs = [];
      if (activeTab === 'favorites') {
        if (forceTickerRefresh || !marketCooling('usdm')) {
          jobs.push({
            mt: 'usdm',
            path:
              '/market_tickers?source=binance&market_type=usdm&quote=ALL&include_bot_state=true',
          });
        }
        if (forceTickerRefresh || !marketCooling('spot')) {
          jobs.push({
            mt: 'spot',
            path:
              '/market_tickers?source=binance&market_type=spot&quote=ALL&include_bot_state=true',
          });
        }
      } else {
        const mt = activeTab === 'spot' ? 'spot' : 'usdm';
        if (!forceTickerRefresh && marketCooling(mt)) {
          syncItemsFromMarketCache();
          renderList();
          return;
        }
        jobs.push({
          mt,
          path:
            '/market_tickers?source=binance&market_type=' +
            mt +
            '&quote=' +
            encodeURIComponent(quote) +
            '&include_bot_state=true',
        });
      }
      if (!jobs.length) {
        syncItemsFromMarketCache();
        renderList();
        return;
      }
      // B4: allSettled so one market 503/network error cannot wipe the other.
      const settled = await Promise.allSettled(
        jobs.map(async (job) => {
          const r = await apiFetch(job.path, 'list', seq, botId);
          return { mt: job.mt, r };
        })
      );
      // Drop late responses after a newer loadTickers started.
      if (seq !== listSeq || botId !== selectedBotId()) return;

      const byMt = {
        spot: itemsByMarket.spot.slice(),
        usdm: itemsByMarket.usdm.slice(),
      };
      let anyStaleEmpty = false;
      settled.forEach((result, idx) => {
        const mt = jobs[idx].mt;
        if (result.status !== 'fulfilled') {
          const reason = result.reason;
          if (reason && reason.stale) return;
          // Mark this market errored; keep prior rows.
          const prev = tickerMetaByMarket[mt] || emptyTickerMeta();
          tickerMetaByMarket[mt] = {
            is_stale: true,
            error: (reason && reason.message) || 'upstream_error',
            last_success_at: prev.last_success_at,
            cooldown_until: prev.cooldown_until,
          };
          anyStaleEmpty = byMt[mt].length > 0;
          return;
        }
        const { r } = result.value;
        const rows = applyTickerResult(mt, r);
        if (
          rows.length === 0 &&
          byMt[mt].length > 0 &&
          (r.is_stale || r.error)
        ) {
          anyStaleEmpty = true;
          return;
        }
        byMt[mt] = rows;
        itemsByMarket[mt] = rows;
      });

      let merged;
      if (activeTab === 'favorites') {
        const seen = new Set();
        merged = [];
        byMt.usdm.concat(byMt.spot).forEach((it) => {
          if (seen.has(it.instrument_id)) return;
          seen.add(it.instrument_id);
          merged.push(it);
        });
      } else {
        const mt = activeTab === 'spot' ? 'spot' : 'usdm';
        merged = byMt[mt];
      }

      if (anyStaleEmpty && merged.length === 0 && items.length > 0) {
        forceTickerRefresh = false;
        syncAuthError();
        renderList();
        return;
      }
      items = merged;
      // R06: do not reshuffle while hovering / keyboard-navigating.
      if (!freezeOrder) {
        displayIds = [];
      }
      forceTickerRefresh = false;
      syncAuthError();
      renderList();
    } catch (e) {
      if (e && e.stale) return;
      syncAuthError();
      renderList();
    }
  }

  function startListPoll() {
    stopListPoll();
    listTimer = setInterval(() => {
      if (document.hidden || !popoverOpen) return;
      if (authDead) return;
      loadTickers();
    }, POLL_LIST_MS);
  }
  function stopListPoll() {
    if (listTimer) clearInterval(listTimer);
    listTimer = null;
  }

  function render() {
    ensureStyles();
    if (!isTradeChartRoute() || !hasLiveChartChrome()) {
      cleanup(false);
      return;
    }
    const stores = piniaStores();
    if (!stores || !stores.botStore) {
      cleanup(false);
      return;
    }
    const root = ensureRoot();
    if (!root) return;
    mounted = true;
    let btn = root.querySelector('.ft-ms-btn');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ft-ms-btn';
      btn.textContent = '行情';
      btn.addEventListener('click', () => {
        popoverOpen = !popoverOpen;
        if (popoverOpen) {
          // A2: same-bot token refresh clears authDead and resumes.
          tryRecoverAuth();
          if (!canRequest()) {
            syncAuthError();
            renderPopover(root);
            return;
          }
          bumpListSeq();
          forceTickerRefresh = true;
          resetListInteractionState();
          // Capabilities first (same seq); then tickers only if caps still current (A2).
          loadCapabilities().then((ok) => {
            if (ok && !authDead) loadTickers();
          });
          startListPoll();
        } else {
          stopListPoll();
        }
        renderPopover(root);
      });
      root.appendChild(btn);
    }
    renderPopover(root);
  }

  function cleanup(full) {
    stopListPoll();
    // Always stop candle polling when leaving chrome — even partial cleanup (M9).
    stopCandlePoll();
    if (full) {
      closeReadonlyOverlay(false);
      const root = document.getElementById(ROOT_ID);
      if (root) root.remove();
      mounted = false;
      popoverOpen = false;
    } else {
      closeReadonlyOverlay(false);
      const root = document.getElementById(ROOT_ID);
      if (root) root.remove();
      mounted = false;
      popoverOpen = false;
    }
  }

  function onBotChanged() {
    const botId = selectedBotId();
    if (botId === lastBotId) return;
    lastBotId = botId;
    prefsLoadedFor = null;
    bumpAllSeq();
    items = [];
    itemsByMarket = { spot: [], usdm: [] };
    displayIds = [];
    freezeOrder = false;
    hoverIdx = -1;
    keyboardIdx = -1;
    keyboardId = null;
    scrollTop = 0;
    capabilities = null;
    tickerMetaByMarket = { spot: emptyTickerMeta(), usdm: emptyTickerMeta() };
    clearAuthDead();
    closeReadonlyOverlay(false);
    stopListPoll();
    if (unsubPair) {
      try {
        unsubPair();
      } catch (e) {}
      unsubPair = null;
      unsubBotId = null;
    }
    watchSelectedPair();
    if (popoverOpen) {
      forceTickerRefresh = true;
      if (canRequest()) {
        loadCapabilities().then((ok) => {
          if (ok && !authDead) loadTickers();
        });
        startListPoll();
      } else {
        syncAuthError();
      }
    }
    render();
  }

  function watchSelectedBot() {
    const stores = piniaStores();
    if (!stores || !stores.botStore || typeof stores.botStore.$subscribe !== 'function') return;
    if (unsubSelectedBot) return;
    unsubSelectedBot = stores.botStore.$subscribe((_mut, state) => {
      const next = state && state.selectedBot != null ? state.selectedBot : null;
      if (next !== lastBotId) {
        onBotChanged();
      }
    });
  }

  function watchSelectedPair() {
    const bot = activeBot();
    if (!bot || !bot.$subscribe) return;
    // Subscribe once per bot identity; do not rebind every poll tick.
    if (unsubPair && unsubBotId === selectedBotId()) return;
    if (unsubPair) {
      try {
        unsubPair();
      } catch (e) {}
      unsubPair = null;
    }
    unsubBotId = selectedBotId();
    lastSelectedPair = bot.selectedPair == null ? '' : String(bot.selectedPair);
    unsubPair = bot.$subscribe((_mut, state) => {
      const next = state && state.selectedPair != null ? String(state.selectedPair) : '';
      if (next !== lastSelectedPair) {
        lastSelectedPair = next;
        // Do NOT restore savedMultiPairs — sidebar click already updated native chart.
        if (readonlyOpen) closeReadonlyOverlay(false);
      }
    });
  }

  function onDocClickCapture(e) {
    const root = document.getElementById(ROOT_ID);
    // Close popover on outside click (keep focus inside search).
    if (popoverOpen && root && !root.contains(e.target)) {
      const overlay = document.getElementById(OVERLAY_ID);
      if (!(overlay && overlay.contains(e.target))) {
        popoverOpen = false;
        stopListPoll();
        renderPopover(root);
      }
    }
    if (!readonlyOpen) return;
    const overlay = document.getElementById(OVERLAY_ID);
    if (overlay && overlay.contains(e.target)) return;
    if (root && root.contains(e.target)) return;
    // B1: FreqUI v3.3.1 sidebar pairs are <li button=""> (role=null) inside
    // div[role=tabpanel]; also match trade/pair rows and li[role=button].
    // Same-pair re-click must exit readonly even when selectedPair does not change.
    const row = e.target.closest(
      [
        'tr[class*="trade"]',
        'tr[class*="pair"]',
        '[class*="open-trade"]',
        '[class*="OpenTrade"]',
        '[class*="pairlist"] tr',
        '[class*="PairList"] li',
        '[class*="pair-list"] li',
        '.trade-row',
        '.pair-row',
        'li[button]',
        'div[role="tabpanel"] li[button]',
        'div[role="tabpanel"] li',
        'aside li[role="button"]',
        'aside li[button]',
        'nav li[role="button"]',
        'li[role="button"]',
        '[class*="sidebar"] li',
        '[class*="Sidebar"] li',
      ].join(', ')
    );
    if (!row) return;
    if (row.closest('#' + ROOT_ID) || row.closest('#' + OVERLAY_ID)) return;
    const chart = findChartContainer();
    if (chart && chart.contains(row)) return;
    // Ignore top app chrome / generic nav that is not a list item near pairs.
    if (row.closest('header, .v-app-bar, .v-toolbar, [class*="AppBar"]')) return;
    if (readonlyOpen) closeReadonlyOverlay(false);
  }

  function onVisibility() {
    if (!document.hidden && readonlyOpen && !authDead) loadCandles(false);
  }

  function onRouteChange() {
    if (!isTradeChartRoute()) {
      cleanup(true);
      return;
    }
    render();
    watchSelectedBot();
    watchSelectedPair();
  }

  function onStorage(e) {
    if (!e || e.key !== 'ftAuthLoginInfo') return;
    // FreqUI token refresh writes localStorage — resume polling (H6).
    if (tryRecoverAuth()) {
      if (popoverOpen) startListPoll();
      if (readonlyOpen) startCandlePoll();
    }
  }

  function boot() {
    lastBotId = selectedBotId();
    render();
    watchSelectedBot();
    watchSelectedPair();
    window.addEventListener('hashchange', onRouteChange);
    window.addEventListener('popstate', onRouteChange);
    window.addEventListener('storage', onStorage);
    document.addEventListener('click', onDocClickCapture, true);
    document.addEventListener('visibilitychange', onVisibility);
    // Interval is a recovery fallback; primary bot-switch is Pinia $subscribe.
    setInterval(() => {
      ensureStyles();
      onBotChanged();
      watchSelectedBot();
      // Same-tab token refresh does not fire window 'storage' event (N10).
      if (authDead && tryRecoverAuth()) {
        if (popoverOpen) {
          loadTickers();
          startListPoll();
        }
        if (readonlyOpen) {
          loadCandles(false);
          startCandlePoll();
        }
      }
      if (isTradeChartRoute() && hasLiveChartChrome()) {
        if (!mounted) {
          render();
          watchSelectedPair();
        }
      } else if (mounted && (!isTradeChartRoute() || !hasLiveChartChrome())) {
        cleanup(true);
      }
    }, 1500);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

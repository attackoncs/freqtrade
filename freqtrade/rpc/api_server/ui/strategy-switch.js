/**
 * Chart-header controls: strategy + timeframe for dry-run & live trading.
 * Pair viewing stays on FreqUI's native right-side dropdown (chart only).
 */
(function () {
  const API = '/api/v1';
  const WRAP_ID = 'ft-strategy-switch-inline';
  const TF_OPTIONS = ['1s', '1m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '12h', '1d'];
  const LABEL_RE = /^[\w.]{1,80}\s\|\s[0-9]+[smhdwM]$/;

  let refreshing = false;
  let authDead = false;
  let authDeadBotId = null;
  let authDeadToken = null;
  let pollTimer = null;
  let unsubBot = null;
  let boundBotId = null;
  let boundApiUrl = null;
  let boundRunmode = null;
  let hiddenLabelSpan = null;
  let tfTouched = false;
  let metaSeq = 0;
  let editSeq = 0;
  /** @type {number[]} */
  let refreshTimers = [];
  /** @type {Record<string, string>} */
  const webserverBots = Object.create(null);
  /** @type {Record<string, Record<string, any>>} */
  const strategyMetaByBot = {};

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

  function selectedBotId() {
    const stores = piniaStores();
    return stores && stores.botStore ? stores.botStore.selectedBot : null;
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

  function readAuthForSelectedBot() {
    const botId = selectedBotId();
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
        botId: botId,
        token: token,
        apiUrl: (info.apiUrl || info.url || '').replace(/\/$/, ''),
        botName: info.botName || info.name || botId,
        dryRun: !!(bot && (bot.botState ? bot.botState.dry_run : bot.dry_run)),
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

  function metaStore(botId) {
    if (!botId) return {};
    if (!strategyMetaByBot[botId]) strategyMetaByBot[botId] = {};
    return strategyMetaByBot[botId];
  }

  function clearMetaForBot(botId) {
    if (botId) delete strategyMetaByBot[botId];
  }

  function tryRecoverAuth() {
    if (!authDead) return true;
    const auth = readAuthForSelectedBot();
    if (!auth) return false;
    if (auth.botId !== authDeadBotId || auth.token !== authDeadToken) {
      authDead = false;
      authDeadBotId = null;
      authDeadToken = null;
      return true;
    }
    return false;
  }

  async function apiFetch(path, options, pinnedAuth) {
    const auth = pinnedAuth || readAuthForSelectedBot();
    if (!auth || !auth.token) throw new Error('请先登录当前机器人');
    const headers = Object.assign(
      { 'Content-Type': 'application/json', Authorization: 'Bearer ' + auth.token },
      (options && options.headers) || {}
    );
    const res = await fetch(apiBase(auth) + path, Object.assign({}, options, { headers }));
    if (res.status === 401) {
      authDead = true;
      authDeadBotId = auth.botId;
      authDeadToken = auth.token;
      throw new Error('鉴权失效（401），已暂停自动刷新；重新登录后自动恢复');
    }
    if (!res.ok) {
      let detail = res.statusText;
      try {
        const body = await res.json();
        detail = body.detail || body.error || JSON.stringify(body);
      } catch (e) {}
      throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail));
    }
    return res.json();
  }

  function isTradeLikeRoute() {
    // FreqUI v3.3.1 uses HTML5 History — evaluate pathname or active hash cleanly.
    const path = (location.pathname || '').toLowerCase().replace(/\/+$/, '') || '/';
    const hash = (location.hash || '').toLowerCase();
    const route = hash && hash !== '#' && hash !== '#/' ? hash : path;
    if (/\/(backtest|graph|pairlist_config|settings|logs)(?:\/|$)/.test(route)) return false;
    return route === '/' || /\/(trade|dashboard|open_trades)(?:\/|$)/.test(route);
  }

  function isWebserverMode(show) {
    if (!show) return false;
    const mode = String(show.runmode || show.runMode || '').toLowerCase();
    return mode === 'webserver';
  }

  function findStrategyLabelSpan() {
    const spans = document.querySelectorAll('span');
    for (let i = 0; i < spans.length; i++) {
      const s = spans[i];
      if (s.closest('#' + WRAP_ID)) continue;
      const t = (s.textContent || '').replace(/\s+/g, ' ').trim();
      if (LABEL_RE.test(t)) return s;
    }
    return null;
  }

  function ensureStyles() {
    if (document.getElementById('ft-ss-style')) return;
    const style = document.createElement('style');
    style.id = 'ft-ss-style';
    style.textContent =
      '#' +
      WRAP_ID +
      '{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;max-width:100%}' +
      '#' +
      WRAP_ID +
      ' select{padding:2px 6px;border-radius:4px;border:1px solid #555;' +
      'background:#1a1d24;color:#eee;font:inherit}' +
      '#' +
      WRAP_ID +
      ' #ft-ss-select{min-width:150px;max-width:240px}' +
      '#' +
      WRAP_ID +
      ' #ft-ss-tf{min-width:70px}' +
      '#' +
      WRAP_ID +
      ' button{padding:2px 8px;border-radius:4px;border:0;background:#3b82f6;color:#fff;' +
      'cursor:pointer;font:inherit;white-space:nowrap}' +
      '#' +
      WRAP_ID +
      ' button:disabled{opacity:.5;cursor:not-allowed}' +
      '#' +
      WRAP_ID +
      ' .ft-ss-hint{font-size:11px;color:#fbbf24;max-width:280px;line-height:1.3}' +
      '#' +
      WRAP_ID +
      ' .ft-ss-status{font-size:12px;opacity:.9;max-width:320px;line-height:1.3}' +
      '#' +
      WRAP_ID +
      ' label.ft-ss-lab{opacity:.75;font-size:12px}';
    document.head.appendChild(style);
  }

  function fillSelect(select, values, current) {
    const frag = document.createDocumentFragment();
    values.forEach(function (n) {
      const opt = document.createElement('option');
      opt.value = n;
      opt.textContent = n;
      if (n === current) opt.selected = true;
      frag.appendChild(opt);
    });
    select.replaceChildren(frag);
  }

  function updateHint() {
    const strat = document.getElementById('ft-ss-select');
    const tf = document.getElementById('ft-ss-tf');
    const hint = document.getElementById('ft-ss-hint');
    if (!strat || !tf || !hint) return;
    const botId = selectedBotId();
    const meta = metaStore(botId)[strat.value] || {};
    const defTf = meta.timeframe;
    if (defTf && tf.value && tf.value !== defTf) {
      hint.textContent =
        '提示：策略代码默认周期为 ' + defTf + '，你选的 ' + tf.value + ' 将覆盖策略内写死的周期。';
    } else if (defTf) {
      hint.textContent =
        '策略默认周期：' + defTf + (meta.timeframe_in_strategy ? '（代码内写死）' : '');
    } else {
      hint.textContent = '';
    }
  }

  async function loadMeta(name, seq) {
    if (!name) return null;
    const botId = selectedBotId();
    const store = metaStore(botId);
    if (store[name] && store[name]._loaded) return store[name];
    try {
      const meta = await apiFetch('/strategy_meta/' + encodeURIComponent(name));
      if (seq != null && seq !== metaSeq) return null;
      if (botId !== selectedBotId()) return null;
      store[name] = Object.assign({ _loaded: true }, meta);
      return store[name];
    } catch (e) {
      if (seq != null && seq !== metaSeq) return null;
      if (botId !== selectedBotId()) return null;
      // Do not permanently poison cache on transient load failure.
      return { timeframe: null };
    }
  }

  async function onStrategyChange() {
    const strat = document.getElementById('ft-ss-select');
    const tf = document.getElementById('ft-ss-tf');
    if (!strat || !tf) return;
    cancelRefreshTimers();
    editSeq += 1;
    tfTouched = false;
    const seq = ++metaSeq;
    const selected = strat.value;
    const meta = await loadMeta(selected, seq);
    if (!meta || seq !== metaSeq) return;
    if (strat.value !== selected) return;
    if (!tfTouched && meta.timeframe) {
      if (
        ![...tf.options].some(function (o) {
          return o.value === meta.timeframe;
        })
      ) {
        const opt = document.createElement('option');
        opt.value = meta.timeframe;
        opt.textContent = meta.timeframe;
        tf.appendChild(opt);
      }
      tf.value = meta.timeframe;
    }
    updateHint();
  }

  function mountInline(labelSpan, names, current, timeframe) {
    ensureStyles();
    let wrap = document.getElementById(WRAP_ID);
    if (!wrap) {
      wrap = document.createElement('span');
      wrap.id = WRAP_ID;
      wrap.setAttribute('translate', 'no');

      const lab1 = document.createElement('label');
      lab1.className = 'ft-ss-lab';
      lab1.textContent = '策略';
      const select = document.createElement('select');
      select.id = 'ft-ss-select';
      select.title = '交易策略';
      const lab2 = document.createElement('label');
      lab2.className = 'ft-ss-lab';
      lab2.textContent = '周期';
      const tf = document.createElement('select');
      tf.id = 'ft-ss-tf';
      tf.title = 'K线周期';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'ft-ss-apply';
      btn.textContent = '切换并重载';
      const hint = document.createElement('span');
      hint.className = 'ft-ss-hint';
      hint.id = 'ft-ss-hint';
      const status = document.createElement('span');
      status.className = 'ft-ss-status';
      status.id = 'ft-ss-status';

      wrap.append(lab1, select, lab2, tf, btn, hint, status);
      hiddenLabelSpan = labelSpan;
      labelSpan.style.display = 'none';
      labelSpan.parentNode.insertBefore(wrap, labelSpan);
      btn.addEventListener('click', onApply);
      select.addEventListener('change', onStrategyChange);
      tf.addEventListener('change', function () {
        cancelRefreshTimers();
        editSeq += 1;
        tfTouched = true;
        updateHint();
      });
    }

    const select = wrap.querySelector('#ft-ss-select');
    const tf = wrap.querySelector('#ft-ss-tf');
    // Skip clobbering select values while user is actively interacting.
    const editing =
      document.activeElement === select || document.activeElement === tf;
    if (!editing || !boundBotId) {
      tfTouched = false;
      const namesCopy = names.slice();
      if (current && namesCopy.indexOf(current) === -1) namesCopy.push(current);
      fillSelect(select, namesCopy, current);

      const tfs = TF_OPTIONS.slice();
      if (timeframe && tfs.indexOf(timeframe) === -1) tfs.unshift(timeframe);
      fillSelect(tf, tfs, timeframe);
    }

    updateHint();
    return wrap;
  }

  function hideWrap() {
    const wrap = document.getElementById(WRAP_ID);
    if (wrap) wrap.style.display = 'none';
    if (hiddenLabelSpan) hiddenLabelSpan.style.display = '';
  }

  function cancelRefreshTimers() {
    refreshTimers.forEach(function (t) {
      clearTimeout(t);
    });
    refreshTimers = [];
  }

  async function onApply() {
    const select = document.getElementById('ft-ss-select');
    const tf = document.getElementById('ft-ss-tf');
    const btn = document.getElementById('ft-ss-apply');
    const status = document.getElementById('ft-ss-status');
    if (!select || !btn) return;

    const authAtOpen = readAuthForSelectedBot();
    if (!authAtOpen) {
      if (status) status.textContent = '请先登录当前机器人';
      return;
    }
    const baseAtOpen = apiBase(authAtOpen);
    const modeAtOpen = authAtOpen.dryRun ? 'dry_run' : 'live';
    if (
      boundBotId !== authAtOpen.botId ||
      boundApiUrl !== baseAtOpen ||
      boundRunmode !== modeAtOpen
    ) {
      if (status) status.textContent = '目标机器人或地址已变化，正在刷新表单…';
      refresh();
      return;
    }
    const strategy = select.value;
    const timeframe = tf ? tf.value : null;
    if (!strategy) return;

    const botId = authAtOpen.botId;
    const bot = activeBot();
    const meta = metaStore(botId)[strategy] || {};
    const modeLabel = authAtOpen.dryRun ? '模拟盘' : '实盘';
    const curState = (bot && bot.botState && bot.botState.state) || '当前状态';
    const openCount =
      bot && Array.isArray(bot.openTrades) ? bot.openTrades.length : null;
    let msg =
      '切换机器人「' +
      authAtOpen.botName +
      '」（' +
      modeLabel +
      ' · ' +
      baseAtOpen +
      '）到策略「' +
      strategy +
      '」/ ' +
      timeframe +
      ' 并重载？\n（会真正重载策略代码）';
    if (meta.timeframe && timeframe && timeframe !== meta.timeframe) {
      msg +=
        '\n\n注意：策略代码默认周期为 ' +
        meta.timeframe +
        '，将用配置覆盖为 ' +
        timeframe +
        '。';
    }
    msg += '\n\n重载将保持当前运行状态（' + curState + '）。';
    if (openCount != null && openCount > 0) {
      msg += '\n当前有 ' + openCount + ' 笔持仓，重载后将由新策略管理出场。';
    } else {
      msg += '\n若有未平持仓，重载后将由新策略管理出场。';
    }
    if (!confirm(msg)) return;

    // Re-verify botId, normalized apiUrl, and run mode after confirm (T5).
    const authAtSubmit = readAuthForSelectedBot();
    const baseAtSubmit = authAtSubmit ? apiBase(authAtSubmit) : null;
    const modeAtSubmit = authAtSubmit ? (authAtSubmit.dryRun ? 'dry_run' : 'live') : null;
    if (
      !authAtSubmit ||
      authAtSubmit.botId !== botId ||
      baseAtSubmit !== baseAtOpen ||
      modeAtSubmit !== modeAtOpen
    ) {
      if (status) status.textContent = '目标机器人、地址或运行模式已变更，已取消切换';
      refresh();
      return;
    }

    btn.disabled = true;
    cancelRefreshTimers();
    if (status) status.textContent = '切换中…';
    try {
      // Do not send pair_whitelist — chart pair selector on the right is view-only.
      const body = { strategy: strategy, timeframe: timeframe };
      const res = await apiFetch(
        '/strategy/switch',
        { method: 'POST', body: JSON.stringify(body) },
        authAtSubmit
      );
      authDead = false;
      authDeadBotId = null;
      authDeadToken = null;
      if (status) status.textContent = res.status || '已重载';
      scheduleRefresh(2800);
      scheduleRefresh(6000);
      scheduleRefresh(12000);
    } catch (e) {
      if (status) status.textContent = String(e.message || e);
    } finally {
      btn.disabled = false;
    }
  }

  function scheduleRefresh(delayMs) {
    const id = setTimeout(function () {
      refresh();
    }, delayMs);
    refreshTimers.push(id);
  }

  function invalidateChangedTarget(auth) {
    if (!boundBotId) return;
    if (
      auth && boundBotId === auth.botId && boundApiUrl === apiBase(auth) &&
      boundRunmode === (auth.dryRun ? 'dry_run' : 'live')
    ) return;
    clearMetaForBot(boundBotId);
    cancelRefreshTimers();
    metaSeq += 1;
    boundBotId = boundApiUrl = boundRunmode = null;
    const select = document.getElementById('ft-ss-select');
    if (select) select.replaceChildren();
  }

  async function refresh() {
    tryRecoverAuth();
    if (authDead || !isTradeLikeRoute() || refreshing) return;
    const auth = readAuthForSelectedBot();
    if (!auth) return;
    invalidateChangedTarget(auth);
    const nextBase = apiBase(auth);
    const bot = activeBot();
    if ((bot && bot.isWebserverMode === true) || webserverBots[auth.botId] === nextBase) {
      hideWrap();
      return;
    }

    refreshing = true;
    try {
      if (!findStrategyLabelSpan()) return;
      const editsAtStart = editSeq;

      const [list, show] = await Promise.all([
        apiFetch('/strategies', null, auth),
        apiFetch('/show_config', null, auth),
      ]);
      const latest = readAuthForSelectedBot();
      if (!latest || latest.botId !== auth.botId || apiBase(latest) !== nextBase) return;
      if (isWebserverMode(show)) {
        invalidateChangedTarget(null);
        webserverBots[auth.botId] = nextBase;
        hideWrap();
        return;
      }
      if (show.dry_run !== latest.dryRun) {
        invalidateChangedTarget(null);
        return;
      }
      if (editsAtStart !== editSeq || !isTradeLikeRoute()) return;

      const names = (list.strategies || []).map(function (s) {
        return typeof s === 'string' ? s : s.name;
      });
      const current = show.strategy || '';
      const timeframe = show.timeframe || '';

      const targetLabel = findStrategyLabelSpan();
      if (!targetLabel) return;
      mountInline(targetLabel, names, current, timeframe);
      // Only a populated form may submit to this endpoint.
      if (!boundBotId) document.getElementById('ft-ss-status').textContent = '';
      boundBotId = auth.botId;
      boundApiUrl = nextBase;
      boundRunmode = show.dry_run ? 'dry_run' : 'live';
      if (current) await loadMeta(current, metaSeq);
      updateHint();
    } catch (e) {
      const status = document.getElementById('ft-ss-status');
      if (status) status.textContent = String(e.message || e);
      else console.warn('[ft-strategy-switch]', e);
    } finally {
      refreshing = false;
    }
  }

  function tick() {
    watchBotSelection();
    tryRecoverAuth();
    if (authDead) return;
    if (!isTradeLikeRoute()) {
      hideWrap();
      return;
    }
    const auth = readAuthForSelectedBot();
    if (!auth) return;
    invalidateChangedTarget(auth);
    const bot = activeBot();
    if ((bot && bot.isWebserverMode === true) || webserverBots[auth.botId] === apiBase(auth)) {
      hideWrap();
      return;
    }

    const wrap = document.getElementById(WRAP_ID);
    if (wrap) {
      wrap.style.display = 'inline-flex';
      if (hiddenLabelSpan) hiddenLabelSpan.style.display = 'none';
    }
    if (!document.getElementById(WRAP_ID) || !document.querySelector('#ft-ss-select option')) {
      refresh();
    }
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function watchBotSelection() {
    if (unsubBot) return;
    try {
      const stores = piniaStores();
      if (!stores || !stores.botStore || typeof stores.botStore.$subscribe !== 'function') return;
      unsubBot = stores.botStore.$subscribe(function (_mut, state) {
        const nextId = state && state.selectedBot != null ? state.selectedBot : null;
        if (nextId !== boundBotId) {
          tryRecoverAuth();
          tick();
        }
      });
    } catch (e) {}
  }

  function boot() {
    const old = document.getElementById('ft-strategy-switch-panel');
    if (old) old.remove();
    tick();
    window.addEventListener('hashchange', function () {
      setTimeout(tick, 300);
    });
    window.addEventListener('popstate', function () {
      setTimeout(tick, 300);
    });
    // Detect History API navigations inside FreqUI.
    const wrapHistory = function (name) {
      const orig = history[name];
      if (typeof orig !== 'function') return;
      history[name] = function () {
        const ret = orig.apply(this, arguments);
        setTimeout(tick, 300);
        return ret;
      };
    };
    wrapHistory('pushState');
    wrapHistory('replaceState');

    stopPolling();
    pollTimer = setInterval(tick, 2500);
    watchBotSelection();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

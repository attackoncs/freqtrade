/**
 * Chart-header controls: strategy + timeframe for dry-run & live trading.
 * Pair viewing stays on FreqUI's native right-side dropdown (chart only).
 */
(function () {
  const API = '/api/v1';
  const WRAP_ID = 'ft-strategy-switch-inline';
  const TF_OPTIONS = ['1m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '12h', '1d'];
  let refreshing = false;
  const strategyMeta = {};

  function readAuth() {
    try {
      const raw = localStorage.getItem('ftAuthLoginInfo');
      if (!raw) return null;
      const all = JSON.parse(raw);
      const selected = localStorage.getItem('ftSelectedBot');
      const bot =
        (selected && all[selected]) ||
        Object.values(all).find((b) => b && (b.accessToken || b.access_token));
      if (!bot) return null;
      return {
        token: bot.accessToken || bot.access_token || '',
        apiUrl: (bot.apiUrl || bot.url || '').replace(/\/$/, ''),
      };
    } catch (e) {
      return null;
    }
  }

  function apiBase(auth) {
    if (auth && auth.apiUrl && !String(auth.apiUrl).includes(location.host)) {
      return auth.apiUrl + API;
    }
    return API;
  }

  async function apiFetch(path, options) {
    const auth = readAuth();
    if (!auth || !auth.token) throw new Error('请先登录');
    const headers = Object.assign(
      { 'Content-Type': 'application/json', Authorization: 'Bearer ' + auth.token },
      (options && options.headers) || {}
    );
    const res = await fetch(apiBase(auth) + path, Object.assign({}, options, { headers }));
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
    const h = location.hash || '';
    return (
      h.includes('/trade') ||
      h.includes('/dashboard') ||
      h.includes('/open_trades') ||
      h.includes('/graph') ||
      h === '' ||
      h === '#/'
    );
  }

  function findStrategyLabelSpan() {
    const spans = document.querySelectorAll('span');
    for (let i = 0; i < spans.length; i++) {
      const s = spans[i];
      if (s.closest('#' + WRAP_ID)) continue;
      const t = (s.textContent || '').replace(/\s+/g, ' ').trim();
      if (/^[A-Za-z][\w.]{2,80}\s\|\s[0-9]+[mhdwM]$/.test(t)) return s;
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

  function updateHint() {
    const strat = document.getElementById('ft-ss-select');
    const tf = document.getElementById('ft-ss-tf');
    const hint = document.getElementById('ft-ss-hint');
    if (!strat || !tf || !hint) return;
    const meta = strategyMeta[strat.value] || {};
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

  async function loadMeta(name) {
    if (!name) return;
    if (strategyMeta[name] && strategyMeta[name]._loaded) return strategyMeta[name];
    try {
      const meta = await apiFetch('/strategy_meta/' + encodeURIComponent(name));
      strategyMeta[name] = Object.assign({ _loaded: true }, meta);
      return strategyMeta[name];
    } catch (e) {
      strategyMeta[name] = { _loaded: true, timeframe: null };
      return strategyMeta[name];
    }
  }

  async function onStrategyChange() {
    const strat = document.getElementById('ft-ss-select');
    const tf = document.getElementById('ft-ss-tf');
    if (!strat || !tf) return;
    const meta = await loadMeta(strat.value);
    if (meta && meta.timeframe) {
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
      wrap.innerHTML =
        '<label class="ft-ss-lab">策略</label>' +
        '<select id="ft-ss-select" title="交易策略"></select>' +
        '<label class="ft-ss-lab">周期</label>' +
        '<select id="ft-ss-tf" title="K线周期"></select>' +
        '<button type="button" id="ft-ss-apply">切换并重载</button>' +
        '<span class="ft-ss-hint" id="ft-ss-hint"></span>' +
        '<span class="ft-ss-status" id="ft-ss-status"></span>';
      labelSpan.style.display = 'none';
      labelSpan.parentNode.insertBefore(wrap, labelSpan);
      wrap.querySelector('#ft-ss-apply').addEventListener('click', onApply);
      wrap.querySelector('#ft-ss-select').addEventListener('change', onStrategyChange);
      wrap.querySelector('#ft-ss-tf').addEventListener('change', updateHint);
    }

    const select = wrap.querySelector('#ft-ss-select');
    const tf = wrap.querySelector('#ft-ss-tf');

    select.innerHTML = names
      .map(function (n) {
        return (
          '<option value="' +
          n.replace(/"/g, '&quot;') +
          '"' +
          (n === current ? ' selected' : '') +
          '>' +
          n +
          '</option>'
        );
      })
      .join('');
    if (current && names.indexOf(current) === -1) {
      const opt = document.createElement('option');
      opt.value = current;
      opt.textContent = current;
      opt.selected = true;
      select.appendChild(opt);
    }

    const tfs = TF_OPTIONS.slice();
    if (timeframe && tfs.indexOf(timeframe) === -1) tfs.unshift(timeframe);
    tf.innerHTML = tfs
      .map(function (t) {
        return (
          '<option value="' +
          t +
          '"' +
          (t === timeframe ? ' selected' : '') +
          '>' +
          t +
          '</option>'
        );
      })
      .join('');

    updateHint();
    return wrap;
  }

  async function onApply() {
    const select = document.getElementById('ft-ss-select');
    const tf = document.getElementById('ft-ss-tf');
    const btn = document.getElementById('ft-ss-apply');
    const status = document.getElementById('ft-ss-status');
    if (!select || !btn) return;
    const strategy = select.value;
    const timeframe = tf ? tf.value : null;
    if (!strategy) return;
    const meta = strategyMeta[strategy] || {};
    let msg =
      '切换到「' + strategy + '」/ ' + timeframe + ' 并重载机器人？\n（会真正重载策略代码）';
    if (meta.timeframe && timeframe && timeframe !== meta.timeframe) {
      msg +=
        '\n\n注意：策略代码默认周期为 ' +
        meta.timeframe +
        '，将用配置覆盖为 ' +
        timeframe +
        '。';
    }
    if (!confirm(msg)) return;
    btn.disabled = true;
    if (status) status.textContent = '切换中…';
    try {
      // Do not send pair_whitelist — chart pair selector on the right is view-only;
      // trading whitelist stays as configured.
      const body = { strategy: strategy, timeframe: timeframe };
      const res = await apiFetch('/strategy/switch', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      if (status) status.textContent = res.status || '已重载';
      setTimeout(refresh, 2800);
    } catch (e) {
      if (status) status.textContent = String(e.message || e);
    } finally {
      btn.disabled = false;
    }
  }

  async function refresh() {
    if (!isTradeLikeRoute() || !readAuth() || refreshing) return;
    refreshing = true;
    try {
      const label = findStrategyLabelSpan();
      if (!label && !document.getElementById(WRAP_ID)) return;

      const [list, show] = await Promise.all([
        apiFetch('/strategies'),
        apiFetch('/show_config'),
      ]);
      const names = (list.strategies || []).map(function (s) {
        return typeof s === 'string' ? s : s.name;
      });
      const current = show.strategy || '';
      const timeframe = show.timeframe || '';

      if (label) {
        mountInline(label, names, current, timeframe);
      }
      if (current) await loadMeta(current);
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
    if (!isTradeLikeRoute()) {
      const wrap = document.getElementById(WRAP_ID);
      if (wrap) wrap.style.display = 'none';
      return;
    }
    const wrap = document.getElementById(WRAP_ID);
    if (wrap) wrap.style.display = 'inline-flex';
    if (!document.getElementById(WRAP_ID) || !document.querySelector('#ft-ss-select option')) {
      refresh();
    }
  }

  function boot() {
    const old = document.getElementById('ft-strategy-switch-panel');
    if (old) old.remove();
    tick();
    window.addEventListener('hashchange', function () {
      setTimeout(tick, 300);
    });
    setInterval(tick, 2500);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

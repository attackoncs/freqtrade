/**
 * Chromium regression for market-selector.js (review2 A1/A2/B1–B4).
 *
 * Uses system Chromium + playwright-core. Loads the real script via the harness.
 *
 * Run:
 *   node tests/rpc/test_market_selector_chromium.mjs
 *
 * Optional: CHROMIUM_PATH=/usr/bin/chromium-browser
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const FIXTURE = path.join(__dirname, 'fixtures/market_selector_harness.html');
const SCRIPT = path.join(ROOT, 'freqtrade/rpc/api_server/ui/market-selector.js');
const CHROMIUM =
  process.env.CHROMIUM_PATH ||
  (fs.existsSync('/usr/bin/chromium-browser') ? '/usr/bin/chromium-browser' : 'chromium');

const results = [];
function ok(name, cond, detail) {
  results.push({ name, pass: !!cond, detail: detail || '' });
  const mark = cond ? 'PASS' : 'FAIL';
  console.log(`[${mark}] ${name}${detail ? ' — ' + detail : ''}`);
}

function contentType(p) {
  if (p.endsWith('.js')) return 'application/javascript; charset=utf-8';
  if (p.endsWith('.html')) return 'text/html; charset=utf-8';
  return 'application/octet-stream';
}

async function startServer() {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent((req.url || '/').split('?')[0]);
    let file;
    if (url === '/' || url.endsWith('market_selector_harness.html')) file = FIXTURE;
    else if (url === '/market-selector.js' || url.endsWith('/market-selector.js')) file = SCRIPT;
    else {
      res.writeHead(404);
      res.end('not found ' + url);
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType(file), 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  return { server, base: `http://127.0.0.1:${port}` };
}

async function waitForMsBtn(page) {
  await page.waitForFunction(() => !!document.querySelector('.ft-ms-btn'), null, {
    timeout: 8000,
  });
}

async function main() {
  const { server, base } = await startServer();
  const browser = await chromium.launch({
    executablePath: CHROMIUM,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);

  try {
    // Serve at "/" so isTradeChartRoute treats root as live trading chart.
    await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(500);
    const bootInfo = await page.evaluate(() => ({
      btn: !!document.querySelector('.ft-ms-btn'),
      refresh: !!document.querySelector('button[title="Refresh chart"]'),
      path: location.pathname,
      hasPinia: !!document.querySelector('#app')?.__vue_app__,
    }));
    if (!bootInfo.btn) {
      ok('harness boot (ft-ms-btn mounted)', false, JSON.stringify(bootInfo));
      throw new Error('market selector did not mount: ' + JSON.stringify(bootInfo));
    }
    ok('harness boot (ft-ms-btn mounted)', true, JSON.stringify(bootInfo));

    // ---------- A1: out-of-order candle responses ----------
    await page.evaluate(async () => {
      const T = window.__mbTest;
      T.resetRequests();
      // Open readonly via preview on first row after opening popover.
      T.openPopover();
    });
    await page.waitForSelector('.ft-ms-pop', { timeout: 5000 });
    // Wait for tickers then click preview
    await page.waitForFunction(
      () => {
        const foot = document.querySelector('[data-role="foot"]');
        return foot && /标的/.test(foot.textContent || '');
      },
      null,
      { timeout: 8000 }
    );
    const listInfo = await page.evaluate(() => ({
      rows: document.querySelectorAll('.ft-ms-row').length,
      preview: !!document.querySelector('[data-preview]'),
      err: document.querySelector('[data-role="err"]')?.textContent || '',
      foot: document.querySelector('[data-role="foot"]')?.textContent || '',
      reqs: window.__mbTest.requests().map((r) => r.url),
      tickerSample: (window.__mbTest.state.tickerData.usdm || []).length,
    }));
    if (listInfo.rows === 0) {
      // Retry open / force ticker load once for diagnosis.
      await page.evaluate(async () => {
        const T = window.__mbTest;
        T.resetRequests();
        const btn = document.querySelector('.ft-ms-btn');
        if (document.querySelector('.ft-ms-pop')) btn.click();
        await new Promise((r) => setTimeout(r, 50));
        btn.click();
        await new Promise((r) => setTimeout(r, 800));
      });
      const retry = await page.evaluate(() => ({
        rows: document.querySelectorAll('.ft-ms-row').length,
        foot: document.querySelector('[data-role="foot"]')?.textContent || '',
        reqs: window.__mbTest.requests().map((r) => r.url),
        err: document.querySelector('[data-role="err"]')?.textContent || '',
      }));
      ok('harness list populated', retry.rows > 0, JSON.stringify({ listInfo, retry }));
      if (retry.rows === 0) throw new Error('list empty after retry');
    } else {
      ok('harness list populated', true, JSON.stringify(listInfo));
    }
    await page.evaluate(async () => {
      const T = window.__mbTest;
      T.resetRequests();
      // Queue: slow first response, fast second with different close.
      let releaseSlow;
      const slowGate = new Promise((r) => {
        releaseSlow = r;
      });
      const open = 1_700_000_000_000;
      T.queueCandle(async () => {
        await slowGate;
        return T.jsonResponse({
          instrument_id: 'binance:usdm:BTCUSDT',
          timeframe: '1h',
          limit: 300,
          is_readonly: true,
          data_ts: open,
          fetched_at: open + 100000,
          last_success_at: open + 100000,
          is_stale: false,
          data: [[open, 1, 2, 0.5, 9.9, 10]],
          error: null,
        });
      });
      T.queueCandle(async () => {
        return T.jsonResponse({
          instrument_id: 'binance:usdm:BTCUSDT',
          timeframe: '1h',
          limit: 300,
          is_readonly: true,
          data_ts: open,
          fetched_at: open + 200000,
          last_success_at: open + 200000,
          is_stale: false,
          data: [[open, 1, 2, 0.5, 1.5, 10]],
          error: null,
        });
      });
      window.__releaseSlowCandle = releaseSlow;
      // Prefer an instrument WITHOUT strategy data so click opens readonly overlay.
      const rows = Array.from(document.querySelectorAll('.ft-ms-row'));
      const plain = rows.find((r) => !r.querySelector('[data-preview]'));
      const target = plain || rows[0];
      if (target) target.click();
    });
    await page.waitForSelector('#ft-market-readonly-overlay', { timeout: 8000 });
    // Trigger overlapping load (visibility) while slow still pending.
    await page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      // Also force another loadCandles via retry after a tick.
    });
    await page.waitForTimeout(200);
    // Second request should complete first; then release slow.
    await page.evaluate(async () => {
      // Poll until at least 2 candle requests recorded or timeout
      const start = Date.now();
      while (Date.now() - start < 3000) {
        const n = window.__mbTest
          .requests()
          .filter((r) => r.url.includes('/market_candles')).length;
        if (n >= 2) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      // Fire another load by clicking retry (bumps seq) if only one fired.
      const retry = document.querySelector('#ft-market-readonly-overlay [data-role="retry"]');
      if (retry) retry.click();
      await new Promise((r) => setTimeout(r, 100));
      if (typeof window.__releaseSlowCandle === 'function') window.__releaseSlowCandle();
      await new Promise((r) => setTimeout(r, 150));
    });
    // Capture ts before slow arrives; slow close=9.9 must not apply after newer seq.
    const a1 = await page.evaluate(() => {
      const cv = document.querySelector('#ft-market-readonly-overlay canvas');
      const texts = [];
      if (cv) {
        const ctx = cv.getContext('2d');
        const orig = ctx.fillText.bind(ctx);
        ctx.fillText = function (t, x, y) {
          texts.push(String(t));
          return orig(t, x, y);
        };
        const rect = cv.getBoundingClientRect();
        cv.dispatchEvent(
          new MouseEvent('mousemove', {
            clientX: rect.left + Math.max(8, rect.width * 0.5),
            clientY: rect.top + 40,
            bubbles: true,
          })
        );
        ctx.fillText = orig;
      }
      const joined = texts.join(' | ');
      const ts =
        (document.querySelector('#ft-market-readonly-overlay [data-role="ts"]') || {})
          .textContent || '';
      return {
        overlay: !!document.getElementById('ft-market-readonly-overlay'),
        ts,
        joined,
        // Slow response close was 9.9 — must not appear after newer seq won.
        noStaleClose: !joined.includes('9.9'),
        candleReqs: window.__mbTest
          .requests()
          .filter((r) => r.url.includes('/market_candles')).length,
      };
    });
    ok(
      'A1 overlay opens; late slow candle does not apply stale close',
      a1.overlay && a1.candleReqs >= 1 && a1.noStaleClose,
      JSON.stringify(a1)
    );

    // A1: TF switch must clear timestamp immediately (even before response).
    const a1Tf = await page.evaluate(async () => {
      const T = window.__mbTest;
      let resolveGate;
      const gate = new Promise((r) => {
        resolveGate = r;
      });
      T.queueCandle(async () => {
        await gate;
        return T.jsonResponse({
          instrument_id: 'binance:usdm:BTCUSDT',
          timeframe: '5m',
          limit: 300,
          is_readonly: true,
          data_ts: 1,
          fetched_at: Date.now(),
          last_success_at: Date.now(),
          is_stale: false,
          data: [[2000, 1, 1, 1, 1, 1]],
          error: null,
        });
      });
      const sel = document.querySelector('#ft-market-readonly-overlay [data-role="tf"]');
      const tsBefore = document.querySelector('#ft-market-readonly-overlay [data-role="ts"]')
        ?.textContent;
      sel.value = '5m';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 30));
      const tsAfterSwitch = document.querySelector('#ft-market-readonly-overlay [data-role="ts"]')
        ?.textContent;
      resolveGate();
      await new Promise((r) => setTimeout(r, 100));
      return { tsBefore, tsAfterSwitch };
    });
    ok(
      'A1 TF switch clears timestamp before response',
      a1Tf.tsAfterSwitch === '' || a1Tf.tsAfterSwitch !== a1Tf.tsBefore,
      JSON.stringify(a1Tf)
    );

    // B6: intercept fillText — tiny OHLC must not render as 0.0000.
    const b6 = await page.evaluate(async () => {
      const T = window.__mbTest;
      const cv = document.querySelector('#ft-market-readonly-overlay canvas');
      if (!cv) return { ok: false, reason: 'no canvas' };
      const texts = [];
      const ctx = cv.getContext('2d');
      const orig = ctx.fillText.bind(ctx);
      ctx.fillText = function (t, x, y) {
        texts.push(String(t));
        return orig(t, x, y);
      };
      T.queueCandle(async () =>
        T.jsonResponse({
          instrument_id: 'binance:usdm:BTCUSDT',
          timeframe: '5m',
          limit: 300,
          is_readonly: true,
          data_ts: 1,
          fetched_at: Date.now(),
          last_success_at: Date.now(),
          is_stale: false,
          data: [[1000, 0.00000123, 0.00000123, 0.00000123, 0.00000123, 1]],
          error: null,
        })
      );
      const retry = document.querySelector('#ft-market-readonly-overlay [data-role="retry"]');
      if (retry) retry.click();
      await new Promise((r) => setTimeout(r, 250));
      // Ensure canvas has layout size for hit-testing.
      const parent = cv.parentElement;
      if (parent) {
        parent.style.width = '640px';
        parent.style.height = '360px';
      }
      await new Promise((r) => setTimeout(r, 50));
      const rect = cv.getBoundingClientRect();
      // Dispatch several x positions so candle index resolves under scale/offset.
      for (const frac of [0.15, 0.35, 0.5, 0.65, 0.85]) {
        cv.dispatchEvent(
          new MouseEvent('mousemove', {
            clientX: rect.left + Math.max(8, rect.width * frac),
            clientY: rect.top + Math.max(20, rect.height * 0.3),
            bubbles: true,
          })
        );
      }
      await new Promise((r) => setTimeout(r, 50));
      const joined = texts.join(' | ');
      // Reject fixed-4-decimal zeroing ("O 0.0000") but allow "0.000001230".
      const zeroed = /\b[OHLC] 0\.0000\b/.test(joined);
      return {
        ok: texts.length > 0 && !zeroed && /123/.test(joined),
        joined,
        texts: texts.length,
        rect: { w: rect.width, h: rect.height },
      };
    });
    ok('B6 crosshair tiny price not 0.0000', b6.ok, JSON.stringify(b6));

    // ---------- B1: same sidebar pair click closes overlay (FreqUI li[button]) ----------
    const beforeB1 = await page.evaluate(() => !!document.getElementById('ft-market-readonly-overlay'));
    await page.click('div[role="tabpanel"] li[button][data-pair="BTC/USDT:USDT"]');
    await page.waitForTimeout(150);
    const afterB1 = await page.evaluate(() => !!document.getElementById('ft-market-readonly-overlay'));
    ok('B1 same-pair sidebar click closes readonly overlay', beforeB1 && !afterB1);

    // Re-open overlay for subsequent tests
    await page.evaluate(() => {
      window.__mbTest.openPopover();
    });
    await page.waitForSelector('.ft-ms-pop');
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      const rows = Array.from(document.querySelectorAll('.ft-ms-row'));
      const plain = rows.find((r) => !r.querySelector('[data-preview]'));
      (plain || rows[0])?.click();
    });
    await page.waitForSelector('#ft-market-readonly-overlay', { timeout: 5000 });
    await page.click('div[role="tabpanel"] li[button][data-pair="ETH/USDT:USDT"]');
    await page.waitForTimeout(150);
    ok(
      'B1 different-pair sidebar click closes overlay',
      !(await page.evaluate(() => !!document.getElementById('ft-market-readonly-overlay')))
    );

    // ---------- B2: deep scroll + search ----------
    await page.evaluate(() => window.__mbTest.openPopover());
    await page.waitForSelector('.ft-ms-pop');
    await page.waitForFunction(
      () => (document.querySelector('[data-role="foot"]') || {}).textContent?.includes('标的'),
      null,
      { timeout: 8000 }
    );
    await page.evaluate(() => {
      const body = document.querySelector('[data-role="body"]');
      body.scrollTop = 316 * 32;
      body.dispatchEvent(new Event('scroll'));
    });
    await page.waitForTimeout(100);
    await page.fill('.ft-ms-pop input[data-role="search"]', 'BTCUSDT');
    await page.waitForTimeout(200);
    const b2 = await page.evaluate(() => {
      const foot = document.querySelector('[data-role="foot"]')?.textContent || '';
      const rows = document.querySelectorAll('.ft-ms-row').length;
      const body = document.querySelector('[data-role="body"]');
      return { foot, rows, scrollTop: body ? body.scrollTop : -1 };
    });
    ok(
      'B2 deep scroll + search shows matching row (not blank)',
      b2.rows >= 1 && b2.scrollTop === 0,
      JSON.stringify(b2)
    );

    // ---------- B3: keyboard id tracking when item removed ----------
    await page.fill('.ft-ms-pop input[data-role="search"]', '');
    await page.waitForTimeout(150);
    await page.evaluate(() => {
      const input = document.querySelector('.ft-ms-pop input[data-role="search"]');
      input.focus();
    });
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    const kbBefore = await page.evaluate(() => {
      const kb = document.querySelector('.ft-ms-row.kb');
      return kb ? kb.getAttribute('data-id') : null;
    });
    await page.evaluate((id) => {
      // Remove the keyboard-selected instrument from items via a ticker refresh mock.
      const T = window.__mbTest;
      T.state.tickerData.usdm = T.state.tickerData.usdm.filter((x) => x.instrument_id !== id);
    }, kbBefore);
    // Force refresh
    await page.evaluate(() => {
      window.__mbTest.state.tickerMeta.usdm.cooldown_until = null;
      // Click USDM tab to reload
      const btn = document.querySelector('.ft-ms-tabs button[data-tab="usdm"]');
      if (btn) btn.click();
    });
    await page.waitForTimeout(400);
    const b3 = await page.evaluate(() => {
      const kb = document.querySelector('.ft-ms-row.kb');
      return { kbId: kb ? kb.getAttribute('data-id') : null };
    });
    await page.keyboard.press('Enter');
    await page.waitForTimeout(100);
    const openedAfterGone = await page.evaluate(() => !!document.getElementById('ft-market-readonly-overlay'));
    ok(
      'B3 removed keyboard target clears selection; Enter does not open another',
      kbBefore && b3.kbId === null && !openedAfterGone,
      JSON.stringify({ kbBefore, b3, openedAfterGone })
    );

    // ---------- B4: per-market cooldown ----------
    await page.evaluate(() => {
      const T = window.__mbTest;
      T.resetRequests();
      T.state.tickerMeta.usdm.cooldown_until = Date.now() + 60_000;
      T.state.tickerMeta.usdm.error = 'cooldown';
      T.state.tickerMeta.usdm.is_stale = true;
      T.state.tickerMeta.spot.cooldown_until = null;
      T.state.tickerMeta.spot.error = null;
      // Switch to spot — must still fetch spot
      const spotBtn = document.querySelector('.ft-ms-tabs button[data-tab="spot"]');
      if (spotBtn) spotBtn.click();
    });
    await page.waitForTimeout(500);
    const b4 = await page.evaluate(() => {
      const reqs = window.__mbTest.requests();
      const spot = reqs.filter((r) => r.url.includes('market_type=spot'));
      const usdm = reqs.filter((r) => r.url.includes('market_type=usdm'));
      const foot = document.querySelector('[data-role="foot"]')?.textContent || '';
      const rows = document.querySelectorAll('.ft-ms-row').length;
      return { spot: spot.length, usdm: usdm.length, foot, rows };
    });
    ok(
      'B4 usdm cooldown does not block spot fetch',
      b4.spot >= 1 && b4.rows > 0,
      JSON.stringify(b4)
    );

    // ---------- A2: same-bot token refresh recovers; late 401 ignored ----------
    await page.evaluate(() => {
      const T = window.__mbTest;
      T.resetRequests();
      T.state.capsStatus = 401;
      T.state.capsDelayMs = 0;
      // Trigger 401 via capabilities reload
      T.openPopover(); // may already be open
      const btn = document.querySelector('.ft-ms-btn');
      if (btn) {
        // close then open
      }
    });
    // Force a capabilities call that 401s
    await page.evaluate(async () => {
      const T = window.__mbTest;
      T.state.capsStatus = 401;
      // Close popover then reopen to load capabilities
      const btn = document.querySelector('.ft-ms-btn');
      const pop = document.querySelector('.ft-ms-pop');
      if (pop) btn.click(); // close
      await new Promise((r) => setTimeout(r, 50));
      btn.click(); // open → 401
      await new Promise((r) => setTimeout(r, 300));
    });
    const dead = await page.evaluate(() => {
      const err = document.querySelector('[data-role="err"]');
      return err && !err.hidden && /凭据失效/.test(err.textContent || '');
    });
    ok('A2 401 surfaces reconnect hint', dead);

    // Refresh token and reopen — must resume requests
    await page.evaluate(async () => {
      const T = window.__mbTest;
      T.state.capsStatus = 200;
      T.setAuthToken('botA', 'token-A-2');
      T.resetRequests();
      const btn = document.querySelector('.ft-ms-btn');
      const pop = document.querySelector('.ft-ms-pop');
      if (pop) btn.click();
      await new Promise((r) => setTimeout(r, 50));
      btn.click();
      await new Promise((r) => setTimeout(r, 400));
    });
    const recovered = await page.evaluate(() => {
      const reqs = window.__mbTest.requests();
      const err = document.querySelector('[data-role="err"]');
      const errHidden = !err || err.hidden || !(err.textContent || '').trim();
      return {
        n: reqs.length,
        errHidden,
        auths: reqs.map((r) => r.auth),
      };
    });
    ok(
      'A2 same-bot new token recovers and issues requests',
      recovered.n >= 1 && recovered.auths.some((a) => a.includes('token-A-2')),
      JSON.stringify(recovered)
    );

    // Late 401 from previous seq after A→B→A must not kill new session
    await page.evaluate(async () => {
      const T = window.__mbTest;
      T.resetRequests();
      T.state.capsStatus = 200;
      T.state.capsDelayMs = 250;
      // Start caps on A (will be delayed)
      const btn = document.querySelector('.ft-ms-btn');
      if (!document.querySelector('.ft-ms-pop')) btn.click();
      await new Promise((r) => setTimeout(r, 20));
      // Switch A → B → A quickly while delayed caps in flight
      T.state.capsStatus = 401; // delayed response becomes 401
      T.selectBot('botB');
      await new Promise((r) => setTimeout(r, 30));
      T.state.capsStatus = 200;
      T.state.capsDelayMs = 0;
      T.selectBot('botA');
      await new Promise((r) => setTimeout(r, 400));
    });
    const a2late = await page.evaluate(() => {
      const err = document.querySelector('[data-role="err"]');
      const deadNow = err && !err.hidden && /凭据失效/.test(err.textContent || '');
      const foot = document.querySelector('[data-role="foot"]')?.textContent || '';
      return { deadNow, foot };
    });
    ok(
      'A2 late 401 after A→B→A does not kill new session',
      !a2late.deadNow,
      JSON.stringify(a2late)
    );

    // A2: late 200 capabilities from old seq must not chain an extra loadTickers().
    const a2extra = await page.evaluate(async () => {
      const T = window.__mbTest;
      T.state.tickerStatus = {};
      T.state.capsStatus = 200;
      T.state.capsDelayMs = 350;
      T.resetRequests();
      const btn = document.querySelector('.ft-ms-btn');
      if (!document.querySelector('.ft-ms-pop')) btn.click();
      await new Promise((r) => setTimeout(r, 30));
      // Bump seq with A→B→A while first caps still in flight (will return 200 late).
      T.state.capsDelayMs = 0;
      T.selectBot('botB');
      await new Promise((r) => setTimeout(r, 80));
      T.selectBot('botA');
      await new Promise((r) => setTimeout(r, 250));
      const tickersAfterSettle = T.requests().filter((r) => r.url.includes('/market_tickers'))
        .length;
      await new Promise((r) => setTimeout(r, 250)); // wait for late caps.then
      const tickersAfterLate = T.requests().filter((r) => r.url.includes('/market_tickers'))
        .length;
      return { tickersAfterSettle, tickersAfterLate };
    });
    ok(
      'A2 late 200 caps does not trigger extra tickers',
      a2extra.tickersAfterLate === a2extra.tickersAfterSettle,
      JSON.stringify(a2extra)
    );

    // ---------- B4 favorites: one market 503 keeps the other ----------
    const b4fav = await page.evaluate(async () => {
      const T = window.__mbTest;
      T.state.tickerStatus = {};
      T.state.tickerMeta.usdm = {
        is_stale: false,
        error: null,
        last_success_at: Date.now(),
        cooldown_until: null,
      };
      T.state.tickerMeta.spot = {
        is_stale: false,
        error: null,
        last_success_at: Date.now(),
        cooldown_until: null,
      };
      // Seed open-trade rows so favorites/positions has visible items.
      (T.state.tickerData.usdm || []).slice(0, 3).forEach((it) => {
        it.has_open_trade = true;
        it.open_trade_side = 'long';
      });
      (T.state.tickerData.spot || []).slice(0, 2).forEach((it) => {
        it.has_open_trade = true;
        it.open_trade_side = 'long';
      });
      // Bot switch clears in-app tickerMetaByMarket cooldown left by earlier B4.
      T.selectBot('botB');
      await new Promise((r) => setTimeout(r, 80));
      T.selectBot('botA');
      await new Promise((r) => setTimeout(r, 200));
      document.querySelector('.ft-ms-tabs button[data-tab="favorites"]')?.click();
      await new Promise((r) => setTimeout(r, 400));
      const rowsBefore = document.querySelectorAll('.ft-ms-row').length;
      T.resetRequests();
      T.state.tickerStatus = { usdm: 503, spot: 200 };
      // Re-click favorites (fresh meta) so both markets are requested.
      document.querySelector('.ft-ms-tabs button[data-tab="favorites"]')?.click();
      await new Promise((r) => setTimeout(r, 500));
      const reqs = T.requests().filter((r) => r.url.includes('/market_tickers'));
      const spotReqs = reqs.filter((r) => r.url.includes('market_type=spot')).length;
      const usdmReqs = reqs.filter((r) => r.url.includes('market_type=usdm')).length;
      const rowsAfter = document.querySelectorAll('.ft-ms-row').length;
      const foot = document.querySelector('[data-role="foot"]')?.textContent || '';
      const spotRow = Array.from(document.querySelectorAll('.ft-ms-row')).some((r) =>
        (r.getAttribute('data-id') || '').includes(':spot:')
      );
      T.state.tickerStatus = {};
      return { rowsBefore, rowsAfter, spotReqs, usdmReqs, foot, spotRow };
    });
    ok(
      'B4 favorites keeps spot rows when usdm returns 503',
      b4fav.spotReqs >= 1 && b4fav.usdmReqs >= 1 && b4fav.rowsAfter > 0 && b4fav.spotRow,
      JSON.stringify(b4fav)
    );
  } catch (e) {
    ok('harness execution', false, String(e && e.stack ? e.stack : e));
  } finally {
    await browser.close();
    server.close();
  }

  const failed = results.filter((r) => !r.pass);
  console.log('\n--- summary ---');
  console.log(`passed=${results.length - failed.length} failed=${failed.length}`);
  if (failed.length) {
    failed.forEach((f) => console.log('  FAIL', f.name, f.detail));
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

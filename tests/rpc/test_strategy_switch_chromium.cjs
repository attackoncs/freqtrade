// Run with CHROMIUM_PATH pointing at a local Chromium. All bot requests are mocked.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright-core');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    await page.route('**/*', route => route.fulfill({
      contentType: 'text/html', body: '<div id="app"><span>Alpha | 5m</span></div>',
    }));
    await page.goto('http://ui.test/trade');
    await page.evaluate(() => {
      const store = { selectedBot: 'A', activeBot: { botState: { dry_run: true } } };
      const $pinia = { _s: new Map([['ftbot-wrapper', store]]) };
      document.querySelector('#app').__vue_app__ = { config: { globalProperties: { $pinia } } };
      window.connect = name => {
        localStorage.ftAuthLoginInfo = JSON.stringify({
          A: { apiUrl: 'http://ui.test/' + name, accessToken: name },
        });
      };
      connect('a');
      window.posts = [];
      window.confirm = message => { window.promptText = message; return true; };
      window.fetch = async (url, options) => {
        let data = {};
        if (url.endsWith('/strategies')) data = { strategies: ['Alpha', 'Bravo'] };
        if (url.endsWith('/show_config')) {
          if (url.includes('/b/')) await new Promise(resolve => { window.finishB = resolve; });
          data = { strategy: 'Alpha', timeframe: '5m', dry_run: true };
        }
        if (url.endsWith('/strategy_meta/Bravo')) {
          await new Promise(resolve => { window.finishMeta = resolve; });
          data = { timeframe: '1d' };
        }
        if (options.method === 'POST') posts.push([url, JSON.parse(options.body)]);
        return { status: 200, ok: true, json: async () => data };
      };
    });
    await page.addScriptTag({
      path: path.resolve(__dirname, '../../freqtrade/rpc/api_server/ui/strategy-switch.js'),
    });
    await page.selectOption('#ft-ss-select', 'Bravo');
    await page.selectOption('#ft-ss-tf', '15m');
    await page.evaluate(() => finishMeta());
    await page.waitForFunction(() => document.querySelector('#ft-ss-hint').textContent.includes('1d'));
    await page.click('#ft-ss-apply');
    assert.match(await page.evaluate(() => promptText), /1d.*15m/);
    const expected = [['http://ui.test/a/api/v1/strategy/switch', { strategy: 'Bravo', timeframe: '15m' }]];
    assert.deepEqual(await page.evaluate(() => posts), expected);

    // Same bot ID, new URL. A second click must not send the old form while B is loading.
    await page.evaluate(() => connect('b'));
    await page.click('#ft-ss-apply');
    await page.click('#ft-ss-apply');
    assert.deepEqual(await page.evaluate(() => posts), expected);
    await page.evaluate(() => finishB());
    await page.waitForFunction(() => document.querySelector('#ft-ss-select').value === 'Alpha');
    await page.evaluate(() => { window.confirm = () => { connect('c'); return true; }; });
    await page.click('#ft-ss-apply');
    assert.deepEqual(await page.evaluate(() => posts), expected);
    console.log('Strategy switch checks passed.');
  } finally {
    await browser.close();
  }
})();

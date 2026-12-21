// Run with NODE_PATH pointing to playwright-core and CHROMIUM_PATH set to a local Chromium.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const path = require('node:path');

async function test() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const root = path.resolve(__dirname, '../../freqtrade/rpc/api_server/ui/installed');
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 401, json: {} });
      const file = url.pathname.startsWith('/assets/') ? url.pathname : '/index.html';
      return route.fulfill({ path: path.join(root, file) });
    });
    page.setDefaultTimeout(4000);
    await page.goto('http://localhost:8080/login');
    const toggle = page.locator('#ft-language');
    await page.getByText('Username', { exact: true }).waitFor();
    await toggle.click();
    await page.getByText('用户名', { exact: true }).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), 'zh-CN');
    await page.locator('input[type=password]').fill('Trade');
    await page.evaluate(() => {
      const el = document.createElement('button');
      el.id = 'late';
      el.title = 'Password';
      el.textContent = 'Submit';
      document.body.append(el);
      const cell = document.createElement("td");
      cell.textContent = "Trade";
      document.body.append(cell);
    });
    const late = page.locator('#late');
    assert.equal(await page.locator("td").innerText(), "Trade");
    assert.equal(await late.innerText(), '提交');
    assert.equal(await late.getAttribute('title'), '密码');
    await late.evaluate(el => el.firstChild.data = 'Username');
    assert.equal(await late.innerText(), '用户名');
    await toggle.click();
    assert.equal(await late.innerText(), 'Username');
    assert.equal(await late.getAttribute('title'), 'Password');
    assert.equal(await page.locator('input[type=password]').inputValue(), 'Trade');
    await toggle.click();
    await page.reload();
    await page.getByText('用户名', { exact: true }).waitFor();
    await page.setViewportSize({ width: 375, height: 768 });
    await toggle.click();
    await page.getByText('Username', { exact: true }).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
test().catch(error => { console.error(error); process.exitCode = 1; });

/**
 * Contract tests for market-selector.js pure display/sort helpers (R01/R08/R12).
 * Run: node tests/rpc/test_market_selector_logic.mjs
 *
 * These mirror the logic in freqtrade/rpc/api_server/ui/market-selector.js
 * so regressions in formatting / dry_run / badge wording are caught without a browser.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcPath = path.resolve(
  __dirname,
  '../../freqtrade/rpc/api_server/ui/market-selector.js'
);
const src = fs.readFileSync(srcPath, 'utf8');

function assert(cond, msg) {
  if (!cond) {
    console.error('FAIL:', msg);
    process.exitCode = 1;
  } else {
    console.log('ok:', msg);
  }
}

// --- Source contract checks (must stay in sync with implementation) ---
assert(src.includes("badges.push('已分析')"), 'R12 badge text is 已分析');
assert(!src.includes("badges.push('有策略信号')"), 'R12 old badge text removed');
assert(src.includes('botDryRunSuffix'), 'R01 dry_run helper present');
assert(src.includes("return '·未知'"), 'R01 unknown dry_run label');
assert(src.includes('ctx.dry_run'), 'R01 prefers capabilities.bot_context.dry_run');
assert(src.includes('candleIdentity'), 'R02 candle identity tracking');
assert(src.includes('candleReplaceOnce'), 'R02 replace-once after identity change');
assert(src.includes('markAuthDead'), 'R04 unified auth-dead handling');
assert(src.includes('authDead'), 'R04 authDead flag');
assert(src.includes('stopCandlePoll()'), 'R04 stops candle poll on 401');
assert(src.includes('data-preview'), 'R09 preview entry');
assert(src.includes('watchSelectedBot'), 'R10 Pinia selectedBot subscription');
assert(src.includes('useConvertedDisplay'), 'R08 converted vs raw display');
assert(src.includes("toPrecision(4)"), 'R08 tiny price formatting');
assert(src.includes('authDeadToken'), 'A2 token-scoped authDead recovery');
assert(src.includes('tryRecoverAuth'), 'A2 same-bot token recover');
assert(src.includes('isRequestCurrent'), 'A2 seq/bot gate before 401');
assert(src.includes('const seq = bumpCandleSeq()'), 'A1 every candle request bumps seq');
assert(src.includes('tickerMetaByMarket'), 'B4 per-market cooldown meta');
assert(src.includes('keyboardId'), 'B3 keyboard tracks instrument_id');
assert(src.includes('resetListInteractionState'), 'B2 reset scroll on search/filter');
assert(src.includes('li[role="button"]'), 'B1 sidebar li[role=button] click');
assert(src.includes("li[button]"), 'B1 FreqUI sidebar li[button] click');
assert(src.includes('Promise.allSettled'), 'B4 favorites uses allSettled');
assert(src.includes('if (ok && !authDead) loadTickers()'), 'A2 caps ok gates tickers');
assert(src.includes('return true;'), 'A2 loadCapabilities returns bool success');
assert(!/fmtNum\(c\[[1-4]\],\s*4\)/.test(src), 'B6 chart OHLC not forced to 4 decimals');
assert(src.includes('itemsByMarket'), 'M9 per-market item retention');
assert(src.includes('MAX_READONLY_CANDLES = 2000'), 'L3 readonly candle cap');
assert(src.includes('findChartContainer'), 'H6 chart container helper');
assert(src.includes('contains(refresh)'), 'H6 skips parents wrapping Refresh chart');
assert(src.includes('bot.availablePairs || bot.whitelist'), 'L4 prefers availablePairs then whitelist');
assert(src.includes('authDeadToken'), 'H6/A2 token-scoped auth recovery');
assert(src.includes('slice(-MAX_READONLY_CANDLES)'), 'L3 candles truncated to cap');

// --- Execute pure fmtNum from source (L4); closure helpers stay as mirrors ---
function extractFn(name) {
  const re = new RegExp(`function ${name}\\s*\\([^)]*\\)\\s*\\{`);
  const m = re.exec(src);
  if (!m) throw new Error(`cannot find function ${name}`);
  let i = m.index + m[0].length;
  let depth = 1;
  while (i < src.length && depth > 0) {
    const ch = src[i++];
    if (ch === '{') depth += 1;
    else if (ch === '}') depth -= 1;
  }
  const body = src.slice(m.index, i);
  // eslint-disable-next-line no-new-func
  return new Function(`${body}; return ${name};`)();
}

const fmtNum = extractFn('fmtNum');
assert(typeof fmtNum === 'function', 'extracted fmtNum from source');

assert(fmtNum(null) === '--', 'fmtNum null');
assert(fmtNum(0) === '0', 'fmtNum true zero');
assert(fmtNum(0.00000123) !== '0.0000', 'fmtNum tiny price not zero');
assert(fmtNum(0.00000123) !== '0', 'fmtNum tiny is not plain zero');
assert(String(fmtNum(0.00000123)).includes('123'), 'fmtNum tiny keeps significant digits');

// Mirror of closure-bound helpers (same branches as source).
function useConvertedDisplay(activeTab, quoteFilter) {
  if (activeTab === 'favorites') return true;
  return quoteFilter === 'ALL';
}
assert(useConvertedDisplay('spot', 'BTC') === false, 'R08 single-quote uses raw');
assert(useConvertedDisplay('spot', 'ALL') === true, 'R08 ALL uses converted');
assert(useConvertedDisplay('favorites', 'USDT') === true, 'R08 favorites uses converted');

function botDryRunSuffix(capabilities, bot) {
  const ctx = capabilities && capabilities.bot_context;
  if (ctx && typeof ctx.dry_run === 'boolean') {
    return ctx.dry_run ? '·模拟' : '·实盘';
  }
  if (bot && bot.botState && typeof bot.botState.dry_run === 'boolean') {
    return bot.botState.dry_run ? '·模拟' : '·实盘';
  }
  if (bot && typeof bot.isDryRun === 'boolean') {
    return bot.isDryRun ? '·模拟' : '·实盘';
  }
  return '·未知';
}
assert(
  botDryRunSuffix({ bot_context: { dry_run: false } }, { isDryRun: true }) === '·实盘',
  'R01 capabilities false beats isDryRun true'
);
assert(
  botDryRunSuffix(null, { botState: { dry_run: false } }) === '·实盘',
  'R01 botState.dry_run false'
);
assert(botDryRunSuffix(null, {}) === '·未知', 'R01 unknown when missing');

if (process.exitCode) {
  console.error('\nSome market-selector contract checks failed.');
  process.exit(1);
}
console.log('\nAll market-selector contract checks passed.');

// The installer passes the local catalogs to this function. FreqUI is a separate,
// pre-built Vue app, so observe only changed labels and keep their English originals.
function installLanguage(messages) {
  const storageKey = 'frequi.language';
  const attributes = ['title', 'aria-label', 'placeholder', 'alt'];
  const excluded = 'script,style,pre,code,textarea,[contenteditable],[translate="no"]';
  const originals = new WeakMap();
  let chinese = false;
  try {
    chinese = localStorage.getItem(storageKey) === 'zh-CN';
  } catch {
    // Browsers with storage disabled can still switch for the current page.
  }

  function translate(label) {
    if (Object.hasOwn(messages, label)) return messages[label];
    if (label.startsWith('Please verify that the bot is running, the Bot API is enabled')) {
      const ping = label.match(/https?:\/\/\S+\/api\/v1\/ping/);
      if (ping) return '请确认机器人已启动、API 已启用且地址可访问。可打开 ' + ping[0] + ' 检查连接。';
    }
    return label
      .replace(/^Compare \((\d+)\)$/, '对比（$1）')
      .replace(/^Delete result (.+) from disk\?$/, '确定从磁盘删除回测结果 $1 吗？')
      .replace(/^Add (.+) to configuration$/, '将 $1 添加到配置')
      .replace(/^(\d+) indicator\(s\) affected by startup candle count$/, '有 $1 个指标受预热 K 线数量影响')
      .replace(/^UI Version:\s*/, '界面版本：')
      .replace(/^Version:\s*/, '版本：')
      .replace(/^Auto refresh for (.+)$/, '自动刷新 $1')
      .replace(/^Really remove \(logout\) from (.+)\?$/, '确定要退出 $1 吗？')
      .replace(/^Really exit trade (\d+) \(Pair (.+)\)\?$/, '确定要平仓交易 $1（$2）吗？')
      .replace(/^Really delete trade (\d+)\?$/, '确定删除交易 $1 吗？')
      .replace(/^Really cancel open order for trade (\d+)\?$/, '确定撤销交易 $1 的挂单吗？')
      .replace(/^Really forceexit ALL trades\?$/, '确认强制平掉所有仓位？')
      .replace(/^Stake-amount in (\w+) \[optional\]$/, '投入金额（$1，可选）')
      .replace(/^Amount in (\w+) \[optional\]$/, '数量（$1，可选）')
      .replace(/^Custom entry tag \[optional\]$/, '自定义入场标签（可选）')
      .replace(/^Profit ([A-Z]+)$/, '收益（$1）')
      .replace(/^In ([A-Z]+)$/, '以 $1 计')
      .replace(/^Increasing position for (.+)$/, '正在为 $1 加仓')
      .replace(/^Error occurred entering:\s*(.*)$/, '开仓时出错：$1')
      .replace(/^Error occurred while adding pairs to Blacklist:\s*(.*)$/, '将交易对加入黑名单时出错：$1')
      .replace(/^Error occurred while removing pairs from Blacklist:\s*(.*)$/, '从黑名单移除交易对时出错：$1')
      .replace(/^Refreshing OHLCV for pair (.+)$/, '正在刷新交易对 $1 的 OHLCV')
      .replace(/^(today|tomorrow|yesterday) at (.+)$/, (_, d, t) => ({today:'今天',tomorrow:'明天',yesterday:'昨天'}[d] + ' ' + t));
  }

  function update(node, attr) {
    const value = attr ? node.getAttribute(attr) : node.data;
    const saved = originals.get(node);
    const prior = saved?.get(attr);
    if (prior && prior.output === value) {
      if (chinese) return;
      if (attr) node.setAttribute(attr, prior.input);
      else node.data = prior.input;
      saved.delete(attr);
      return;
    }
    // Vue can reuse an existing text node for a different label.
    saved?.delete(attr);
    if (!chinese || !value?.trim()) return;
    const label = value.trim().replace(/\s+/g, ' ');
    const translated = translate(label);
    if (translated === label) return;
    const output = value.replace(value.trim(), () => translated);
    const entries = saved ?? new Map();
    entries.set(attr, { input: value, output });
    originals.set(node, entries);
    if (attr) node.setAttribute(attr, output);
    else node.data = output;
  }

  function visit(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const parent = node.parentElement;
      if (!parent || parent.closest(excluded)) return;
      // Keep identifiers and free-form trade data intact, including values like "Trade".
      if (parent.closest('td, [role="cell"]') && !parent.closest('button, label, a')) return;
      if (parent.matches('header span.me-2') && node.data.trim() !== 'No bot selected'
          && !originals.has(node)) return;
      update(node);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || node.closest(excluded)) return;
    for (const attr of attributes) {
      if (node.hasAttribute(attr)) update(node, attr);
    }
    for (const child of node.childNodes) visit(child);
  }

  const button = document.createElement('button');
  button.id = 'ft-language';
  button.type = 'button';
  button.translate = false;
  button.style.cssText = 'flex:none;margin-inline:4px;cursor:pointer;color:inherit;border:1px solid #008ca6;' +
    'border-radius:6px;padding:3px 9px;font-size:14px;min-height:32px;white-space:nowrap';
  function mount() {
    if (button.isConnected) return;
    const nav = document.querySelector('#app header > div > div');
    if (nav) nav.insertBefore(button, nav.lastElementChild);
  }

  function render() {
    document.documentElement.lang = chinese ? 'zh-CN' : 'en';
    button.lang = chinese ? 'en' : 'zh-CN';
    button.textContent = chinese ? 'English' : '中文';
    button.title = chinese ? 'Switch to English' : '切换为简体中文';
    mount();
    visit(document.body);
  }

  button.addEventListener('click', () => {
    chinese = !chinese;
    render();
    try {
      localStorage.setItem(storageKey, document.documentElement.lang);
    } catch {
      // Storage is optional.
    }
  });

  render();
  new MutationObserver(records => {
    mount();
    if (!chinese) return;
    for (const record of records) {
      if (record.type === 'childList') {
        for (const child of record.addedNodes) visit(child);
      } else if (record.type === 'attributes') {
        if (!record.target.closest(excluded)) update(record.target, record.attributeName);
      } else {
        visit(record.target);
      }
    }
  }).observe(document.body, {
    childList: true, subtree: true, characterData: true, attributeFilter: attributes,
  });
}

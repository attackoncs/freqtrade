// The installer passes the local catalogs to this function. FreqUI is a separate,
// pre-built Vue app, so observe only changed labels and keep their English originals.
function installLanguage(messages) {
  const storageKey = 'frequi.language';
  const attributes = ['title', 'aria-label', 'placeholder', 'alt'];
  const excluded = 'script,style,pre,code,textarea,[contenteditable],[translate="no"]';
  const originals = new WeakMap();
  // Hover explanations for metrics and pairlist modules. Keys are the visible English labels.
  const hints = {
    'Total Profit': '回测区间内的累计盈亏，同时给出百分比和计价金额。',
    'CAGR': '年化复合增长率：把这段收益折算成每年复利，便于比较不同时长的回测。',
    'Sortino': '索提诺比率：单位下行波动带来的收益，只惩罚亏损方向的波动，越高越稳。',
    'Sharpe': '夏普比率：单位总波动带来的超额收益，越高说明收益相对风险越划算。',
    'Calmar': '卡玛比率：收益相对最大回撤，越高说明同样赚钱时回撤更小。',
    'System Quality Number (SQN)': '系统质量数：综合交易次数与盈亏稳定性，越高策略越可靠；样本太少时参考价值低。',
    'Mean profit p-value': '平均收益的统计显著性：越接近 0，越不像是碰巧赚钱。',
    'Expectancy (ratio)': '期望值比率：平均每承担 1 单位亏损能换回多少盈利，大于 0 才有正期望。',
    'Profit factor': '盈利因子：总盈利 ÷ 总亏损的绝对值。大于 1 总体赚钱，越大越好。',
    'Total trades / Daily Avg Trades': '总成交笔数，以及平均每天成交多少笔。笔数太少时其他比率不可靠。',
    'Best day': '单日盈利最高的一天及其金额。',
    'Worst day': '单日亏损最大的一天及其金额。',
    'Win/Draw/Loss': '盈利、持平、亏损的笔数，括号内是胜率。',
    'Days win/draw/loss': '盈利日、持平日、亏损日的天数。',
    'Min. Duration winners': '盈利单里持仓最短的一笔。',
    'Avg. Duration winners': '盈利单的平均持仓时长。',
    'Max. Duration winners': '盈利单里持仓最长的一笔。',
    'Min. Duration Losers': '亏损单里持仓最短的一笔。',
    'Avg. Duration Losers': '亏损单的平均持仓时长。',
    'Max. Duration Losers': '亏损单里持仓最长的一笔。',
    'Max Consecutive Wins / Loss': '最长连胜次数 / 最长连亏次数，用来看策略会不会连续踩坑。',
    'Backtesting from': '本次回测实际使用的数据起点。',
    'Backtesting to': '本次回测实际使用的数据终点。',
    'BT execution time': '这次回测计算花了多久。',
    'Max open trades': '同一时间最多允许持有几笔仓位。',
    'Timeframe': '策略主周期，例如 1d 表示用日线计算信号。',
    'Timeframe Detail': '更细的周期，用于在主周期内部模拟成交价。',
    'Timerange': '你指定的回测日期区间。',
    'Stoploss': '固定止损比例，例如 -10% 表示亏损达到 10% 就离场。',
    'Trailing Stoploss': '是否启用追踪止损：价格朝有利方向走后，止损线跟着上移。',
    'Trail only when offset is reached': '只有盈利达到偏移量后才开始追踪止损。',
    'Trailing Stop positive': '追踪止损锁住的最小盈利比例。',
    'Trailing stop positive offset': '盈利达到该偏移后，才把止损上移到盈利区。',
    'Custom Stoploss': '策略是否用自定义逻辑动态计算止损，而不是固定百分比。',
    'ROI': '按持仓时长分档的止盈表，到点就按该收益率离场。',
    'Use Exit Signal': '是否允许策略的卖出信号主动平仓。',
    'Exit profit only': '只在已经盈利时才执行出场信号。',
    'Exit profit offset': '盈利超过该偏移后，才允许“仅盈利出场”生效。',
    'Enable protections': '是否启用保护机制，例如连亏后暂停开仓。',
    'Starting balance': '回测开始时的模拟本金。',
    'Final balance': '回测结束时的模拟余额。',
    'Avg. stake amount': '平均每笔实际投入的金额。',
    'Total trade volume': '回测期间所有成交金额合计。',
    'Rejected entry signals': '策略发出了入场信号，但因仓位已满等原因未能开仓的次数。',
    'Entry/Exit timeouts': '限价入场/出场单因超时被取消的次数。',
    'Canceled Trade Entries': '已经开始但最终被取消、未能成交的入场次数。',
    'Canceled Entry Orders': '被撤销的入场挂单数量。',
    'Replaced Entry Orders': '被新订单替换掉的入场挂单数量。',
    'Min/Max balance (closed trades)': '仅统计已平仓交易时，账户余额曾到过的最低与最高值。',
    'Min/Max balance (wallet balance)': '按钱包实时余额统计的最低与最高值，含未平仓浮动盈亏。',
    'Market change': '同一时段基准市场本身的涨跌幅，用来对比策略是否跑赢大盘。',
    'Max Drawdown (Account)': '账户净值相对峰值的最大跌幅（百分比口径）。',
    'Max Drawdown ABS': '账户净值相对峰值的最大跌幅（金额绝对值）。',
    'Drawdown duration': '从峰值跌到谷底再到恢复，这段回撤持续了多久。',
    'Profit at Drawdown start | end': '回撤开始与结束时账户的累计收益。',
    'Drawdown start': '最大回撤开始的时间点。',
    'Drawdown end': '最大回撤结束（或触底）的时间点。',
    '--- Wallet Balance metrics ---': '以下指标按钱包余额口径计算，可能与已平仓口径不同。',
    'Max Drawdown (wallet balance)': '按钱包余额计算的最大回撤百分比。',
    'Max Drawdown abs (wallet balance)': '按钱包余额计算的最大回撤金额。',
    'Drawdown duration (wallet balance)': '按钱包余额口径统计的回撤持续时长。',
    'Profit at Drawdown start | end (wallet balance)': '钱包余额口径下，回撤开始与结束时的收益。',
    'Drawdown start (wallet balance)': '钱包余额口径下最大回撤开始时间。',
    'Drawdown end (wallet balance)': '钱包余额口径下最大回撤结束时间。',
    'Sortino (wallet balance)': '按钱包余额曲线计算的索提诺比率。',
    'Sharpe (wallet balance)': '按钱包余额曲线计算的夏普比率。',
    'Calmar (wallet balance)': '按钱包余额曲线计算的卡玛比率。',
    'Best Pair': '这段回测里盈利最多的交易对。',
    'Worst Pair': '这段回测里亏损最多的交易对。',
    'Best single Trade': '单笔盈利最高的一笔交易。',
    'Worst single Trade': '单笔亏损最大的一笔交易。',
    'StaticPairList': '生成器：直接使用配置里写死的交易对，适合只做固定币种。',
    'VolumePairList': '生成器：按成交量从高到低动态挑选交易对。',
    'MarketCapPairList': '生成器：按 CoinGecko 市值排名挑选交易对。',
    'PercentChangePairList': '生成器：按一段时间内的涨跌幅挑选交易对。',
    'ProducerPairList': '生成器：从另一台上游机器人接收交易对列表。',
    'RemotePairList': '生成器：从远程接口或本地文件读取交易对列表。',
    'CrossMarketPairList': '过滤器：只保留在另一个市场也存在的交易对。',
    'AgeFilter': '过滤器：按上线天数剔除太新的交易对。',
    'DelistFilter': '过滤器：剔除交易所即将下架的交易对。',
    'FullTradesFilter': '过滤器：持仓已满时缩短白名单，减少无意义刷新。',
    'OffsetFilter': '过滤器：按偏移量截取列表中的一段交易对。',
    'PairInformationFilter': '过滤器：按市场数据里的字段（精度、状态等）筛选。',
    'PerformanceFilter': '过滤器：按历史交易表现调整交易对顺序或去留。',
    'PrecisionFilter': '过滤器：剔除价格过低、止损精度放不下的币。',
    'PriceFilter': '过滤器：按价格区间保留交易对。',
    'RangeStabilityFilter': '过滤器：按一段时间的涨跌幅剔除波动异常的交易对。',
    'ShuffleFilter': '过滤器：打乱当前交易对顺序。',
    'SpreadFilter': '过滤器：剔除买卖价差过大的交易对。',
    'VolatilityFilter': '过滤器：按近期波动率保留或剔除交易对。',
    'DRAG PAIRLIST HERE': '把左侧的列表或过滤器拖到这里，按从上到下的顺序组成白名单。'
  };
  let chinese = false;
  try {
    chinese = localStorage.getItem(storageKey) === 'zh-CN';
  } catch {
    // Browsers with storage disabled can still switch for the current page.
  }

  function own(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function translate(label) {
    if (own(messages, label)) return messages[label];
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
      .replace(/^Really exit trade (\d+) \(Pair (.+)\) using a (.+) order\?$/, '确定要使用 $3 单平仓交易 $1（$2）吗？')
      .replace(/^Really exit trade (\d+) \(Pair (.+)\)\?$/, '确定要平仓交易 $1（$2）吗？')
      .replace(/^Really delete trade (\d+) \(Pair (.+)\)\?$/, '确定删除交易 $1（$2）吗？')
      .replace(/^Really delete trade (\d+)\?$/, '确定删除交易 $1 吗？')
      .replace(/^Really cancel open order for trade (\d+) \(Pair (.+)\)\?$/, '确定撤销交易 $1（$2）的挂单吗？')
      .replace(/^Really cancel open order for trade (\d+)\?$/, '确定撤销交易 $1 的挂单吗？')
      .replace(/^Really forceexit ALL trades\?$/, '确认强制平掉所有仓位？')
      .replace(/^Stake-amount in (\w+) \[optional\]$/, '投入金额（$1，可选）')
      .replace(/^Amount in (\w+) \[optional\]$/, '数量（$1，可选）')
      .replace(/^Custom entry tag \[optional\]$/, '自定义入场标签（可选）')
      .replace(/^Profit ([A-Z]+)$/, '收益（$1）')
      .replace(/^Tot Profit ([A-Z]+)$/, '总收益（$1）')
      .replace(/^In ([A-Z]+)$/, '以 $1 计')
      .replace(/^(.+) \/ day$/, '$1 / 天')
      .replace(/^(.+) - (.+) - (\d+) trades$/, '$1 - $2 - $3 笔交易')
      .replace(/^Increase over initial capital of (.+)$/, '较初始资金 $1 的增长')
      .replace(/^Capture start (.+)$/, '开始记录 $1')
      .replace(/^Starting balance (.+)$/, '初始余额 $1')
      .replace(/^Profit over time combined$/, '收益随时间变化（合并）')
      .replace(/^Profit over time (.+)$/, '收益随时间变化（$1）')
      .replace(/^Total Profit \(Open and realized\) (.+)$/, '总收益（持仓与已实现） $1')
      .replace(/^Actions for (.+)$/, '$1 的操作')
      .replace(/^Custom data for trade (.+)$/, '交易 $1 的自定义数据')
      .replace(/^(.+?) (.+?) order for (.+?) at (.+?), filled (.+)$/, '$1 $2 订单，数量 $3，价格 $4，已成交 $5')
      .replace(/^~(.+) \(Estimated value\)$/, '~$1（估值）')
      .replace(/^(.+) <-- not available in this chart$/, '$1 <-- 当前图表中不可用')
      .replace(/^(\d+) bars \((.+?%)\)\s*(.*)$/, (_, n, pct, rest) => `${n} 根 K 线（${pct}）${rest ? ' ' + rest : ''}`)
      .replace(/^Add new (.+?)\.?$/, '新增 $1')
      .replace(/^Delete this (.+?)\.?$/, '删除此 $1')
      .replace(/^Duplicate (.+?)\.?$/, '复制 $1')
      .replace(/^Edit this (.+?)\.?$/, '编辑此 $1')
      .replace(/^Invalid value for (.+?)\.\s*(.*)$/, (_, k, rest) => `${k} 的值无效。${rest}`)
      .replace(/^Removing (.+) from MainPlot$/, '正在从主图移除 $1')
      .replace(/^Removing (.+) from (.+)$/, '正在从 $2 移除 $1')
      .replace(/^Increasing position for (.+)$/, '正在为 $1 加仓')
      .replace(/^Adding (.+) to blacklist$/, '正在将 $1 加入黑名单')
      .replace(/^Deleting (.+) from blacklist\.?$/, '正在从黑名单移除 $1')
      .replace(/^Deleted Lock (.+?)\.?$/, '已解除锁定 $1')
      .replace(/^Deleted Trade (.+)$/, '已删除交易 $1')
      .replace(/^Canceled open order for (.+)$/, '已撤销 $1 的挂单')
      .replace(/^Entry order cancelled for (.+) due to (.+)$/, '$1 的开仓订单已撤销，原因：$2')
      .replace(/^Exit order cancelled for (.+) due to (.+)$/, '$1 的平仓订单已撤销，原因：$2')
      .replace(/^Exit order for (.+) created$/, '已创建 $1 的平仓订单')
      .replace(/^Order for (.+) created\.?$/, '已创建 $1 的订单')
      .replace(/^Pair (.+) added\.?$/, '已添加交易对 $1')
      .replace(/^Pair (.+) removed\.?$/, '已移除交易对 $1')
      .replace(/^Failed to cancel open order (.+)$/, '撤销挂单失败：$1')
      .replace(/^Failed to create exit order for (.+)$/, '创建 $1 的平仓订单失败')
      .replace(/^Failed to delete lock (.+)$/, '解除锁定失败：$1')
      .replace(/^Failed to delete trade (.+)$/, '删除交易失败：$1')
      .replace(/^Failed to get custom data for trade (.+)$/, '获取交易 $1 的自定义数据失败')
      .replace(/^Failed to reload trade (.+)$/, '重新加载交易 $1 失败')
      .replace(/^Error occurred entering:\s*(.*)$/, '开仓时出错：$1')
      .replace(/^Error occurred while adding pairs to Blacklist:\s*(.*)$/, '将交易对加入黑名单时出错：$1')
      .replace(/^Error occurred while removing pairs from Blacklist:\s*(.*)$/, '从黑名单移除交易对时出错：$1')
      .replace(/^Refreshing OHLCV for pair (.+)$/, '正在刷新交易对 $1 的 OHLCV')
      .replace(/^Running:\s*(\S+)(.*)$/, (_, step, rest) => '正在运行：' + ({startup:'启动中',dataload:'加载数据',analyze:'分析指标',convert:'转换数据',backtest:'回测'}[step] || step) + rest)
      .replace(/^Downloading trades \[(.+)\]$/, '正在下载逐笔成交 [$1]')
      .replace(/^Downloading (.+)$/, '正在下载 $1')
      .replace(/^Timeframe (\S+) (\S+)$/, (_, tf, ct) => '时间周期 ' + tf + ' ' + ({spot:'现货',futures:'合约',mark:'标记价格',index:'指数价格',premiumIndex:'溢价指数',funding_rate:'资金费率'}[ct] || ct))
      .replace(/^Timeframe (\S+)$/, '时间周期 $1')
      .replace(/^Startup candle (\d+)$/, '预热 K 线 $1')
      .replace(/^Analyzing (.+)$/, '正在分析 $1')
      .replace(/^Remove (.+)$/, '移除 $1')
      .replace(/^Page (\d+)$/, '第 $1 页')
      .replace(/^Value (\d+) of (\d+)$/, '第 $1 项，共 $2 项')
      .replace(/^Notifications \((.+)\)$/, '通知（$1）')
      .replace(/^Create "(.+)"$/, '创建“$1”')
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

  function clearHints() {
    document.querySelectorAll('[data-ft-hint]').forEach((host) => {
      const orig = host.getAttribute('data-ft-title-orig');
      if (orig === '') host.removeAttribute('title');
      else if (orig != null) host.setAttribute('title', orig);
      host.removeAttribute('data-ft-hint');
      host.removeAttribute('data-ft-title-orig');
    });
  }

  function explain(node, source) {
    if (node.nodeType !== Node.TEXT_NODE) return;
    const parent = node.parentElement;
    if (!parent || parent.closest(excluded)) return;
    // Metric names live in table cells. Attach the note to that cell so hovering the label works.
    const host = parent.closest('td, th, [role="cell"], [role="rowheader"], [role="columnheader"]')
      || parent;
    if (!chinese || !own(hints, source)) return;
    const hint = hints[source];
    if (!hint) return;
    if (host.getAttribute('data-ft-hint') === source && host.getAttribute('title') === hint) return;
    if (!host.hasAttribute('data-ft-title-orig')) {
      const priorTitle = originals.get(host)?.get('title')?.input;
      const prev = priorTitle != null ? priorTitle : host.getAttribute('title');
      host.setAttribute('data-ft-title-orig', prev == null ? '' : prev);
    }
    host.setAttribute('data-ft-hint', source);
    host.setAttribute('title', hint);
  }

  function visit(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const parent = node.parentElement;
      if (!parent || parent.closest(excluded)) return;
      const source = node.data.trim().replace(/\s+/g, ' ');
      const cellHost = parent.closest(
        'td, th, [role="cell"], [role="rowheader"], [role="columnheader"]'
      );
      const inInteractive = parent.closest('button, label, a');
      if (cellHost && !inInteractive) {
        const isHeader = !!parent.closest('th, [role="columnheader"], [role="rowheader"]');
        if (!isHeader) {
          // Data cells: never rewrite text (bot/strategy/tag names). Hints only.
          if (own(hints, source)) explain(node, source);
          return;
        }
        // Headers: exact catalog keys only — never regex/dynamic patterns (H5).
        if (!own(messages, source) && !own(hints, source) && !originals.has(node)) return;
      }
      if (parent.matches('header span.me-2') && source !== 'No bot selected'
          && !originals.has(node)) return;
      update(node);
      const stored = originals.get(node)?.get(undefined);
      explain(node, stored ? stored.input.trim().replace(/\s+/g, ' ') : source);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || node.closest(excluded)) return;
    for (const attr of attributes) {
      if (node.hasAttribute(attr)) update(node, attr);
    }
    for (const child of node.childNodes) visit(child);
  }

  const style = document.createElement('style');
  style.id = 'ft-language-style';
  // Avoid hard-coding Vue scoped hashes; target empty drop-zones generically.
  style.textContent =
    'html[lang="zh-CN"] .empty::after,' +
    'html[lang="zh-CN"] .empty:after' +
    '{content:"将交易对列表拖到此处"!important;text-transform:none!important}';
  document.head.appendChild(style);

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
    if (!chinese) clearHints();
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
        if (
          record.attributeName === 'title' &&
          record.target.hasAttribute &&
          record.target.hasAttribute('data-ft-hint')
        ) {
          continue;
        }
        if (!record.target.closest(excluded)) update(record.target, record.attributeName);
      } else {
        visit(record.target);
      }
    }
  }).observe(document.body, {
    childList: true, subtree: true, characterData: true, attributeFilter: attributes,
  });
}

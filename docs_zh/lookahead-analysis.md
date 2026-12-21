# 前视分析

本页说明如何校验策略是否存在前视偏差（lookahead bias）。

前视偏差是策略的大敌：有时很容易引入，却可能很难发现。

回测会初始化所有时间戳（将全部 DataFrame 载入内存）并一次性计算全部指标。
若指标或入场/出场信号窥探未来 K 线，回测结果即失真。

`lookahead-analysis` 命令需要可用的历史数据。
如何为感兴趣的交易对与交易所获取数据，见文档 [数据下载](data-download.md)。
`lookahead-analysis` 也支持 FreqAI 策略。

该命令在内部串联回测并通过刺激策略暴露前视偏差；
不直接阅读策略代码，而是比较指标值变化及相对完整回测移动的入场/出场。

`lookahead-analysis` 可使用 [回测](backtesting.md) 的常见选项，但强制以下设置：

- `--cache` 强制为 `none`。
- `--max-open-trades` 强制至少等于交易对数量。
- `--dry-run-wallet` 强制为极大值（10 亿）。
- `--stake-amount` 强制为固定 `10000`（1 万）。
- `--enable-protections` 强制关闭。
- 除非设置 `--lookahead-allow-limit-orders`，否则 `order_types` 强制为 `market`（延迟成交）。

旨在避免用户误报。

!!! Tip "通过 FreqUI 运行 lookahead-analysis"
    在 [Webserver 模式](utils.md#webserver-mode) 下运行 Freqtrade 时，也可通过 FreqUI 运行 `lookahead-analysis`。
    分析可能较久，以后台任务执行。

## lookahead-analysis 命令参考

--8<-- "commands/lookahead-analysis.md"

!!! Note
    上述输出已缩减为 `lookahead-analysis` 在常规回测命令之上新增的选项。

### 简介

许多策略在开发者不知情时仍可能带有前视偏差。
这使回测看起来极度盈利，但不现实，因为策略在「作弊」——窥探模拟/实盘中不可得的数据。

策略能「作弊」的原因之一是 Freqtrade 回测一开始就填充完整 DataFrame（所有 K 线时间戳）。
若程序员不谨慎或不了解内部机制（有时很难弄清），策略就会窥探未来。

本命令用于尝试验证是否存在上述前视偏差。

### 命令如何工作？

先对全部交易对回测，生成指标与入场/出场的基线。
初始回测后检查是否达到 `minimum-trade-amount`；否则取消该策略的 lookahead-analysis。  
此时应扩大 timerange 以获得更多交易，或使用交易更密集的时间段。

设定基线后，对每个入场与出场分别做额外回测，pairlist 长度为 1。  
验证回测完成后，比较基线与切片两个 DataFrame 的列值差异并报告偏差。
全部信号验证完成后生成结果表。

### 如何发现并消除偏差？有偏策略能否挽救？

若在网上发现带偏策略并希望相近结果但无偏差，
多半难以如愿。策略中的偏差往往是「好到不真实」收益的主要驱动力。
剔除推高收益的带偏条件或指标，策略通常会明显变差。
若带偏指标/条件不是策略核心，或存在其他无偏入场/出场信号，可能部分挽救。

### 前视偏差示例

- `shift(-10)` 窥探未来 10 根 K 线。
- 在 populate_* 函数中用 `iloc[]` 访问 DataFrame 特定行。
- for 循环若未严格控制循环范围，容易引入前视偏差。
- 无滚动窗口的聚合如 `.mean()`、`.min()`、`.max()` 会基于**整个** DataFrame 计算，
  信号 K 线会「看到」含未来 K 线的值。
  无偏做法是回看 K 线，例如用 `rolling()`：
  `dataframe['volume_mean_12'] = dataframe['volume'].rolling(12).mean()`
- `ta.MACD(dataframe, 12, 26, 1)` 在 signalperiod 为 1 时会引入偏差。

### 结果表各列含义

- `filename`：被检查的策略文件名
- `strategy`：被检查的策略类名
- `has_bias`：lookahead-analysis 结果。`No` 为好，`Yes` 为差。
- `total_signals`：检查的信号数（默认 20）
- `biased_entry_signals`：发现偏差的入场数
- `biased_exit_signals`：发现偏差的出场数
- `biased_indicators`：`populate_indicators` 中定义的、存在偏差的指标

若带偏入场与出场配对，`biased_exit_signals` 可能出现误报。
但带偏入场通常也会导致带偏出场，
即使出场逻辑本身不产生偏差——尤其入场与出场使用相同带偏指标时。

**先处理入场偏差，再处理出场。**

### 注意事项

- `lookahead-analysis` 只能验证/否定其计算并验证过的交易。
策略信号类型很多时，须自行选择合适参数，确保各类信号至少触发一次。未触发的信号不会被验证，  
会导致假阴性（策略被报为无偏）。
- `lookahead-analysis` 与回测共用选项，可能引入问题。
请勿启用如持仓叠加等会扭曲检查信号数的选项。
若仍要这样做，务必不会用尽 `max_open_trades` 槽位，且回测钱包资金充足。
- `lookahead-analysis` 假设单交易对回测与全 pairlist 回测行为一致（验证运行使用仅含该交易对的 pairlist）。
依赖 pairlist 大小表现不同的策略会被报为有偏（假阳性），例如 `leverage()` 或 `custom_stake_amount()` 回调使用 `len(self.dp.current_whitelist())`，或 `populate_*` 方法跨交易对排序。
适用于所有策略方法，不限于上述例子。
- 限价单与 `custom_entry_price()`、`custom_exit_price()` 组合可能导致延迟成交/出场，产生假阳性。
为避免此情况，本命令强制市价单，即不会调用 `custom_entry_price()` 与 `custom_exit_price()`。
使用 `--lookahead-allow-limit-orders` 会跳过覆盖并使用你配置的订单类型，但已知可能最终产生假阳性。
- 结果表中 `biased_indicators` 列
会将 `set_freqai_targets()` 中定义的 FreqAI 目标指标误标为有偏。  
**这些并非有偏，可安全忽略。**

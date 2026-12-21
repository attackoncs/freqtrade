# Freqtrade 基础

本文介绍 Freqtrade 的基本概念与运行方式。

## Freqtrade 术语

* **Strategy（策略）**：您的交易策略，指示机器人如何操作。
* **Trade（交易）**：持仓。
* **Open Order（未成交订单）**：已挂在交易所、尚未完成的订单。
* **Pair（交易对）**：可交易对，现货通常为 Base/Quote 格式（如 `XRP/USDT`），合约为 `XRP/USDT:USDT`）。
* **Timeframe（时间周期）**：K 线周期（如 `"5m"`、`"1h"` 等）。
* **Indicators（指标）**：技术指标（SMA、EMA、RSI 等）。
* **Limit order（限价单）**：按限价或更优价格成交的限价订单。
* **Market order（市价单）**：保证成交，大单可能影响价格。
* **Current Profit（当前盈亏）**：该持仓当前未实现盈亏，机器人与 UI 中广泛使用。
* **Realized Profit（已实现盈亏）**：已实现的盈亏，主要与[部分平仓](strategy-callbacks.md#adjust-trade-position)相关，其中也说明了计算方式。
* **Total Profit（总盈亏）**：已实现与未实现合计；相对百分比（%）相对该笔交易的总投入计算。

## 手续费处理

Freqtrade 的所有盈亏计算均含手续费。回测 / Hyperopt / Dry-run 使用交易所默认费率（通常为最低档）；实盘使用交易所实际收取的费率（含 BNB 抵扣等）。

## 交易对命名

Freqtrade 遵循 [ccxt 命名约定](https://docs.ccxt.com/#/README?id=consistency-of-base-and-quote-currencies)。在错误市场使用错误命名通常导致机器人无法识别交易对，常见报错如「this pair is not available」。

### 现货交易对命名

现货为 `base/quote`（如 `ETH/USDT`）。

### 合约交易对命名

合约为 `base/quote:settle`（如 `ETH/USDT:USDT`）。

## 机器人执行逻辑

以 dry-run 或 live 模式启动 freqtrade（`freqtrade trade`）会进入主循环，并执行 `bot_start()` 回调。

默认每隔数秒运行一轮（`internals.process_throttle_secs`），大致执行：

* 从持久化存储读取未平仓交易。
* 计算当前可交易对列表。
* 为 pairlist 下载 OHLCV，含全部 [informative pairs](strategy-customization.md#get-data-for-non-tradeable-pairs)。  
  每根 K 线仅执行一次，以减少多余网络请求。
* 调用策略回调 `bot_loop_start()`。
* 逐交易对分析策略：
  * `populate_indicators()`
  * `populate_entry_trend()`
  * `populate_exit_trend()`
* 从交易所更新未成交订单状态。
  * 对已成交订单调用 `order_filled()`。
  * 检查未成交订单超时：
    * 入场单 `check_entry_timeout()`
    * 出场单 `check_exit_timeout()`
    * `adjust_order_price()`
      * 入场单 `adjust_entry_price()`（*仅在未实现 `adjust_order_price()` 时调用*）
      * 出场单 `adjust_exit_price()`（*仅在未实现 `adjust_order_price()` 时调用*）
* 检查现有持仓并可能下出场单。
  * 考虑 stoploss、ROI、exit-signal、`custom_exit()`、`custom_stoploss()`。
  * 按 `exit_pricing` 或 `custom_exit_price()` 确定出场价。
  * 下出场单前调用 `confirm_trade_exit()`。
* 若启用仓位调整，调用 `adjust_trade_position()` 并在需要时追加订单。
* 检查是否仍有可用交易槽（是否达到 `max_open_trades`）。
* 检查入场信号并尝试开新仓：
  * 按 `entry_pricing` 或 `custom_entry_price()` 确定入场价。
  * 保证金/合约模式下调用 `leverage()` 确定杠杆。
  * 调用 `custom_stake_amount()` 确定投入金额。
  * 下入场单前调用 `confirm_trade_entry()`。

循环将持续直到停止机器人。

## 回测 / Hyperopt 执行逻辑

[回测](backtesting.md)或 [Hyperopt](hyperopt.md) 仅执行上述部分逻辑，因多数交易操作完全模拟。

* 加载 pairlist 的历史数据。
* 调用一次 `bot_start()`。
* 计算指标（每交易对调用一次 `populate_indicators()`）。
* 计算入场/出场信号（每交易对调用 `populate_entry_trend()`、`populate_exit_trend()`）。
* 按 K 线循环模拟入场与出场：
  * `bot_loop_start()`
  * 订单超时：`unfilledtimeout` 或 `check_entry_timeout()` / `check_exit_timeout()`。
  * 对未成交订单 `adjust_order_price()`。
    * `adjust_entry_price()`（*仅在未实现 `adjust_order_price()` 时*）
    * `adjust_exit_price()`（*仅在未实现 `adjust_order_price()` 时*）
  * 检查入场信号（`enter_long` / `enter_short` 列）。
  * 确认入场/出场（若策略实现则调用 `confirm_trade_entry()`、`confirm_trade_exit()`）。
  * `custom_entry_price()`（若实现），价格调整到开盘 K 线范围内。
  * 保证金/合约模式：`leverage()`。
  * `custom_stake_amount()`。
  * 若启用仓位调整，`adjust_trade_position()` 判断是否追加订单。
  * 入场成交后 `order_filled()`。
  * `custom_stoploss()`、`custom_exit()` 寻找自定义出场点。
  * 基于 exit-signal、custom-exit、部分平仓的出场：`custom_exit_price()`（价格限制在收盘 K 线内）。
  * 出场成交后 `order_filled()`。
* 生成回测报告

!!! Note
    回测与 Hyperopt 计算中使用交易所默认手续费。可用 `--fee` 为回测/Hyperopt 指定自定义费率。

!!! Warning "回调调用频率"
    回测每根 K 线最多调用各回调一次（`--timeframe-detail` 改为每个明细 K 线一次）。  
    实盘中多数回调每轮迭代调用一次（通常约每 5 秒），可能导致与回测不一致。

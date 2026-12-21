# 高级回测分析

## 分析买入/入场与卖出/出场标签

了解策略在不同买入/入场标签下的行为很有帮助。你可能希望在默认回测输出之外，获得每个买卖条件的更复杂统计，或确定开仓信号 K 线上的指标值。

!!! Note
    下列买入原因分析**仅**适用于回测，*不适用于 Hyperopt*。

须以 `--export` 设为 `signals` 运行回测，以导出信号**与**交易：

``` bash
freqtrade backtesting -c <config.json> --timeframe <tf> --strategy <strategy_name> --timerange=<timerange> --export=signals
```

freqtrade 将输出包含策略、交易对及对应入场/出场信号 K 线 DataFrame 的 pickle 字典。
策略入场越多，文件可能越大，请定期清理 `user_data/backtest_results` 中的旧导出。

下次回测前请删除旧结果，或使用 `--cache none` 以免使用缓存。

成功时，`user_data/backtest_results` 中会出现 `backtest-result-{timestamp}_signals.pkl` 与 `backtest-result-{timestamp}_exited.pkl`。

分析入场/出场标签须使用 `freqtrade backtesting-analysis`，并用空格分隔 `--analysis-groups` 参数：

``` bash
freqtrade backtesting-analysis -c <config.json> --analysis-groups 0 1 2 3 4 5
```

该命令读取最近一次回测结果。`--analysis-groups` 指定各表格输出，展示各组或各笔交易的盈亏，从最简单 (0) 到按交易对、买入与卖出标签最细 (4)：

* 0：按 enter_tag 的总体胜率与盈亏摘要
* 1：按 enter_tag 分组的盈亏摘要
* 2：按 enter_tag 与 exit_tag 分组的盈亏摘要
* 3：按交易对与 enter_tag 分组的盈亏摘要
* 4：按交易对、enter_tag、exit_tag 分组（可能很大）
* 5：按 exit_tag 分组的盈亏摘要

更多选项见 `-h`。

### 使用 backtest-filename

默认 `backtesting-analysis` 处理 `user_data/backtest_results` 中最近一次回测。分析更早的回测可用 `--backtest-filename` 指定文件，随时可重分析历史结果：

``` bash
freqtrade backtesting -c <config.json> --strategy <strategy_name> --timerange <timerange> --export signals --backtest-filename backtest-result-2025-03-05_20-38-34.zip
```

日志中会出现类似下列输出，含导出的带时间戳文件名：

```
2022-06-14 16:28:32,698 - freqtrade.misc - INFO - dumping json to "mystrat_backtest-2022-06-14_16-28-32.json"
```

然后在 `backtesting-analysis` 中使用该文件名：

``` bash
freqtrade backtesting-analysis -c <config.json> --backtest-filename=backtest-result-2025-03-05_20-38-34.zip
```

若结果在其他目录，使用 `--backtest-directory`：

``` bash
freqtrade backtesting-analysis -c <config.json> --backtest-directory custom_results/ --backtest-filename backtest-result-2025-03-05_20-38-34.zip
```

### 调整显示的买卖标签

仅显示部分买卖标签时：

```
--enter-reason-list : Space-separated list of enter signals to analyse. Default: "all"
--exit-reason-list : Space-separated list of exit signals to analyse. Default: "all"
```

示例：

``` bash
freqtrade backtesting-analysis -c <config.json> --analysis-groups 0 2 --enter-reason-list enter_tag_a enter_tag_b --exit-reason-list roi custom_exit_tag_a stop_loss
```

### 输出信号 K 线指标

`freqtrade backtesting-analysis` 的强大之处在于可打印信号 K 线上的指标值，便于细查与调整买入信号指标。使用 `--indicator-list`：

``` bash
freqtrade backtesting-analysis -c <config.json> --analysis-groups 0 2 --enter-reason-list enter_tag_a enter_tag_b --exit-reason-list roi custom_exit_tag_a stop_loss --indicator-list rsi rsi_1h bb_lowerband ema_9 macd macdsignal
```

指标须出现在策略主 DataFrame（主周期或 informative 周期），否则输出中会忽略。

!!! Note "指标列表"
    入场与出场点都会显示指标值。若指定 `--indicator-list all`，
    仅显示入场点指标，以免列表过长（视策略而定）。

下列与 K 线、交易相关字段已内置在分析中，列入 indicator-list 即可自动使用：

* **open_date     :** 开仓时间
* **close_date    :** 平仓时间
* **min_rate      :** 持仓期间最低价
* **max_rate      :** 持仓期间最高价
* **open          :** 信号 K 线开盘价
* **close         :** 信号 K 线收盘价
* **high          :** 信号 K 线最高价
* **low           :** 信号 K 线最低价
* **volume        :** 信号 K 线成交量
* **profit_ratio  :** 交易盈亏比
* **profit_abs    :** 交易绝对盈亏 

#### 指标值示例输出

``` bash
freqtrade backtesting-analysis -c user_data/config.json --analysis-groups 0 --indicator-list chikou_span tenkan_sen 
```

本例在交易入场与出场点显示 `chikou_span` 与 `tenkan_sen`。

示例输出：

| pair      | open_date                 | enter_reason | exit_reason | chikou_span (entry) | tenkan_sen (entry) | chikou_span (exit) | tenkan_sen (exit) |
|-----------|---------------------------|--------------|-------------|---------------------|--------------------|--------------------|-------------------|
| DOGE/USDT | 2024-07-06 00:35:00+00:00 |              | exit_signal | 0.105               | 0.106              | 0.105              | 0.107             |
| BTC/USDT  | 2024-08-05 14:20:00+00:00 |              | roi         | 54643.440           | 51696.400          | 54386.000          | 52072.010         |

`chikou_span (entry)` 为入场时指标值，`chikou_span (exit)` 为出场时指标值。

指标名后缀 `(entry)` / `(exit)` 用于区分入场与出场取值。

!!! Note "全交易范围指标"
    部分全交易指标无 `(entry)` / `(exit)` 后缀，包括：`pair`, `stake_amount`, 
    `max_stake_amount`, `amount`, `open_date`, `close_date`, `open_rate`, `close_rate`, `fee_open`, `fee_close`, `trade_duration`, 
    `profit_ratio`, `profit_abs`, `exit_reason`,`initial_stop_loss_abs`, `initial_stop_loss_ratio`, `stop_loss_abs`, `stop_loss_ratio`, 
    `min_rate`, `max_rate`, `is_open`, `enter_tag`, `leverage`, `is_short`, `open_timestamp`, `close_timestamp` 与 `orders`

#### 按入场或出场过滤指标

默认 `--indicator-list` 同时显示入场与出场指标。仅入场用 `--entry-only`，仅出场用 `--exit-only`。

示例：仅入场指标

``` bash
freqtrade backtesting-analysis -c user_data/config.json --analysis-groups 0 --indicator-list chikou_span tenkan_sen --entry-only
```

示例：仅出场指标

``` bash
freqtrade backtesting-analysis -c user_data/config.json --analysis-groups 0 --indicator-list chikou_span tenkan_sen --exit-only
```

!!! note 
    使用上述过滤时，指标名不再带 `(entry)` 或 `(exit)` 后缀。

### 按日期过滤交易输出

仅显示回测 timerange 内某段交易时，使用常规 `timerange`，格式 `YYYYMMDD-[YYYYMMDD]`，起始含、结束不含：

```
--timerange : Timerange to filter output trades, start date inclusive, end date exclusive. e.g. 20220101-20221231
```

示例：回测区间为 `20220101-20221231`，仅输出 1 月交易：

``` bash
freqtrade backtesting-analysis -c <config.json> --timerange 20220101-20220201
```

### 打印被拒绝的信号

使用 `--rejected-signals`：

``` bash
freqtrade backtesting-analysis -c <config.json> --rejected-signals
```

### 将表格写入 CSV

部分表格较大，不宜全部打印到终端。
使用 `--analysis-to-csv` 关闭标准输出表格并写入 CSV。

``` bash
freqtrade backtesting-analysis -c <config.json> --analysis-to-csv
```

默认按 `backtesting-analysis` 中指定的每个输出表各写一个文件，例如：

``` bash
freqtrade backtesting-analysis -c <config.json> --analysis-to-csv --rejected-signals --analysis-groups 0 1
```

写入 `user_data/backtest_results`：

* rejected_signals.csv
* group_0.csv
* group_1.csv

覆盖输出目录可加 `--analysis-csv-path`：

``` bash
freqtrade backtesting-analysis -c <config.json> --analysis-to-csv --analysis-csv-path another/data/path/
```

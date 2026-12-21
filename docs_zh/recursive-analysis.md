# 递归分析

本页说明如何校验策略中因某些指标的递归问题导致的不准确。

递归公式将数列任一项定义为相对其前项（前若干项）的关系。例如 a<sub>n</sub> = a<sub>n-1</sub> + b。

这对 Freqtrade 为何重要？回测时机器人会获得指定 timerange 内交易对的完整数据；模拟/实盘则受交易所所给数据量限制。

例如计算名为 `steps` 的极简指标：第一行恒为 0，其后每行等于前一行加 1。若用最近 1000 根 K 线计算，第一行 `steps` 为 0，最后一根已收盘 K 线的 `steps` 为 999。

若只用最近 500 根 K 线？最后一根已收盘 K 线的 `steps` 为 499 而非 999。该差异会导致回测与模拟/实盘结果不同。

`recursive-analysis` 需要历史数据。获取数据见 [数据下载](data-download.md)。

该命令基于不同长度数据准备并计算指标；
不回测策略本身，只计算指标。对不同 `startup_candle_count` 计算完成后，比较各 `startup_candle_count` 在最后一行的值与基准计算的差异。

命令设置：

- 用 `-p` 指定要分析的交易对。仅看指标值时多交易对冗余。宜选价格较高、波动适中的交易对（如 BTC、ETH）以避免舍入问题。未指定时使用白名单第一个交易对。
- 建议较长 timerange（至少 5000 根 K 线），使作为基准的初始指标计算自身递归问题极小或没有。例如 5m 周期 5000 根 K 线约 18 天。
- `--cache` 强制为 `none`，避免自动加载先前指标计算。

除递归公式检查外，该命令还对指标值做简单前视偏差检查。完整前视检查请用 [前视分析](lookahead-analysis.md)。

!!! Tip "通过 FreqUI 运行 recursive-analysis"
    在 [Webserver 模式](utils.md#webserver-mode) 下也可通过 FreqUI 运行 `recursive-analysis`。
    分析可能较久，以后台任务执行。

## recursive-analysis 命令参考

--8<-- "commands/recursive-analysis.md"

### 为何默认 startup candles 用奇数？

startup candles 默认值为奇数。机器人从交易所 API 拉取 K 线时，最后一根为机器人检查的「当前 K 线」，其余为「startup candles」。

例如 Binance 每次 API 调用允许 1000 根 K 线。收到 1000 根时，最后一根为「当前 K 线」，前 999 根为「startup candles」。若将 startup candle 数设为 1000 而非 999，机器人会尝试拉取 1001 根。交易所 API 会分页返回，例如 Binance 为 1000 + 1 两组。结果是机器人认为策略需要 1001 根数据，从而下载 2000 根：1 根「当前」+ 1999 根「startup」。

此外交易所限制连续批量 API 调用次数，例如 Binance 为 5 次。在不触及速率限制下，从 Binance 最多下载 5000 根 K 线，故 `startup_candle_count` 最大约为 4999。

请注意交易所可能随时更改该限制且未必提前通知。

### 命令如何工作？

- 首先用提供的 timerange 做初始指标计算，生成指标值基准。
- 设定基准后，对每个不同的 startup candle 数值做额外运行。
- 命令比较最后一根 K 行上的指标值并以表格报告差异。

## 理解 recursive-analysis 输出

以下为至少一个指标存在递归公式问题时的示例结果表：

```
| indicators   | 20      | 40      | 80     | 100    | 150     | 300     | 999    |
|--------------+---------+---------+--------+--------+---------+---------+--------|
| rsi_30       | nan%    | -6.025% | 0.612% | 0.828% | -0.140% | 0.000%  | 0.000% |
| rsi_14       | 24.141% | -0.876% | 0.070% | 0.007% | -0.000% | -0.000% | -      |
```

列标题为分析中使用的不同 `startup_candle_count`。表中数值为相对基准的指标计算方差。

`nan%` 表示数据不足无法计算该指标。例如仅 21 根 K 线（1 当前 + 20 startup）无法计算周期 30 的 RSI。

用户应逐指标评估：所选 `startup_candle_count` 是否使方差足够小，以致不影响入场/出场。

因此追求绝对零方差（`-`）未必最佳，部分指标可能需要很长 `startup_candle_count` 才能达到零方差。

## 注意事项

- `recursive-analysis` 仅计算并比较最后一行的指标值。输出表报告不同 startup candle 计算与原始基准的百分比差异，不包含对入场/出场的实际影响。
- 理想情况是尽管 startup candle 变化，指标方差为 0（或极接近 0%）。现实中 EMA 等指标使用递归公式，目标不一定是零方差，而是方差足够低（从而 `startup_candle_count` 足够高），使指标固有的递归对交易决策无实质影响。
- `recursive-analysis` 仅对 `populate_indicators` 与 `@informative` 装饰器运行计算。若在 `populate_entry_trend` 或 `populate_exit_trend` 中计算指标，不会被执行。

## 通过 REST API 运行 recursive-analysis

在 [Webserver 模式](utils.md#webserver-mode) 下也可通过 REST API 触发 `recursive-analysis`。
分析可能较久，以后台任务执行。

1. `POST /api/v1/recursive_analysis`，JSON 体至少含 `strategy` 与 `timerange`（可选：`timeframe`、`startup_candle`）。交易对来自 webserver 配置。返回 `job_id`。
2. 轮询 `GET /api/v1/background/{job_id}` 查看进度。
3. 完成后通过 `GET /api/v1/recursive_analysis/{job_id}` 获取结果。

同一时间只能运行一种分析（前视或递归）。

# 回测

本文说明如何通过回测验证策略表现。

回测需要可用的历史数据。获取目标交易对与交易所数据见文档 [数据下载](data-download.md)。

回测也可在 [Web 服务模式](freq-ui.md#backtesting)下通过 Web 界面运行。

## 回测命令参考

--8<-- "commands/backtesting.md"

## 用回测检验策略

当你已有较好的入场/出场逻辑与部分历史数据，希望用真实历史行情检验时，即为[回测](https://en.wikipedia.org/wiki/Backtesting)。

回测默认使用配置文件中的交易对，并从 `user_data/data/<exchange>` 加载历史 K 线（OHLCV）数据。
若某交易所/交易对/时间周期组合无数据，回测会提示先用 `freqtrade download-data` 下载；详见 [数据下载](data-download.md)。

回测结果用于判断机器人盈利概率是否高于亏损。

所有盈亏计算含手续费；freqtrade 使用交易所默认费率。

!!! Warning "回测中使用动态交易对列表"
    可以使用动态 pairlist（并非所有 handler 都允许在回测模式使用），但其依赖**当前**市场状态，无法反映历史上的 pairlist。
    使用 StaticPairList 以外的 pairlist 时，回测结果不可保证可复现。
    详见 [pairlist 文档](plugins.md#pairlists)。

    若要可复现，建议用 [`test-pairlist`](utils.md#test-pairlist) 生成列表并作为静态白名单使用。

!!! Note
    默认 Freqtrade 将回测结果导出到 `user_data/backtest_results`。
    导出成交可用于[进一步分析](#further-backtest-result-analysis)，或由 [绘图子命令](plotting.md#plot-price-and-indicators)（`freqtrade plot-dataframe`）使用。

### 起始余额

回测需要起始余额，可通过命令行 `--dry-run-wallet <balance>` 或 `--starting-balance <balance>`，或配置项 `dry_run_wallet` 指定。
该值须大于 `stake_amount`，否则无法模拟任何交易。

### 动态投入金额

将 `stake_amount` 设为 `"unlimited"` 可启用[动态投入金额](configuration.md#dynamic-stake-amount)，起始余额会按 `max_open_trades` 等分。
早期盈利会提高后续单笔投入，从而在回测期内形成复利效应。

### 回测命令示例

默认 5 分钟 K 线（OHLCV）

```bash
freqtrade backtesting --strategy AwesomeStrategy
```

其中 `--strategy AwesomeStrategy` / `-s AwesomeStrategy` 为策略类名，对应 `user_data/strategies` 目录下的 Python 文件。

---

使用 1 分钟 K 线（OHLCV）

```bash
freqtrade backtesting --strategy AwesomeStrategy --timeframe 1m
```

---

指定起始余额 1000（以 stake 币种计）

```bash
freqtrade backtesting --strategy AwesomeStrategy --dry-run-wallet 1000
```

---

使用其他磁盘上的历史 K 线（OHLCV）数据源

假设已从 Binance 下载历史数据并放在 `user_data/data/binance-20180101` 目录，可如下回测：

```bash
freqtrade backtesting --strategy AwesomeStrategy --datadir user_data/data/binance-20180101 
```

---

比较多个策略

```bash
freqtrade backtesting --strategy-list SampleStrategy1 AwesomeStrategy --timeframe 5m
```

`SampleStrategy1` 与 `AwesomeStrategy` 为策略类名。

---

不将成交导出到文件

```bash
freqtrade backtesting --strategy backtesting --export none --config config.json 
```

仅在确定不再绘图或分析结果时使用。

---

将成交导出到自定义目录

```bash
freqtrade backtesting --strategy backtesting --export trades --backtest-directory=user_data/custom-backtest-results
```

---

另请阅读[策略启动期](strategy-customization.md#strategy-startup-period)。

---

指定自定义手续费

账户有时享有 ccxt 不可见的手续费返还（随账户规模或月成交量起算），回测可用 `--fee` 传入该比率。
手续费以比率表示，入场与出场各计一次。

例如单笔佣金 0.1%（比率 0.001）时：

```bash
freqtrade backtesting --fee 0.001
```

!!! Note
    仅在试验不同手续费时设置该选项（或对应配置）；默认回测从交易所交易对/市场信息读取默认费率。

---

用 timerange 缩小测试集

`--timerange` 可限制使用的数据范围。

例如 `--timerange=20190501-` 表示从输入数据中 2019 年 5 月 1 日起的全部可用数据。

```bash
freqtrade backtesting --timerange=20190501-
```

也可指定具体日期区间。

完整 timerange 写法：

- 数据截至 2026/01/31：`--timerange=-20260131`
- 数据自 2026/01/31 起：`--timerange=20260131-`
- 数据自 2026/01/31 至 2026/03/01：`--timerange=20260131-20260301`
- 数据自 2026/01/31 15:30 至 2026/03/01 18:00：`--timerange=20260131T1530-20260301T1800`
- POSIX/epoch 时间戳 1782086400–1782144960：`--timerange=1782086400-1782144960`

timerange 两侧各自解析，时间均为 UTC，支持格式：

| 格式 | 示例 | 说明 |
|--------|---------|-------------|
| `yyyymmdd` | `20260131` | 日期，对应当日 00:00 |
| `yyyymmddThhmm` | `20260131T1530` | 日期与时间（24 小时制，时与分） |
| `yyyymmddThhmmss` | `20260131T053045` | 日期与时间（含秒） |
| epoch（秒） | `1782086400` | POSIX 时间戳（10 位，秒） |
| epoch（毫秒） | `1782086400000` | POSIX 时间戳（13 位，毫秒） |

同一 timerange 可混合格式，例如 `--timerange=20260131-20260301T1200`。
一侧留空（`20260131-` 或 `-20260301`）表示该端不设界。

## 理解回测结果

回测中最重要的是读懂结果。

回测报告大致如下：

```
                                               BACKTESTING REPORT                                                
┏━━━━━━━━━━━━━━━┳━━━━━━━━┳━━━━━━━━━━━━━━┳━━━━━━━━━━━━━┳━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━━━━━━━━━┓
┃          Pair ┃ Trades ┃ Avg Profit % ┃  Tot Profit ┃ Tot Profit % ┃    Avg Duration ┃  Win  Draw  Loss  Win% ┃
┡━━━━━━━━━━━━━━━╇━━━━━━━━╇━━━━━━━━━━━━━━╇━━━━━━━━━━━━━╇━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━━━━━━━━━┩
│ LTC/USDT:USDT │     16 │         1.01 │      56.882 │         5.69 │        16:16:00 │   16     0     0   100 │
│ ETC/USDT:USDT │     12 │         0.73 │      31.513 │         3.15 │         9:55:00 │   11     0     1  91.7 │
│ ETH/USDT:USDT │      8 │         0.69 │      18.659 │         1.87 │ 1 day, 13:55:00 │    7     0     1  87.5 │
│ XLM/USDT:USDT │     10 │          0.3 │      10.694 │         1.07 │        12:08:00 │    9     0     1  90.0 │
│ BTC/USDT:USDT │      8 │         0.22 │       7.502 │         0.75 │ 3 days, 1:24:00 │    6     0     2  75.0 │
│ XRP/USDT:USDT │      9 │        -0.13 │      -6.837 │        -0.68 │        21:18:00 │    8     0     1  88.9 │
│ DOT/USDT:USDT │      6 │        -0.39 │      -9.169 │        -0.92 │         5:35:00 │    4     0     2  66.7 │
│ ADA/USDT:USDT │      8 │        -1.75 │     -52.089 │        -5.21 │        11:38:00 │    6     0     2  75.0 │
│         TOTAL │     77 │         0.23 │      57.157 │         5.72 │        22:12:00 │   67     0    10  87.0 │
└───────────────┴────────┴──────────────┴─────────────┴──────────────┴─────────────────┴────────────────────────┘
                                             LEFT OPEN TRADES REPORT                                              
┏━━━━━━━━━━━━━━━┳━━━━━━━━┳━━━━━━━━━━━━━━┳━━━━━━━━━━━━━┳━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━━━━━━━━━┓
┃          Pair ┃ Trades ┃ Avg Profit % ┃  Tot Profit ┃ Tot Profit % ┃     Avg Duration ┃  Win  Draw  Loss  Win% ┃
┡━━━━━━━━━━━━━━━╇━━━━━━━━╇━━━━━━━━━━━━━━╇━━━━━━━━━━━━━╇━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━━━━━━━━━┩
│ BTC/USDT:USDT │      1 │        -4.14 │      -9.930 │        -0.99 │ 17 days, 8:00:00 │    0     0     1     0 │
│ ETC/USDT:USDT │      1 │        -4.24 │     -15.365 │        -1.54 │         10:40:00 │    0     0     1     0 │
│ DOT/USDT:USDT │      1 │        -5.29 │     -19.166 │        -1.92 │         11:30:00 │    0     0     1     0 │
│         TOTAL │      3 │        -4.56 │     -44.461 │        -4.45 │  6 days, 2:03:00 │    0     0     3     0 │
└───────────────┴────────┴──────────────┴─────────────┴──────────────┴──────────────────┴────────────────────────┘
                                              ENTER TAG STATS                                              
┏━━━━━━━━━━━┳━━━━━━━━━┳━━━━━━━━━━━━━━┳━━━━━━━━━━━━━┳━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ Enter Tag ┃ Entries ┃ Avg Profit % ┃  Tot Profit ┃ Tot Profit % ┃ Avg Duration ┃  Win  Draw  Loss  Win% ┃
┡━━━━━━━━━━━╇━━━━━━━━━╇━━━━━━━━━━━━━━╇━━━━━━━━━━━━━╇━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━━━━━━━━━┩
│     OTHER │      77 │         0.23 │      57.157 │         5.72 │     22:12:00 │   67     0    10  87.0 │
│     TOTAL │      77 │         0.23 │      57.157 │         5.72 │     22:12:00 │   67     0    10  87.0 │
└───────────┴─────────┴──────────────┴─────────────┴──────────────┴──────────────┴────────────────────────┘
                                              EXIT REASON STATS                                               
┏━━━━━━━━━━━━━┳━━━━━━━┳━━━━━━━━━━━━━━┳━━━━━━━━━━━━━┳━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ Exit Reason ┃ Exits ┃ Avg Profit % ┃  Tot Profit ┃ Tot Profit % ┃    Avg Duration ┃  Win  Draw  Loss  Win% ┃
┡━━━━━━━━━━━━━╇━━━━━━━╇━━━━━━━━━━━━━━╇━━━━━━━━━━━━━╇━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━━━━━━━━━┩
│         roi │    67 │         1.06 │     245.117 │        24.51 │        15:49:00 │   67     0     0   100 │
│ exit_signal │     4 │        -2.23 │     -31.226 │        -3.12 │  1 day, 8:38:00 │    0     0     4     0 │
│  force_exit │     3 │        -4.56 │     -44.461 │        -4.45 │ 6 days, 2:03:00 │    0     0     3     0 │
│   stop_loss │     3 │       -10.14 │    -112.273 │       -11.23 │  1 day, 3:05:00 │    0     0     3     0 │
│       TOTAL │    77 │         0.23 │      57.157 │         5.72 │        22:12:00 │   67     0    10  87.0 │
└─────────────┴───────┴──────────────┴─────────────┴──────────────┴─────────────────┴────────────────────────┘
                                                      MIXED TAG STATS                                                      
┏━━━━━━━━━━━┳━━━━━━━━━━━━━┳━━━━━━━━┳━━━━━━━━━━━━━━┳━━━━━━━━━━━━━┳━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ Enter Tag ┃ Exit Reason ┃ Trades ┃ Avg Profit % ┃  Tot Profit ┃ Tot Profit % ┃    Avg Duration ┃  Win  Draw  Loss  Win% ┃
┡━━━━━━━━━━━╇━━━━━━━━━━━━━╇━━━━━━━━╇━━━━━━━━━━━━━━╇━━━━━━━━━━━━━╇━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━━━━━━━━━┩
│           │         roi │     67 │         1.06 │     245.117 │        24.51 │        15:49:00 │   67     0     0   100 │
│           │ exit_signal │      4 │        -2.23 │     -31.226 │        -3.12 │  1 day, 8:38:00 │    0     0     4     0 │
│           │  force_exit │      3 │        -4.56 │     -44.461 │        -4.45 │ 6 days, 2:03:00 │    0     0     3     0 │
│           │   stop_loss │      3 │       -10.14 │    -112.273 │       -11.23 │  1 day, 3:05:00 │    0     0     3     0 │
│     TOTAL │             │     77 │         0.23 │      57.157 │         5.72 │        22:12:00 │   67     0    10  87.0 │
└───────────┴─────────────┴────────┴──────────────┴─────────────┴──────────────┴─────────────────┴────────────────────────┘
                                   SUMMARY METRICS                                    
┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ Metric                                 ┃ Value                                     ┃
┡━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┩
│ Backtesting from                       │ 2025-07-01 00:00:00                       │
│ Backtesting to                         │ 2025-08-01 00:00:00                       │
│ Trading Mode                           │ Isolated Futures                          │
│ Max open trades                        │ 3                                         │
│                                        │                                           │
│ Total/Daily Avg Trades                 │ 77 / 2.48                                 │
│ Starting balance                       │ 1000 USDT                                 │
│ Final balance                          │ 1057.157 USDT                             │
│ Absolute profit                        │ 57.157 USDT                               │
│ Total profit %                         │ 5.72%                                     │
│ CAGR %                                 │ 92.41%                                    │
│ Sharpe (closed trades)                 │ 3.89                                      │
│ Sortino (closed trades)                │ 2.57                                      │
│ Calmar (closed trades)                 │ 43.03                                     │
│ SQN                                    │ 0.71                                      │
│ Mean profit p-value                    │ 0.4768                                    │
│ Profit factor                          │ 1.30                                      │
│ Expectancy (Ratio)                     │ 0.74 (0.04)                               │
│ Avg. daily profit                      │ 1.844 USDT                                │
│ Avg. stake amount                      │ 345.478 USDT                              │
│ Market change                          │ 30.51%                                    │
│ Total trade volume                     │ 53390.788 USDT                            │
│                                        │                                           │
│ Long / Short trades                    │ 67 / 10                                   │
│ Long / Short profit %                  │ 9.19% / -3.48%                            │
│ Long / Short profit USDT               │ 91.940 / -34.783                          │
│                                        │                                           │
│ Best Pair                              │ LTC/USDT:USDT 5.69%                       │
│ Worst Pair                             │ ADA/USDT:USDT -5.21%                      │
│ Best trade                             │ XRP/USDT:USDT 2.00%                       │
│ Worst trade                            │ ADA/USDT:USDT -10.17%                     │
│ Best day                               │ 27.031 USDT                               │
│ Worst day                              │ -47.826 USDT                              │
│ Days win/draw/lose                     │ 20 / 6 / 5                                │
│ Min/Max/Avg. Duration Winners          │ 0d 00:35 / 5d 18:15 / 0d 15:49            │
│ Min/Max/Avg. Duration Losers           │ 0d 10:40 / 17d 08:00 / 2d 17:00           │
│ Max Consecutive Wins / Loss            │ 36 / 3                                    │
│ Rejected Entry signals                 │ 258                                       │
│ Entry/Exit Timeouts                    │ 0 / 0                                     │
│                                        │                                           │
│ Min/Max balance (closed trades)        │ 1003.205 USDT / 1151.425 USDT             │
│ Max % of account underwater            │ 8.19%                                     │
│ Absolute drawdown                      │ 94.268 USDT (8.19%)                       │
│ Drawdown duration                      │ 9 days 08:50:00                           │
│ Profit at drawdown start               │ 151.425 USDT                              │
│ Profit at drawdown end                 │ 57.157 USDT                               │
│ Drawdown start                         │ 2025-07-22 15:10:00                       │
│ Drawdown end                           │ 2025-08-01 00:00:00                       │
│                                        │                                           │
│ Wallet based Metrics                   │                                           │
│ Min/Max balance (wallet balance)       │ 1000 USDT / 1151.425 USDT                 │
│ Min/Max balance dates (wallet balance) │ 2025-07-01 00:05:00 / 2025-07-22 15:15:00 │
│ Max % of account underwater (balance)  │ 5.01%                                     │
│ Absolute drawdown (wallet balance)     │ 54.76 USDT (4.76%)                        │
│ Drawdown duration                      │ 7 days 20:35:00                           │
│ Profit at drawdown start               │ 151.425 USDT                              │
│ Profit at drawdown end                 │ 96.664 USDT                               │
│ Drawdown start                         │ 2025-07-22 15:15:00                       │
│ Drawdown end                           │ 2025-07-30 11:50:00                       │
│ Sharpe (daily wallet balance)          │ 4.42                                      │
│ Sortino (daily wallet balance)         │ 4.35                                      │
│ Calmar (daily wallet balance)          │ 136.07                                    │
└────────────────────────────────────────┴───────────────────────────────────────────┘

Backtested 2025-07-01 00:00:00 -> 2025-08-01 00:00:00 | Max open trades : 3
                                                        STRATEGY SUMMARY                                                        
┏━━━━━━━━━━━━━━━━┳━━━━━━━━┳━━━━━━━━━━━━━━┳━━━━━━━━━━━━━┳━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━┓
┃       Strategy ┃ Trades ┃ Avg Profit % ┃  Tot Profit ┃ Tot Profit % ┃ Avg Duration ┃  Win  Draw  Loss  Win% ┃       Drawdown ┃
┡━━━━━━━━━━━━━━━━╇━━━━━━━━╇━━━━━━━━━━━━━━╇━━━━━━━━━━━━━╇━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━┩
│ SampleStrategy │     77 │         0.23 │      57.157 │         5.72 │     22:12:00 │   67     0    10  87.0 │ 94.268   8.19% │
└────────────────┴────────┴──────────────┴─────────────┴──────────────┴──────────────┴────────────────────────┴────────────────┘

```

### 回测报告表

第一张表包含机器人完成的全部成交，含「未平仓」交易。

最后一行给出策略整体表现，例如：

```
│         TOTAL │     77 │         0.22 │          54.774 │         5.48 │        22:12:00 │   67     0    10  87.0 │
```

上例中机器人共 `77` 笔交易，平均持仓 `22:12:00`，收益率 `5.48%`，即以 1000 USDT 起始资金共盈利 `54.774 USDT`。

`Avg Profit %` 列为各笔平均收益率；`Tot Profit %` 为相对起始余额的总收益率。

起始余额 1000 USDT、绝对盈利 54.774 USDT 时，`Tot Profit %` 为 `(54.774 / 1000) * 100 ~= 5.48%`。

策略表现受入场逻辑、出场逻辑以及 `minimal_roi`、`stop_loss` 设置共同影响。

例如 `minimal_roi` 仅 `"0": 0.01` 时，单笔盈利很难超过 1%（因达到 1% 即会出场）。

```json
"minimal_roi": {
    "0":  0.01
},
```

反之，若 `minimal_roi` 过高（如 `"0": 0.55` 即 55%），几乎很难达到。
因此表现是策略各要素、配置与所选交易对的综合结果。

### 未平仓报告表

第二张表列出回测结束时被 `force_exit` 的持仓，以呈现完整画面。
回测区间总有终点，而实盘可长期运行，故需此类模拟。
这些成交亦计入第一表，此处单独列出便于查看。

### 入场标签统计表

第三表按入场标签（如 `enter_long`、`enter_short`）统计：入场次数、平均收益率、stake 币种总盈利、总收益率、平均持仓时长及胜/平/负笔数。

### 出场原因统计表

第四表汇总出场原因（如 `exit_signal`、`roi`、`stop_loss`、`force_exit`）。可据此判断改进方向（例如 `exit_signal` 亏损居多时应优化出场信号或考虑关闭）。

### 混合标签统计表

第五表交叉入场标签与出场原因，展示不同组合的详细表现，便于找出更有效的入场/出场搭配。

### 汇总指标

报告最后是汇总指标表，列出回测数据上的关键绩效指标。

```
                                   SUMMARY METRICS                                    
┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓
┃ Metric                                 ┃ Value                                     ┃
┡━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┩
│ Backtesting from                       │ 2025-07-01 00:00:00                       │
│ Backtesting to                         │ 2025-08-01 00:00:00                       │
│ Trading Mode                           │ Isolated Futures                          │
│ Max open trades                        │ 3                                         │
│                                        │                                           │
│ Total/Daily Avg Trades                 │ 77 / 2.48                                 │
│ Starting balance                       │ 1000 USDT                                 │
│ Final balance                          │ 1057.157 USDT                             │
│ Absolute profit                        │ 57.157 USDT                               │
│ Total profit %                         │ 5.72%                                     │
│ CAGR %                                 │ 92.41%                                    │
│ Sharpe (closed trades)                 │ 3.89                                      │
│ Sortino (closed trades)                │ 2.57                                      │
│ Calmar (closed trades)                 │ 43.03                                     │
│ SQN                                    │ 0.71                                      │
│ Mean profit p-value                    │ 0.4768                                    │
│ Profit factor                          │ 1.30                                      │
│ Expectancy (Ratio)                     │ 0.74 (0.04)                               │
│ Avg. daily profit                      │ 1.844 USDT                                │
│ Avg. stake amount                      │ 345.478 USDT                              │
│ Market change                          │ 30.51%                                    │
│ Total trade volume                     │ 53390.788 USDT                            │
│                                        │                                           │
│ Long / Short trades                    │ 67 / 10                                   │
│ Long / Short profit %                  │ 9.19% / -3.48%                            │
│ Long / Short profit USDT               │ 91.940 / -34.783                          │
│                                        │                                           │
│ Best Pair                              │ LTC/USDT:USDT 5.69%                       │
│ Worst Pair                             │ ADA/USDT:USDT -5.21%                      │
│ Best trade                             │ XRP/USDT:USDT 2.00%                       │
│ Worst trade                            │ ADA/USDT:USDT -10.17%                     │
│ Best day                               │ 27.031 USDT                               │
│ Worst day                              │ -47.826 USDT                              │
│ Days win/draw/lose                     │ 20 / 6 / 5                                │
│ Min/Max/Avg. Duration Winners          │ 0d 00:35 / 5d 18:15 / 0d 15:49            │
│ Min/Max/Avg. Duration Losers           │ 0d 10:40 / 17d 08:00 / 2d 17:00           │
│ Max Consecutive Wins / Loss            │ 36 / 3                                    │
│ Rejected Entry signals                 │ 258                                       │
│ Entry/Exit Timeouts                    │ 0 / 0                                     │
│                                        │                                           │
│ Min/Max balance (closed trades)        │ 1003.205 USDT / 1151.425 USDT             │
│ Max % of account underwater            │ 8.19%                                     │
│ Absolute drawdown                      │ 94.268 USDT (8.19%)                       │
│ Drawdown duration                      │ 9 days 08:50:00                           │
│ Profit at drawdown start               │ 151.425 USDT                              │
│ Profit at drawdown end                 │ 57.157 USDT                               │
│ Drawdown start                         │ 2025-07-22 15:10:00                       │
│ Drawdown end                           │ 2025-08-01 00:00:00                       │
│                                        │                                           │
│ Wallet based Metrics                   │                                           │
│ Min/Max balance (wallet balance)       │ 1000 USDT / 1151.425 USDT                 │
│ Min/Max balance dates (wallet balance) │ 2025-07-01 00:05:00 / 2025-07-22 15:15:00 │
│ Max % of account underwater (balance)  │ 5.01%                                     │
│ Absolute drawdown (wallet balance)     │ 54.76 USDT (4.76%)                        │
│ Drawdown duration                      │ 7 days 20:35:00                           │
│ Profit at drawdown start               │ 151.425 USDT                              │
│ Profit at drawdown end                 │ 96.664 USDT                               │
│ Drawdown start                         │ 2025-07-22 15:15:00                       │
│ Drawdown end                           │ 2025-07-30 11:50:00                       │
│ Sharpe (daily wallet balance)          │ 4.42                                      │
│ Sortino (daily wallet balance)         │ 4.35                                      │
│ Calmar (daily wallet balance)          │ 136.07                                    │
└────────────────────────────────────────┴───────────────────────────────────────────┘
```

- `Backtesting from` / `Backtesting to`：回测区间（通常由 `--timerange` 指定）。
- `Trading Mode`：现货或合约交易。
- `Max open trades`：`max_open_trades`（或 `--max-open-trades`）与 pairlist 交易对数中的较小值。
- `Total/Daily Avg Trades`：与主表总成交数一致 / 总成交除以回测天数（可估计策略交易频率）。
- `Starting balance`：起始余额（配置或 CLI 的 dry-run-wallet）。
- `Final balance`：期末余额 = 起始余额 + 绝对盈利。
- `Absolute profit`：stake 币种计的盈利。
- `Total profit %`：总收益率，与主表 `TOTAL` 行的 `Tot Profit %` 一致，计算公式 `(期末资金 − 起始资金) / 起始资金`。
- `CAGR %`：复合年化增长率。
- `Sharpe (closed trades)`：仅已平仓交易的年化 Sharpe。
- `Sortino (closed trades)`：仅已平仓交易的年化 Sortino。
- `Calmar (closed trades)`：仅已平仓交易的年化 Calmar。
- `SQN`：系统质量数（SQN，Van Tharp）。
- `Mean profit p-value`：单样本 t 检验双侧 p 值，零假设为单笔平均收益为 0，即「平均盈利是否显著异于噪声」。通常以 `0.05` 为显著性参考；其 t 统计量与 `SQN` 相关，解读见下注。
- `Profit factor`：盈利交易利润之和除以亏损交易亏损之和。
- `Expectancy (Ratio)`：每笔期望收益；为负表示策略整体不盈利。
- `Avg. daily profit`：日均盈利 = 总盈利 / 回测天数。
- `Avg. stake amount`：平均投入金额（固定 `stake_amount` 或动态投入时的均值）。
- `Market change`：回测期内市场变化，为各交易对首末 K 线 `close` 变动的平均值。
- `Total trade volume`：为达成上述盈利在交易所产生的成交量。
- `Long / Short trades`：多/空成交笔数（有空头时显示）。
- `Long / Short profit %`：多/空收益率（有空头时显示）。
- `Long / Short profit USDT`：多/空 stake 币种盈利（有空头时显示）。
- `Best Pair` / `Worst Pair`：表现最好/最差交易对及对应 `Tot Profit %`。
- `Best trade` / `Worst trade`：单笔最大盈利与最大亏损。
- `Best day` / `Worst day`：按日盈利最好/最差的一天。
- `Days win/draw/lose`：盈利/亏损天数（平局通常为无平仓日）。
- `Min/Max/Avg. Duration Winners`：盈利单最短/最长/平均持仓。
- `Min/Max/Avg. Duration Losers`：亏损单最短/最长/平均持仓。
- `Max Consecutive Wins / Loss`：最大连续盈利/亏损笔数。
- `Rejected Entry signals`：因达到 `max_open_trades` 而无法执行的入场信号数。
- `Entry/Exit Timeouts`：未成交的入场/出场订单数（使用自定义定价时相关）。
- `Min/Max balance (closed trades)`：按已平仓推算的回测期内最低/最高钱包余额。
- `Max % of account underwater`：相对峰值的账户最大回撤百分比，`(峰值余额 − 当前余额) / 峰值余额` 的最大值。
- `Absolute drawdown`：最大绝对回撤及相对账户百分比，`(绝对回撤) / (回撤高点 + 起始余额)`。
- `Absolute drawdown (wallet balance)`：基于含浮盈浮亏余额的最大绝对回撤（公式同上）。
- `Drawdown duration`：最大回撤持续时长。
- `Profit at drawdown start` / `Profit at drawdown end`：最大回撤起止时的盈利。
- `Drawdown start` / `Drawdown end`：最大回撤起止时间（可用 `plot-dataframe` 可视化）。
- `Min/Max balance (wallet balance)`：含未平仓占用资金的最低/最高钱包余额。
- `Min/Max balance dates (wallet balance)`：上述最低/最高余额出现时间。
- `Sharpe (wallet balance)`：含浮盈浮亏的年化 Sharpe。
- `Sortino (wallet balance)`：含浮盈浮亏的年化 Sortino。
- `Calmar (wallet balance)`：含浮盈浮亏的年化 Calmar。

??? Note "解读 mean profit p-value"
    p 值回答：*若策略本无优势，纯随机仍得到如此偏离零的平均单笔收益的概率有多大？* `0.4768` 表示约 48% 可能纯属运气，平均盈利难以与运气区分。p 值越低越不像偶然；低于 `0.05` 常视为「统计显著」。

    需注意：检验假设各笔独立同分布，实盘策略 rarely 满足（持仓重叠、信号扎堆），故该值偏乐观。回测/Hyperopt 会筛选大量策略，少数低 p 值也可能纯属偶然——低 p 值仅表示难以用噪声解释，不等于已证实真实优势。

!!! Tip "基于钱包的指标"
    「Wallet based Metrics」基于含未平仓的浮动余额，同时反映已实现与未实现盈亏，更全面反映策略表现。

### 日 / 周 / 月 / 年拆分

使用 `--breakdown <>` 可查看日、周、月或年维度的汇总。

按月、年可视化示例：

``` bash
freqtrade backtesting --strategy MyAwesomeStrategy --breakdown month year
```

``` output
                                 MONTH BREAKDOWN
┏━━━━━━━━━━━━┳━━━━━━━━┳━━━━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━━━━━━━━━┓
┃      Month ┃ Trades ┃ Tot Profit USDT ┃ Profit Factor ┃  Win  Draw  Loss  Win% ┃
┡━━━━━━━━━━━━╇━━━━━━━━╇━━━━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━━━━━━━━━┩
│ 31/01/2020 │     12 │          44.451 │          7.28 │   10     0     2  83.3 │
│ 29/02/2020 │     30 │           45.41 │          2.36 │   17     0    13  56.7 │
│ 31/03/2020 │     35 │         142.024 │          2.42 │   14     0    21  40.0 │
│ 30/04/2020 │     67 │         -23.692 │          0.81 │   24     0    43  35.8 │
...
...
│ 30/04/2025 │    203 │          -63.43 │          0.81 │   73     0   130  36.0 │
│ 31/05/2025 │    142 │         104.675 │          1.28 │   59     0    83  41.5 │
│ 30/06/2025 │    177 │          -1.014 │           1.0 │   85     0    92  48.0 │
│ 31/07/2025 │    155 │         232.762 │           1.6 │   63     0    92  40.6 │
└────────────┴────────┴─────────────────┴───────────────┴────────────────────────┘
                                  YEAR BREAKDOWN
┏━━━━━━━━━━━━┳━━━━━━━━┳━━━━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━━━━━━━━━┓
┃       Year ┃ Trades ┃ Tot Profit USDT ┃ Profit Factor ┃  Win  Draw  Loss  Win% ┃
┡━━━━━━━━━━━━╇━━━━━━━━╇━━━━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━━━━━━━━━┩
│ 31/12/2020 │    896 │         868.889 │          1.46 │  351     0   545  39.2 │
│ 31/12/2021 │   1778 │        4487.163 │          1.93 │  745     0  1033  41.9 │
│ 31/12/2022 │   1736 │          938.27 │          1.27 │  698     0  1038  40.2 │
│ 31/12/2023 │   1712 │        1677.126 │          1.68 │  670     0  1042  39.1 │
│ 31/12/2024 │   1609 │        3198.424 │          2.22 │  773     0   836  48.0 │
│ 31/12/2025 │   1042 │         716.174 │          1.33 │  420     0   622  40.3 │
└────────────┴────────┴─────────────────┴───────────────┴────────────────────────┘
```

输出为所选周期内已实现绝对盈利（stake 币种）及成交笔数、盈利因子、胜/平/负分布等统计。

### 回测结果缓存

默认在策略与配置与近 24 小时内某次回测完全一致时复用缓存以节省时间；强制重新回测请加 `--cache none`。

!!! Warning
    开放式 timerange（`--timerange 20210101-`）会自动禁用缓存，因无法保证底层数据未变。若先前回测末尾缺数据、补数据后仍命中旧缓存，也请使用一次 `--cache none`。
    策略所 import 的模块变更不会被缓存感知，此时也需 `--cache none` 强制全量回测。

### 进一步分析回测结果

默认将成交导出到文件，可按 [数据分析](strategy_analysis_example.md#load-backtest-results-to-pandas-dataframe) 章节加载分析。

亦可在 [Web 服务模式](freq-ui.md#backtesting) 中可视化回测结果，并加载历史结果而无需重跑。
该模式可用 `--notes "<notes>"` 为结果添加备注，在界面中显示。

### 回测输出文件

输出为 zip，包含：

- JSON 格式回测报告
- feather 格式市场涨跌数据
- 策略文件副本
- 策略参数文件副本（若使用）
- 脱敏后的配置文件副本

在数据一致前提下便于复现结果。

zip 中仅含策略与配置文件，不含其他依赖。

## 回测所做的假设

回测无法获知 K 线内的价格路径，因此采用若干假设：

- 遵守交易所[交易限制](#trading-limits-in-backtesting)
- 除非指定自定义定价，入场在开盘价成交
- 价格在 K 线高低范围内时，按委托价完全成交（无滑点）
- 出场信号在下一根 K 线开盘价出场
- 出场释放槽位，可供其他交易对开新仓
- 出场信号优先于止损（假设信号在 K 线开盘触发）
- ROI
  - Exits are compared to high - but the ROI value is used (e.g. ROI = 2%, high=5% - so the exit will be at 2%)
  - Exits are never "below the candle", so a ROI of 2% may result in an exit at 2.4% if low was at 2.4% profit
  - ROI entries which came into effect on the triggering candle (e.g. `120: 0.02` for 1h candles, from `60: 0.05`) will use the candle's open as exit rate
  - Force-exits caused by `<N>=-1` ROI entries use low as exit value, unless N falls on the candle open (e.g. `120: -1` for 1h candles)
- 止损恰好在止损价成交（即使最低价更低），亏损较止损价高约 `2 * fees`
- 同一 K 线内先评估止损再评估 ROI，故 `stoploss` 出场可能比 Dry/Live 更多
- 止损路径上假定先低后高，优先保护资金
- Trailing stoploss
  - Trailing Stoploss is only adjusted if it's below the candle's low (otherwise it would be triggered)
  - On trade entry candles that trigger trailing stoploss, the "minimum offset" (`stop_positive_offset`) is assumed (instead of high) - and the stop is calculated from this point. This rule is NOT applicable to custom-stoploss scenarios, since there's no information about the stoploss logic available.
  - High happens first - adjusting stoploss
  - Low uses the adjusted stoploss (so exits with large high-low difference are backtested correctly)
  - ROI applies before trailing-stop, ensuring profits are "top-capped" at ROI if both ROI and trailing stop applies
- Exit-reason does not explain if a trade was positive or negative, just what triggered the exit (this can look odd if negative ROI values are used)
- Evaluation sequence (if multiple signals happen on the same candle)
  - Exit-signal
  - Stoploss
  - ROI
  - Trailing stoploss
- Position reversals (futures only) happen if an entry signal in the other direction than the closing trade triggers at the candle the existing trade closes.

在上述假设下，回测尽量贴近真实交易，但**不能**替代 dry-run 验证。
历史表现不保证未来收益。

策略作者还应阅读[常见错误](strategy-customization.md#common-mistakes-when-developing-strategies)，避免使用实盘中不可得的数据。

### 回测中的交易限制

交易所有最小/最大基础币数量、最小/最大 stake（计价币）等限制，通常见交易所「交易规则」，各交易对差异很大。

回测与 live/dry-run 均遵守限制，并确保止损可设在限制之下，故算出的最小值可能略高于交易所明文规定。
Freqtrade 无历史限制数据。

用历史最高价推算可能导致最小下单额偏高（例如 > 50\$）。

示例：

BTC 最小可交易量 0.001。
若现价 22 000\$，今日最小约 `0.001 * 22_000` = 22\$；
但回测区间若含 50 000\$ 高点，历史上限可能按 `0.001 * 50_000` = 50\$ 计算。

#### 交易精度限制

交易所对价格与数量有精度限制，不能下单 1.0020401 个或价格 1.24567123123。
会按交易所规则四舍五入或截断，例如数量 1.002、价格 1.24567。

精度依据当前交易所限制（见[上文](#trading-limits-in-backtesting)），无历史精度数据。

## 提高回测精度

回测一大局限是无法知道 K 线内价格先后（先高后低或相反）。
例如 1h 周期每根 K 线仅有 Open、High、Low、Close。

即便采用上文假设，也不可能完美，总会存在某种偏差。
可用更低（更快）周期模拟 K 线内走势以缓解。

在常规回测命令后追加 `--timeframe-detail 5m` 即可启用。

``` bash
freqtrade backtesting --strategy AwesomeStrategy --timeframe 1h --timeframe-detail 5m
```

将加载选定 timerange 的 1h（主周期）与 5m（细节周期）数据。
策略分析仍基于 1h；在有信号或持仓的 K 线上用 5m 评估。
这可更精细模拟 K 线内走势，高周期上结果差异更明显。

入场仍多在主 K 线开盘；若 5m 上触发出场，槽位可能更早释放，供其他交易对使用。

开仓后每个 5m K 线都会调用回调（`custom_exit()`、`custom_stoploss()` 等；上例 1h+5m 约 12 次）。

`--timeframe-detail` 必须小于主周期，否则回测无法启动。

会占用更多内存并影响耗时；须已下载对应数据。

!!! Tip
    可在策略开发末期用此功能检验是否利用了[回测假设](#assumptions-made-by-backtesting)的漏洞。该模式下表现仍稳定的策略，在 dry/live 中较有希望（最终以 dry 前向验证为准）。

??? Sample "极端差异示例"
    极端情况下（下列交易对在 10:00 K 线均有入场信号），`max_open_trades=1` 时可能出现：

    | Pair | Entry Time | Exit Time | Duration |
    |------|------------|-----------| -------- |
    | BTC/USDT | 2024-01-01 10:00:00 | 2021-01-01 10:05:00 | 5m |
    | ETH/USDT | 2024-01-01 10:05:00 | 2021-01-01 10:15:00 | 10m |
    | XRP/USDT | 2024-01-01 10:15:00 | 2021-01-01 10:30:00 | 15m |
    | SOL/USDT | 2024-01-01 10:15:00 | 2021-01-01 11:05:00 | 50m |
    | BTC/USDT | 2024-01-01 11:05:00 | 2021-01-01 12:00:00 | 55m |

    不使用 timeframe-detail 时则为：

    | Pair | Entry Time | Exit Time | Duration |
    |------|------------|-----------| -------- |
    | BTC/USDT | 2024-01-01 10:00:00 | 2021-01-01 11:00:00 | 1h |
    | BTC/USDT | 2024-01-01 11:00:00 | 2021-01-01 12:00:00 | 1h |

    差异显著：无细节数据时，每根 K 线只评估前 `max_open_trades` 个信号，槽位在 K 线结束才释放，新仓只能下一根 K 线开。


## 多策略回测

可提供策略列表同时回测多个策略。

每次运行仅支持一个 timeframe，但数据只从磁盘加载一次，多策略对比可明显省时。

所列策略须在同一目录，除非指定 `--recursive-strategy-search` 以包含子目录。

``` bash
freqtrade backtesting --timerange 20180401-20180410 --timeframe 5m --strategy-list Strategy001 Strategy002 --export trades
```

结果保存到 `user_data/backtest_results/backtest-result-<datetime>.json`，含 `Strategy001` 与 `Strategy002`。
另有一张表对比各策略胜负（类似主表 `TOTAL` 行）。
各策略详情依次输出，请向上滚动查看。

```
================================================== STRATEGY SUMMARY ===================================================================
| Strategy    |  Trades |   Avg Profit % |   Tot Profit BTC |   Tot Profit % | Avg Duration   |  Wins |  Draws | Losses | Drawdown % |
|-------------+---------+----------------+------------------+----------------+----------------+-------+--------+--------+------------|
| Strategy1   |     429 |           0.36 |       0.00762792 |          76.20 | 4:12:00        |   186 |      0 |    243 |       45.2 |
| Strategy2   |    1487 |          -0.13 |      -0.00988917 |         -98.79 | 4:43:00        |   662 |      0 |    825 |     241.68 |
```

## 下一步

若策略已显示盈利，可进一步用 Hyperopt 寻找更优参数。
请阅读 [如何用 Hyperopt 寻找最优参数](hyperopt.md)。

``` output
usage: freqtrade hyperopt [-h] [-v] [--no-color] [--logfile FILE] [-V]
                          [-c PATH] [-d PATH] [--userdir PATH] [-s NAME]
                          [--strategy-path PATH] [--recursive-strategy-search]
                          [--freqaimodel NAME] [--freqaimodel-path PATH]
                          [-i TIMEFRAME] [--timerange TIMERANGE]
                          [--data-format-ohlcv {json,jsongz,feather,parquet}]
                          [--max-open-trades INT]
                          [--stake-amount STAKE_AMOUNT] [--fee FLOAT]
                          [-p PAIRS [PAIRS ...]] [--hyperopt-path PATH]
                          [--eps] [--enable-protections]
                          [--dry-run-wallet DRY_RUN_WALLET]
                          [--timeframe-detail TIMEFRAME_DETAIL] [-e INT]
                          [--spaces SPACES [SPACES ...]] [--print-all]
                          [--print-json] [-j JOBS] [--random-state INT]
                          [--min-trades INT] [--hyperopt-loss NAME]
                          [--disable-param-export] [--ignore-missing-spaces]
                          [--analyze-per-epoch] [--early-stop INT]

选项：
  -h, --help            显示此帮助信息并退出
  -i, --timeframe TIMEFRAME
                        指定时间周期（`1m`、`5m`、`30m`、`1h`、`1d`）。
  --timerange TIMERANGE
                        将操作限制在指定时间范围。格式：（`yyyymmdd` 或 `yyyymmddThhmm`，例如 `20240101-20240201T1200`）。
  --data-format-ohlcv {json,jsongz,feather,parquet}
                        已下载 K 线（OHLCV）数据的存储格式。（默认：`feather`）。
  --max-open-trades INT
                        覆盖配置项 `max_open_trades` 的值。
  --stake-amount STAKE_AMOUNT
                        覆盖配置项 `stake_amount` 的值。
  --fee FLOAT           指定手续费率。入场与出场各应用一次。
  -p, --pairs PAIRS [PAIRS ...]
                        将命令限制为这些交易对。以空格分隔。
  --hyperopt-path PATH  指定 Hyperopt 损失函数的额外查找路径。
  --eps, --enable-position-stacking
                        允许对同一交易对多次买入（加仓）。仅适用于回测与 Hyperopt。由此归档的结果无法在模拟/实盘复现。
  --enable-protections, --enableprotections
                        为回测启用 Protections。会显著减慢回测，但会包含已配置的保护机制
  --dry-run-wallet, --starting-balance DRY_RUN_WALLET
                        起始余额，用于回测 / Hyperopt 与模拟交易。
  --timeframe-detail TIMEFRAME_DETAIL
                        指定回测的细粒度时间周期（`1m`、`5m`、`30m`、`1h`、`1d`）。
  -e, --epochs INT      指定 epoch 数量（默认：100）。
  --spaces SPACES [SPACES ...]
                        指定要优化的参数空间。空格分隔。内置选项（不含自定义空间）：default、all、buy、sell、enter、exit、roi、stoploss、trailing、protection、trades。默认 `default`，包含除 'trailing'、'protection'、'trades' 外的全部空间。
  --print-all           打印全部结果，不仅最优。
  --print-json          以 JSON 格式输出。
  -j, --job-workers JOBS
                        Hyperopt 并行 worker 进程数。-1（默认）使用全部 CPU；-2 为留一个核心；1 为不并行。
  --random-state INT    设置随机种子为正整数以复现 Hyperopt 结果。
  --min-trades INT      Hyperopt 评估路径中最少交易笔数（默认：1）。
  --hyperopt-loss, --hyperoptloss NAME
                        指定 Hyperopt 损失函数类名（IHyperOptLoss）。不同函数优化目标不同，结果可能迥异。内置损失函数：ShortTradeDurHyperOptLoss、OnlyProfitHyperOptLoss、SharpeHyperOptLoss、SharpeHyperOptLossDaily、SortinoHyperOptLoss、SortinoHyperOptLossDaily、CalmarHyperOptLoss、MaxDrawDownHyperOptLoss、MaxDrawDownRelativeHyperOptLoss、MaxDrawDownPerPairHyperOptLoss、ProfitDrawDownHyperOptLoss、MultiMetricHyperOptLoss
  --disable-param-export
                        禁用 Hyperopt 参数自动导出。
  --ignore-missing-spaces, --ignore-unparameterized-spaces
                        对不含参数的请求 Hyperopt 空间抑制错误。
  --analyze-per-epoch   每个 epoch 运行一次 populate_indicators。
  --early-stop INT      若在（默认：0）个 epoch 内无改进则提前停止 Hyperopt。

通用参数：
  -v, --verbose         详细模式（-vv 更详细，-vvv 显示全部消息）。
  --no-color            禁用超参数优化结果着色。将输出重定向到文件时可能有用。
  --logfile, --log-file FILE
                        记录到指定文件。特殊值：'syslog'、'journald'。详见文档。
  -V, --version         显示程序版本号并退出
  -c, --config PATH     指定配置文件（默认：存在则使用 `userdir/config.json` 或 `config.json`）。可使用多个 --config 选项。可设为 `-` 从 stdin 读取配置。
  -d, --datadir, --data-dir PATH
                        存放交易所历史回测数据的根目录路径。要查看期货数据，需额外指定 trading-mode。
  --userdir, --user-data-dir PATH
                        userdata 目录路径。

策略参数：
  -s, --strategy NAME   指定机器人使用的策略类名。
  --strategy-path PATH  指定额外的策略查找路径。
  --recursive-strategy-search
                        在 strategies 文件夹中递归搜索策略。
  --freqaimodel NAME    指定自定义 freqaimodels。
  --freqaimodel-path PATH
                        指定 freqaimodels 的额外查找路径。

```

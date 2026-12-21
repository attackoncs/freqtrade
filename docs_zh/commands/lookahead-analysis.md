``` output
usage: freqtrade lookahead-analysis [-h] [-v] [--no-color] [--logfile FILE]
                                    [-V] [-c PATH] [-d PATH] [--userdir PATH]
                                    [-s NAME] [--strategy-path PATH]
                                    [--recursive-strategy-search]
                                    [--freqaimodel NAME]
                                    [--freqaimodel-path PATH] [-i TIMEFRAME]
                                    [--timerange TIMERANGE]
                                    [--data-format-ohlcv {json,jsongz,feather,parquet}]
                                    [--max-open-trades INT]
                                    [--stake-amount STAKE_AMOUNT]
                                    [--fee FLOAT] [-p PAIRS [PAIRS ...]]
                                    [--enable-protections]
                                    [--enable-dynamic-pairlist]
                                    [--dry-run-wallet DRY_RUN_WALLET]
                                    [--timeframe-detail TIMEFRAME_DETAIL]
                                    [--strategy-list STRATEGY_LIST [STRATEGY_LIST ...]]
                                    [--export {none,trades,signals}]
                                    [--backtest-filename PATH]
                                    [--backtest-directory PATH]
                                    [--freqai-backtest-live-models]
                                    [--minimum-trade-amount INT]
                                    [--targeted-trade-amount INT]
                                    [--lookahead-analysis-exportfilename LOOKAHEAD_ANALYSIS_EXPORTFILENAME]
                                    [--allow-limit-orders]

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
  --enable-protections, --enableprotections
                        为回测启用 Protections。会显著减慢回测，但会包含已配置的保护机制
  --enable-dynamic-pairlist
                        在回测中启用动态交易对列表刷新。若使用支持该特性的 handler（例如 ShuffleFilter），每个新 K 线都会重新生成 pairlist。
  --dry-run-wallet, --starting-balance DRY_RUN_WALLET
                        起始余额，用于回测 / Hyperopt 与模拟交易。
  --timeframe-detail TIMEFRAME_DETAIL
                        指定回测的细粒度时间周期（`1m`、`5m`、`30m`、`1h`、`1d`）。
  --strategy-list STRATEGY_LIST [STRATEGY_LIST ...]
                        提供空格分隔的策略列表以回测。时间周期须在配置或命令行中指定。
  --export {none,trades,signals}
                        导出回测结果（默认：trades）。
  --backtest-filename, --export-filename PATH
                        使用该文件名读取回测结果。示例：`--backtest-filename=backtest_results_2020-09-27_16-20-48.json`。默认基目录为 `user_data/backtest_results/` 或 `--export-directory`。
  --backtest-directory, --export-directory PATH
                        回测结果目录。示例：`--export-directory=user_data/backtest_results/`。
  --freqai-backtest-live-models
                        使用已就绪模型运行回测。
  --minimum-trade-amount INT
                        前视分析的最少交易笔数
  --targeted-trade-amount INT
                        前视分析的目标交易笔数
  --lookahead-analysis-exportfilename LOOKAHEAD_ANALYSIS_EXPORTFILENAME
                        使用该 CSV 文件名保存前视分析结果
  --allow-limit-orders  前视分析中允许限价单（可能导致前视分析结果假阳性）。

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

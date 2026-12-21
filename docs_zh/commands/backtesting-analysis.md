``` output
usage: freqtrade backtesting-analysis [-h] [-v] [--no-color] [--logfile FILE]
                                      [-V] [-c PATH] [-d PATH]
                                      [--userdir PATH]
                                      [--backtest-filename PATH]
                                      [--backtest-directory PATH]
                                      [--analysis-groups {0,1,2,3,4,5} [{0,1,2,3,4,5} ...]]
                                      [--enter-reason-list ENTER_REASON_LIST [ENTER_REASON_LIST ...]]
                                      [--exit-reason-list EXIT_REASON_LIST [EXIT_REASON_LIST ...]]
                                      [--indicator-list INDICATOR_LIST [INDICATOR_LIST ...]]
                                      [--entry-only] [--exit-only]
                                      [--timerange TIMERANGE]
                                      [--rejected-signals] [--analysis-to-csv]
                                      [--analysis-csv-path ANALYSIS_CSV_PATH]

选项：
  -h, --help            显示此帮助信息并退出
  --backtest-filename, --export-filename PATH
                        使用该文件名读取回测结果。示例：`--backtest-filename=backtest_results_2020-09-27_16-20-48.json`。默认基目录为 `user_data/backtest_results/` 或 `--export-directory`。
  --backtest-directory, --export-directory PATH
                        回测结果目录。示例：`--export-directory=user_data/backtest_results/`。
  --analysis-groups {0,1,2,3,4,5} [{0,1,2,3,4,5} ...]
                        分组输出 — 0：按入场 tag 的简单盈亏，1：按 enter_tag，2：按 enter_tag 与 exit_tag，3：按交易对与 enter_tag，4：按交易对、enter_ 与 exit_tag（可能很大），5：按 exit_tag
  --enter-reason-list ENTER_REASON_LIST [ENTER_REASON_LIST ...]
                        空格分隔的入场信号列表。默认：全部。例如 'entry_tag_a entry_tag_b'
  --exit-reason-list EXIT_REASON_LIST [EXIT_REASON_LIST ...]
                        空格分隔的出场信号列表。默认：全部。例如 'exit_tag_a roi stop_loss trailing_stop_loss'
  --indicator-list INDICATOR_LIST [INDICATOR_LIST ...]
                        空格分隔的待分析指标。例如 'close rsi bb_lowerband profit_abs'
  --entry-only          仅分析入场信号。
  --exit-only           仅分析出场信号。
  --timerange TIMERANGE
                        将操作限制在指定时间范围。格式：（`yyyymmdd` 或 `yyyymmddThhmm`，例如 `20240101-20240201T1200`）。
  --rejected-signals    分析被拒绝的信号
  --analysis-to-csv     将选定分析表保存为独立 CSV
  --analysis-csv-path ANALYSIS_CSV_PATH
                        启用 --analysis-to-csv 时指定 CSV 保存路径。默认：user_data/basktesting_results/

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

```

``` output
usage: freqtrade plot-dataframe [-h] [-v] [--no-color] [--logfile FILE] [-V]
                                [-c PATH] [-d PATH] [--userdir PATH] [-s NAME]
                                [--strategy-path PATH]
                                [--recursive-strategy-search]
                                [--freqaimodel NAME] [--freqaimodel-path PATH]
                                [-p PAIRS [PAIRS ...]]
                                [--indicators1 INDICATORS1 [INDICATORS1 ...]]
                                [--indicators2 INDICATORS2 [INDICATORS2 ...]]
                                [--plot-limit INT] [--db-url PATH]
                                [--trade-source {DB,file}]
                                [--export {none,trades,signals}]
                                [--backtest-filename PATH]
                                [--timerange TIMERANGE] [-i TIMEFRAME]
                                [--no-trades]

选项：
  -h, --help            显示此帮助信息并退出
  -p, --pairs PAIRS [PAIRS ...]
                        将命令限制为这些交易对。以空格分隔。
  --indicators1 INDICATORS1 [INDICATORS1 ...]
                        设置策略指标显示在图第一行。空格分隔。示例：`ema3 ema5`。默认：`['sma', 'ema3', 'ema5']`。
  --indicators2 INDICATORS2 [INDICATORS2 ...]
                        设置策略指标显示在图第三行。空格分隔。示例：`fastd fastk`。默认：`['macd', 'macdsignal']`。
  --plot-limit INT      指定绘图 tick 上限。过高会产生巨大文件。默认：750。
  --db-url PATH         覆盖交易数据库 URL，用于自定义部署（默认：实盘为 `sqlite:///tradesv3.sqlite`，模拟交易为 `sqlite:///tradesv3.dryrun.sqlite`）。
  --trade-source {DB,file}
                        成交数据来源（DB 或 file（回测文件））。默认：file
  --export {none,trades,signals}
                        导出回测结果（默认：trades）。
  --backtest-filename, --export-filename PATH
                        使用该文件名读取回测结果。示例：`--backtest-filename=backtest_results_2020-09-27_16-20-48.json`。默认基目录为 `user_data/backtest_results/` 或 `--export-directory`。
  --timerange TIMERANGE
                        将操作限制在指定时间范围。格式：（`yyyymmdd` 或 `yyyymmddThhmm`，例如 `20240101-20240201T1200`）。
  -i, --timeframe TIMEFRAME
                        指定时间周期（`1m`、`5m`、`30m`、`1h`、`1d`）。
  --no-trades           不使用回测文件与数据库中的成交。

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

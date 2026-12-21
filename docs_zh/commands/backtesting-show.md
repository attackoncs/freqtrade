``` output
usage: freqtrade backtesting-show [-h] [-v] [--no-color] [--logfile FILE] [-V]
                                  [-c PATH] [-d PATH] [--userdir PATH]
                                  [--backtest-filename PATH]
                                  [--backtest-directory PATH]
                                  [--show-pair-list] [--show-params]
                                  [--export-params]
                                  [--breakdown {day,week,month,year,weekday} [{day,week,month,year,weekday} ...]]

选项：
  -h, --help            显示此帮助信息并退出
  --backtest-filename, --export-filename PATH
                        使用该文件名读取回测结果。示例：`--backtest-filename=backtest_results_2020-09-27_16-20-48.json`。默认基目录为 `user_data/backtest_results/` 或 `--export-directory`。
  --backtest-directory, --export-directory PATH
                        回测结果目录。示例：`--export-directory=user_data/backtest_results/`。
  --show-pair-list      按盈利排序显示回测交易对列表。
  --show-params         显示回测结果中保存的参数。
  --export-params       将回测结果中的参数导出到策略参数文件。
  --breakdown {day,week,month,year,weekday} [{day,week,month,year,weekday} ...]
                        按 [day、week、month、year、weekday] 显示回测分解统计。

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

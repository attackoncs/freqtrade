``` output
usage: freqtrade hyperopt-show [-h] [-v] [--no-color] [--logfile FILE] [-V]
                               [-c PATH] [-d PATH] [--userdir PATH] [--best]
                               [--profitable] [-n INT] [--print-json]
                               [--hyperopt-filename FILENAME] [--no-header]
                               [--disable-param-export]
                               [--breakdown {day,week,month,year,weekday} [{day,week,month,year,weekday} ...]]

选项：
  -h, --help            显示此帮助信息并退出
  --best                仅选择最优 epoch。
  --profitable          仅选择盈利 epoch。
  -n, --index INT       指定要打印详情的 epoch 索引。
  --print-json          以 JSON 格式输出。
  --hyperopt-filename FILENAME
                        Hyperopt 结果文件名。示例：`--hyperopt-filename=hyperopt_results_2020-09-27_16-20-48.pickle`
  --no-header           不打印 epoch 详情表头。
  --disable-param-export
                        禁用 Hyperopt 参数自动导出。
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

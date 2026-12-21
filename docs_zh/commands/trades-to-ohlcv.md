``` output
usage: freqtrade trades-to-ohlcv [-h] [-v] [--no-color] [--logfile FILE] [-V]
                                 [-c PATH] [-d PATH] [--userdir PATH]
                                 [-p PAIRS [PAIRS ...]]
                                 [-t TIMEFRAMES [TIMEFRAMES ...]]
                                 [--exchange EXCHANGE]
                                 [--data-format-ohlcv {json,jsongz,feather,parquet}]
                                 [--data-format-trades {json,jsongz,feather,parquet}]
                                 [--trading-mode {spot,margin,futures}]

选项：
  -h, --help            显示此帮助信息并退出
  -p, --pairs PAIRS [PAIRS ...]
                        将命令限制为这些交易对。以空格分隔。
  -t, --timeframes TIMEFRAMES [TIMEFRAMES ...]
                        指定要下载的时间周期。空格分隔。默认：`1m 5m`。
  --exchange EXCHANGE   交易所名称。仅在没有配置文件时有效。
  --data-format-ohlcv {json,jsongz,feather,parquet}
                        已下载 K 线（OHLCV）数据的存储格式。（默认：`feather`）。
  --data-format-trades {json,jsongz,feather,parquet}
                        已下载成交数据的存储格式。（默认：`feather`）。
  --trading-mode, --tradingmode {spot,margin,futures}
                        选择交易模式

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

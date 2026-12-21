``` output
usage: freqtrade list-markets [-h] [-v] [--no-color] [--logfile FILE] [-V]
                              [-c PATH] [-d PATH] [--userdir PATH]
                              [--exchange EXCHANGE] [--print-list]
                              [--print-json] [-1] [--print-csv]
                              [--base BASE_CURRENCY [BASE_CURRENCY ...]]
                              [--quote QUOTE_CURRENCY [QUOTE_CURRENCY ...]]
                              [-a] [--trading-mode {spot,margin,futures}]

选项：
  -h, --help            显示此帮助信息并退出
  --exchange EXCHANGE   交易所名称。仅在没有配置文件时有效。
  --print-list          打印交易对或市场符号列表。默认以表格输出。
  --print-json          以 JSON 格式打印交易对或市场符号列表。
  -1, --one-column      以单列格式输出。
  --print-csv           以 CSV 格式打印交易所交易对或市场数据。
  --base BASE_CURRENCY [BASE_CURRENCY ...]
                        指定基础货币，空格分隔。
  --quote QUOTE_CURRENCY [QUOTE_CURRENCY ...]
                        指定计价货币，空格分隔。
  -a, --all             打印全部交易对或市场符号。默认仅显示活跃项。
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

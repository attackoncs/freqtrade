``` output
usage: freqtrade download-data [-h] [-v] [--no-color] [--logfile FILE] [-V]
                               [-c PATH] [-d PATH] [--userdir PATH]
                               [-p PAIRS [PAIRS ...]] [--pairs-file FILE]
                               [--days INT] [--new-pairs-days INT]
                               [--include-inactive-pairs]
                               [--no-parallel-download]
                               [--timerange TIMERANGE] [--dl-trades]
                               [--convert] [--exchange EXCHANGE]
                               [-t TIMEFRAMES [TIMEFRAMES ...]] [--erase]
                               [--data-format-ohlcv {json,jsongz,feather,parquet}]
                               [--data-format-trades {json,jsongz,feather,parquet}]
                               [--trading-mode {spot,margin,futures}]
                               [--candle-types {spot,futures,mark,index,premiumIndex,funding_rate,open_interest} [{spot,futures,mark,index,premiumIndex,funding_rate,open_interest} ...]]
                               [--prepend]

选项：
  -h, --help            显示此帮助信息并退出
  -p, --pairs PAIRS [PAIRS ...]
                        将命令限制为这些交易对。以空格分隔。
  --pairs-file FILE     含交易对列表的文件。优先于 --pairs 或配置中的交易对。
  --days INT            下载指定天数的数据。
  --new-pairs-days INT  为新交易对下载指定天数的数据。默认：`None`。
  --include-inactive-pairs
                        同时下载未活跃交易对的数据。
  --no-parallel-download
                        禁用并行启动下载。仅在遇到问题时使用。
  --timerange TIMERANGE
                        将操作限制在指定时间范围。格式：（`yyyymmdd` 或 `yyyymmddThhmm`，例如 `20240101-20240201T1200`）。
  --dl-trades           下载成交数据而非 OHLCV。
  --convert             将已下载成交转换为 OHLCV。仅与 `--dl-trades` 联用。对无历史 OHLCV 的交易所（如 Kraken）会自动转换。未提供时请用 `trades-to-ohlcv`。
  --exchange EXCHANGE   交易所名称。仅在没有配置文件时有效。
  -t, --timeframes TIMEFRAMES [TIMEFRAMES ...]
                        指定要下载的时间周期。空格分隔。默认：`1m 5m`。
  --erase               清除所选交易所/交易对/时间周期的全部现有数据。
  --data-format-ohlcv {json,jsongz,feather,parquet}
                        已下载 K 线（OHLCV）数据的存储格式。（默认：`feather`）。
  --data-format-trades {json,jsongz,feather,parquet}
                        已下载成交数据的存储格式。（默认：`feather`）。
  --trading-mode, --tradingmode {spot,margin,futures}
                        选择交易模式
  --candle-types {spot,futures,mark,index,premiumIndex,funding_rate,open_interest} [{spot,futures,mark,index,premiumIndex,funding_rate,open_interest} ...]
                        选择要下载的 K 线类型。默认按交易模式所需（如现货为 'spot'，期货为 'futures'、'funding_rate'、'mark' 等）。
  --prepend             允许向前追加数据。（禁止向后追加）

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

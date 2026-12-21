``` output
usage: freqtrade test-pairlist [-h] [--userdir PATH] [-v] [-c PATH]
                               [--quote QUOTE_CURRENCY [QUOTE_CURRENCY ...]]
                               [-1] [--print-json] [--exchange EXCHANGE]

options:
  -h, --help            显示此帮助信息并退出
  --userdir, --user-data-dir PATH
                        userdata 目录路径。
  -v, --verbose         详细模式（-vv 更详细，-vvv 显示全部消息）。
  -c, --config PATH     指定配置文件（默认：存在则使用 `userdir/config.json` 或 `config.json`）。可使用多个 --config 选项。可设为 `-` 从 stdin 读取配置。
  --quote QUOTE_CURRENCY [QUOTE_CURRENCY ...]
                        指定计价货币，空格分隔列表。
  -1, --one-column      以单列格式输出。
  --print-json          以 JSON 格式输出交易对或市场符号列表。
  --exchange EXCHANGE   交易所名称。仅在没有配置文件时有效。

```

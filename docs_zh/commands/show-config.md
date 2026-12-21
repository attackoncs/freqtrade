``` output
usage: freqtrade show-config [-h] [--userdir PATH] [-c PATH]
                             [--show-sensitive]

options:
  -h, --help            显示此帮助信息并退出
  --userdir, --user-data-dir PATH
                        userdata 目录路径。
  -c, --config PATH     指定配置文件（默认：存在则使用 `userdir/config.json` 或 `config.json`）。可使用多个 --config 选项。可设为 `-` 从 stdin 读取配置。
  --show-sensitive      在输出中显示密钥等敏感信息。

```

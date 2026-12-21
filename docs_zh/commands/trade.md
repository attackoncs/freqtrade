``` output
usage: freqtrade trade [-h] [-v] [--no-color] [--logfile FILE] [-V] [-c PATH]
                       [-d PATH] [--userdir PATH] [-s NAME]
                       [--strategy-path PATH] [--recursive-strategy-search]
                       [--freqaimodel NAME] [--freqaimodel-path PATH]
                       [--db-url PATH] [--sd-notify] [--dry-run]
                       [--dry-run-wallet DRY_RUN_WALLET] [--fee FLOAT]

options:
  -h, --help            显示此帮助信息并退出
  --db-url PATH         覆盖交易数据库 URL，用于自定义部署（默认：实盘为 `sqlite:///tradesv3.sqlite`，模拟交易为 `sqlite:///tradesv3.dryrun.sqlite`）。
  --sd-notify           通知 systemd 服务管理器。
  --dry-run             强制模拟交易（移除交易所密钥并模拟成交）。
  --dry-run-wallet, --starting-balance DRY_RUN_WALLET
                        起始余额，用于回测 / Hyperopt 与模拟交易。
  --fee FLOAT           指定手续费率。入场与出场各应用一次。

Common arguments:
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

Strategy arguments:
  -s, --strategy NAME   指定机器人使用的策略类名。
  --strategy-path PATH  指定额外的策略查找路径。
  --recursive-strategy-search
                        在 strategies 文件夹中递归搜索策略。
  --freqaimodel NAME    指定自定义 freqaimodels。
  --freqaimodel-path PATH
                        指定 freqaimodels 的额外查找路径。

```

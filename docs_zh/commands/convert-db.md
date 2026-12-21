``` output
usage: freqtrade convert-db [-h] [--db-url PATH] [--db-url-from PATH]

options:
  -h, --help          显示此帮助信息并退出
  --db-url PATH       覆盖交易数据库 URL，用于自定义部署（默认：实盘为 `sqlite:///tradesv3.sqlite`，模拟交易为 `sqlite:///tradesv3.dryrun.sqlite`）。
  --db-url-from PATH  迁移数据库时使用的源数据库 URL。

```

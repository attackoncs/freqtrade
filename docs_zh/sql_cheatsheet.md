# SQL 速查

本页提供查询 SQLite 数据库的实用帮助。

!!! Tip "其他数据库系统"
    使用 PostgreSQL、MariaDB 等时，可使用相同查询，但须使用该数据库的客户端。如何为 Freqtrade 配置其他数据库见 [此处](advanced-setup.md#use-a-different-database-system)。

!!! Warning
    若不熟悉 SQL，查询数据库时须格外谨慎。  
    运行任何查询前请务必备份数据库。

## 安装 sqlite3

Sqlite3 是终端下的 SQLite 客户端。
也可使用 SqliteBrowser 等图形化数据库编辑器。

### Ubuntu/Debian 安装

```bash
sudo apt-get install sqlite3
```

### 通过 Docker 使用 sqlite3

Freqtrade Docker 镜像已包含 sqlite3，可在宿主机无需额外安装的情况下编辑数据库。

``` bash
docker compose exec freqtrade /bin/bash
sqlite3 <database-file>.sqlite
```

## 打开数据库

```bash
sqlite3
.open <filepath>
```

## 表结构

### 列出表

```bash
.tables
```

### 显示表结构

```bash
.schema <table_name>
```

### 查询表中全部交易

```sql
SELECT * FROM trades;
```

## 破坏性查询

会写入数据库的查询。
通常不必手动执行，Freqtrade 会自行处理数据库操作，或通过 API / Telegram 命令暴露。

!!! Warning
    运行下列查询前请备份数据库。

!!! Danger
    机器人连接数据库时**切勿**运行任何写操作（`update`、`insert`、`delete`），会导致数据损坏，且往往无法恢复。

### 在交易所手动平仓后仍显示持仓

!!! Warning
    在交易所手动卖出交易对不会被机器人检测，机器人仍可能尝试卖出。尽可能应使用 /forceexit &lt;tradeid&gt; 达到相同效果。  
    进行任何手动修改前强烈建议备份数据库文件。

!!! Note
    使用 /forceexit 后通常不需要此操作，force_exit 订单会在下一轮迭代由机器人自动关闭。

```sql
UPDATE trades
SET is_open=0,
  close_date=<close_date>,
  close_rate=<close_rate>,
  close_profit = close_rate / open_rate - 1,
  close_profit_abs = (amount * <close_rate> * (1 - fee_close) - (amount * (open_rate * (1 - fee_open)))),
  exit_reason=<exit_reason>
WHERE id=<trade_ID_to_update>;
```

#### 示例

```sql
UPDATE trades
SET is_open=0,
  close_date='2020-06-20 03:08:45.103418',
  close_rate=0.19638016,
  close_profit=0.0496,
  close_profit_abs = (amount * 0.19638016 * (1 - fee_close) - (amount * (open_rate * (1 - fee_open)))),
  exit_reason='force_exit'  
WHERE id=31;
```

### 从数据库删除交易

!!! Tip "用 RPC 删除交易"
    优先考虑通过 Telegram 或 REST API 使用 `/delete <tradeid>`。这是推荐的删除方式，会同时删除对应订单与自定义数据，并触发机器人内必要事件以保持同步。

若仍要直接从数据库删除，可使用下列查询。

!!! Danger
    部分系统（Ubuntu）的 sqlite3 打包默认关闭外键。使用 sqlite 前请执行 `PRAGMA foreign_keys = ON` 再运行上述查询。

```sql
DELETE FROM trades WHERE id = <tradeid>;
DELETE FROM orders WHERE ft_trade_id = <tradeid>;
DELETE FROM trade_custom_data WHERE ft_trade_id = <tradeid>;


DELETE FROM trades WHERE id = 31;
DELETE FROM orders WHERE ft_trade_id = 31;
DELETE FROM trade_custom_data WHERE ft_trade_id = 31;
```

!!! Warning
    这将从数据库删除指定交易。请确认 ID 正确，**切勿**不带 `where` 子句运行此查询。

# 安装后高级任务

本页介绍机器人安装后可执行的一些高级任务与配置选项，在部分环境中可能有用。

若不清楚此处内容的含义，多半无需使用。

## 在同一机器上运行多个 Freqtrade 实例

本节说明如何在同一台机器上同时运行多个机器人。

### 注意事项

* 使用不同的数据库文件。
* 使用不同的 Telegram 机器人（需要多份配置文件；仅在启用 Telegram 时适用）。
* 使用不同端口（仅在启用 Freqtrade REST API Web 服务器时适用）。

### 不同的数据库文件

为跟踪交易、盈亏等，freqtrade 使用 SQLite 数据库存储历史交易、当前持仓等信息，便于统计盈亏，并在进程重启或意外终止时延续进行中的活动。

默认情况下（配置与命令行均未指定 database-url 时），模拟与实盘使用不同数据库文件。
实盘默认 `tradesv3.sqlite`，模拟交易为 `tradesv3.dryrun.sqlite`。

`trade` 命令可用 `--db-url` 指定路径，须为有效的 SQLAlchemy URL。
仅使用配置与策略在模拟模式下启动时，下列两条命令效果相同：

``` bash
freqtrade trade -c MyConfig.json -s MyStrategy
# is equivalent to
freqtrade trade -c MyConfig.json -s MyStrategy --db-url sqlite:///tradesv3.dryrun.sqlite
```

若在两个终端分别运行 `trade`（例如一个用 USDT、另一个用 BTC 测试策略），须使用不同数据库。

若指定不存在的数据库 URL，freqtrade 会创建该库。在两个终端分别测试 BTC 与 USDT 投入货币可如下：

``` bash
# Terminal 1:
freqtrade trade -c MyConfigBTC.json -s MyCustomStrategy --db-url sqlite:///user_data/tradesBTC.dryrun.sqlite
# Terminal 2:
freqtrade trade -c MyConfigUSDT.json -s MyCustomStrategy --db-url sqlite:///user_data/tradesUSDT.dryrun.sqlite
```

实盘同理，须至少新建一个数据库（除默认外）并指定「实盘」库路径，例如：

``` bash
# Terminal 1:
freqtrade trade -c MyConfigBTC.json -s MyCustomStrategy --db-url sqlite:///user_data/tradesBTC.live.sqlite
# Terminal 2:
freqtrade trade -c MyConfigUSDT.json -s MyCustomStrategy --db-url sqlite:///user_data/tradesUSDT.live.sqlite
```

手动录入或删除交易等 SQLite 用法见 [SQL 速查](sql_cheatsheet.md)。

### 使用 Docker 运行多实例

使用 Docker 运行多实例须编辑 `docker-compose.yml`，将各实例作为独立 service 添加。配置可拆成多文件以便模块化；公共项可在单一配置中修改。
``` yml
---
version: '3'
services:
  freqtrade1:
    image: freqtradeorg/freqtrade:stable
    # image: freqtradeorg/freqtrade:develop
    # Use plotting image
    # image: freqtradeorg/freqtrade:develop_plot
    # Build step - only needed when additional dependencies are needed
    # build:
    #   context: .
    #   dockerfile: "./docker/Dockerfile.custom"
    restart: always
    container_name: freqtrade1
    volumes:
      - "./user_data:/freqtrade/user_data"
    # Expose api on port 8080 (localhost only)
    # Please read the https://www.freqtrade.io/en/stable/rest-api/ documentation
    # before enabling this.
     ports:
     - "127.0.0.1:8080:8080"
    # Default command used when running `docker compose up`
    command: >
      trade
      --logfile /freqtrade/user_data/logs/freqtrade1.log
      --db-url sqlite:////freqtrade/user_data/tradesv3_freqtrade1.sqlite
      --config /freqtrade/user_data/config.json
      --config /freqtrade/user_data/config.freqtrade1.json
      --strategy SampleStrategy
  
  freqtrade2:
    image: freqtradeorg/freqtrade:stable
    # image: freqtradeorg/freqtrade:develop
    # Use plotting image
    # image: freqtradeorg/freqtrade:develop_plot
    # Build step - only needed when additional dependencies are needed
    # build:
    #   context: .
    #   dockerfile: "./docker/Dockerfile.custom"
    restart: always
    container_name: freqtrade2
    volumes:
      - "./user_data:/freqtrade/user_data"
    # Expose api on port 8080 (localhost only)
    # Please read the https://www.freqtrade.io/en/stable/rest-api/ documentation
    # before enabling this.
    ports:
      - "127.0.0.1:8081:8080"
    # Default command used when running `docker compose up`
    command: >
      trade
      --logfile /freqtrade/user_data/logs/freqtrade2.log
      --db-url sqlite:////freqtrade/user_data/tradesv3_freqtrade2.sqlite
      --config /freqtrade/user_data/config.json
      --config /freqtrade/user_data/config.freqtrade2.json
      --strategy SampleStrategy

```

命名可自定，`freqtrade1`/`2` 仅为示例。每个实例须使用不同数据库、端口映射与 Telegram 配置，如上所述。

## 使用其他数据库系统

Freqtrade 使用 SQLAlchemy，支持多种数据库。Freqtrade 不捆绑额外数据库驱动，安装见 [SQLAlchemy 文档](https://docs.sqlalchemy.org/en/14/core/engines.html#database-urls)。

以下系统经测试可用：

* sqlite（默认）
* PostgreSQL
* MariaDB

!!! Warning
    使用下列数据库即表示你具备管理能力。freqtrade 团队不对这些数据库的安装、维护或备份提供支持。

### PostgreSQL

安装：
`pip install "psycopg[binary]"`

用法：
`... --db-url postgresql+psycopg://<username>:<password>@localhost:5432/<database>`

Freqtrade 启动时会自动建表。

多实例运行时，须每实例单独数据库，或连接使用不同用户/ schema。

### MariaDB / MySQL

Freqtrade 通过 SQLAlchemy 支持 MariaDB。

安装：
`pip install pymysql`

用法：
`... --db-url mysql+pymysql://<username>:<password>@localhost:3306/<database>`



## 将机器人配置为 systemd 服务

将 `freqtrade.service` 复制到 systemd 用户目录（通常 `~/.config/systemd/user`），并按环境修改 `WorkingDirectory` 与 `ExecStart`。

!!! Note
    部分系统（如 Raspbian）不从用户目录加载 unit。此时将 `freqtrade.service` 复制到 `/etc/systemd/user/`（需超级用户权限）。

然后启动守护进程：

```bash
systemctl --user start freqtrade
```

要在用户登出后仍运行，须为该用户启用 `linger`：

```bash
sudo loginctl enable-linger "$USER"
```

以服务方式运行时，可用 systemd 作为软件看门狗监控 freqtrade 状态并在失败时重启。若配置中 `internals.sd_notify` 为 true 或使用 `--sd-notify`，机器人会通过 sd_notify 向 systemd 发送存活 ping，并在状态变为 Running、Paused 或 Stopped 时通知 systemd。

`freqtrade.service.watchdog` 内含使用 systemd 作为看门狗的 unit 配置示例。

!!! Note
    机器人在 Docker 容器内运行时，与 systemd 的 sd_notify 通信不可用。

## 高级日志

Freqtrade 使用 Python 标准 logging 模块。
Python 支持丰富的[日志配置](https://docs.python.org/3/library/logging.config.html#logging.config.dictConfig)，此处无法尽述。

若 freqtrade 配置未提供 `log_config`，默认使用彩色终端输出。
`--logfile logfile.log` 会启用 RotatingFileHandler。

若不满意默认格式或 RotatingFileHandler 设置，可在 freqtrade 配置中添加 `log_config` 自定义。

默认配置大致如下；文件 handler 已定义但 `filename` 被注释而未启用。
取消注释并填写有效路径即可启用。

``` json hl_lines="5-7 13-16 27"
{
  "log_config": {
      "version": 1,
      "formatters": {
          "basic": {
              "format": "%(message)s"
          },
          "standard": {
              "format": "%(asctime)s - %(name)s - %(levelname)s - %(message)s"
          }
      },
      "handlers": {
          "console": {
              "class": "freqtrade.loggers.ft_rich_handler.FtRichHandler",
              "formatter": "basic"
          },
          "file": {
              "class": "logging.handlers.RotatingFileHandler",
              "formatter": "standard",
              // "filename": "someRandomLogFile.log",
              "maxBytes": 10485760,
              "backupCount": 10
          }
      },
      "root": {
          "handlers": [
              "console",
              // "file"
          ],
          "level": "INFO",
      }
  }
}
```

!!! Note "高亮行"
    上述代码块高亮行定义 Rich handler，应组合使用。
    formatter `standard` 与 `file` 用于 FileHandler。

每个 handler 须使用已定义的 formatter（按名称），class 须可用且为合法 logging 类。
要在 root 中实际启用 handler，须列入 `root` 的 `handlers`。
若省略该段，freqtrade 不会对未配置的 handler 输出。

!!! Tip "显式日志配置"
    建议将日志配置从主 freqtrade 配置中拆出，通过[多配置文件](configuration.md#multiple-configuration-files)传给机器人，避免重复。

---

许多 Linux 系统可将日志发往 `syslog` 或 `journald`；Windows 也可发往远程 `syslog`。可使用 `--logfile` 的特殊取值。

### 记录到 syslog

向本地或远程 `syslog` 发送日志时，用 `"log_config"` 配置。

``` json
{
  // ...
  "log_config": {
    "version": 1,
    "formatters": {
      "syslog_fmt": {
        "format": "%(name)s - %(levelname)s - %(message)s"
      }
    },
    "handlers": {
      // Other handlers? 
      "syslog": {
         "class": "logging.handlers.SysLogHandler",
          "formatter": "syslog_fmt",
          // Use one of the other options above as address instead? 
          "address": "/dev/log"
      }
    },
    "root": {
      "handlers": [
        // other handlers
        "syslog",
        
      ]
    }

  }
}
```

可能还需配置[其他 handler](#advanced-logging) 以保留控制台输出。

#### Syslog 使用

日志以 `user` facility 发往 `syslog`，可用：

* `tail -f /var/log/user`，或
* 图形查看器（如 Ubuntu 的 Log File Viewer）。

许多系统上 `syslog`（`rsyslog`）与 `journald` 互相同步，可用 `journalctl` 或 syslog 工具查看。可按需组合。

`rsyslog` 可将机器人日志单独写入文件，在配置（如 `/etc/rsyslog.d/50-default.conf` 末尾）添加：

```
if $programname startswith "freqtrade" then -/var/log/freqtrade.log
```

`rsyslog` 可开启归并模式减少重复消息（例如多条 Heartbeat 合并为一条）。在 `/etc/rsyslog.conf` 设置：

```
# Filter duplicated messages
$RepeatedMsgReduction on
```

#### Syslog 地址

可为 Unix 域套接字（路径）或 `IP:UDP端口` 形式的 UDP 地址。

示例：

* `"address": "/dev/log"` — 经 `/dev/log` 写入 rsyslog，适用于多数 Linux。
* `"address": "/var/run/syslog"` — macOS 常用。
* `"address": "localhost:514"` — 本机 UDP 514。
* `"address": "<ip>:514"` — 远程 syslog，Windows 可向外部服务器转发。

??? Info "已弃用 — 命令行配置 syslog"
    `--logfile syslog:<syslog_address>` — 使用 `<syslog_address>` 发往 `syslog`。

    地址可为 Unix 套接字或 `IP:端口`。

    示例：

    * `--logfile syslog:/dev/log` — 多数系统的 `/dev/log`。
    * `--logfile syslog` — 同上，简写。
    * `--logfile syslog:/var/run/syslog` — macOS。
    * `--logfile syslog:localhost:514` — 本机 UDP。
    * `--logfile syslog:<ip>:514` — 远程，可用于 Windows。

### 记录到 journald

需要依赖 `cysystemd`（`pip install cysystemd`），Windows 不可用，故 Windows 上无 journald 日志。

向 `journald` 发送日志可在配置中加入：

``` json
{
  // ...
  "log_config": {
    "version": 1,
    "formatters": {
      "journald_fmt": {
        "format": "%(name)s - %(levelname)s - %(message)s"
      }
    },
    "handlers": {
      // Other handlers? 
      "journald": {
         "class": "cysystemd.journal.JournaldLogHandler",
          "formatter": "journald_fmt",
      }
    },
    "root": {
      "handlers": [
        // .. 
        "journald",
        
      ]
    }

  }
}
```

可能还需[其他 handler](#advanced-logging) 以保留控制台输出。

日志以 `user` facility 写入 `journald`：

* `journalctl -f` — 查看 journald 中的 Freqtrade 及其他消息。
* `journalctl -f -u freqtrade.service` — 以 `systemd` 服务运行时适用。

更多过滤选项见 `journalctl` 手册。

许多系统上 syslog 与 journald 互通，可用 `--logfile syslog` 或 `--logfile journald`，并用 `journalctl` 或 syslog 工具查看。

??? Info "已弃用 — 命令行配置 journald"
    使用 `--logfile journald` 将日志发往 `journald`。

### JSON 日志格式

可将默认输出改为 JSON。
`fmt_dict` 定义 JSON 键，同时对应 [LogRecord 属性](https://docs.python.org/3/library/logging.html#logrecord-attributes)。

下列配置将默认输出改为 JSON；同一 formatter 也可用于 `RotatingFileHandler`。
建议至少保留一种人类可读格式。

``` json
{
  // ...
  "log_config": {
    "version": 1,
    "formatters": {
       "json": {
          "()": "freqtrade.loggers.json_formatter.JsonFormatter",
          "fmt_dict": {
              "timestamp": "asctime",
              "level": "levelname",
              "logger": "name",
              "message": "message"
          }
      }
    },
    "handlers": {
      // Other handlers? 
      "jsonStream": {
          "class": "logging.StreamHandler",
          "formatter": "json"
      }
    },
    "root": {
      "handlers": [
        // .. 
        "jsonStream",
        
      ]
    }

  }
}
```

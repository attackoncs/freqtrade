# 数据下载

## 为回测与 Hyperopt 获取数据

使用 `freqtrade download-data` 下载回测与超参数优化所需的 K 线（OHLCV）数据。

未指定额外参数时，默认下载最近 30 天的 `"1m"` 与 `"5m"` 数据。交易所与交易对来自 `config.json`（通过 `-c/--config` 指定）。无配置文件时 `--exchange` 必填。

可用相对时间范围（`--days 20`）或绝对起点（`--timerange 20200101-`）。增量更新建议用相对方式。

!!! Tip "Tip: Updating existing data"
    若数据目录已有回测数据并希望更新到今天，freqtrade 会自动计算已有交易对的缺失区间并仅从最新点下载到当前，无需 `--days` 或 `--timerange`，保留现有数据仅补缺口。  
    若新增了尚无数据的交易对，使用 `--new-pairs-days xx`：新交易对下载指定天数，旧交易对仅补缺失。

### 用法

--8<-- "commands/download-data.md"

!!! Tip "Downloading all data for one quote currency"
    常需下载某计价货币下全部交易对，可用：`freqtrade download-data --exchange binance --pairs ".*/USDT" <...>`，`pairs` 会展开为交易所全部活跃交易对。  
    含已下架交易对时加 `--include-inactive-pairs`。

!!! Note "Startup period"
    `download-data` 与策略无关，目的是一次下载大量数据再逐步扩充。  
    不关心策略中的 startup-period；若回测需从特定时点开始（并考虑 startup），请自行多下载天数。

### 开始下载

有 `config.json` 时的简单命令：

```bash
freqtrade download-data --exchange binance
```

将下载配置中所有交易对的历史 K 线。

或直接指定交易对：

```bash
freqtrade download-data --exchange binance --pairs ETH/USDT XRP/USDT BTC/USDT
```

或用正则（下载全部活跃 USDT 对）：

```bash
freqtrade download-data --exchange binance --pairs ".*/USDT"
```

### 其他说明

* 非默认目录用 `--datadir user_data/data/some_directory`。
* 换交易所用 `--exchange <exchange>` 或另一配置文件。
* 其他目录的 `pairs.json` 用 `--pairs-file some_other_dir/pairs.json`。
* 仅 10 天用 `--days 10`（默认 30）。
* 固定起点用 `--timerange 20200101-`（2020-01-01 起全部）。
* 已有数据时忽略起点，只补到今天的缺口。
* `--timeframes` 指定周期，默认 `1m 5m`。
* `-c/--config` 使用配置中的交易所、周期与白名单，无需 pairs.json，可与多数选项组合。
* 下载合约数据（`--trading-mode futures` 或配置为 futures）时，除非 `--candle-types` 另有指定，会自动下载 `mark`、`funding_rate` 等类型。
* 资金费率存 `date` 与 `funding_rate` 列，与 OHLCV 不同；旧版数据读取时透明转换，下次存储时重写，无需手动迁移。
* 持仓量默认不下载，须 `--candle-types open_interest`；列为 `date`、`open_interest_amount`、`open_interest_value`，仅支持该功能的合约交易所。

??? Note "Permission denied errors"
    若 `user_data` 由 Docker 创建，可能出现：

    ```
    cp: cannot create regular file 'user_data/data/binance/pairs.json': Permission denied
    ```

    修复权限：

    ```
    sudo chown -R $UID:$GID user_data
    ```

### 持仓量（Open interest）数据

持仓量为未平仓合约总量，在支持的合约交易所可用（如 Binance、Bybit、Gate、OKX）。  
非默认下载，需 `--candle-types open_interest`。

``` bash
freqtrade download-data --exchange binance --pairs BTC/USDT:USDT --timeframes 1h --trading-mode futures --candle-types open_interest
```

与资金费率不同，持仓量按 `--timeframes` 下载；各所支持周期通常少于普通 K 线。

| Column | Description |
| ------ | ----------- |
| `date` | K 线开始时间 |
| `open_interest_amount` | 以基础货币计价的持仓量 |
| `open_interest_value` | 以计价货币计价的持仓量 |

!!! Warning "Not every exchange reports both columns"
    各所可能只报基础货币或计价货币，因市场类型而异。Bybit 线性市场仅 `open_interest_amount`，`open_interest_value` 全为 `NaN`。策略使用前请确认您的交易所与交易对哪列有数据。

!!! Note "Limited history"
    持仓量历史常短于 K 线（如 Binance 约 30 天，Bybit 较全）。更早区间无数据且不报错。可用 `freqtrade list-data --show-timerange` 查看范围。

不支持的交易所会明确报错；策略请求持仓量但交易所不支持时机器人拒绝启动。

### 在当前时间范围之前追加下载

已下载 2022 年起数据（`--timerange 20220101-`），现需更早数据：用 `--prepend` 与 `--timerange` 指定结束日期。

``` bash
freqtrade download-data --exchange binance --pairs ETH/USDT XRP/USDT BTC/USDT --prepend --timerange 20210101-20220101
```

!!! Note
    若已有数据，此模式下会忽略结束日期，将结束日期对齐到现有数据的起点。

### 数据格式

当前支持：

* `feather` — 基于 Apache Arrow
* `json` — 纯文本 JSON
* `jsongz` — gzip 压缩 JSON
* `parquet` — 列式存储（仅 OHLCV）

默认 OHLCV 与成交数据均为 `feather`。

可用 `--data-format-ohlcv`、`--data-format-trades` 更改；建议在配置中写入以免每次传参：

``` jsonc
    // ...
    "dataformat_ohlcv": "feather",
    "dataformat_trades": "feather",
    // ...
```

下载时若改过默认格式，配置中的 `dataformat_ohlcv`、`dataformat_trades` 须一致。

!!! Note
    可用 [convert-data](#sub-command-convert-data) 与 [convert-trade-data](#sub-command-convert-trade-data) 转换格式。

#### 格式对比

在下列数据上用 Linux `time` 粗略测试（强制读入内存）：

```
                       Found 6 pair / timeframe combinations.
┏━━━━━━━━━━┳━━━━━━━━━━━┳━━━━━━┳━━━━━━━━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━━━━━━┳━━━━━━━━━┓
┃     Pair ┃ Timeframe ┃ Type ┃                From ┃                  To ┃ Candles ┃
┡━━━━━━━━━━╇━━━━━━━━━━━╇━━━━━━╇━━━━━━━━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━━━━━━╇━━━━━━━━━┩
│ BTC/USDT │        1m │ spot │ 2017-08-17 04:00:00 │ 2026-07-15 04:42:00 │ 4677171 │
│ BTC/USDT │        5m │ spot │ 2017-08-17 04:00:00 │ 2026-07-15 04:35:00 │  935445 │
│ ETH/USDT │        1m │ spot │ 2017-08-17 04:00:00 │ 2026-07-15 04:43:00 │ 4677172 │
│ ETH/USDT │        5m │ spot │ 2017-08-17 04:00:00 │ 2026-07-15 04:35:00 │  935445 │
│ XRP/USDT │        1m │ spot │ 2018-05-04 08:11:00 │ 2026-07-15 04:44:00 │ 4305252 │
│ XRP/USDT │        5m │ spot │ 2018-05-04 08:10:00 │ 2026-07-15 04:40:00 │  861055 │
└──────────┴───────────┴──────┴─────────────────────┴─────────────────────┴─────────┘
```

``` bash
time freqtrade list-data --show-timerange --data-format-ohlcv <dataformat>
```

|  Format | Size | timing |
|------------|-------------|-------------|
| `feather` | 115Mb | 1.6s |
| `json` | 265Mb | 17.1s |
| `jsongz` | 83Mb | 23.6s |
| `parquet` | 149Mb | 2.5s |

大小取自上述时间范围内 BTC/USDT 1m spot。综合性能与体积推荐默认 **feather**。

### pairs 文件

除 `config.json` 白名单外，可使用 `pairs.json`。Binance 示例：

* 创建 `user_data/data/binance` 并在其中放置 `pairs.json`
* 写入感兴趣的交易对

```bash
mkdir -p user_data/data/binance
touch user_data/data/binance/pairs.json
```

`pairs.json` 为简单 JSON 列表，可混合不同 stake 货币，仅用于下载。

``` json
[
    "ETH/BTC",
    "ETH/USDT",
    "BTC/USDT",
    "XRP/ETH"
]
```

!!! Note
    仅在未加载配置（隐式命名或通过 `--config`）时使用 `pairs.json`。也可用 `--pairs-file pairs.json` 强制使用，但更推荐配置中的 `exchange.pair_whitelist` 或 `pairs`。

## 子命令 convert data

--8<-- "commands/convert-data.md"

### 转换数据示例

将 `~/.freqtrade/data/binance` 下全部 OHLCV 从 json 转为 jsongz 并删除原 json（`--erase`）：

``` bash
freqtrade convert-data --format-from json --format-to jsongz --datadir ~/.freqtrade/data/binance -t 5m 15m --erase
```

## 子命令 convert trade data

--8<-- "commands/convert-trade-data.md"

### 转换成交数据示例

将 `~/.freqtrade/data/kraken` 下成交数据从 jsongz 转为 json 并删除原文件：

``` bash
freqtrade convert-trade-data --format-from jsongz --format-to json --datadir ~/.freqtrade/data/kraken --erase
```

## 子命令 trades to ohlcv

使用 `--dl-trades`（仅 Kraken）下载时，成交转 OHLCV 为最后一步。本子命令可对更多周期重复该步而无需重下。

--8<-- "commands/trades-to-ohlcv.md"

### 成交转 OHLCV 示例

``` bash
freqtrade trades-to-ohlcv --exchange kraken -t 5m 1h 1d --pairs BTC/EUR ETH/EUR
```

## 子命令 list-data

`list-data` 列出已下载数据。

--8<-- "commands/list-data.md"

### list-data 示例

```bash
> freqtrade list-data --userdir ~/.freqtrade/user_data/

              Found 33 pair / timeframe combinations.
┏━━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┳━━━━━━┓
┃          Pair ┃                                 Timeframe ┃ Type ┃
┡━━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━╇━━━━━━┩
│       ADA/BTC │     5m, 15m, 30m, 1h, 2h, 4h, 6h, 12h, 1d │ spot │
│       ADA/ETH │     5m, 15m, 30m, 1h, 2h, 4h, 6h, 12h, 1d │ spot │
│       ETH/BTC │     5m, 15m, 30m, 1h, 2h, 4h, 6h, 12h, 1d │ spot │
│      ETH/USDT │                  5m, 15m, 30m, 1h, 2h, 4h │ spot │
└───────────────┴───────────────────────────────────────────┴──────┘

```

含成交数据与时间范围：

``` bash
> freqtrade list-data --show --trades
                     Found trades data for 1 pair.                     
┏━━━━━━━━━┳━━━━━━┳━━━━━━━━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━━━━━━┳━━━━━━━━┓
┃    Pair ┃ Type ┃                From ┃                  To ┃ Trades ┃
┡━━━━━━━━━╇━━━━━━╇━━━━━━━━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━━━━━━╇━━━━━━━━┩
│ XRP/ETH │ spot │ 2019-10-11 00:00:11 │ 2019-10-13 11:19:28 │  12477 │
└─────────┴──────┴─────────────────────┴─────────────────────┴────────┘

```

## 成交（tick）数据

默认 `download-data` 下载 K 线（OHLCV）。多数交易所 API 也提供历史成交；适合需要多种周期时只下载一次再在本地重采样。

数据量大，默认 feather，文件名为 `<pair>-trades.feather`（如 `ETH_BTC-trades.feather`）。支持增量，如每周 `--days 8` 可逐步扩充。

使用 `--dl-trades` 切换为下载成交；若同时 `--convert`，会自动重采样并覆盖对应 OHLCV。

!!! Warning "Do not use"
    除非您是 Kraken 用户（Kraken 不提供历史 OHLCV）。  
    多数交易所 OHLCV 历史充足，多周期直接下 OHLCV 仍比成交快得多。

!!! Note "Kraken user"
    Kraken 用户请先阅读[此文](exchanges.md#historic-kraken-data)。  
    Kraken Futures 使用标准 OHLCV 下载，无需 `--dl-trades`。

示例：

```bash
freqtrade download-data --exchange kraken --pairs XRP/EUR ETH/EUR --days 20 --dl-trades
```

!!! Note
    虽用异步，但依赖上一次请求结果构造下一次，仍会较慢。

## 下一步

数据就绪后，可开始[回测](backtesting.md)策略。

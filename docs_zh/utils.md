# 工具子命令

除 Live-Trade、Dry-Run、`backtesting` 与 `hyperopt`、`download-data` 外，机器人还提供多种工具子命令，见下文。

## create-userdir

创建 freqtrade 目录结构，并生成策略与 Hyperopt 示例。可多次运行；`--reset` 会将示例策略与 Hyperopt 文件恢复默认（可能覆盖）。

--8<-- "commands/create-userdir.md"

!!! Warning
    `--reset` 可能丢失数据，会不经确认覆盖全部示例文件。

```
├── backtest_results
├── data
├── hyperopt_results
├── hyperopts
│   ├── sample_hyperopt_loss.py
├── notebooks
│   └── strategy_analysis_example.ipynb
├── plot
└── strategies
    └── sample_strategy.py
```

## new-config

交互式创建新配置文件，询问对运行重要的选项。

--8<-- "commands/new-config.md"

!!! Warning
    仅询问关键问题；更多项见[配置文档](configuration.md#configuration-parameters)。

### 创建配置示例

```
$ freqtrade new-config --config user_data/config_binance.json

? Do you want to enable Dry-run (simulated trades)?  Yes
? Please insert your stake currency: BTC
? Please insert your stake amount: 0.05
? Please insert max_open_trades (Integer or -1 for unlimited open trades): 3
? Please insert your desired timeframe (e.g. 5m): 5m
? Please insert your display Currency (for reporting): USD
? Select exchange  binance
? Do you want to enable Telegram?  No
```

## show-config

显示配置文件（默认脱敏敏感值）。对[拆分配置](configuration.md#multiple-configuration-files)或[环境变量](configuration.md#environment-variables)合并后的结果特别有用。

![Show config output](assets/show-config-output.png)

--8<-- "commands/show-config.md"

``` output
Your combined configuration is:
{
  "exit_pricing": {
    "price_side": "other",
    "use_order_book": true,
    "order_book_top": 1
  },
  "stake_currency": "USDT",
  "exchange": {
    "name": "binance",
    "api_key": "REDACTED",
    "secret": "REDACTED",
    "ccxt_config": {},
    "ccxt_async_config": {},
  }
  // ...
}
```

!!! Warning "Sharing information provided by this command"
    默认输出（无 `--show-sensitive`）会尽量脱敏，发布前请再次检查是否泄露隐私。

## new-strategy

从类似 SampleStrategy 的模板创建策略，文件名与类名一致，不覆盖已有文件。  
输出：`user_data/strategies/<strategyclassname>.py`。

--8<-- "commands/new-strategy.md"

### new-strategy 示例

```bash
freqtrade new-strategy --strategy AwesomeStrategy
```

自定义 userdir：

```bash
freqtrade new-strategy --userdir ~/.freqtrade/ --strategy AwesomeStrategy
```

高级模板（填充全部可选函数）：

```bash
freqtrade new-strategy --strategy AwesomeStrategy --template advanced
```

## list-strategies

列出某目录下全部策略；加载失败的模块标红（LOAD FAILED），重名标黄（DUPLICATE NAME）。

--8<-- "commands/list-strategies.md"

!!! Warning
    会尝试加载目录下所有 Python 文件并执行模块级代码；若目录有不可信文件存在安全风险。

``` bash
freqtrade list-strategies
```

``` bash
freqtrade list-strategies --userdir ~/.freqtrade/
```

``` bash
freqtrade list-strategies --strategy-path ~/.freqtrade/strategies/
```

## list-hyperoptloss

列出可用 Hyperopt 损失函数；加载失败标红，重名标黄。

--8<-- "commands/list-hyperoptloss.md"

## list-freqaimodels

列出可用 FreqAI 模型；规则同上。

--8<-- "commands/list-freqaimodels.md"

## list-exchanges

列出机器人可用交易所。

--8<-- "commands/list-exchanges.md"

示例：

```
$ freqtrade list-exchanges
Exchanges available for Freqtrade:
Exchange name       Supported    Markets                 Reason
------------------  -----------  ----------------------  ------------------------------------------------------------------------
binance             Official     spot, isolated futures
bybit                            spot, isolated futures
gate                Official     spot, isolated futures
htx                 Official     spot
huobi                            spot
kraken              Official     spot
okx                 Official     spot, isolated futures
```

!!! info ""
    输出已精简；支持列表可能变化。

!!! Note "missing opt exchanges"
    标注 "missing opt:" 的交易所可能需特殊配置（如缺 `fetchTickers` 时用 orderbook），理论上仍可用（不保证）。

ccxt 全部交易所（含已知不可用的）：

```
$ freqtrade list-exchanges -a
```

## list-timeframes

列出交易所可用时间周期。

--8<-- "commands/list-timeframes.md"

```
$ freqtrade list-timeframes -c config_binance.json
...
Timeframes available for the exchange `binance`: 1m, 3m, 5m, 15m, 30m, 1h, 2h, 4h, 6h, 8h, 12h, 1d, 3d, 1w, 1M
```

```
$ for i in `freqtrade list-exchanges -1`; do freqtrade list-timeframes --exchange $i; done
```

## list-pairs / list-markets

查看交易所上的交易对/市场。交易对符号含 `/` 分隔 base 与 quote（如 `ETH/BTC`）。  
Freqtrade 交易对的 quote 由 `stake_currency` 决定。  
可用 `--quote BTC`、`--base ETH` 过滤。

--8<-- "commands/list-pairs.md"

默认仅活跃市场；`-a`/`-all` 含非活跃。最小可交易价极小（< `1e-11`）可能标为不可交易。  
输出按符号排序。

### 示例

```
$ freqtrade list-pairs --quote USD --print-json
```

```
$ freqtrade list-pairs -c config_binance.json --all --base BTC ETH --quote USDT USD --print-list
```

```
$ freqtrade list-markets --exchange kraken --all
```

## test-pairlist

测试[动态 pairlist](plugins.md#pairlists) 配置，需配置 `pairlists`。可生成静态列表供回测/Hyperopt 使用。

--8<-- "commands/test-pairlist.md"

```
freqtrade test-pairlist --config config.json --quote USDT BTC
```

## convert-db

`freqtrade convert-db` 在数据库系统间迁移（sqlite → postgres 等），含交易、订单、Pairlocks。见[相应文档](advanced-setup.md#use-a-different-database-system)。

--8<-- "commands/convert-db.md"

!!! Warning
    目标库须为空；若已有记录可能失败。

## Webserver 模式

!!! Warning "Experimental"
    实验性，提升回测与策略开发效率；可能有 bug，请报 GitHub issue。

以 webserver 模式运行，启动 Web 服务供 FreqUI 控制回测。  
相同时间周期与时间范围时回测间不重复加载数据；FreqUI 显示回测结果。

--8<-- "commands/webserver.md"

### Webserver 模式 — Docker

一次性容器需显式映射端口，例如：

`docker compose run --rm -p 127.0.0.1:8080:8080 freqtrade webserver`

或修改 docker-compose 的 command：

``` yml
    command: >
      webserver
      --config /freqtrade/user_data/config.json
```

然后 `docker compose up`；配置须启用 webserver 且 Docker 监听 `0.0.0.0`。

!!! Tip
    实盘或 dry-run 前请将 command 改回 trade。

## 查看历史回测结果

显示以往回测；`--show-pair-list` 输出可复制的排序交易对列表。

??? Warning "Strategy overfitting"
    仅用盈利交易对易导致过拟合，实盘前请充分 dry-run。

`--show-params` 显示回测参数；`--export-params` 写回策略参数文件（`<strategy>.json`），策略须在 `user_data/strategies` 等目录仍存在。

--8<-- "commands/backtesting-show.md"

## 详细回测分析

见[回测分析](advanced-backtesting.md#analyze-the-buyentry-and-sellexit-tags)。

--8<-- "commands/backtesting-analysis.md"

## hyperopt-list

列出 Hyperopt 已评估的 epoch。

--8<-- "commands/hyperopt-list.md"

!!! Note
    默认用最新 hyperopt 结果文件；`--hyperopt-filename` 可指定其他文件名（无路径）。

```
freqtrade hyperopt-list
```

```
freqtrade hyperopt-list --profitable --no-details
```

## hyperopt-show

显示指定 epoch 详情。

--8<-- "commands/hyperopt-show.md"

```
freqtrade hyperopt-show -n 168
```

```
freqtrade hyperopt-show --best -n -1 --print-json --no-header
```

## show-trades

从数据库打印所选或全部交易。

--8<-- "commands/show-trades.md"

``` bash
freqtrade show-trades --db-url sqlite:///tradesv3.sqlite --trade-ids 2 3 --print-json
```

## Strategy-Updater

将所列或 strategies 目录下全部策略更新为 v3 兼容；无 `--strategy-list` 则转换整个目录。原策略保留在 `user_data/strategies_orig_updater/`。

!!! Warning "Conversion results"
    尽力而为，请自行验证；建议用 `ruff format` 等格式化。

--8<-- "commands/strategy-updater.md"

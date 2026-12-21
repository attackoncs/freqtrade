# 配置机器人

Freqtrade 功能与可配置项众多，默认通过配置文件设置（见下文）。

## Freqtrade 配置文件

机器人运行时使用的一组参数共同构成「机器人配置」，通常从 Freqtrade 配置文件读取。

默认从当前工作目录下的 `config.json` 加载。

可用 `-c/--config` 指定其他配置文件。

若通过 [快速开始](docker_quickstart.md#docker-quick-start) 安装，安装脚本通常已生成默认 `config.json`。

若未生成，建议运行 `freqtrade new-config --config user_data/config.json` 生成基础配置。

配置文件为 JSON 格式。

除标准 JSON 语法外，可使用单行 `// ...`、多行 `/* ... */` 注释，以及列表末尾逗号。

不熟悉 JSON 也无妨：用编辑器打开配置、修改所需参数、保存后重启机器人（或若已停止则重新启动）。启动时会校验语法，若有错误会指出问题行。

### 环境变量

可通过环境变量设置 Freqtrade 配置项，优先级高于配置文件或策略中的对应值。

环境变量须以 `FREQTRADE__` 为前缀才会载入 freqtrade 配置。

`__` 为层级分隔符，格式为 `FREQTRADE__{section}__{key}`。
例如 `export FREQTRADE__STAKE_AMOUNT=200` 等价于 `{stake_amount: 200}`。

更复杂的例子：`export FREQTRADE__EXCHANGE__KEY=<yourExchangeKey>` 可将交易所密钥写入 `exchange.key`。
按此规则，几乎所有配置项都可用环境变量设置。

环境变量会覆盖配置文件中的同名项，但命令行参数始终优先。

常见示例：

``` bash
FREQTRADE__TELEGRAM__CHAT_ID=<telegramchatid>
FREQTRADE__TELEGRAM__TOKEN=<telegramToken>
FREQTRADE__EXCHANGE__KEY=<yourExchangeKey>
FREQTRADE__EXCHANGE__SECRET=<yourExchangeSecret>
```

JSON 列表会按 JSON 解析，可用下列方式设置交易对列表：

``` bash
export FREQTRADE__EXCHANGE__PAIR_WHITELIST='["BTC/USDT", "ETH/USDT"]'
```

!!! Note
    启动时会记录检测到的环境变量。若配置项取值与预期不符，请确认是否被环境变量覆盖。

!!! Tip "验证合并结果"
    可用 [show-config 子命令](utils.md#show-config) 查看最终合并后的配置。

??? Warning "加载顺序"
    环境变量在初始配置加载之后才生效，因此不能通过环境变量指定配置文件路径，请使用 `--config path/to/config.json`。
    `user_dir` 在某种程度上同理：可通过环境变量设置用户目录，但配置**不会**从该路径加载。

### 多个配置文件

可指定多个配置文件供机器人使用，也可从标准输入读取配置参数。

在 `add_config_files` 中可列出额外配置文件，将相对主配置文件路径加载并与主配置合并。
效果类似多次指定 `--config`，但使用更简单，不必为每条命令都列出全部文件。

!!! Tip "验证合并结果"
    可用 [show-config 子命令](utils.md#show-config) 查看最终合并后的配置。

!!! Tip "用多文件保护密钥"
    可用第二个配置文件存放密钥，从而共享「主」配置文件，同时保留交易所 API 密钥。
    第二个文件只需写要覆盖的项。
    若同一键出现在多个文件中，以**最后加载**的为准（上例中为 `config-private.json`）。

    一次性命令也可通过多个 `--config` 参数指定：

    ``` bash
    freqtrade trade --config user_data/config1.json --config user_data/config-private.json <...>
    ```

    下列写法与上等价，将两个配置文件写在主配置中，便于复用。

    ``` json title="user_data/config.json"
    "add_config_files": [
        "config1.json",
        "config-private.json"
    ]
    ```

    ``` bash
    freqtrade trade --config user_data/config.json <...>
    ```

??? Note "配置冲突处理"
    若 `config.json` 与 `config-import.json` 中同一项都出现，则以父配置为准。
    下例合并后 `max_open_trades` 为 3——import 配置中该键被父配置覆盖。

    ``` json title="user_data/config.json"
    {
        "max_open_trades": 3,
        "stake_currency": "USDT",
        "add_config_files": [
            "config-import.json"
        ]
    }
    ```

    ``` json title="user_data/config-import.json"
    {
        "max_open_trades": 10,
        "stake_amount": "unlimited",
    }
    ```

    合并结果：

    ``` json title="Result"
    {
        "max_open_trades": 3,
        "stake_currency": "USDT",
        "stake_amount": "unlimited"
    }
    ```

    `add_config_files` 中多个文件视为同级，后者覆盖前者（除非父配置已定义该键）。

## 编辑器自动补全与校验

若编辑器支持 JSON schema，可在配置文件顶部加入下列行，使用 Freqtrade schema 获得补全与校验：

``` json
{
    "$schema": "https://schema.freqtrade.io/schema.json",
}
```

??? Note "开发版"
    开发版 schema：`https://schema.freqtrade.io/schema_dev.json`；建议日常使用稳定版。

## 配置参数

下表列出全部可用配置项。

Freqtrade 亦可通过 CLI 参数加载许多选项（详见各命令 `--help`）。

### 配置项优先级

各项优先级如下：

* CLI 参数覆盖一切
* [Environment Variables](#environment-variables)
* 多个配置文件按序加载（后者胜出），并覆盖策略配置
* Strategy configurations are only used if they are not set via configuration or command-line arguments. These options are marked with [策略覆盖](#parameters-in-the-strategy) in the below table.

### 参数表

**必填**表示至少须通过一种方式设置。

| 参数 | 说明 |
|------------|-------------|
| `max_open_trades` | **必填。** 机器人允许同时持有的持仓数量。 每个交易对仅允许一笔持仓，pairlist 长度也会形成上限。 为 -1 时忽略该限制（即持仓数可由 pairlist 间接限定）。 [详见下文](#configuring-amount-per-trade). [策略覆盖](#parameters-in-the-strategy).<br> **数据类型：** 正整数或 -1。
| `stake_currency` | **必填。** 用于交易的加密货币。 <br> **数据类型：** 字符串
| `stake_amount` | **必填。** 每笔交易使用的加密货币数量。 设为 `"unlimited"` 可使用全部可用余额。 [详见下文](#configuring-amount-per-trade). <br> **数据类型：** 正浮点数或 `"unlimited"`。
| `tradable_balance_ratio` | 允许用于交易的账户余额比例。 [详见下文](#configuring-amount-per-trade). <br>*默认 `0.99` 99%).*<br> **数据类型：** `0.1` 至 `1.0` 之间的正浮点数。
| `available_capital` | 机器人可用起始资金。同一交易所账户跑多个机器人时很有用。 [详见下文](#configuring-amount-per-trade). <br> **数据类型：** 正浮点数.
| `amend_last_stake_amount` | 必要时缩减最后一笔投入金额。 [详见下文](#configuring-amount-per-trade). <br>*默认 `false`.* <br> **数据类型：** 布尔
| `last_stake_amount_min_ratio` | 定义最后一笔仍须执行的最小投入；仅在 `amend_last_stake_amount` 缩减最后一笔时生效。 [详见下文](#configuring-amount-per-trade). <br>*默认 `0.5`.* <br> **数据类型：** 浮点数（比率）
| `amount_reserve_percent` | 计算最小投入时预留 `amount_reserve_percent` 与止损幅度，避免下单被拒。 <br>*默认 `0.05` (5%).* <br> **数据类型：** 正浮点数（比率）。
| `timeframe` | K 线周期（如 `1m`、`5m`、`15m`、`30m`、`1h` 等）；多在策略中指定而非配置。 [策略覆盖](#parameters-in-the-strategy). <br> **数据类型：** 字符串
| `fiat_display_currency` | 用于展示盈利的法币/计价币。 [详见下文](#what-values-can-be-used-for-fiat_display_currency). <br> **数据类型：** 字符串
| `dry_run` | **必填。** 是否处于模拟交易（Dry Run）或实盘模式。 <br>*默认 `true`.* <br> **数据类型：** 布尔
| `dry_run_wallet` | Dry Run 模拟钱包在 stake 币种下的起始金额。 [详见下文](#dry-run-wallet)<br>*默认 `1000`.* <br> **数据类型：** Float or 字典
| `cancel_open_orders_on_exit` | 在 `/stop`、`Ctrl+C` 或异常退出时取消未成交订单；便于暴跌时用 `/stop` 撤单，不影响已持仓。 <br>*默认 `false`.* <br> **数据类型：** 布尔
| `process_only_new_candles` | 仅在新 K 线到达时重算指标；为 false 则每轮循环都算，负载更高，但适合依赖 tick 的策略。 [策略覆盖](#parameters-in-the-strategy). <br>*默认 `true`.*  <br> **数据类型：** 布尔
| `minimal_roi` | **必填。** 出场 ROI 阈值（比率）。 [详见下文](#understand-minimal_roi). [策略覆盖](#parameters-in-the-strategy). <br> **数据类型：** 字典
| `stoploss` | **必填。** 止损比率；详见 [止损文档](stoploss.md)。 [策略覆盖](#parameters-in-the-strategy).  <br> **数据类型：** 浮点数（比率）
| `trailing_stop` | 启用追踪止损（基于配置或策略中的 `stoploss`）；详见 [止损文档](stoploss.md#trailing-stop-loss)。 [策略覆盖](#parameters-in-the-strategy). <br> **数据类型：** 布尔
| `trailing_stop_positive` | 达到盈利后调整止损；详见 [止损文档](stoploss.md#trailing-stop-loss-different-positive-loss)。 [策略覆盖](#parameters-in-the-strategy). <br> **数据类型：** Float
| `trailing_stop_positive_offset` | 应用 `trailing_stop_positive` 所需的盈利偏移（正百分比）；详见 [止损文档](stoploss.md#trailing-stop-loss-only-once-the-trade-has-reached-a-certain-offset)。 [策略覆盖](#parameters-in-the-strategy). <br>*默认 `0.0` (no offset).* <br> **数据类型：** Float
| `trailing_only_offset_is_reached` | 仅在达到偏移后才应用追踪止损；见 [止损文档](stoploss.md)。 [策略覆盖](#parameters-in-the-strategy). <br>*默认 `false`.*  <br> **数据类型：** 布尔
| `fee` | Fee used during backtesting / dry-runs. Should normally not be configured, which has freqtrade fall back to the exchange default fee. Set as ratio (e.g. 0.001 = 0.1%). Fee is applied twice for each trade, once when buying, once when selling. <br> **数据类型：** 浮点数（比率）
| `futures_funding_rate` | User-specified funding rate to be used when historical funding rates are not available from the exchange. This does not overwrite real historical rates. It is recommended that this be set to 0 unless you are testing a specific coin and you understand how the funding rate will affect freqtrade's profit calculations. [详见 here](leverage.md#unavailable-funding-rates) <br>*默认 `None`.*<br> **数据类型：** Float
| `trading_mode` | Specifies if you want to trade regularly, trade with leverage, or trade contracts whose prices are derived from matching cryptocurrency prices. [leverage documentation](leverage.md). <br>*默认 `"spot"`.*  <br> **数据类型：** 字符串
| `margin_mode` | When trading with leverage, this determines if the collateral owned by the trader will be shared or isolated to each trading pair [leverage documentation](leverage.md). <br> **数据类型：** 字符串
| `liquidation_buffer` | A ratio specifying how large of a safety net to place between the liquidation price and the stoploss to prevent a position from reaching the liquidation price [leverage documentation](leverage.md). <br>*默认 `0.05`.*  <br> **数据类型：** Float
| `liquidation_warn_ratio` | Notify when the distance to a position's liquidation stop falls below this fraction of the price move that would use up its margin - with the default of `0.2`, once the stop is less than 2% away at 10x leverage. Set to `0` to disable [leverage documentation](leverage.md#liquidation-warnings). <br>*默认 `0.2`.*  <br> **数据类型：** Float
| | **未成交超时**
| `unfilledtimeout.entry` | **必填。** How long (in minutes or seconds) the bot will wait for an unfilled entry order to complete, after which the order will be cancelled. [策略覆盖](#parameters-in-the-strategy).<br> **数据类型：** 整数
| `unfilledtimeout.exit` | **必填。** How long (in minutes or seconds) the bot will wait for an unfilled exit order to complete, after which the order will be cancelled and repeated at current (new) price, as long as there is a signal. [策略覆盖](#parameters-in-the-strategy).<br> **数据类型：** 整数
| `unfilledtimeout.unit` | Unit to use in unfilledtimeout setting. Note: If you set `unfilledtimeout.unit` to "seconds", "internals.process_throttle_secs" must be inferior or equal to timeout [策略覆盖](#parameters-in-the-strategy). <br> *默认 `"minutes"`.* <br> **数据类型：** 字符串
| `unfilledtimeout.exit_timeout_count` | How many times can exit orders time out. Once this number of timeouts is reached, an emergency exit is triggered. 0 to disable and allow unlimited order cancels. [策略覆盖](#parameters-in-the-strategy).<br>*默认 `0`.* <br> **数据类型：** 整数
| | **定价**
| `entry_pricing.price_side` | Select the side of the spread the bot should look at to get the entry rate. [详见下文](#entry-price).<br> *默认 `"same"`.* <br> **数据类型：** 字符串 (either `ask`, `bid`, `same` or `other`).
| `entry_pricing.price_last_balance` | **必填。** Interpolate the bidding price. 详见 [below](#entry-price-without-orderbook-enabled).
| `entry_pricing.use_order_book` | Enable entering using the rates in [Order Book Entry](#entry-price-with-orderbook-enabled). <br> *默认 `true`.*<br> **数据类型：** 布尔
| `entry_pricing.order_book_top` | Bot will use the top N rate in Order Book "price_side" to enter a trade. I.e. a value of 2 will allow the bot to pick the 2nd entry in [Order Book Entry](#entry-price-with-orderbook-enabled). <br>*默认 `1`.*  <br> **数据类型：** Positive 整数
| `entry_pricing. check_depth_of_market.enabled` | Do not enter if the difference of buy orders and sell orders is met in Order Book. [Check market depth](#check-depth-of-market). <br>*默认 `false`.* <br> **数据类型：** 布尔
| `entry_pricing. check_depth_of_market.bids_to_ask_delta` | The difference ratio of buy orders and sell orders found in Order Book. A value below 1 means sell order size is greater, while value greater than 1 means buy order size is higher. [Check market depth](#check-depth-of-market) <br> *默认 `0`.*  <br> **数据类型：** 浮点数（比率）
| `exit_pricing.price_side` | Select the side of the spread the bot should look at to get the exit rate. [详见下文](#exit-price-side).<br> *默认 `"same"`.* <br> **数据类型：** 字符串 (either `ask`, `bid`, `same` or `other`).
| `exit_pricing.price_last_balance` | Interpolate the exiting price. 详见 [below](#exit-price-without-orderbook-enabled).
| `exit_pricing.use_order_book` | Enable exiting of open trades using [Order Book Exit](#exit-price-with-orderbook-enabled). <br> *默认 `true`.*<br> **数据类型：** 布尔
| `exit_pricing.order_book_top` | Bot will use the top N rate in Order Book "price_side" to exit. I.e. a value of 2 will allow the bot to pick the 2nd ask rate in [Order Book Exit](#exit-price-with-orderbook-enabled)<br>*默认 `1`.* <br> **数据类型：** Positive 整数
| `custom_price_max_distance_ratio` | Configure maximum distance ratio between current and custom entry or exit price. <br>*默认 `0.02` 2%).*<br> **数据类型：** 正浮点数
| | **订单/信号**
| `use_exit_signal` | Use exit signals produced by the strategy in addition to the `minimal_roi`. <br>Setting this to false disables the usage of `"exit_long"` and `"exit_short"` columns. Has no influence on other exit methods (Stoploss, ROI, callbacks). [策略覆盖](#parameters-in-the-strategy). <br>*默认 `true`.* <br> **数据类型：** 布尔
| `exit_profit_only` | Wait until the bot reaches `exit_profit_offset` before taking an exit decision. [策略覆盖](#parameters-in-the-strategy). <br>*默认 `false`.* <br> **数据类型：** 布尔
| `exit_profit_offset` | Exit-signal is only active above this value. Only active in combination with `exit_profit_only=True`. [策略覆盖](#parameters-in-the-strategy). <br>*默认 `0.0`.* <br> **数据类型：** 浮点数（比率）
| `ignore_roi_if_entry_signal` | Do not exit if the entry signal is still active. This setting takes preference over `minimal_roi` and `use_exit_signal`. [策略覆盖](#parameters-in-the-strategy). <br>*默认 `false`.* <br> **数据类型：** 布尔
| `ignore_buying_expired_candle_after` | Specifies the number of seconds until a buy signal is no longer used. <br> **数据类型：** 整数
| `order_types` | Configure order-types depending on the action (`"entry"`, `"exit"`, `"stoploss"`, `"stoploss_on_exchange"`). [详见下文](#understand-order_types). [策略覆盖](#parameters-in-the-strategy).<br> **数据类型：** 字典
| `order_time_in_force` | Configure time in force for entry and exit orders. [详见下文](#understand-order_time_in_force). [策略覆盖](#parameters-in-the-strategy). <br> **数据类型：** 字典
| `position_adjustment_enable` | Enables the strategy to use position adjustments (additional buys or sells). [详见 here](strategy-callbacks.md#adjust-trade-position). <br> [策略覆盖](#parameters-in-the-strategy). <br>*默认 `false`.*<br> **数据类型：** 布尔
| `max_entry_position_adjustment` | Maximum additional order(s) for each open trade on top of the first entry Order. Set it to `-1` for unlimited additional orders. [详见 here](strategy-callbacks.md#adjust-trade-position). <br> [策略覆盖](#parameters-in-the-strategy). <br>*默认 `-1`.*<br> **数据类型：** Positive 整数 or -1
| | **交易所**
| `exchange.name` | **必填。** 要使用的交易所类名。 <br> **数据类型：** 字符串
| `exchange.api_key` | API key to use for the exchange. Only required when you are in production mode.<br>**请保密，勿公开泄露。** <br> **数据类型：** 字符串
| `exchange.secret` | API secret to use for the exchange. Only required when you are in production mode.<br>**请保密，勿公开泄露。** <br> **数据类型：** 字符串
| `exchange.password` | API password to use for the exchange. Only required when you are in production mode and for exchanges that use password for API requests.<br>**请保密，勿公开泄露。** <br> **数据类型：** 字符串
| `exchange.uid` | API uid to use for the exchange. Only required when you are in production mode and for exchanges that use uid for API requests.<br>**请保密，勿公开泄露。** <br> **数据类型：** 字符串
| `exchange.pair_whitelist` | 列表 of pairs to use by the bot for trading and to check for potential trades during backtesting. Supports regex pairs as `.*/BTC`. Not used by VolumePair列表. [详见](plugins.md#pairlists-and-pairlist-handlers). <br> **数据类型：** 列表
| `exchange.pair_blacklist` | 列表 of pairs the bot must absolutely avoid for trading and backtesting. [详见](plugins.md#pairlists-and-pairlist-handlers). <br> **数据类型：** 列表
| `exchange.ccxt_config` | Additional CCXT parameters passed to both ccxt instances (sync and async). This is usually the correct place for additional ccxt configurations. Parameters may differ from exchange to exchange and are documented in the [ccxt documentation](https://docs.ccxt.com/#/README?id=overriding-exchange-properties-upon-instantiation). Please avoid adding exchange secrets here (use the dedicated fields instead), as they may be contained in logs. <br> **数据类型：** 字典
| `exchange.ccxt_sync_config` | Additional CCXT parameters passed to the regular (sync) ccxt instance. Parameters may differ from exchange to exchange and are documented in the [ccxt documentation](https://docs.ccxt.com/#/README?id=overriding-exchange-properties-upon-instantiation) <br> **数据类型：** 字典
| `exchange.ccxt_async_config` | Additional CCXT parameters passed to the async ccxt instance. Parameters may differ from exchange to exchange  and are documented in the [ccxt documentation](https://docs.ccxt.com/#/README?id=overriding-exchange-properties-upon-instantiation) <br> **数据类型：** 字典
| `exchange.enable_ws` | Enable the usage of Websockets for the exchange. Either a boolean to enable/disable all streams, or an object for per-stream control (e.g. `{"ohlcv": true, "orderbook": false}`). Streams omitted from the object default to enabled. <br>[详见](#consuming-exchange-websockets).<br>*默认 `true`.* <br> **数据类型：** 布尔 or 字典
| `exchange.markets_refresh_interval` | The interval in minutes in which markets are reloaded. <br>*默认 `60` minutes.* <br> **数据类型：** Positive 整数
| `exchange.skip_open_order_update` | Skips open order updates on startup should the exchange cause problems. Only relevant in live conditions.<br>*默认 `false`*<br> **数据类型：** 布尔
| `exchange.unknown_fee_rate` | Fallback value to use when calculating trading fees. This can be useful for exchanges which have fees in non-tradable currencies. The value provided here will be multiplied with the "fee cost".<br>*默认 `None`*<br> **数据类型：** float
| `exchange.log_responses` | Log relevant exchange responses. For debug mode only - use with care.<br>*默认 `false`*<br> **数据类型：** 布尔
| `exchange.only_from_ccxt` | Prevent data-download from data.binance.vision. Leaving this as false can greatly speed up downloads, but may be problematic if the site is not available.<br>*默认 `false`*<br> **数据类型：** 布尔
| `informative_exchanges` | Optional settings for exchanges used for informative data via `@informative(..., exchange=...)`, keyed by exchange name. Supports `trading_mode`, `ccxt_config`, `ccxt_async_config`, `ccxt_sync_config`, `enable_ws` and `markets_refresh_interval`. Only needed to override defaults. [详见](strategy-customization.md#informative-data-from-other-exchanges).<br> **数据类型：** 字典
| `experimental.block_bad_exchanges` | Block exchanges known to not work with freqtrade. Leave on default unless you want to test if that exchange works now. <br>*默认 `true`.* <br> **数据类型：** 布尔
| | **插件**
| `pairlists` | Define one or more pairlists to be used. [详见](plugins.md#pairlists-and-pairlist-handlers). <br>*默认 `StaticPair列表`.*  <br> **数据类型：** 列表 of 字典s
| | **Telegram**
| `telegram.enabled` | 启用 Telegram。 <br> **数据类型：** 布尔
| `telegram.token` | Your Telegram bot token. Only required if `telegram.enabled` is `true`. <br>**请保密，勿公开泄露。** <br> **数据类型：** 字符串
| `telegram.chat_id` | Your personal Telegram account id. Only required if `telegram.enabled` is `true`. <br>**请保密，勿公开泄露。** <br> **数据类型：** 字符串
| `telegram.balance_dust_level` | Dust-level (in stake currency) - currencies with a balance below this will not be shown by `/balance`. <br> **数据类型：** float
| `telegram.reload` | Allow "reload" buttons on telegram messages. <br>*默认 `true`.*<br> **数据类型：** boolean
| `telegram.notification_settings.*` | Detailed notification settings. Refer to the [telegram documentation](telegram-usage.md) for details.<br> **数据类型：** dictionary
| `telegram.allow_custom_messages` | Enable the sending of Telegram messages from strategies via the dataprovider.send_msg() function. <br> **数据类型：** 布尔
| | **Webhook**
| `webhook.enabled` | 启用 Webhook 通知 <br> **数据类型：** 布尔
| `webhook.url` | URL for the webhook. Only required if `webhook.enabled` is `true`. See the [webhook documentation](webhook-config.md) for more details. <br> **数据类型：** 字符串
| `webhook.entry` | Payload to send on entry. Only required if `webhook.enabled` is `true`. See the [webhook documentation](webhook-config.md) for more details. <br> **数据类型：** 字符串
| `webhook.entry_cancel` | Payload to send on entry order cancel. Only required if `webhook.enabled` is `true`. See the [webhook documentation](webhook-config.md) for more details. <br> **数据类型：** 字符串
| `webhook.entry_fill` | Payload to send on entry order filled. Only required if `webhook.enabled` is `true`. See the [webhook documentation](webhook-config.md) for more details. <br> **数据类型：** 字符串
| `webhook.exit` | Payload to send on exit. Only required if `webhook.enabled` is `true`. See the [webhook documentation](webhook-config.md) for more details. <br> **数据类型：** 字符串
| `webhook.exit_cancel` | Payload to send on exit order cancel. Only required if `webhook.enabled` is `true`. See the [webhook documentation](webhook-config.md) for more details. <br> **数据类型：** 字符串
| `webhook.exit_fill` | Payload to send on exit order filled. Only required if `webhook.enabled` is `true`. See the [webhook documentation](webhook-config.md) for more details. <br> **数据类型：** 字符串
| `webhook.status` | Payload to send on status calls. Only required if `webhook.enabled` is `true`. See the [webhook documentation](webhook-config.md) for more details. <br> **数据类型：** 字符串
| `webhook.allow_custom_messages` | Enable the sending of Webhook messages from strategies via the dataprovider.send_msg() function. <br> **数据类型：** 布尔
| | **REST API / FreqUI / 生产者-消费者**
| `api_server.enabled` | 启用 API Server。 See the [API Server documentation](rest-api.md) for more details. <br> **数据类型：** 布尔
| `api_server.listen_ip_address` | Bind IP address. See the [API Server documentation](rest-api.md) for more details. <br> **数据类型：** IPv4
| `api_server.listen_port` | Bind Port. See the [API Server documentation](rest-api.md) for more details. <br>**数据类型：** 整数 between 1024 and 65535
| `api_server.verbosity` | Logging verbosity. `info` will print all RPC Calls, while "error" will only display errors. <br>**数据类型：** Enum, either `info` or `error`. 默认 `info`.
| `api_server.username` | Username for API server. See the [API Server documentation](rest-api.md) for more details. <br>**请保密，勿公开泄露。**<br> **数据类型：** 字符串
| `api_server.password` | Password for API server. See the [API Server documentation](rest-api.md) for more details. <br>**请保密，勿公开泄露。**<br> **数据类型：** 字符串
| `api_server.ws_token` | API token for the Message WebSocket. See the [API Server documentation](rest-api.md) for more details.  <br>**请保密，勿公开泄露。** <br> **数据类型：** 字符串
| `bot_name` | Name of the bot. Passed via API to a client - can be shown to distinguish / name bots.<br> *默认 `freqtrade`*<br> **数据类型：** 字符串
| `external_message_consumer` | Enable [Producer/Consumer mode](producer-consumer.md) for more details. <br> **数据类型：** 字典
| | **其他**
| `initial_state` | Defines the initial application state. If set to stopped, then the bot has to be explicitly started via `/start` RPC command. <br>*默认 `stopped`.* <br> **数据类型：** Enum, either `running`, `paused` or `stopped`
| `force_entry_enable` | Enables the RPC Commands to force a Trade entry. 详见下文. <br> **数据类型：** 布尔
| `disable_dataframe_checks` | Disable checking the OHLCV dataframe returned from the strategy methods for correctness. Only use when intentionally changing the dataframe and understand what you are doing. [策略覆盖](#parameters-in-the-strategy).<br> *默认 `False`*. <br> **数据类型：** 布尔
| `internals.process_throttle_secs` | Set the process throttle, or minimum loop duration for one bot iteration loop. Value in second. <br>*默认 `5` seconds.* <br> **数据类型：** Positive 整数
| `internals.heartbeat_interval` | Print heartbeat message every N seconds. Set to 0 to disable heartbeat messages. <br>*默认 `60` seconds.* <br> **数据类型：** Positive 整数 or 0
| `internals.sd_notify` | Enables use of the sd_notify protocol to tell systemd service manager about changes in the bot state and issue keep-alive pings. See [here](advanced-setup.md#configure-the-bot-running-as-a-systemd-service) for more details. <br> **数据类型：** 布尔
| `strategy` | **必填** Defines Strategy class to use. Recommended to be set via `--strategy NAME`. <br> **数据类型：** ClassName
| `strategy_path` | Adds an additional strategy lookup path (must be a directory). <br> **数据类型：** 字符串
| `recursive_strategy_search` | Set to `true` to recursively search sub-directories inside `user_data/strategies` for a strategy. <br> **数据类型：** 布尔
| `user_data_dir` | Directory containing user data. <br> *默认 `./user_data/`*. <br> **数据类型：** 字符串
| `db_url` | Declares database URL to use. NOTE: This defaults to `sqlite:///tradesv3.dryrun.sqlite` if `dry_run` is `true`, and to `sqlite:///tradesv3.sqlite` for production instances. <br> **数据类型：** 字符串, SQLAlchemy connect string
| `logfile` | Specifies logfile name. Uses a rolling strategy for log file rotation for 10 files with the 1MB limit per file. <br> **数据类型：** 字符串
| `add_config_files` | Additional config files. These files will be loaded and merged with the current config file. The files are resolved relative to the initial file.<br> *默认 `[]`*. <br> **数据类型：** 列表 of strings
| `dataformat_ohlcv` | Data format to use to store historical candle (OHLCV) data. <br> *默认 `feather`*. <br> **数据类型：** 字符串
| `dataformat_trades` | Data format to use to store historical trades data. <br> *默认 `feather`*. <br> **数据类型：** 字符串
| `reduce_df_footprint` | Recast all numeric columns to float32/int32, with the objective of reducing ram/disk usage (and decreasing train/inference timing backtesting/hyperopt and in FreqAI). <br> Default: `False`. <br> **数据类型：** 布尔.
| `log_config` | 字典ionary containing the log config for python logging. [more info](advanced-setup.md#advanced-logging) <br> Default: `FtRichHandler` <br> **数据类型：** dict.

### 策略中的参数

下列参数可在配置文件或策略中设置。
配置文件中的取值始终覆盖策略中的取值。

* `minimal_roi`
* `timeframe`
* `stoploss`
* `max_open_trades`
* `trailing_stop`
* `trailing_stop_positive`
* `trailing_stop_positive_offset`
* `trailing_only_offset_is_reached`
* `use_custom_stoploss`
* `process_only_new_candles`
* `order_types`
* `order_time_in_force`
* `unfilledtimeout`
* `disable_dataframe_checks`
* `use_exit_signal`
* `exit_profit_only`
* `exit_profit_offset`
* `ignore_roi_if_entry_signal`
* `ignore_buying_expired_candle_after`
* `position_adjustment_enable`
* `max_entry_position_adjustment`

### 每笔交易的投入金额

可用多种方式设置入场使用的 stake 币种数量；均遵守[可用余额](#tradable-balance)配置。

#### 最小投入金额

最小投入取决于交易所与交易对，见交易所说明。

Assuming the minimum tradable amount for XRP/USD is 20 XRP (given by the exchange), and the price is 0.6\$, the minimum stake amount to buy this pair is `20 * 0.6 ~= 12`.
This exchange has also a limit on USD - where all orders must be > 10\$ - which however does not apply in this case.

To guarantee safe execution, freqtrade will not allow buying with a stake-amount of 10.1\$, instead, it'll make sure that there's enough space to place a stoploss below the pair (+ an offset, defined by `amount_reserve_percent`, which defaults to 5%).

With a reserve of 5%, the minimum stake amount would be ~12.6\$ (`12 * (1 + 0.05)`). If we take into account a stoploss of 10% on top of that - we'd end up with a value of ~14\$ (`12.6 / (1 - 0.1)`).

To limit this calculation in case of large stoploss values, the calculated minimum stake-limit will never be more than 50% above the real limit.

!!! Warning
    Since the limits on exchanges are usually stable and are not updated often, some pairs can show pretty high minimum limits, simply because the price increased a lot since the last limit adjustment by the exchange. Freqtrade adjusts the stake-amount to this value, unless it's > 30% more than the calculated/desired stake-amount - in which case the trade is rejected.

#### 模拟钱包（Dry-run wallet）

dry-run 模式下使用模拟钱包，起始余额由 `dry_run_wallet` 定义（默认 1000）。
亦可将 `dry_run_wallet` 设为字典，为各币种指定起始余额。

```json
"dry_run_wallet": {
    "BTC": 0.01,
    "ETH": 2,
    "USDT": 1000
}
```

CLI `--dry-run-wallet` 可覆盖配置中的浮点值，不能覆盖字典；字典须在配置文件中设置。

!!! Note
    Balances not in stake-currency will not be used for trading, but are shown as part of the wallet balance.
    On Cross-margin exchanges, the wallet balance may be used to calculate the available collateral for trading.

#### 可交易余额

By default, the bot assumes that the `complete amount - 1%` is at it's disposal, and when using [dynamic stake amount](#dynamic-stake-amount), it will split the complete balance into `max_open_trades` buckets per trade.
Freqtrade will reserve 1% for eventual fees when entering a trade and will therefore not touch that by default.

You can configure the "untouched" amount by using the `tradable_balance_ratio` setting.

For example, if you have 10 ETH available in your wallet on the exchange and `tradable_balance_ratio=0.5` (which is 50%), then the bot will use a maximum amount of 5 ETH for trading and considers this as an available balance. The rest of the wallet is untouched by the trades.

!!! Danger
    This setting should **not** be used when running multiple bots on the same account. Please look at [Available Capital to the bot](#assign-available-capital) instead.

!!! Warning
    The `tradable_balance_ratio` setting applies to the current balance (free balance + tied up in trades). Therefore, assuming the starting balance of 1000, a configuration with `tradable_balance_ratio=0.99` will not guarantee that 10 currency units will always remain available on the exchange. For example, the free amount may reduce to 5 units if the total balance is reduced to 500 (either by a losing streak or by withdrawing balance).

#### 分配可用资金（available_capital）

To fully utilize compounding profits when using multiple bots on the same exchange account, you'll want to limit each bot to a certain starting balance.
This can be accomplished by setting `available_capital` to the desired starting balance.

Assuming your account has 10000 USDT and you want to run 2 different strategies on this exchange.
You'd set `available_capital=5000` - granting each bot an initial capital of 5000 USDT.
The bot will then split this starting balance equally into `max_open_trades` buckets.
Profitable trades will result in increased stake-sizes for this bot - without affecting the stake-sizes of the other bot.

Adjusting `available_capital` requires reloading the configuration to take effect. Adjusting the `available_capital` adds the difference between the previous `available_capital` and the new `available_capital`. Decreasing the available capital when trades are open doesn't exit the trades. The difference is returned to the wallet when the trades conclude. The outcome of this differs depending on the price movement between the adjustment and exiting the trades.

!!! Warning "Incompatible with `tradable_balance_ratio`"
    Setting this option will replace any configuration of `tradable_balance_ratio`.

#### 修正最后一笔投入（amend_last_stake_amount）

Assuming we have the tradable balance of 1000 USDT, `stake_amount=400`, and `max_open_trades=3`.
The bot would open 2 trades and will be unable to fill the last trading slot, since the requested 400 USDT are no longer available since 800 USDT are already tied in other trades.

To overcome this, the option `amend_last_stake_amount` can be set to `True`, which will enable the bot to reduce stake_amount to the available balance to fill the last trade slot.

In the example above this would mean:

* Trade1: 400 USDT
* Trade2: 400 USDT
* Trade3: 200 USDT

!!! Note
    This option only applies with [Static stake amount](#static-stake-amount) - since [Dynamic stake amount](#dynamic-stake-amount) divides the balances evenly.

!!! Note
    The minimum last stake amount can be configured using `last_stake_amount_min_ratio` - which defaults to 0.5 (50%). This means that the minimum stake amount that's ever used is `stake_amount * 0.5`. This avoids very low stake amounts, that are close to the minimum tradable amount for the pair and can be refused by the exchange.

#### 固定投入金额

The `stake_amount` configuration statically configures the amount of stake-currency your bot will use for each trade.

The minimal configuration value is 0.0001, however, please check your exchange's trading minimums for the stake currency you're using to avoid problems.

This setting works in combination with `max_open_trades`. The maximum capital engaged in trades is `stake_amount * max_open_trades`.
For example, the bot will at most use (0.05 BTC x 3) = 0.15 BTC, assuming a configuration of `max_open_trades=3` and `stake_amount=0.05`.

!!! Note
    This setting respects the [available balance configuration](#tradable-balance).

#### 动态投入金额

Alternatively, you can use a dynamic stake amount, which will use the available balance on the exchange, and divide that equally by the number of allowed trades (`max_open_trades`).

To configure this, set `stake_amount="unlimited"`. We also recommend to set `tradable_balance_ratio=0.99` (99%) - to keep a minimum balance for eventual fees.

In this case a trade amount is calculated as:

```python
currency_balance / (max_open_trades - current_open_trades)
```

To allow the bot to trade all the available `stake_currency` in your account (minus `tradable_balance_ratio`) set

```json
"stake_amount" : "unlimited",
"tradable_balance_ratio": 0.99,
```

!!! Tip "Compounding profits"
    This configuration will allow increasing/decreasing stakes depending on the performance of the bot (lower stake if the bot is losing, higher stakes if the bot has a winning record since higher balances are available), and will result in profit compounding.

!!! Note "When using Dry-Run Mode"
    When using `"stake_amount" : "unlimited",` in combination with Dry-Run, Backtesting or Hyperopt, the balance will be simulated starting with a stake of `dry_run_wallet` which will evolve.
    It is therefore important to set `dry_run_wallet` to a sensible value (like 0.05 or 0.01 for BTC and 1000 or 100 for USDT, for example), otherwise, it may simulate trades with 100 BTC (or more) or 0.05 USDT (or less) at once - which may not correspond to your real available balance or is less than the exchange minimal limit for the order amount for the stake currency.

#### 动态投入金额 with position adjustment

When you want to use position adjustment with unlimited stakes, you must also implement `custom_stake_amount` to a return a value depending on your strategy.
Typical value would be in the range of 25% - 50% of the proposed stakes, but depends highly on your strategy and how much you wish to leave into the wallet as position adjustment buffer.

For example if your position adjustment assumes it can do 2 additional buys with the same stake amounts then your buffer should be 66.6667% of the initially proposed unlimited stake amount.

Or another example if your position adjustment assumes it can do 1 additional buy with 3x the original stake amount then `custom_stake_amount` should return 25% of proposed stake amount and leave 75% for possible later position adjustments.

--8<-- "includes/pricing.md"

## 更多配置说明

### 理解 minimal_roi

配置项 `minimal_roi` 为 JSON 对象：键为持仓分钟数，值为最低 ROI 比率。示例：

```json
"minimal_roi": {
    "40": 0.0,    # Exit after 40 minutes if the profit is not negative
    "30": 0.01,   # Exit after 30 minutes if there is at least 1% profit
    "20": 0.02,   # Exit after 20 minutes if there is at least 2% profit
    "0":  0.04    # Exit immediately if there is at least 4% profit
},
```

多数策略文件已含较优 `minimal_roi`。
可在策略或配置中设置；配置中设置会覆盖策略。
若均未设置，默认 `{"0": 10}`（1000%），除非盈利达 1000% 否则 ROI 实际不生效。

!!! Note "限时强制出场"
    特殊写法 `"<N>": -1`：持仓 N 分钟后强制出场（盈亏不论），即限时 force-exit。

### 理解 force_entry_enable

`force_entry_enable` 允许通过 Telegram 与 REST API 使用强制入场（`/forcelong`、`/forceshort`）。默认关闭，启用时启动会有安全警告。
例如 `/forceenter ETH/BTC` 会买入并持有，直至常规出场（ROI、止损、`/forceexit`）。
强制入场忽略策略入场信号，但不改变方向：空头（`/forceshort` 或 API `side=short`）须策略支持空头（`can_short = True`）。

对部分策略有风险，请谨慎使用。

用法详见 [Telegram 文档](telegram-usage.md)。

### 忽略过期 K 线

较大周期（如 1h）且 `max_open_trades` 较小时，槽位一空就可能处理当前 K 线。 When processing the last candle, this can lead to a situation where it may not be desirable to use the buy signal on that candle. For example, when using a condition in your strategy where you use a cross-over, that point may have passed too long ago for you to start a trade on it.

可将 `ignore_buying_expired_candle_after` 设为正数（秒），超过该时间的买入信号视为过期而忽略。

例如 1h 策略只想在新 K 线前 5 分钟内买入，可在策略中加入：

``` json
  {
    //...
    "ignore_buying_expired_candle_after": 300,
    // ...
  }
```

!!! Note
    每根新 K 线重置计时，无法阻止粘滞信号在第 2、3 根 K 线仍触发。买入宜用仅单根有效的 trigger。

### 理解 order_types

配置项 `order_types` 将操作 (`entry`, `exit`, `stoploss`, `emergency_exit`, `force_exit`, `force_entry`) 映射到订单类型（`market`、`limit` 等），并配置交易所止损及更新间隔（秒）。

可用限价入场/出场，用市价挂止损。
It also allows to set the
「交易所止损」表示入场成交后立即在交易所挂止损单。

配置文件中的 `order_types` 会整体覆盖策略中的同名项，须在一处写全整个字典。

若配置此项，必须包含 `entry`、`exit`、`stoploss`、`stoploss_on_exchange`，否则无法启动。

关于 `emergency_exit`、`force_exit`、`force_entry`、`stoploss_on_exchange` 等见 [交易所止损](stoploss.md)

策略中写法：

```python
order_types = {
    "entry": "limit",
    "exit": "limit",
    "emergency_exit": "market",
    "force_entry": "market",
    "force_exit": "market",
    "stoploss": "market",
    "stoploss_on_exchange": False,
    "stoploss_on_exchange_interval": 60,
    "stoploss_on_exchange_limit_ratio": 0.99,
}
```

配置文件中：

```json
"order_types": {
    "entry": "limit",
    "exit": "limit",
    "emergency_exit": "market",
    "force_entry": "market",
    "force_exit": "market",
    "stoploss": "market",
    "stoploss_on_exchange": false,
    "stoploss_on_exchange_interval": 60
}
```

!!! Note "市价单支持"
    并非所有交易所支持市价单。
    The following message will be shown if your exchange does not support market orders:
    `"Exchange <yourexchange> does not support market orders."` and the bot will refuse to start.

!!! Warning "使用市价单"
    使用市价单前请阅读 [市价单定价](#market-order-pricing)。

!!! Note "Stoploss on exchange"
    `order_types.stoploss_on_exchange_interval` is not mandatory. Do not change its value if you are
    unsure of what you are doing. For more information about how stoploss works please
    refer to [the stoploss documentation](stoploss.md).

    If `order_types.stoploss_on_exchange` is enabled and the stoploss is cancelled manually on the exchange, then the bot will create a new stoploss order.

!!! Warning "Warning: order_types.stoploss_on_exchange failures"
    If stoploss on exchange creation fails for some reason, then an "emergency exit" is initiated. By default, this will exit the trade using a market order. The order-type for the emergency-exit can be changed by setting the `emergency_exit` value in the `order_types` dictionary - however, this is not advised.

### 理解 order_time_in_force

配置项 `order_time_in_force` 定义订单在交易所的有效期策略。  
常用 time in force：

**GTC（Good Till Canceled，撤销前有效）：**

多数交易所默认策略。 It means the order will remain on exchange till it is cancelled by the user. It can be fully or partially fulfilled. If partially fulfilled, the remaining will stay on the exchange till cancelled.

**FOK（Fill Or Kill，全部成交或取消）：**

It means if the order is not executed immediately AND fully then it is cancelled by the exchange.

**IOC（Immediate Or Canceled，立即成交否则取消）：**

It is the same as FOK (above) except it can be partially fulfilled. The remaining part is automatically cancelled by the exchange.

Not necessarily recommended, as this can lead to partial fills below the minimum trade size.

**PO（Post only，只做 Maker）：**

Post only order. The order is either placed as a maker order, or it is canceled.
This means the order must be placed on orderbook for at least time in an unfilled state.

各交易所支持的 time in force 见 [交易所文档](exchanges.md)。

#### time_in_force 配置

The `order_time_in_force` parameter contains a dict with entry and exit time in force policy values.
This can be set in the configuration file or in the strategy.
Values set in the configuration file overwrite values from in the strategy, following the regular [precedence rules](#configuration-option-prevalence).

The possible values are: `GTC` (default), `FOK` or `IOC`.

``` python
"order_time_in_force": {
    "entry": "GTC",
    "exit": "GTC"
},
```

!!! Warning
    Please don't change the default value unless you know what you are doing and have researched the impact of using different values for your particular exchange.


### 法币换算

Freqtrade 通过 Coingecko API 将币种价值换算为法币，用于 Telegram 报告。
The FIAT currency can be set in the configuration file as `fiat_display_currency`.

从配置中完全删除 `fiat_display_currency` 将不初始化 Coingecko, and will not show any FIAT currency conversion. This has no importance for the correct functioning of the bot.

#### `fiat_display_currency` 可用值

The `fiat_display_currency` configuration parameter sets the base currency to use for the
conversion from coin to fiat in the bot Telegram reports.

The valid values are:

```json
"AUD", "BRL", "CAD", "CHF", "CLP", "CNY", "CZK", "DKK", "EUR", "GBP", "HKD", "HUF", "IDR", "ILS", "INR", "JPY", "KRW", "MXN", "MYR", "NOK", "NZD", "PHP", "PKR", "PLN", "RUB", "SEK", "SGD", "THB", "TRY", "TWD", "ZAR", "USD"
```

In addition to fiat currencies, a range of crypto currencies is supported.

The valid values are:

```json
"BTC", "ETH", "XRP", "LTC", "BCH", "BNB"
```

#### Coingecko 限速问题

On some IP ranges, coingecko is heavily rate-limiting.
In such cases, you may want to add your coingecko API key to the configuration.

``` json
{
    "fiat_display_currency": "USD",
    "coingecko": {
        "api_key": "your-api",
        "is_demo": true
    }
}
```

Freqtrade supports both Demo and Pro coingecko API keys.

The Coingecko API key is NOT required for the bot to function correctly.
It is only used for the conversion of coin to fiat in the Telegram reports, which usually also work without API key.

## 使用交易所 WebSocket

Freqtrade 通过 ccxt.pro 消费 WebSocket。

Freqtrade aims ensure data is available at all times.
Should the websocket connection fail (or be disabled), the bot will fall back to REST API calls.

Should you experience problems you suspect are caused by websockets, you can disable these via the setting `exchange.enable_ws`, which defaults to true.

```jsonc
"exchange": {
    // ...
    "enable_ws": false,
    // ...
}
```

`enable_ws` also accepts an object for per-stream control - this lets you keep one stream while disabling another (streams omitted from the object default to enabled):

```jsonc
"exchange": {
    // ...
    "enable_ws": {
        "ohlcv": true,
        "orderbook": false
    },
    // ...
}
```

Should you be required to use a proxy, please refer to the [proxy section](#using-a-proxy-with-freqtrade) for more information.

!!! Info "Rollout"
    We're rolling this out slowly, ensuring stability of your bots.
    Currently, usage is limited to ohlcv data streams.
    It's also limited to a few exchanges, with new exchanges being added on an ongoing basis.

## 使用模拟交易（Dry-run）模式

建议先用 Dry-run 观察机器人行为与策略表现。 In the Dry-run mode, the
bot does not engage your money. It only runs a live simulation without
creating trades on the exchange.

1. Edit your `config.json` configuration file.
2. Switch `dry-run` to `true` and specify `db_url` for a persistence database.

```json
"dry_run": true,
"db_url": "sqlite:///tradesv3.dryrun.sqlite",
```

3. Remove your Exchange API key and secret (change them by empty values or fake credentials):

```json
"exchange": {
    "name": "binance",
    "api_key": "api_key",
    "secret": "secret",
    ...
}
```

Once you will be happy with your bot performance running in the Dry-run mode, you can switch it to production mode.

!!! Note
    A simulated wallet is available during dry-run mode and will assume a starting capital of `dry_run_wallet` (defaults to 1000).

### dry-run 注意事项

* API-keys may or may not be provided. Only Read-Only operations (i.e. operations that do not alter account state) on the exchange are performed in dry-run mode.
* Wallets (`/balance`) are simulated based on `dry_run_wallet`.
* Orders are simulated, and will not be posted to the exchange.
* Market orders fill based on orderbook volume the moment the order is placed, with a maximum slippage of 5%.
* Limit orders fill once the price reaches the defined level - or time out based on `unfilledtimeout` settings.
* Limit orders will be converted to market orders if they cross the price by more than 1%, and will be filled immediately based regular market order rules (see point about Market orders above).
* In combination with `stoploss_on_exchange`, the stop_loss price is assumed to be filled.
* Open orders (not trades, which are stored in the database) are kept open after bot restarts, with the assumption that they were not filled while being offline.

## 切换到实盘模式

实盘会使用真实资金，错误策略可能导致亏损，请务必谨慎。
Be aware of what you are doing when you run it in production mode.

When switching to Production mode, please make sure to use a different / fresh database to avoid dry-run trades messing with your exchange money and eventually tainting your statistics.

### 配置交易所账户

You will need to create API Keys (usually you get `key` and `secret`, some exchanges require an additional `password`) from the Exchange website and you'll need to insert this into the appropriate fields in the configuration or when asked by the `freqtrade new-config` command.
API Keys are usually only required for live trading (trading for real money, bot running in "production mode", executing real orders on the exchange) and are not required for the bot running in dry-run (trade simulation) mode. When you set up the bot in dry-run mode, you may fill these fields with empty values.

### 切换到实盘

**Edit your `config.json`  file.**

**Switch dry-run to false and don't forget to adapt your database URL if set:**

```json
"dry_run": false,
```

**Insert your Exchange API key (change them by fake API keys):**

```json
{
    "exchange": {
        "name": "binance",
        "api_key": "af8ddd35195e9dc500b9a6f799f6f5c93d89193b",
        "secret": "08a9dc6db3d7b53e1acebd9275677f4b0a04f1a5",
        //"password": "", // Optional, not needed by all exchanges)
        // ...
    }
    //...
}
```

You should also make sure to read the [Exchanges](exchanges.md) section of the documentation to be aware of potential configuration details specific to your exchange.

!!! Hint "Keep your secrets secret"
    To keep your secrets secret, we recommend using a 2nd configuration for your API keys.
    Simply use the above snippet in a new configuration file (e.g. `config-private.json`) and keep your settings in this file.
    You can then start the bot with `freqtrade trade --config user_data/config.json --config user_data/config-private.json <...>` to have your keys loaded.

    **NEVER** share your private configuration file or your exchange keys with anyone!

## 为 Freqtrade 配置代理

为 freqtrade 设置代理可导出 `HTTP_PROXY`、`HTTPS_PROXY` 环境变量。
This will have the proxy settings applied to everything (telegram, coingecko, ...) **except** for exchange requests.

``` bash
export HTTP_PROXY="http://addr:port"
export HTTPS_PROXY="http://addr:port"
freqtrade
```

### 代理交易所请求

To use a proxy for exchange connections - you will have to define the proxies as part of the ccxt configuration.

``` json
{ 
  "exchange": {
    "ccxt_config": {
      "httpsProxy": "http://addr:port",
      "wsProxy": "http://addr:port",
    }
  }
}
```

For more information on available proxy types, please consult the [ccxt proxy documentation](https://docs.ccxt.com/#/README?id=proxy).

## 下一步

配置文件就绪后，请 [启动机器人](bot-usage.md)。

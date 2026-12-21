# Trade 对象

## Trade

freqtrade 建立的持仓保存在 `Trade` 对象中，并持久化到数据库。
这是 freqtrade 的核心概念——文档多处会指向本章。

该对象会传入诸多[策略回调](strategy-callbacks.md)。传入策略的对象不可直接修改；基于回调结果的间接修改可能发生。

## Trade - 可用属性

每笔交易可用以下属性/字段，通过 `trade.<property>` 访问（例如 `trade.pair`）。

|  Attribute | DataType | Description |
|------------|-------------|-------------|
| `pair` | string | 该笔交易的交易对。 |
| `safe_base_currency` | string | 基础货币的兼容层。 |
| `safe_quote_currency` | string | 计价货币的兼容层。 |
| `is_open` | boolean | 交易是否仍持仓，或已结束。 |
| `exchange` | string | 执行该笔交易的交易所。 |
| `open_rate` | float | 入场成交价（若有仓位调整则为平均入场价）。 |
| `open_rate_requested` | float | 开仓时请求的成交价。 |
| `open_trade_value` | float | 含手续费的持仓价值。 |
| `close_rate` | float | 平仓价——仅当 is_open = False 时设置。 |
| `close_rate_requested` | float | 请求的平仓价。 |
| `safe_close_rate` | float | 平仓价或 `close_rate_requested`，皆无时为 0.0。仅在平仓后有意义。 |
| `stake_amount` | float | 投入（Stake/计价）货币金额。 |
| `max_stake_amount` | float | 该笔交易使用的最大投入金额（所有已成交入场订单之和）。亦为该笔交易总相对利润的基准。 |
| `amount` | float | 当前持有的标的/基础货币数量。初始订单成交前为 0.0。 |
| `amount_requested` | float | 首笔入场订单原本请求的数量。 |
| `open_date` | datetime | 开仓时间戳 **请改用 `open_date_utc`** |
| `open_date_utc` | datetime | 开仓时间戳（UTC）。 |
| `close_date` | datetime | 平仓时间戳 **请改用 `close_date_utc`** |
| `close_date_utc` | datetime | 平仓时间戳（UTC）。 |
| `close_profit` | float | 平仓时相对利润。`0.01` == 1% |
| `close_profit_abs` | float | 平仓时绝对利润（投入货币）。 |
| `realized_profit` | float | 持仓仍开放时已实现的绝对利润（投入货币）。 |
| `leverage` | float | 该笔交易使用的杠杆——现货市场默认为 1.0。 |
| `enter_tag` | string | 通过 DataFrame 中 `enter_tag` 列在入场时提供的标签。 |
| `exit_reason` | string | 平仓原因。 |
| `exit_order_status` | string | 出场订单状态。 |
| `strategy` | string | 该笔交易使用的策略名。 |
| `timeframe` | int | 该笔交易使用的时间周期。 |
| `is_short` | boolean | 空头交易为 True，否则 False。 |
| `orders` | Order[] | 附加于该笔交易的订单列表（含已成交与已取消）。 |
| `date_last_filled_utc` | datetime | 最后一笔成交订单的时间。 |
| `date_entry_fill_utc` | datetime | 首笔已成交入场订单的日期。 |
| `entry_side` | "buy" / "sell" | 入场订单方向。 |
| `exit_side` | "buy" / "sell" | 导致出场/减仓的订单方向。 |
| `trade_direction` | "long" / "short" | 交易方向文本——多头或空头。 |
| `max_rate` | float | 该笔交易期间最高价。非 100% 精确。 |
| `min_rate` | float | 该笔交易期间最低价。非 100% 精确。 |
| `nr_of_successful_entries` | int | 成功（已成交）入场订单数。 |
| `nr_of_successful_exits` | int | 成功（已成交）出场订单数。 |
| `has_open_position` | boolean | 该笔交易是否有持仓（amount > 0）。仅初始入场订单未成交时为 false。 |
| `has_open_orders` | boolean | 是否有未完成订单（不含止损订单）。 |
| `has_open_sl_orders` | boolean | 是否有未完成的止损订单。 |
| `open_orders` | Order[] | 该笔交易所有未完成订单（不含止损）。 |
| `open_sl_orders` | Order[] | 该笔交易所有未完成止损订单。 |
| `fully_canceled_entry_order_count` | int | 完全取消的入场订单数。 |
| `canceled_exit_order_count` | int | 已取消的出场订单数。 |

### 止损相关属性

|  Attribute | DataType | Description |
|------------|-------------|-------------|
| `stop_loss` | float | 止损绝对值。 |
| `stop_loss_pct` | float | 止损相对值。 |
| `initial_stop_loss` | float | 初始止损绝对值。 |
| `initial_stop_loss_pct` | float | 初始止损相对值。 |
| `stoploss_last_update_utc` | datetime | 上次交易所止损订单更新时间戳。 |
| `stoploss_or_liquidation` | float | 返回止损价与强平价中更严格者，对应止损触发价。 |

### 期货/保证金交易属性

|  Attribute | DataType | Description |
|------------|-------------|-------------|
| `liquidation_price` | float | 杠杆交易的强平价。 |
| `interest_rate` | float | 保证金交易的利率。 |
| `funding_fees` | float | 期货交易的总资金费。 |

## 类方法

以下为类方法——返回通用信息，通常显式查询数据库。
用法为 `Trade.<method>`，例如 `open_trades = Trade.get_open_trade_count()`

!!! Warning "回测/hyperopt"
    多数方法在回测/hyperopt 与实盘/模拟中均可工作。
    回测中仅限于在[策略回调](strategy-callbacks.md)中使用。在 `populate_*()` 中使用不受支持且会导致错误结果。

### get_trades_proxy

策略需要已有（开放或已关闭）交易信息时，最好使用 `Trade.get_trades_proxy()`。

用法：

``` python
from freqtrade.persistence import Trade
from datetime import timedelta

# ...
trade_hist = Trade.get_trades_proxy(pair='ETH/USDT', is_open=False, open_date=current_date - timedelta(days=2))

```

`get_trades_proxy()` 支持以下关键字参数。均为可选——无参数调用将返回数据库中全部交易。

* `pair` 例如 `pair='ETH/USDT'`
* `is_open` 例如 `is_open=False`
* `open_date` 例如 `open_date=current_date - timedelta(days=2)`
* `close_date` 例如 `close_date=current_date - timedelta(days=5)`

### get_open_trade_count

获取当前持仓数

``` python
from freqtrade.persistence import Trade
# ...
open_trades = Trade.get_open_trade_count()
```

### get_total_closed_profit

检索机器人迄今产生的总利润。
汇总所有已平仓交易的 `close_profit_abs`。

``` python
from freqtrade.persistence import Trade

# ...
profit = Trade.get_total_closed_profit()
```

### total_open_trades_stakes

检索当前持仓中的投入总额。

``` python
from freqtrade.persistence import Trade

# ...
profit = Trade.total_open_trades_stakes()
```

## 回测/hyperopt 不支持的类方法

以下类方法在回测/hyperopt 模式不支持。

### get_overall_performance

检索整体表现——类似 Telegram `/performance` 命令。

``` python
from freqtrade.persistence import Trade

# ...
if self.config['runmode'].value in ('live', 'dry_run'):
    performance = Trade.get_overall_performance()
```

返回示例：ETH/BTC 共 5 笔交易，总利润 1.5%（比率 0.015）。

``` json
{"pair": "ETH/BTC", "profit": 0.015, "count": 5}
```

### get_trading_volume

基于订单获取总交易量。

``` python
from freqtrade.persistence import Trade

# ...
volume = Trade.get_trading_volume()
```

## Order 对象

`Order` 对象表示交易所上的订单（或模拟交易中的模拟订单）。
`Order` 始终与其对应 [`Trade`](#trade-object) 绑定，仅在交易语境下有完整含义。

### Order - 可用属性

Order 通常附加于交易。
多数属性可为 None，取决于交易所响应。

|  Attribute | DataType | Description |
|------------|-------------|-------------|
| `trade` | Trade | 本订单所属 Trade |
| `ft_pair` | string | 订单交易对 |
| `ft_is_open` | boolean | 订单是否仍开放？ |
| `ft_order_side` | string | 订单方向（'buy'、'sell' 或 'stoploss'） |
| `ft_cancel_reason` | string | 取消原因 |
| `ft_order_tag` | string | 自定义订单标签 |
| `order_id` | string | 交易所订单 ID |
| `order_type` | string | 交易所以定义的订单类型——通常为 market、limit 或 stoploss |
| `status` | string | [ccxt 订单结构](https://docs.ccxt.com/#/README?id=order-structure) 定义的状态。通常为 open、closed、expired、canceled 或 rejected |
| `side` | string | buy 或 sell |
| `price` | float | 下单价格 |
| `average` | float | 成交均价 |
| `amount` | float | 基础货币数量 |
| `filled` | float | 已成交量（基础货币）（请用 `safe_filled`） |
| `safe_filled` | float | 已成交量——保证非 None |
| `safe_amount` | float | 数量——为 None 时回退 ft_amount |
| `safe_price` | float | 价格——经 average、price、stop_price、ft_price 回退 |
| `safe_placement_price` | float | 下单价格 |
| `remaining` | float | 剩余量（请用 `safe_remaining`） |
| `safe_remaining` | float | 剩余量——来自交易所或计算 |
| `safe_cost` | float | 订单成本——保证非 None |
| `safe_fee_base` | float | 基础货币手续费——保证非 None |
| `safe_amount_after_fee` | float | 扣费后数量 |
| `cost` | float | 订单成本——通常为 average * filled（*期货因交易所而异，可能含/不含杠杆且可能以合约计。*） |
| `stop_price` | float | 止损类订单的触发价。非止损订单为空。 |
| `stake_amount` | float | 本订单使用的投入金额。 |
| `stake_amount_filled` | float | 本订单已成交部分的投入金额。 |
| `order_date` | datetime | 订单创建日期 **请用 `order_date_utc`** |
| `order_date_utc` | datetime | 订单创建日期（UTC） |
| `order_filled_date` | datetime | 成交日期 **请用 `order_filled_utc`** |
| `order_filled_utc` | datetime | 成交日期 |
| `order_update_date` | datetime | 上次订单更新日期 |

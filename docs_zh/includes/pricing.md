## 订单使用的价格

常规订单价格可通过参数结构 `entry_pricing`（入场）与 `exit_pricing`（出场）控制。
下单前总会重新获取价格，方式包括查询交易所 ticker 或使用订单簿数据。

!!! Note
    Freqtrade 使用的订单簿数据来自 ccxt 的 `fetch_order_book()`，通常为 L2 聚合订单簿；ticker 数据为 ccxt 的 `fetch_ticker()`/`fetch_tickers()` 返回结构。详见 ccxt 库[文档](https://github.com/ccxt/ccxt/wiki/Manual#market-data)。

!!! Warning "使用市价单"
    使用市价单时请阅读[市价单定价](#market-order-pricing)一节。

### 入场价格

#### 入场价格侧

配置项 `entry_pricing.price_side` 决定在订单簿的哪一侧查找买入价格。

下列为订单簿示意。

``` explanation
...
103
102
101  # ask
-------------Current spread
99   # bid
98
97
...
```

若 `entry_pricing.price_side` 设为 `"bid"`，则入场价为 99。  
若设为 `"ask"`，则入场价为 101。

方向（_多头_/_空头_）不同，结果也不同。因此建议改用 `"same"` 或 `"other"`。
定价矩阵如下：

| direction | Order | setting | price | crosses spread |
|------ |--------|-----|-----|-----|
| long  | buy  | ask   | 101 | yes |
| long  | buy  | bid   | 99  | no  |
| long  | buy  | same  | 99  | no  |
| long  | buy  | other | 101 | yes |
| short | sell | ask   | 101 | no  |
| short | sell | bid   | 99  | yes |
| short | sell | same  | 101 | no  |
| short | sell | other | 99  | yes |

使用订单簿另一侧往往能保证更快成交，但也可能支付更高价格。
即便使用限价买单，通常仍会按 taker 费率计费。
此外，“另一侧”价格高于订单簿 bid 侧，行为类似市价单（但有最高限价）。

#### 启用订单簿时的入场价格

启用订单簿入场（`entry_pricing.use_order_book=True`）时，Freqtrade 从订单簿读取 `entry_pricing.order_book_top` 档，并在配置侧（`entry_pricing.price_side`）使用对应档位。`1` 为最优档，`2` 为第二档，依此类推。

#### 未启用订单簿时的入场价格

下列用 `side` 表示配置的 `entry_pricing.price_side`（默认 `"same"`）。

未使用订单簿（`entry_pricing.use_order_book=False`）时，若 ticker 的最优 `side` 价低于 `last` 成交价，则使用该 `side` 价；否则（`side` 价高于 `last` 价）按 `entry_pricing.price_last_balance` 在 `side` 与 `last` 之间插值。

`entry_pricing.price_last_balance` 控制插值：`0.0` 用 `side` 价，`1.0` 用 `last` 价，其间线性插值。

#### 检查市场深度

启用市场深度检查（`entry_pricing.check_depth_of_market.enabled=True`）时，根据订单簿各侧深度（各档数量之和）过滤入场信号。

将订单簿 `bid`（买）侧深度除以 `ask`（卖）侧深度，与 `entry_pricing.check_depth_of_market.bids_to_ask_delta` 比较；仅当 delta 大于等于配置值时才执行入场订单。

!!! Note
    delta 小于 1 表示 `ask`（卖）侧深度大于 `bid`（买）侧；大于 1 表示相反（买侧深度更高）。

### 出场价格

#### 出场价格侧

配置项 `exit_pricing.price_side` 决定在价差哪一侧查找出场价格。

订单簿示意：

``` explanation
...
103
102
101  # ask
-------------Current spread
99   # bid
98
97
...
```

若 `exit_pricing.price_side` 设为 `"ask"`，出场价为 101。  
若设为 `"bid"`，出场价为 99。

方向不同结果不同，建议使用 `"same"` 或 `"other"`。
定价矩阵：

| Direction | Order | setting | price | crosses spread |
|------ |--------|-----|-----|-----|
| long  | sell | ask   | 101 | no  |
| long  | sell | bid   | 99  | yes |
| long  | sell | same  | 101 | no  |
| long  | sell | other | 99  | yes |
| short | buy  | ask   | 101 | yes |
| short | buy  | bid   | 99  | no  |
| short | buy  | same  | 99  | no  |
| short | buy  | other | 101 | yes |

#### 启用订单簿时的出场价格

启用订单簿出场（`exit_pricing.use_order_book=True`）时，Freqtrade 读取订单簿中 `exit_pricing.order_book_top` 档，在配置侧（`exit_pricing.price_side`）取对应价格为出场价。

`1` 为最优档，`2` 为第二档，依此类推。

#### 未启用订单簿时的出场价格

下列用 `side` 表示 `exit_pricing.price_side`（默认 `"ask"`）。

未使用订单簿（`exit_pricing.use_order_book=False`）时，若 ticker 最优 `side` 价高于 `last` 价则用该 `side` 价；否则按 `exit_pricing.price_last_balance` 在 `side` 与 `last` 之间插值。

`exit_pricing.price_last_balance`：`0.0` 用 `side` 价，`1.0` 用 last 价，其间插值。

### 市价单定价

使用市价单时，应配置为使用订单簿“正确”一侧，以便更贴近实际的定价检测。
若入场与出场均为市价单，需使用类似下列配置：

``` jsonc
  "order_types": {
    "entry": "market",
    "exit": "market"
    // ...
  },
  "entry_pricing": {
    "price_side": "other",
    // ...
  },
  "exit_pricing":{
    "price_side": "other",
    // ...
  },
```

若仅一侧使用限价单，可组合不同定价方式。

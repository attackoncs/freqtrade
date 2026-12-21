# 止损

`stoploss` 配置参数是以比率表示的、应触发卖出的亏损阈值。
例如，值为 `-0.10` 表示某笔交易利润跌破 -10% 时立即卖出。该参数可选。
止损计算包含手续费，因此 -10% 的止损会精确设在入场点下方 10%。

多数策略文件已包含较优的 `stoploss` 值。

!!! Info
    本文所述止损属性可在策略或配置中设置。  
    <ins>配置值将覆盖策略值。</ins>

## 交易所上止损 / Freqtrade 止损

这些止损模式可以是*交易所上*或*交易所外*。

可用以下值配置：

``` python
    'emergency_exit': 'market',
    'stoploss_on_exchange': False
    'stoploss_on_exchange_interval': 60,
    'stoploss_on_exchange_limit_ratio': 0.99
```

交易所止损仅下列交易所支持，且并非所有交易所都同时支持 stop-limit 与 stop-market。
若仅一种模式可用，订单类型设置将被忽略。

??? info "支持的交易所与止损类型"
    
    --8<-- "includes/exchange-features.md"

!!! Note "过紧止损"
    使用交易所止损时，请勿将止损设得过小/过紧！  
    过紧会显著增加订单无法成交的风险，止损将无法生效。

!!! Warning "过宽止损"
    使用交易所止损且止损很宽（例如 -1）时，可能因交易所限制而无法在交易所挂止损单。
    此时机器人会回退为使用 `emergency_exit` 订单类型下市价单，因挂止损单失败。
    Freqtrade 目前未做限制以避免此情况，请确保止损值在交易所合理范围内，或禁用交易所止损。

### 交易所止损使用哪种订单类型？

交易所止损的订单类型由 `stoploss` 值与交易所能力决定。
若所选交易所同时支持 stop-limit 与 stop-market，则 `stoploss` 值决定交易所止损使用的订单类型。
若交易所仅支持其中一种，须相应配置 `stoploss`，否则机器人无法启动。

### 交易所止损应使用哪种订单类型？

若用通俗说法描述两种止损订单类型，大致如下：

* **stoploss-market** ->「止损触发后，不管何价立刻平仓」。
* **stoploss-limit** ->「止损触发后，在止损价下方 x% 挂限价单。最坏情况下我接受约“止损 + 1%”的亏损——但若价格进一步跳开，我愿意等价格回落，可能承受远大于“止损 + 1%”的亏损」。

因此，只要可能，我们建议使用 stoploss-market 订单：止损的主要目的是在市场急跌时退出，此类情形下应以最优可得价格立即平仓，而非冒险限价单不成交并承担更大亏损。
最终由您选择，但请务必了解在 volatile 市场中使用 stoploss-limit 的风险。

### stoploss_on_exchange 与 stoploss_on_exchange_limit_ratio

启用或禁用交易所止损。
若止损*在交易所*，表示买入订单成交后立即在交易所挂止损限价单。这可防范市场突然暴跌，因订单执行完全在交易所内，无潜在网络延迟。

若 `stoploss_on_exchange` 使用限价单，交易所需要两个价格：止损价与限价。  
`stoploss` 定义挂限价单的触发价——限价应略低于此。  
若交易所同时支持限价与市价止损，则 `stoploss` 值用于确定止损类型。  

计算示例：以 100$ 买入资产。  
止损价为 95$，则限价为 `95 * 0.99 = 94.05$`——限价成交可在 95$ 至 94.05$ 之间。  

例如，假设启用了交易所止损、追踪止损，且市场上涨，则机器人会自动取消先前止损单并挂出更高止损价的新单。

!!! Note
    若启用 `stoploss_on_exchange` 且您在交易所手动取消止损，机器人会新建止损单。

### stoploss_on_exchange_interval

使用交易所止损时，另有参数 `stoploss_on_exchange_interval`，以秒为单位配置机器人检查并必要时更新止损的频率。  
机器人不能每 5 秒（每次循环）都执行，否则会被交易所封禁。
该参数指定止损单的更新间隔。默认 60（1 分钟）。
若您误删交易所止损，同样逻辑会重新挂上止损单。

### stoploss_price_type

!!! Warning "仅适用于期货"
    `stoploss_price_type` 仅适用于期货市场（在交易所支持时）。  
    Freqtrade 会在启动时校验该设置，若对您交易所为无效设置将无法启动。
    各交易所支持的价格类型不同，请向交易所确认止损单支持的价格类型。  
    现货市场忽略且不校验此设置，因多数交易所现货止损仅支持一种价格类型。

期货市场的交易所止损可基于不同价格类型触发。
交易所术语中这些价格的命名常各不相同，通常围绕「last」（或「contract price」）、「mark」与「index」。

该设置可接受 `"last"`、`"mark"`、`"index"`——freqtrade 会自动映射为对应 API 类型，并据此挂出[交易所止损](#stoploss_on_exchange-and-stoploss_on_exchange_limit_ratio)订单。

### force_exit

`force_exit` 为可选值，默认与 `exit` 相同，用于通过 Telegram 或 REST API 发送 `/forceexit` 命令时。

### force_entry

`force_entry` 为可选值，默认与 `entry` 相同，用于通过 Telegram 或 REST API 发送 `/forceentry` 命令时。

### emergency_exit

`emergency_exit` 为可选值，默认 `market`，在创建交易所止损订单失败时使用。
以下为未在策略或配置中修改时使用的默认值。

策略文件示例：

``` python
order_types = {
    "entry": "limit",
    "exit": "limit",
    "emergency_exit": "market",
    "stoploss": "market",
    "stoploss_on_exchange": True,
    "stoploss_on_exchange_interval": 60,
    "stoploss_on_exchange_limit_ratio": 0.99
}
```

## 止损类型

当前机器人支持以下止损模式：

1. 静态止损。
2. 追踪止损。
3. 追踪止损，不同正收益止损。
4. 交易达到一定偏移后才启用追踪止损。
5. [自定义止损函数](strategy-callbacks.md#custom-stoploss)

### 静态止损

非常简单：将止损定义为 x（价格比率，即 x * 100% 价格）。当亏损超过定义值时尝试卖出资产。

止损示例：

``` python
    stoploss = -0.10
```

简化数学示例：

* 机器人以 100$ 买入
* 止损定义为 -10%
* 资产跌破 90$ 时触发止损

### 追踪止损

初始值即 `stoploss`，与静态止损相同。
启用追踪止损：

``` python
    stoploss = -0.10
    trailing_stop = True
```

这将启用算法：资产价格上涨时自动上移止损。

简化示例：

* 以 100$ 买入
* 止损 -10%
* 跌破 90$ 触发
* 假设涨至 102$
* 止损现为 102$ 的 -10% = 91.8$
* 若回落至 101$，止损仍为 91.8$，在 91.8$ 触发

概括：止损始终为观测最高价 -10% 调整。

### 追踪止损，不同正收益止损

买入浮亏时可使用默认止损（买入价减手续费），达到正收益（或您定义的偏移）后，系统使用不同数值的追踪止损。
例如默认 -10%，达到盈利（如 0.1%）后使用另一追踪止损。

!!! Note
    若希望仅在盈亏平衡或盈利后才改止损（多数用户需求），请参阅下一节[启用偏移](#trailing-stop-loss-only-once-the-trade-has-reached-a-certain-offset)。

两种数值均需 `trailing_stop` 为 true，且 `trailing_stop_positive` 有值。

``` python
    stoploss = -0.10
    trailing_stop = True
    trailing_stop_positive = 0.02
    trailing_stop_positive_offset = 0.0
    trailing_only_offset_is_reached = False  # 默认——本例不必设置
```

简化示例：

* 以 100$ 买入，-10% 止损，跌破 90$ 触发
* 涨至 102$
* 止损为 102$ 的 -2% = 99.96$（锁定并随涨幅以 -2% 跟随）
* 回落至 101$，仍在 99.96$ 触发

0.02 表示 -2% 止损。
在此之前，追踪使用 `stoploss`。

!!! Tip "用偏移改变止损"
    将 `trailing_stop_positive_offset` 设为高于 `trailing_stop_positive`，可使新追踪止损已处于盈利区。首个新止损值即已锁定利润。

    简化示例：

    ``` python
        stoploss = -0.10
        trailing_stop = True
        trailing_stop_positive = 0.02
        trailing_stop_positive_offset = 0.03
    ```

    * 以 100$ 买入，-10%，跌破 90$ 触发
    * 涨至 102$，止损在 91.8$（最高观测价 -10%）
    * 涨至 103.5$（超过偏移）
    * 止损为 103.5$ 的 -2% = 101.43$
    * 回落至 102$，在跌破 101.43$ 时触发

### 达到一定偏移后才追踪止损

也可在达到偏移前保持静态止损，然后追踪以在反转时止盈。

若 `trailing_only_offset_is_reached = True`，仅达到偏移后激活追踪止损；此前止损保持配置的 `stoploss` 且不追踪。
`trailing_only_offset_is_reached=False` 时，价格高于初始入场价即开始追踪。

可与 `trailing_stop_positive` 联用或不用，但使用 `trailing_stop_positive_offset` 作为偏移。

配置（偏移为买入价 + 3%）：

``` python
    stoploss = -0.10
    trailing_stop = True
    trailing_stop_positive = 0.02
    trailing_stop_positive_offset = 0.03
    trailing_only_offset_is_reached = True
```

简化示例：

* 100$ 买入，-10%，90$ 触发
* 除非涨至配置的偏移，止损保持 90$
* 涨至 103$（偏移）
* 止损为 103$ 的 -2% = 100.94$
* 回落至 101$，在 100.94$ 触发

!!! Tip
    确保该值（`trailing_stop_positive_offset`）低于 minimal ROI，否则 minimal ROI 会先触发卖出。

## 止损与杠杆

止损应视为「本笔交易风险」——100$ 交易 10% 止损表示愿意亏 10$（10%），价格向下跌 10% 即触发。

使用杠杆时原则相同——止损定义交易风险（愿意损失的金额）。

因此 10x 交易 10% 止损在价格变动 1% 时触发。
若投入金额（自有资金）100$，10x 名义 1000$。
价格变动 1% ——损失自有 10$——此时触发止损。

请注意这一点，避免止损过紧（10x 下 10% 风险可能过小，无法给交易「喘息」空间）。

## 修改持仓的止损

可通过修改配置或策略中的值并使用 `/reload_config`（或完全停止并重启机器人）修改持仓止损。

新止损将应用于持仓（并生成相应日志）。

### 限制

若已启用 `trailing_stop` 且止损已调整，则无法修改止损值。

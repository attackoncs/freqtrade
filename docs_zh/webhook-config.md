# Webhook 使用

!!! tip "飞书模拟盘实操"
    若要在家用电脑上配置 **Dry-Run 自动买卖 + 飞书买卖提示**，请按逐步指南操作：[模拟盘自动买卖 + 飞书通知](dryrun-feishu.md)。

## 配置

在配置文件中添加 `webhook` 段并将 `webhook.enabled` 设为 `true` 以启用 Webhook。

示例配置（经 IFTTT 测试）：

```json
  "webhook": {
        "enabled": true,
        "url": "https://maker.ifttt.com/trigger/<YOUREVENT>/with/key/<YOURKEY>/",
        "entry": {
            "value1": "Buying {pair}",
            "value2": "limit {limit:8f}",
            "value3": "{stake_amount:8f} {stake_currency}"
        },
        "entry_cancel": {
            "value1": "Cancelling Open Buy Order for {pair}",
            "value2": "limit {limit:8f}",
            "value3": "{stake_amount:8f} {stake_currency}"
        },
         "entry_fill": {
            "value1": "Buy Order for {pair} filled",
            "value2": "at {open_rate:8f}",
            "value3": ""
        },
        "exit": {
            "value1": "Exiting {pair}",
            "value2": "limit {limit:8f}",
            "value3": "profit: {profit_amount:8f} {stake_currency} ({profit_ratio})"
        },
        "exit_cancel": {
            "value1": "Cancelling Open Exit Order for {pair}",
            "value2": "limit {limit:8f}",
            "value3": "profit: {profit_amount:8f} {stake_currency} ({profit_ratio})"
        },
        "exit_fill": {
            "value1": "Exit Order for {pair} filled",
            "value2": "at {close_rate:8f}.",
            "value3": ""
        },
        "status": {
            "value1": "Status: {status}",
            "value2": "",
            "value3": ""
        }
    },
```

`webhook.url` 应指向您的 Webhook URL。使用 [IFTTT](https://ifttt.com) 时（见上例）请在 URL 中填入 event 与 key。

POST 正文可为 Form-Encoded（默认）、JSON 或 raw：分别设 `"format": "form"`、`"format": "json"`、`"format": "raw"`。Mattermost Cloud 示例：

```json
  "webhook": {
        "enabled": true,
        "url": "https://<YOURSUBDOMAIN>.cloud.mattermost.com/hooks/<YOURHOOK>",
        "format": "json",
        "status": {
            "text": "Status: {status}"
        }
    },
```

结果例如 POST `{"text":"Status: running"}`，`Content-Type: application/json`，Mattermost 频道显示 `Status: running`。

Form/JSON 模式下可配置任意多个键值，均会出现在 POST 中。raw 模式仅能配置一个值，且**必须**名为 `"data"`，请求体只含值不含键。例如：

```json
  "webhook": {
        "enabled": true,
        "url": "https://<YOURHOOKURL>",
        "format": "raw",
        "webhookstatus": {
            "data": "Status: {status}"
        }
    },
```

POST 正文如 `Status: running`，`Content-Type: text/plain`。

### 嵌套 Webhook 配置

部分目标需要嵌套结构，可将内容设为字典或列表而非纯文本。**仅 JSON 格式支持**。

```json
"webhook": {
    "enabled": true,
    "url": "https://<yourhookurl>",
    "format": "json",
    "status": {
        "msgtype": "text",
        "text": {
            "content": "Status update: {status}"
        }
    }
}
```

POST 如 `{"msgtype":"text","text":{"content":"Status update: running"}}`。

## 其他配置

`webhook.retries` 为失败（HTTP 非 200）时的最大重试次数，默认 `0` 关闭。`webhook.retry_delay` 为重试间隔（秒），默认 `0.1`。增加重试或延迟可能在 Webhook 不可达时拖慢交易。  
`webhook.timeout` 为等待响应超时（默认 10 秒）。

重试示例：

```json
  "webhook": {
        "enabled": true,
        "url": "https://<YOURHOOKURL>",
        "timeout": 10,
        "retries": 3,
        "retry_delay": 0.2,
        "status": {
            "status": "Status: {status}"
        }
    },
```

策略中可通过 `self.dp.send_msg()` 发送自定义消息，须设 `allow_custom_messages: true`：

```json
  "webhook": {
        "enabled": true,
        "url": "https://<YOURHOOKURL>",
        "allow_custom_messages": true,
        "strategy_msg": {
            "status": "StrategyMessage: {msg}"
        }
    },
```

可为不同事件配置不同负载；至少配置一个字典，否则 Webhook 不会被调用。

## Webhook 消息类型

### Entry / Entry fill

`webhook.entry` 与 `webhook.entry_fill` 在机器人下增仓单或成交时填充，使用 string.format。可用参数：

* `trade_id`
* `exchange`
* `pair`
* `direction`
* `leverage`
* ~~`limit` # Deprecated - should no longer be used.~~
* `open_rate`
* `amount`
* `open_date`
* `stake_amount`
* `stake_currency`
* `base_currency`
* `quote_currency`
* `fiat_currency`
* `order_type`
* `current_rate`
* `enter_tag`

### Entry cancel

`webhook.entry_cancel` 在取消多空订单时填充。参数：

* `trade_id`
* `exchange`
* `pair`
* `direction`
* `leverage`
* `limit`
* `amount`
* `open_date`
* `stake_amount`
* `stake_currency`
* `base_currency`
* `quote_currency`
* `fiat_currency`
* `order_type`
* `current_rate`
* `enter_tag`

### Exit / Exit fill

`webhook.exit` 与 `webhook.exit_fill` 在下出场单或成交时填充。参数：

* `trade_id`
* `exchange`
* `pair`
* `direction`
* `leverage`
* `gain`
* `amount`
* `open_rate`
* `close_rate`
* `current_rate`
* `profit_amount`
* `profit_ratio`
* `stake_currency`
* `base_currency`
* `quote_currency`
* `fiat_currency`
* `enter_tag`
* `exit_reason`
* `order_type`
* `open_date`
* `close_date`
* `sub_trade`
* `is_final_exit`


### Exit cancel

`webhook.exit_cancel` 在取消出场单时填充。参数：

* `trade_id`
* `exchange`
* `pair`
* `direction`
* `leverage`
* `gain`
* `order_rate`
* `amount`
* `open_rate`
* `current_rate`
* `profit_amount`
* `profit_ratio`
* `stake_currency`
* `base_currency`
* `quote_currency`
* `fiat_currency`
* `exit_reason`
* `order_type`
* `open_date`
* `close_date`

### Status

`webhook.status` 用于常规状态消息（已启动/已停止等），使用 string.format。

仅此可用值：`{status}`。

## Discord

Discord 可使用专用 Webhook 配置：

```json
"discord": {
    "enabled": true,
    "webhook_url": "https://discord.com/api/webhooks/<Your webhook URL ...>",
    "exit_fill": [
        {"Trade ID": "{trade_id}"},
        {"Exchange": "{exchange}"},
        {"Pair": "{pair}"},
        {"Direction": "{direction}"},
        {"Open rate": "{open_rate}"},
        {"Close rate": "{close_rate}"},
        {"Amount": "{amount}"},
        {"Open date": "{open_date:%Y-%m-%d %H:%M:%S}"},
        {"Close date": "{close_date:%Y-%m-%d %H:%M:%S}"},
        {"Profit": "{profit_amount} {stake_currency}"},
        {"Profitability": "{profit_ratio:.2%}"},
        {"Enter tag": "{enter_tag}"},
        {"Exit Reason": "{exit_reason}"},
        {"Strategy": "{strategy}"},
        {"Timeframe": "{timeframe}"},
    ],
    "entry_fill": [
        {"Trade ID": "{trade_id}"},
        {"Exchange": "{exchange}"},
        {"Pair": "{pair}"},
        {"Direction": "{direction}"},
        {"Open rate": "{open_rate}"},
        {"Amount": "{amount}"},
        {"Open date": "{open_date:%Y-%m-%d %H:%M:%S}"},
        {"Enter tag": "{enter_tag}"},
        {"Strategy": "{strategy} {timeframe}"},
    ]
}
```

上为默认（`exit_fill`、`entry_fill` 可选，默认即如此），可按需修改。  
禁用默认项可设为空数组（`exit_fill: []`）。

字段与 Webhook 对应，见上文各节。

默认通知外观：

![discord-notification](assets/discord_notification.png)

策略可通过 dataprovider.send_msg() 发 Discord 自定义消息，设 `allow_custom_messages: true`：

```json
  "discord": {
        "enabled": true,
        "webhook_url": "https://discord.com/api/webhooks/<Your webhook URL ...>",
        "allow_custom_messages": true,
    },
```

# Telegram 使用

## 设置 Telegram 机器人

下文说明如何创建 Telegram Bot 并获取 Telegram 用户 id。

### 1. 创建 Telegram 机器人

与 [Telegram BotFather](https://telegram.me/BotFather) 开始对话。

发送 `/newbot`。

*BotFather 回复：*

> Alright, a new bot. How are we going to call it? Please choose a name for your bot.

选择机器人的公开名称（如 `Freqtrade bot`）

*BotFather 回复：*

> Good. Now let's choose a username for your bot. It must end in `bot`. Like this, for example: TetrisBot or tetris_bot.

选择机器人用户名并发送给 BotFather（如 "`My_own_freqtrade_bot`"）

*BotFather 回复：*

> Done! Congratulations on your new bot. You will find it at `t.me/yourbots_name_bot`. You can now add a description, about section and profile picture for your bot, see /help for a list of commands. By the way, when you've finished creating your cool bot, ping our Bot Support if you want a better username for it. Just make sure the bot is fully operational before you do this.

> Use this token to access the HTTP API: `22222222:APITOKEN`

> For a description of the Bot API, see this page: https://core.telegram.org/bots/api Father bot will return you the token (API key)

复制 API Token（上例 `22222222:APITOKEN`），用于配置项 `token`。

别忘了点击 `/START` 与机器人开始对话。

### 2. Telegram user_id

#### 获取用户 id

与 [userinfobot](https://telegram.me/userinfobot) 对话，获取 "Id"，用于配置项 `chat_id`。

#### 使用群组 id

将机器人加入群组、启动 freqtrade 并发送 `/tg_info` 可获取群组 id，无需借助其他机器人。  
虽仍需要 `chat_id`，但执行该命令时不必事先设为该群组 id。

回复中会包含 `topic_id`（如需要），格式可直接复制到配置：

``` json
 {
    "enabled": true,
    "token": "********",
    "chat_id": "-1001332619709",
    "topic_id": "122"
}
```

Freqtrade 配置中使用完整字符串（含 `-`）：

```json
   "chat_id": "-1001332619709"
```

!!! Warning "Using telegram groups"
    在 Telegram 群组中使用时，群成员均可访问机器人及全部 Telegram 命令。请确保信任所有成员，以免意外操作。

##### 群组话题 Topic ID

在群组特定话题中使用机器人可配置 `topic_id`；未配置且群组启用话题时，机器人默认回复通用频道。

```json
   "chat_id": "-1001332619709",
   "topic_id": "3"
```

与群组 id 类似，在话题/线程中发送 `/tg_info` 可获取正确的 topic-id。

#### 授权用户

群组中可限制谁可发送控制命令。

若存在且为空数组 `"authorized_users": []`，则无人可控制机器人。  
下例仅 id 为 "1234567" 的用户可控制，其他人只能收消息：

```json
   "chat_id": "-1001332619709",
   "topic_id": "3",
   "authorized_users": ["1234567"]
```

## 控制 Telegram 通知

可控制 Telegram 机器人通知详细程度。每项可选：

* `on` — 发送消息并通知用户
* `silent` — 发送消息，无声音/振动
* `off` — 不发送该类型消息

示例配置：

``` json
"telegram": {
    "enabled": true,
    "token": "your_telegram_token",
    "chat_id": "your_telegram_chat_id",
    "allow_custom_messages": true,
    "notification_settings": {
        "status": "silent",
        "warning": "on",
        "startup": "off",
        "entry": "silent",
        "entry_fill": "on",
        "entry_cancel": "silent",
        "exit": {
            "roi": "silent",
            "emergency_exit": "on",
            "force_exit": "on",
            "exit_signal": "silent",
            "trailing_stop_loss": "on",
            "stop_loss": "on",
            "stoploss_on_exchange": "on",
            "custom_exit": "silent",  // custom_exit without specifying an exit reason
            "partial_exit": "on",
            // "custom_exit_message": "silent",  // Disable individual custom exit reasons
            "*": "off"  // Disable all other exit reasons
        },
        // "exit": "off",  // Simplistic configuration to disable all exit messages
        "exit_cancel": "on",
        "exit_fill": "off",
        "protection_trigger": "off",
        "protection_trigger_global": "on",
        "liquidation_warning": "on",
        "strategy_msg": "off",
        "show_candle": "off"
    },
    "reload": true,
    "balance_dust_level": 0.01
},
```

* `entry` 在下单时发送，`entry_fill` 在交易所成交时发送。  
* `exit` 在下单时发送，`exit_fill` 在成交时发送。  
    可按出场原因分别设置 `exit` / `exit_fill`，键为具体 `exit_reason`；默认均为 `on`，可用 `*` 作为未显式定义原因的通配。  
* `*_fill` 默认关闭，须显式启用。  
* `protection_trigger` / `protection_trigger_global` 为保护触发时通知。  
* `liquidation_warning` 为持仓接近强平价时通知，见[强平警告](leverage.md#liquidation-warnings)。  
* `strategy_msg` 为策略通过 `self.dp.send_msg()` 发送的消息，[详见](strategy-customization.md#send-notification)。  
* `show_candle` 在入场/出场消息中显示 K 线，仅 `"ohlc"` 或 `"off"`。  
* `balance_dust_level` 定义 `/balance` 认为的「粉尘」阈值。  
* `allow_custom_messages` 为 false 时禁用策略消息。  
* `reload` 可关闭部分消息上的重载按钮。  

## 自定义键盘（命令快捷按钮）

Telegram 支持自定义命令按钮键盘，默认如下：

```python
[
    ["/daily", "/profit", "/balance"], # row 1, 3 commands
    ["/status", "/status table", "/performance"], # row 2, 3 commands
    ["/count", "/start", "/stop", "/help"] # row 3, 4 commands
]
```

### 用法

在 `config.json` 中自定义：

``` json
"telegram": {
      "enabled": true,
      "token": "your_telegram_token",
      "chat_id": "your_telegram_chat_id",
      "keyboard": [
          ["/daily", "/stats", "/balance", "/profit"],
          ["/status table", "/performance"],
          ["/reload_config", "/count", "/logs"]
      ]
   },
```

!!! Note "Supported Commands"
    仅允许下列命令，不支持带参数！

    `/start`, `/pause`, `/stop`, `/status`, `/status table`, `/trades`, `/profit`, `/performance`, `/daily`, `/stats`, `/count`, `/locks`, `/balance`, `/stopentry`, `/reload_config`, `/show_config`, `/logs`, `/whitelist`, `/blacklist`, `/help`, `/version`, `/marketdir`

## Telegram 命令

默认显示预定义命令；部分命令须直接发送给机器人。下表为官方命令，随时可用 `/help`。

|  Command | Description |
|----------|-------------|
| **系统命令**
| `/start` | 启动交易
| `/pause | /stopentry | /stopbuy` | 暂停交易；按规则处理持仓，不开新仓
| `/stop` | 停止交易
| `/reload_config` | 重载配置文件
| `/show_config` | 显示与运行相关的部分当前配置
| `/logs [limit]` | 显示最近日志
| `/help` | 帮助
| `/version` | 版本
| `/health` | 最近进程时间戳
| **状态** |
| `/status` | 列出所有未平仓交易
| `/status <trade_id>` | 列出指定交易，多个 id 空格分隔
| `/status table` | 表格列出持仓；待买单 `*`，待卖单 `**`
| `/order <trade_id>` | 列出指定交易的订单，多个 id 空格分隔
| `/trades [limit]` | 表格列出最近已平仓交易
| `/count` | 已用/可用交易槽数量
| `/locks` | 当前锁定交易对
| `/unlock <pair or lock_id>` | 解除该交易对或 lock id 的锁
| `/marketdir [long | short | even | none]` | 更新用户维护的市场方向变量；无参数时显示当前值
| `/list_custom_data <trade_id> [key]` | 列出交易的 custom_data；无 key 则列出该交易全部键值
| **修改交易状态** |
| `/forceexit <trade_id> | /fx <tradeid>` | 立即平仓（忽略 `minimum_roi`）
| `/forceexit all | /fx all` | 立即平掉所有持仓
| `/fx` | `/forceexit` 别名
| `/forcelong <pair> [rate]` | 立即做多；`rate` 可选，仅限价单（须 `force_entry_enable: True`）
| `/forceshort <pair> [rate]` | 立即做空；仅非现货且策略可空头（`can_short = True`）（须 `force_entry_enable: True`）
| `/delete <trade_id>` | 从数据库删除交易；尝试取消挂单；交易所需手动处理
| `/reload_trade <trade_id>` | 从交易所重载交易；仅实盘，可恢复被手动卖出的交易
| `/cancel_open_order <trade_id> | /coo <trade_id>` | 取消交易的未成交单
| **指标** |
| `/profit [<n>]` | 已平仓盈亏摘要与绩效，最近 n 天（默认全部）
| `/profit_[long|short] [<n>]` | 仅多头或空头的已平仓盈亏摘要
| `/performance` | 按交易对分组的已结束交易表现
| `/balance` | 机器人管理的各币种余额
| `/balance full` | 交易所账户各币种余额
| `/daily <n>` | 最近 n 天每日盈亏（默认 7）
| `/weekly <n>` | 最近 n 周每周盈亏（默认 8）
| `/monthly <n>` | 最近 n 月每月盈亏（默认 6）
| `/stats` | 按出场原因的胜负及平均持仓时长
| `/entries [pair]` | enter_tag 表现，可选单一交易对
| `/exits [pair]` | 出场原因表现，可选单一交易对
| `/mix_tags [pair]` | 入场标签 + 出场原因组合表现
| `/whitelist [sorted] [baseonly]` | 当前白名单；可选字母序或仅 base 货币
| `/blacklist [pair]` | 显示黑名单，或添加交易对
| `/blacklist_delete [pairs] | /bl_delete [pairs]` | 从黑名单删除；`reload_conf` 会重置

### 命令菜单

启动时 freqtrade 向 Telegram 注册命令，出现在菜单与输入 `/` 时的建议中。  
仅列主命令名，别名（如 `/fx`）仍可用但不显示。  
`/forcelong` 仅在 `force_entry_enable` 时列出；`/forceshort` 还需非现货且 `can_short = True`。

!!! Note
    每次启动会覆盖 BotFather 手动配置的命令（`/setcommands`）。

## 命令效果示例

以下为各命令可能收到的 Telegram 消息示例。

### /start

> **Status:** `running`

### /pause | /stopentry | /stopbuy

> **Status:** `paused, no more entries will occur from now. Run /start to enable entries.`

将状态设为 `paused` 禁止开新仓；已有持仓仍按 ROI/出场信号、止损等规则管理。  
仓位调整仍可用，但在 `paused` 时仅能在出场方向减仓。

之后等待平仓（可用 `/status table` 查看），全部平完后 `/stop` 完全停止。  
`/start` 恢复 `running` 并可开新仓。

!!! Warning
    pause/stopentry 仅在机器人运行期间有效且不持久化，重启会重置。

### /stop

> `Stopping trader ...`
> **Status:** `stopped`

### /status

每个未平仓交易会收到类似消息。Enter Tag 可在策略中配置。

> **Trade ID:** `123` `(since 1 days ago)`  
> **Current Pair:** CVC/BTC  
> **Direction:** Long  
> **Leverage:** 1.0  
> **Amount:** `26.64180098`  
> **Enter Tag:** Awesome Long Signal  
> **Open Rate:** `0.00007489`  
> **Current Rate:** `0.00007489`  
> **Unrealized Profit:** `12.95%`  
> **Stoploss:** `0.00007389 (-0.02%)`  

### /status table

以表格返回全部未平仓交易：

```
ID L/S    Pair     Since   Profit
----    --------  -------  --------
  67 L   SC/BTC    1 d      13.33%
 123 S   CVC/BTC   1 h      12.95%
```

### /count

```
current    max
---------  -----
     2     10
```

### /profit

也可用 `/profit_long`、`/profit_short` 仅看多头或空头。

> **ROI:** Close trades  
>   ∙ `0.00485701 BTC (2.2%) (15.2 Σ%)`  
>   ∙ `62.968 USD`  
> **ROI:** All trades  
>   ∙ `0.00255280 BTC (1.5%) (6.43 Σ%)`  
>   ∙ `33.095 EUR`  
>  
> **Total Trade Count:** `138`  
> **Bot started:** `2022-07-11 18:40:44`  
> **First Trade opened:** `3 days ago`  
> **Latest Trade opened:** `2 minutes ago`  
> **Avg. Duration:** `2:33:45`  
> **Best Performing:** `PAY/BTC: 50.23%`  
> **Trading volume:** `0.5 BTC`  
> **Profit factor:** `1.04`  
> **Win / Loss:** `102 / 36`  
> **Winrate:** `73.91%`  
> **Expectancy (Ratio):** `4.87 (1.66)`  
> **Max Drawdown:** `9.23% (0.01255 BTC)`  

`1.2%` 等为每笔平均相对盈亏；`15.2 Σ%` 相对起始资金（例：起始资金 `0.00485701 * 1.152 = 0.00738 BTC`）。  
**起始资金**来自 `available_capital` 或当前钱包减利润。  
**Profit Factor** = 总盈利 / 总亏损。  
**Expectancy** 为每单位风险资金的平均回报（胜率与盈亏比）。  
**Expectancy Ratio** 基于历史表现的下一笔期望盈亏。  
**Max drawdown** 对应回测 `Absolute Drawdown (Account)`：`(Absolute Drawdown) / (DrawdownHigh + startingBalance)`。  
**Bot started date** 为首次启动时间；旧机器人可能默认为首笔开仓日。

### /forceexit <trade_id>

> **BINANCE:** Exiting BTC/LTC with limit `0.01650000 (profit: ~-4.07%, -0.00008168)`

!!! Tip
    无参数调用 `/forceexit` 会列出按钮快速平仓。  
    别名 `/fx` 功能相同，紧急时输入更快。

### /forcelong <pair> [rate] | /forceshort <pair> [rate]

多头仍支持 `/forcebuy <pair> [rate]`，但视为已弃用。

> **BINANCE:** Long ETH/BTC with limit `0.03400000` (`1.000000 ETH`, `225.290 USD`)

省略交易对会提示从白名单选择。  
`/forcelong` 创建的交易 enter_tag 为 `force_entry`。

![Telegram force-buy screenshot](assets/telegram_forcebuy.png)

须 `force_entry_enable: true`。  
`/forceshort` 仅非现货且 `can_short = True`，否则不在 `/help` 与命令菜单中显示。

[更多说明](configuration.md#understand-force_entry_enable)

### /performance

> Performance:  
> 1. `RCN/BTC 0.003 BTC (57.77%) (1)`  
> 2. `PAY/BTC 0.0012 BTC (56.91%) (1)`  
> ...  

相对表现相对该币种总投入（汇总全部成交入场）计算。

### /balance

> **Currency:** BTC  
> **Available:** 3.05890234  
> **Balance:** 3.05890234  
> **Pending:** 0.0  
> ...

### /daily <n>

默认最近 7 天；下例 `/daily 3`：

> **Daily Profit over the last 3 days:**

```
Day (count)     USDT          USD         Profit %
--------------  ------------  ----------  ----------
2022-06-11 (1)  -0.746 USDT   -0.75 USD   -0.08%
2022-06-10 (0)  0 USDT        0.00 USD    0.00%
2022-06-09 (5)  20 USDT       20.10 USD   5.00%
```

### /weekly <n>

默认最近 8 周（含本周），周一为周起点；下例 `/weekly 3`：

> **Weekly Profit over the last 3 weeks (starting from Monday):**

```
Monday (count)  Profit BTC      Profit USD   Profit %
-------------  --------------  ------------    ----------
2018-01-03 (5)  0.00224175 BTC  29,142 USD   4.98%
...
```

### /monthly <n>

默认最近 6 月（含当月）；下例 `/monthly 3`：

> **Monthly Profit over the last 3 months:**
```
Month (count)  Profit BTC      Profit USD    Profit %
-------------  --------------  ------------    ----------
2018-01 (20)    0.00224175 BTC  29,142 USD  4.98%
...
```

### /whitelist

> Using whitelist `StaticPairList` with 22 pairs  
> `IOTA/BTC, NEO/BTC, ...`

### /blacklist [pair]

显示黑名单；带交易对则添加，多个用空格分隔。  
`/reload_config` 可重置黑名单。

> Using blacklist `StaticPairList` with 2 pairs  
>`DODGE/BTC`, `HOT/BTC`.  

### /version

> **Version:** `0.14.3`

### /marketdir

提供方向则更新用户维护的 `market_direction`；启动时未设有效值，须用户设置。下例 `/marketdir long`：

```
Successfully updated marketdirection from none to long.
```

无参数时显示当前值：

```
Currently set marketdirection: even
```

策略中通过 `self.market_direction` 使用。

!!! Warning "Bot restarts"
    市场方向不持久化，重启/重载后会重置。

!!! Danger "Backtesting"
    该变量意在 dry/live 中手动调整；回测不会反映变更，策略结果可能不可复现，风险自负。

# 模拟盘自动买卖 + 飞书通知（家用电脑复现指南）

本文说明如何在本机用 Freqtrade **Dry-Run（模拟盘）** 按策略自动开平仓，并通过 **飞书自定义机器人 Webhook** 收到买卖提示。步骤按「从零到能跑」编写，在家里另一台电脑上可照做。

相关文档：[启动机器人](bot-usage.md)、[配置](configuration.md)、[Webhook 通用说明](webhook-config.md)、[FreqUI](freq-ui.md)。

---

## 0. 你将得到什么

| 能力 | 说明 |
|:---|:---|
| 模拟盘自动买卖 | `dry_run: true`，用虚拟资金按策略信号下单，**不花真实资金** |
| 飞书买卖提示 | 开仓下单/成交、平仓下单/成交、撤单、机器人状态变更会推到飞书群 |
| 可选 FreqUI | 浏览器看持仓与图表（可不盯着 UI，靠飞书即可） |

**不会发生的事：** 模拟盘不会把真实订单发到交易所；即使配置了交易所 API Key，Dry-Run 也不会实盘成交（仍建议模拟阶段 key/secret 留空）。

---

## 1. 环境准备（每台电脑都要做）

### 1.1 系统与网络

1. 安装 **Python 3.11+**（推荐 3.12）、Git。
2. 若访问 Binance 需要代理：本机先启动代理软件，记下本地 HTTP 端口（常见 `7890` / `10809`）。
3. 飞书消息走 `open.feishu.cn`，一般**不需要**代理；交易所行情需要代理时，只在 `exchange.ccxt_config` 里配代理即可。

### 1.2 获取代码并创建虚拟环境

在终端进入你准备放项目的目录，执行：

```bash
git clone <你的仓库地址> freqtrade
cd freqtrade
python3 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -e .
```

若仓库已带 `setup.sh`，也可按官方安装文档使用交互安装。详见 [安装](installation.md)。

### 1.3 创建用户数据目录

```bash
freqtrade create-userdir --userdir user_data
```

策略文件放在 `user_data/strategies/`（可含子目录）。本仓库若已有策略与配置，可直接复用。

### 1.4（可选）安装 FreqUI

```bash
freqtrade install-ui
```

之后可用浏览器打开 `http://127.0.0.1:8080`（用户名密码见配置里的 `api_server`）。

---

## 2. 模拟盘如何实现「自动买入 / 卖出」

核心就三件事：**配置开启 Dry-Run → 指定策略 → 进程保持运行**。策略在每个 K 线周期算出 `enter_long` / `exit_long`（或空头对应列）后，机器人会自动模拟下单与成交。

### 2.1 配置文件关键项（`user_data/config.json`）

至少保证下面几项（可按需改交易对、金额）：

```json
{
    "dry_run": true,
    "dry_run_wallet": 1000,
    "max_open_trades": 3,
    "stake_currency": "USDT",
    "stake_amount": 100,
    "tradable_balance_ratio": 0.99,
    "fiat_display_currency": "",
    "trading_mode": "futures",
    "margin_mode": "isolated",
    "initial_state": "running",
    "exchange": {
        "name": "binance",
        "key": "",
        "secret": "",
        "ccxt_config": {
            "httpsProxy": "http://127.0.0.1:7890",
            "wsProxy": "http://127.0.0.1:7890"
        },
        "ccxt_async_config": {
            "httpsProxy": "http://127.0.0.1:7890",
            "wsProxy": "http://127.0.0.1:7890"
        },
        "pair_whitelist": [
            "BTC/USDT:USDT",
            "ETH/USDT:USDT"
        ],
        "pair_blacklist": []
    },
    "pairlists": [
        { "method": "StaticPairList" }
    ]
}
```

说明：

| 项 | 作用 |
|:---|:---|
| `dry_run: true` | 模拟盘；订单只记在本地 DB，不发实盘 |
| `dry_run_wallet` | 虚拟钱包初始余额（如 1000 USDT） |
| `stake_amount` | 每笔投入的名义本金 |
| `initial_state: "running"` | 启动后直接进入运行态（会自动找买卖信号） |
| `key` / `secret` | 模拟盘可留空；行情仍走交易所公开接口 |
| `httpsProxy` / `wsProxy` | **按你家电脑代理端口改**；不用代理就删掉这两段 |
| `trading_mode` / `margin_mode` | 上例为币安 U 本位合约逐仓；现货可改为 `"spot"` 并去掉 `margin_mode`，交易对写成 `BTC/USDT` |

### 2.2 策略要求

策略需实现进场/出场逻辑（`populate_entry_trend` / `populate_exit_trend` 等）。机器人循环会：

1. 拉最新 K 线与行情；
2. 调用策略计算信号；
3. 有进场信号且未超 `max_open_trades` → **自动模拟开仓**；
4. 有出场信号 / 止损 / ROI 等 → **自动模拟平仓**。

把策略 `.py` 放到 `user_data/strategies/`（或子目录），记下类名，例如 `ReinforcedAverageStrategy`。

### 2.3 启动模拟盘（自动买卖）

在项目根目录、已激活 `.venv` 后：

```bash
freqtrade trade \
  -c user_data/config.json \
  --strategy ReinforcedAverageStrategy \
  --db-url sqlite:///user_data/tradesv3.dryrun.sqlite
```

参数说明：

- `-c`：配置文件路径  
- `--strategy`：换成你家要用的策略类名  
- `--db-url`：模拟成交记录数据库；换电脑可复制该 sqlite 文件延续持仓记录，也可换新文件重新开始  

后台长期跑（Linux / macOS / WSL）：

```bash
nohup freqtrade trade \
  -c user_data/config.json \
  --strategy ReinforcedAverageStrategy \
  --db-url sqlite:///user_data/tradesv3.dryrun.sqlite \
  >> /tmp/freqtrade-trade.log 2>&1 &
```

Windows PowerShell 可开一个常驻窗口前台跑，或用「任务计划程序」开机启动同一命令。

### 2.4 确认已在自动交易

日志中出现类似内容即表示模拟盘已跑起来：

- `Dry run is enabled`
- `Changing state to: RUNNING`
- `Enabling rpc.webhook ...`（若已配飞书）

FreqUI：浏览器打开 `http://127.0.0.1:8080`，登录后应能看到交易对与（有仓时）持仓。

停止：在跑进程的终端按 `Ctrl+C`，或结束对应 `freqtrade trade` 进程。

### 2.5 换电脑时要注意

1. 拷贝或重新 `git clone` 同一套代码与 `user_data/strategies`。  
2. **不要**把含真实 API Key、飞书 Webhook 的配置提交到公开仓库；Webhook URL 等同密钥。  
3. 改代理端口、改策略名、改交易对后，**必须重启** `freqtrade trade` 才会生效。  
4. 策略 `timeframe` 若为 `4h`，信号不会每分钟都有；没有信号时飞书不会刷买卖消息，属正常。

---

## 3. 飞书买卖提示：从建机器人到收到消息

### 3.1 在飞书创建自定义机器人

1. 打开（或新建）一个飞书群。  
2. 群设置 → **群机器人** → **添加机器人** → **自定义机器人**。  
3. 起名（如 `Freqtrade`），完成创建。  
4. **安全设置**建议选「自定义关键词」，填入至少若干词（可随时在机器人设置里增删改），例如：

   ```text
   Freqtrade
   交易
   买
   卖
   下单
   成交
   撤单
   ```

5. 复制 Webhook 地址，形如：

   ```text
   https://open.feishu.cn/open-apis/bot/v2/hook/xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
   ```

   **不要把完整 URL 发到公开聊天或提交进 Git。**

### 3.2 用 curl 先测通（强烈建议）

把下面 URL 换成你的，在终端执行：

```bash
curl -sS -X POST 'https://open.feishu.cn/open-apis/bot/v2/hook/你的ID' \
  -H 'Content-Type: application/json' \
  -d '{"msg_type":"text","content":{"text":"【Freqtrade】Webhook 测试成功\n模拟盘买卖通知已接通"}}'
```

成功时返回大致为：

```json
{"code":0,"msg":"success", ...}
```

群里应立刻出现测试消息。若失败：

| 现象 | 处理 |
|:---|:---|
| `params error, msg_type need` | 必须用飞书格式：`msg_type` + `content.text`，不能发空 body |
| `key words not found` / 关键词相关错误 | 正文里至少包含你设置的**某一个**关键词 |
| 超时 / 连不上 | 检查本机网络；飞书一般无需代理 |

### 3.3 写入 Freqtrade 配置（飞书专用 JSON）

飞书要求嵌套 JSON，因此必须：

- `"format": "json"`
- 每条消息形如：`{"msg_type":"text","content":{"text":"..."}}`

在 `user_data/config.json` 中加入（或合并）以下段落，**把 `url` 换成你的 Webhook**：

```json
"webhook": {
    "enabled": true,
    "url": "https://open.feishu.cn/open-apis/bot/v2/hook/你的ID",
    "format": "json",
    "retries": 2,
    "retry_delay": 0.5,
    "timeout": 10,
    "entry": {
        "msg_type": "text",
        "content": {
            "text": "【模拟·下单】{pair} {direction}\n限价 {open_rate}\n数量 {amount}\n投入 {stake_amount} {stake_currency}\n策略标签 {enter_tag}"
        }
    },
    "entry_fill": {
        "msg_type": "text",
        "content": {
            "text": "【模拟·开仓成交】{pair} {direction}\n成交价 {open_rate}\n数量 {amount}\n投入 {stake_amount} {stake_currency}"
        }
    },
    "entry_cancel": {
        "msg_type": "text",
        "content": {
            "text": "【模拟·开仓撤单】{pair} {direction}\n限价 {limit}"
        }
    },
    "exit": {
        "msg_type": "text",
        "content": {
            "text": "【模拟·平仓下单】{pair} {direction}\n开仓 {open_rate} → 平仓价 {close_rate}\n盈亏 {profit_amount} {stake_currency} ({profit_ratio:.2%})\n原因 {exit_reason}"
        }
    },
    "exit_fill": {
        "msg_type": "text",
        "content": {
            "text": "【模拟·平仓成交】{pair} {direction}\n开仓 {open_rate} → 成交 {close_rate}\n盈亏 {profit_amount} {stake_currency} ({profit_ratio:.2%})\n原因 {exit_reason}"
        }
    },
    "exit_cancel": {
        "msg_type": "text",
        "content": {
            "text": "【模拟·平仓撤单】{pair} {direction}"
        }
    },
    "status": {
        "msg_type": "text",
        "content": {
            "text": "【Freqtrade 状态】{status}"
        }
    }
}
```

### 3.4 各事件对应什么飞书提示

| 配置键 | 何时推送 | 文案里已含的关键词示例 |
|:---|:---|:---|
| `entry` | 策略触发，模拟**开仓下单** | `下单` |
| `entry_fill` | 开仓**成交** | `成交` |
| `entry_cancel` | 开仓单被**撤单** | `撤单` |
| `exit` | **平仓下单** | `下单` |
| `exit_fill` | 平仓**成交**（真正的「卖出」结果） | `成交` |
| `exit_cancel` | 平仓单撤单 | `撤单` |
| `status` | 状态变化（如启动为 `running`） | `Freqtrade` |

占位符（如 `{pair}`、`{profit_ratio:.2%}`）由 Freqtrade 在发送前填充，完整列表见 [Webhook 使用](webhook-config.md)。

若你改了自定义关键词：要么改关键词列表，要么改 `text` 文案，保证**正文始终命中至少一个关键词**。

### 3.5 重启机器人使 Webhook 生效

改完 `config.json` 后必须重启 `freqtrade trade`。启动日志应出现：

```text
Enabling rpc.webhook ...
Changing state to: RUNNING
```

启动时通常会推一条状态类消息（`【Freqtrade 状态】running`）。之后有真实模拟开平仓才会推买卖文案。

---

## 4. 推荐最小检查清单（换电脑当天）

按顺序打勾：

1. [ ] Python + venv + `pip install -e .` 完成  
2. [ ] 代理能访问 Binance（或删掉代理配置且网络直连可用）  
3. [ ] `user_data/config.json` 中 `dry_run: true`，策略与交易对正确  
4. [ ] 飞书机器人 Webhook 已创建，curl 测试成功  
5. [ ] `webhook.enabled: true`，`format: "json"`，`url` 正确，文案含关键词  
6. [ ] `freqtrade trade ...` 日志出现 `RUNNING` 与 `Enabling rpc.webhook`  
7. [ ]（可选）FreqUI `http://127.0.0.1:8080` 能打开  

---

## 5. 常见问题

**Q: 一直没有买卖飞书消息？**  
A: 先看是否收到过「状态」消息。若状态有、买卖没有，多半是策略当前没有信号（例如 4h 周期要等新 K 线）。可在 FreqUI 看是否有持仓/挂单；日志里是否有 entry/exit。

**Q: 飞书报关键词错误？**  
A: 在机器人设置里增加关键词，或把文案改成包含已有关键词（如统一加前缀 `【Freqtrade】`）。

**Q: 启动很慢或卡在 Coingecko？**  
A: 将 `"fiat_display_currency": ""`，避免拉法币汇率；不影响模拟买卖与飞书。

**Q: 想改成实盘？**  
A: 另备一套配置：填真实 API Key、设 `dry_run: false`，并充分理解风险。**不要**在未验证策略前直接实盘。详见 [配置](configuration.md)。

**Q: Webhook 会不会泄露？**  
A: 知道 URL 的人就能往你群里发消息。只放本机 `user_data/config.json`，加入 `.gitignore`，换电脑用 U 盘/私密通道拷贝，不要贴到公开 Issue/聊天。

---

## 6. 一页命令速查

```bash
# 激活环境
cd /path/to/freqtrade
source .venv/bin/activate

# 测飞书
curl -sS -X POST 'https://open.feishu.cn/open-apis/bot/v2/hook/你的ID' \
  -H 'Content-Type: application/json' \
  -d '{"msg_type":"text","content":{"text":"【Freqtrade】测试"}}'

# 启动模拟盘（自动买卖 + 飞书）
freqtrade trade \
  -c user_data/config.json \
  --strategy ReinforcedAverageStrategy \
  --db-url sqlite:///user_data/tradesv3.dryrun.sqlite
```

把策略名、配置路径、Webhook URL、代理端口换成你家里电脑上的实际值即可完整复现。

# 美股 / 长桥相关开源项目（补充说明）

!!! info "本文档性质"
    本文为中文文档补充说明，**不是** Freqtrade 官方英文文档的对译。  
    Freqtrade 本身只面向**加密货币交易所**；这里整理的是「美股券商（尤其是长桥）」方向的开源替代与周边项目，便于选型，**不构成投资建议**。

## Freqtrade 能做什么、不能做什么

| 需求 | Freqtrade |
|------|-----------|
| 币安等加密货币交易所，按策略自动买卖 | **支持**（官方重点场景之一） |
| 长桥（Longbridge）等美股/港股券商 | **不支持** |
| Interactive Brokers 等传统证券经纪商 | **不支持**（代码中亦明确排除） |

Freqtrade 通过 [CCXT](https://github.com/ccxt/ccxt) 对接加密货币交易所。官方重点支持的交易所包括 Binance、OKX、Bybit、Gate、Kraken 等（完整列表见 [交易所说明](exchanges.md) 与 `freqtrade list-exchanges`）。

长桥提供的是股票 / ETF / 期权等 OpenAPI，与 Freqtrade 的交易通道不是一类产品。要用长桥做自动化，需要换用下文中的项目，或直接使用 [Longbridge OpenAPI / SDK](https://open.longbridge.com/)。

### 币安实盘（数字货币自动买卖）

Freqtrade **支持**币安现货与合约实盘：配置 API Key、先 `dry_run: true` 模拟，确认后再关闭模拟进入实盘。机器人会按策略信号自动下单。务必注意地区访问限制、API 权限与资金风险；详见 [交易所说明 · Binance](exchanges.md)。

---

## 明确接入长桥（Longbridge OpenAPI）的开源项目

下列项目文档或代码中声明了长桥对接能力。多数为个人或小团队维护，成熟度通常不及 Freqtrade 之于加密货币，使用前请自行审代码、先模拟盘。

| 项目 | 特点 | 更适合 |
|------|------|--------|
| [TraderAlice/OpenAlice](https://github.com/TraderAlice/OpenAlice) | 较大型 AI 交易工作台；Broker Pack 含 Longbridge、Alpaca、IBKR、CCXT；默认需人工确认下单（AGPL-3.0） | 要产品化界面、多券商统一账户 |
| [maxrisk/quantitative_trading](https://github.com/maxrisk/quantitative_trading) | 长桥 API + 技术指标策略；可回测；`paper` / `live`；美股与港股 | 「策略 → 自动下单」的轻量 CLI |
| [majiajue/longbridge](https://github.com/majiajue/longbridge) | 长桥本地量化控制台；AI 选股 / 盯盘 / 自动下单 | AI + 全流程自动化实验 |
| [stock-picker-lab/Investment-Research-Claw](https://github.com/stock-picker-lab/Investment-Research-Claw) | 港美股交易引擎 + 定时任务；默认模拟盘 | 扫描与无人值守交易实验 |
| [JetSquirrel/longbridge-fs](https://github.com/JetSquirrel/longbridge-fs) | 用读写文件驱动长桥行情 / 下单 / 风控 | 「文件即接口」编排或接 AI Agent |
| [bowencool/trading-scripts](https://github.com/bowencool/trading-scripts) | 读分析报告后经长桥下单；可全自动或人工确认 | 信号与执行分离 |
| [QuantStrategyLab/LongBridgePlatform](https://github.com/QuantStrategyLab/LongBridgePlatform) | 策略档案 → 长桥执行层 | 研究与执行分层架构 |

### 官方接口（非完整交易机器人）

- [Longbridge Developers / OpenAPI](https://open.longbridge.com/)：行情、交易、账户等 HTTP/SDK  
- [Longbridge MCP](https://open.longbridge.com/docs/mcp/trading)：可接到 Cursor 等客户端；通常带人工确认，不是传统策略引擎  

---

## 美股主流开源路径（通常不接长桥）

若目标是「美股自动买卖」而不绑定长桥，生态更成熟的常见选择是：

| 方向 | 说明 |
|------|------|
| **Alpaca** | 大量开源策略与机器人首选；官方 Paper Trading，接入相对简单 |
| **Interactive Brokers（IBKR）** | 能力强、品种全；常用 `ib_insync` 等，接入与运维更重 |
| **OpenAlice** | 可同时接 Alpaca / IBKR / 长桥，适合想统一多通道的场景 |

通用量化框架（如 Backtrader、Zipline、vn.py 等）多为回测或其它券商通道，**普遍不原生支持长桥**。

---

## 同时支持长桥（或美股券商）+ 数字货币的项目

Freqtrade **做不到**「一个机器人里既跑长桥美股又跑币安」。若需要同一套系统覆盖两类资产，可关注：

| 项目 | 长桥 / 证券 | 数字货币 | 备注 |
|------|-------------|----------|------|
| [OpenAlice](https://github.com/TraderAlice/OpenAlice) | Longbridge Pack（港美股等） | CCXT Pack（Binance / OKX / Bybit 等） | 同一工作区多账户（UTA）；默认人工确认下单；交易层偏 beta |
| [HKUDS/Vibe-Trading](https://github.com/HKUDS/Vibe-Trading) | 含 Longbridge 等连接器 | Binance、OKX 等 | 文档称 Longbridge 目前偏只读/纸面；实盘标为实验性 |
| [dsh-trading](https://github.com/zhu1090093659/dsh-trading) | 港股侧含长桥；美股侧多走 Alpaca/IBKR | Binance / OKX / Bybit / CCXT | 偏 AI 投研终端；默认 dry-run，实盘需显式开启 |

**更常见的组合（无长桥、但美股+加密货币）：**

- [uncle-carl](https://github.com/nicolasbiondic/uncle-carl)：Alpaca + Binance Futures  
- [mytbot](https://github.com/emfasys-labs/mytbot)：Alpaca / IBKR + Binance / Bybit / Kraken 等  

选型时请核对：长桥是否真能**实盘下单**（有的仓库仅行情或仅模拟）、加密货币是否走 CCXT 正式交易权限，以及许可证（如 AGPL）。

## 怎么选（务实建议）

1. **长桥美股 + 币安等加密货币，同一套产品** → 优先评估 **OpenAlice**（安装 Longbridge Pack + CCXT Pack；先 paper/demo）。  
2. **坚持长桥 + 想要相对完整产品形态（可不含币）** → 同上，或仅装 Longbridge Pack。  
3. **坚持长桥 + 自己写/改技术指标策略并自动下单** → 优先看 **maxrisk/quantitative_trading**（paper/live 边界较清晰；通常不管加密货币）。  
4. **只想美股、不绑定长桥** → 优先 **Alpaca Paper**，文档与开源示例通常更多。  
5. **只做加密货币策略自动化** → 继续用本仓库 **Freqtrade**（币安等），不要指望接长桥。  

个人仓库星数低不等于不能用，但维护与安全风险更高：务必模拟盘验证、限制 API 权限、核对交易时段与手续费，并自行承担实盘风险。

---

## 相关链接

- 本仓库：[交易所说明](exchanges.md)  
- 本仓库：[策略快速入门](strategy-101.md)  
- 加密货币策略示例库：[freqtrade/freqtrade-strategies](https://github.com/freqtrade/freqtrade-strategies)（与长桥无关）  

# 开源策略来源与选型

!!! warning "仅供学习与起点"
    开源策略**不要**当作「拷贝即可实盘赚钱」的成品。官方与第三方结果高度依赖交易对、周期、手续费与市场阶段。  
    推荐流程：**回测 → dry-run（模拟）→ 再考虑小资金**。并注意过拟合与[前视偏差](lookahead-analysis.md)。

Freqtrade 自带示例策略；更多社区策略见外部仓库与对比站点。下文整理当前较值得关注的来源。

## 最值得看的来源

| 来源 | 说明 | 链接 |
|------|------|------|
| **官方策略仓库** | 最权威、质量相对可控，GPL-3.0 | [freqtrade/freqtrade-strategies](https://github.com/freqtrade/freqtrade-strategies) |
| **本仓库自带** | `SampleStrategy`、FreqAI 示例，适合学结构 | `user_data/strategies/sample_strategy.py`、`freqtrade/templates/FreqaiExampleStrategy.py` |
| **第三方横向回测** | 对官方仓库约 41 个策略做了同一套数据对比 | [freqtradestrategy.com](https://freqtradestrategy.com/) |
| **社区排行** | 大量策略按夏普、卡玛等排名（**回测结果，非实盘保证**） | [freqle.org/ranking](https://freqle.org/ranking) |
| **个人合集** | 含回测 / dry-run 记录，便于对照 | [TheoBrigitte/freqtrade](https://github.com/TheoBrigitte/freqtrade) |

大杂烩式策略合集（例如从多处抓取的「超大合集」）策略数量多，但良莠不齐、版本易过时，不适合作为首选。

## 官方仓库里常见、常被提到的策略

在 [freqtrade-strategies](https://github.com/freqtrade/freqtrade-strategies) 与第三方横向回测中较常出现的包括：

- **ReinforcedAverageStrategy / AverageStrategy**：均线类（常见 4h）
- **MultiMa**：多均线趋势
- **UniversalMACD / AwesomeMacd**：MACD 动量
- **Supertrend**：趋势跟踪
- **CombinedBinHAndCluc**：短周期均值回归（社区知名，对市场环境敏感）
- **NotAnotherSMAOffsetStrategy** 系列：在部分社区排行中靠前（多为社区 fork，更要自行验证）

即使回测收益好看，同期「死拿 BTC」有时更高；换交易对、手续费、时段后结果可能完全不同。

## 能不能直接拿来就用？

| 层面 | 说明 |
|------|------|
| **技术上** | 可以拷贝 `.py` 到 `user_data/strategies/`，用 `--strategy <类名>` 运行 |
| **实盘意义上** | **不能**直接当真金白银策略；须按你的交易所、交易对、周期重做回测与模拟 |
| **版本** | 旧策略可能不兼容当前 Freqtrade API，需要改代码 |

官方 README 原意：策略多作为**起点**，需针对你的市场再优化；作者不保证收益。

## 最短上手方式

```bash
# 1. 获取官方策略仓库
git clone https://github.com/freqtrade/freqtrade-strategies.git

# 2. 将选中的策略文件复制到本项目
#    例如：user_data/strategies/YourStrategy.py

# 3. 回测（示例）
freqtrade backtesting --strategy <策略类名> -c user_data/config.json

# 4. 模拟运行
freqtrade trade --dry-run --strategy <策略类名> -c user_data/config.json
```

类名以策略文件中的 `class XxxStrategy` 为准，不一定等于文件名。

## 相关文档

- [策略快速入门](strategy-101.md)
- [策略自定义](strategy-customization.md)
- [回测](backtesting.md)
- [前视偏差分析](lookahead-analysis.md)
- 社区展示：[includes/showcase.md](includes/showcase.md)

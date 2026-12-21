# 中文文档翻译规范（内部）

## 原则
- 科技文档语气：准确、克制、无营销腔。
- 计算机与金融词汇使用行业通用译法，不新造词。
- 专有名词/缩写保留英文：Freqtrade、FreqUI、FreqAI、API、REST、WebSocket、CORS、OHLCV、ROI、SQN、CAGR、Docker、Telegram、JSON、CSV、SQL、UTC、HTTP(S)、CLI 等。
- 代码、命令、配置键、路径、URL、类名/函数名、日志字段保持原文，不要翻译。
- Markdown 结构、标题层级、链接路径、图片引用、提示框（!!! / ???）语法保持不变；仅翻译可见文本。
- 相对链接若指向本仓库文档，保持同相对路径（docs_zh 镜像 docs）。

## 常用译法
- backtesting / backtest：回测
- hyperopt：超参数优化（可保留 Hyperopt 作为命令/功能名）
- dry-run：模拟交易
- live：实盘
- stake amount：投入金额
- stoploss：止损
- trailing stoploss：追踪止损
- take profit / ROI：止盈 / ROI
- pairlist：交易对列表
- whitelist / blacklist：白名单 / 黑名单
- leverage：杠杆
- long / short：多头 / 空头
- entry / exit：入场 / 出场
- open trade / closed trade：持仓 / 已平仓交易
- order：订单
- timeframe：时间周期
- candle：K 线
- drawdown：回撤
- wallet balance：钱包余额
- producer/consumer：生产者/消费者
- lookahead bias：前视偏差
- recursive analysis：递归分析
- webhook：Webhook（可保留）
- dataframe：DataFrame（保留）

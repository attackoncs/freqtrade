# Freqtrade 策略入门：策略开发快速上手

本快速入门假定您已了解交易基础，并已阅读 [Freqtrade 基础](bot-basics.md)。

## 必备知识

Freqtrade 中的策略是一个 Python 类，定义买卖加密货币 `assets` 的逻辑。

`assets` 以 `pairs` 表示，即 `coin`（标的）与 `stake`（投入计价货币）。coin 是您用 stake 作为计价货币交易的资产。

交易所以 `candles`（K 线）形式提供数据，每根 K 线含六个值：`date`、`open`、`high`、`low`、`close`、`volume`。

`Technical analysis`（技术分析）函数用各类计算与统计公式分析 K 线数据，产生称为 `indicators`（指标）的二次数值。

在交易对 K 线上分析指标以生成 `signals`（信号）。

信号在加密货币 `exchange`（交易所）上转为 `orders`（订单），即 `trades`（成交/交易）。

我们使用 `entry`（入场）与 `exit`（出场）而非「买入」「卖出」，因为 Freqtrade 同时支持 `long`（多头）与 `short`（空头）。

- **long（多头）**：用 stake 买入 coin，例如用 USDT 作 stake 买入 BTC，以高于买入价卖出获利。多头利润来自 coin 相对 stake 升值。
- **short（空头）**：向交易所借入 coin 形式的资金，日后按 stake 计价偿还。空头利润来自 coin 相对 stake 贬值（以更低价偿还借款）。

尽管 Freqtrade 对部分交易所支持现货与期货，为简便起见本文侧重现货（多头）。

## 基础策略结构

### 主 DataFrame

Freqtrade 策略用行列表格结构 `dataframe` 生成入场与出场信号。

交易对列表中每个交易对各有 DataFrame，以 `date` 列索引，如 `2024-06-31 12:00`。

其后五列为 `open`、`high`、`low`、`close`、`volume`（OHLCV）。

### 填充指标值

`populate_indicators` 向 DataFrame 添加表示技术分析指标值的列。

常见指标包括相对强弱指数、布林带、资金流量指数、移动平均、平均真实波幅等。

通过调用技术分析函数（如 ta-lib 的 `ta.RSI()`）并赋给列名（如 `rsi`）添加列：

```python
dataframe['rsi'] = ta.RSI(dataframe)
```

??? Hint "技术分析库"
    各库计算指标的方式不同。集成到策略前请阅读对应文档。也可参考 [Freqtrade 示例策略](https://github.com/freqtrade/freqtrade-strategies) 获取思路。开源策略仓库、横向回测与社区排行见 [开源策略来源](strategy-opensource.md)。

### 填充入场信号

`populate_entry_trend` 定义入场信号条件。

向 DataFrame 添加 `enter_long` 列；该列为 `1` 时 Freqtrade 视为入场信号。

??? Hint "做空"
    空头入场使用 `enter_short` 列。

### 填充出场信号

`populate_exit_trend` 定义出场信号条件。

添加 `exit_long` 列；该列为 `1` 时视为出场信号。

??? Hint "做空"
    空头出场使用 `exit_short` 列。

## 简单策略示例

Freqtrade 策略的最小示例：

```python
from freqtrade.strategy import IStrategy
from pandas import DataFrame
import talib.abstract as ta

class MyStrategy(IStrategy):

    timeframe = '15m'

    # set the initial stoploss to -10%
    stoploss = -0.10

    # exit profitable positions at any time when the profit is greater than 1%
    minimal_roi = {"0": 0.01}

    def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        # generate values for technical analysis indicators
        dataframe['rsi'] = ta.RSI(dataframe, timeperiod=14)

        return dataframe

    def populate_entry_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        # generate entry signals based on indicator values
        dataframe.loc[
            (dataframe['rsi'] < 30),
            'enter_long'] = 1

        return dataframe

    def populate_exit_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        # generate exit signals based on indicator values
        dataframe.loc[
            (dataframe['rsi'] > 70),
            'exit_long'] = 1

        return dataframe
```

## 执行交易

当出现信号（入场或出场列为 `1`）时，Freqtrade 尝试下单，即建立 `trade` 或 `position`（持仓）。

每笔新持仓占用一个 `slot`（槽位），表示可同时开启的新交易上限。

槽位数由 `max_open_trades` [配置](configuration.md) 决定。

但出现信号未必总会下单，情形包括：

- stake 或钱包余额不足（含手续费）
- 无空闲槽位（持仓数已达 `max_open_trades`）
- 该交易对已有持仓（Freqtrade 不叠加持仓——但可[调整现有仓位](strategy-callbacks.md#adjust-trade-position)）
- 同一根 K 线同时有入场与出场信号视为[冲突](strategy-customization.md#colliding-signals)，不下单
- 策略通过[入场](strategy-callbacks.md#trade-entry-buy-order-confirmation)或[出场](strategy-callbacks.md#trade-exit-sell-order-confirmation)回调主动拒绝订单

详见[策略自定义](strategy-customization.md)。

## 回测与向前测试

策略开发可能漫长而受挫——将人类「直觉」变为可运行的计算机（「算法」）策略并不总是直接。

因此应测试策略以验证是否按预期工作。

Freqtrade 有两种测试模式：

- **backtesting（回测）**：用从交易所[下载](data-download.md)的历史数据快速评估策略。但很容易扭曲结果，使策略看起来比实际更盈利。见[回测文档](backtesting.md)。
- **dry run（模拟交易）**：亦称_向前测试_，使用交易所实时数据。会触发交易的信号仍由 Freqtrade 跟踪，但不在交易所真实开仓。向前测试实时进行，耗时更长，但比回测更可靠地反映**潜在**表现。

在[配置](configuration.md#using-dry-run-mode)中将 `dry_run` 设为 true 启用模拟交易。

!!! Warning "回测可能非常不准"
    回测与实盘不符的原因很多。请阅读[回测假设](backtesting.md#assumptions-made-by-backtesting)与[常见策略错误](strategy-customization.md#common-mistakes-when-developing-strategies)。
    一些展示 Freqtrade 策略的网站回测结果惊人——勿假定可复制或现实。

??? Hint "有用命令"
    Freqtrade 提供检查策略基本问题的命令：[lookahead-analysis](lookahead-analysis.md) 与 [recursive-analysis](recursive-analysis.md)。

### 评估回测与模拟结果

回测后务必模拟运行，对比两类结果是否足够接近。

若差异明显，检查入场/出场信号是否在两种模式下一致且出现在同一 K 线。但模拟与回测总会有差异：

- 回测假定所有订单成交。模拟中使用限价或交易所无量时可能不成交。
- 回测在 K 线收盘出现入场信号后，默认在下一根 K 线开盘价成交（除非策略有自定义定价回调）。模拟中信号与开仓常有延迟——主时间周期新 K 线到来后 Freqtrade 需分析所有交易对 DataFrame，因此 ideally 在 K 线开盘后数秒内尝试开仓。
- 模拟入场价可能与回测不同，ROI、止损、追踪止损与回调出场的盈亏计算也会不同，属正常。
- 新 K 线到信号产生再到开仓的计算「滞后」越大，价格不可预测性越高。确保机器能在合理时间内处理交易对列表数据量。若数据处理延迟严重，Freqtrade 会在日志中警告。

## 控制或监控运行中的机器人

机器人在模拟或实盘运行时，Freqtrade 提供六种控制/监控方式：

- **[FreqUI](freq-ui.md)**：最易上手，Web 界面查看与控制机器人活动。
- **[Telegram](telegram-usage.md)**：移动端可通过 Telegram 接收告警并控制部分功能。
- **[FTUI](https://github.com/freqtrade/ftui)**：终端命令行界面，仅监控运行中的机器人。
- **[freqtrade-client](rest-api.md#consuming-the-api)**：REST API 的 Python 实现，便于从应用或命令行调用。
- **[REST API endpoints](rest-api.md#available-endpoints)**：供开发者自建工具与机器人交互。
- **[Webhooks](webhook-config.md)**：可向 Discord 等服务发送 Webhook 通知。

### 日志

Freqtrade 产生大量调试日志。请熟悉日志中的信息与错误。

默认输出到标准输出。许多命令（含 `trade`）支持 `--logfile` 写入文件。

示例见 [FAQ](faq.md#how-do-i-search-the-bot-logs-for-something)。

## 结语思考

算法交易很难，多数公开策略因投入不足难以在多种行情下持续盈利。

因此用回测评估公开策略往往有问题。Freqtrade 提供多种方式辅助决策与尽职调查。

盈利路径多样，没有单一技巧或配置能修复表现差的策略。

Freqtrade 是开源平台，社区活跃——欢迎访问 [Discord](https://discord.gg/p7nuUNVfP7) 交流策略！

请只投入您愿意损失的资金。

## 总结

在 Freqtrade 开发策略即基于技术指标定义入场与出场信号。按上文结构与方法可创建并测试自己的交易策略。

常见问题见 [FAQ](faq.md)。

继续学习请参阅更深入的 [Freqtrade 策略自定义文档](strategy-customization.md)。

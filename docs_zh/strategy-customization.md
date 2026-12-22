# 策略自定义

本文说明如何自定义策略、添加新指标并设置交易规则。

若尚未了解，请先阅读：

- [Freqtrade 策略入门](strategy-101.md)，快速上手策略开发
- [Freqtrade 基础](bot-basics.md)，了解机器人如何运行

## 开发自有策略

机器人内置默认策略文件。

此外，[策略仓库](https://github.com/freqtrade/freqtrade-strategies)中还有多种策略可供参考；来源对照与选型说明见 [开源策略来源](strategy-opensource.md)。

你多半会有自己的策略想法；本文旨在帮助把这些想法落实为可运行的策略。

### 生成策略模板

入门可使用命令：

```bash
freqtrade new-strategy --strategy AwesomeStrategy
```

这将从模板创建名为 `AwesomeStrategy` 的策略，文件路径为 `user_data/strategies/AwesomeStrategy.py`。

!!! Note
    策略的*名称*与文件名不同。多数命令中 Freqtrade 使用策略*名称*，*而非*文件名。

!!! Note
    `new-strategy` 生成的是入门示例，开箱即用通常不会盈利。

??? Hint "不同模板级别"
    `freqtrade new-strategy` 另有 `--template` 参数，控制新建策略中预置内容的多少。`--template minimal` 得到不含指标示例的空策略；`--template advanced` 则包含更复杂功能的模板。

### 策略结构

策略文件包含构建策略逻辑所需的全部信息：

- OHLCV 格式的 K 线数据
- 指标
- 入场逻辑
  - 信号
- 出场逻辑
  - 信号
  - 最小 ROI
  - 回调（「自定义函数」）
- 止损
  - 固定/绝对
  - 追踪
  - 回调（「自定义函数」）
- 定价 [可选]
- 仓位调整 [可选]

机器人提供示例策略 `SampleStrategy` 可作为起点：`user_data/strategies/sample_strategy.py`。
可用 `--strategy SampleStrategy` 测试。请使用策略**类名**，而非文件名。

另有 `INTERFACE_VERSION` 属性，指定机器人应使用的策略接口版本。
当前版本为 3；策略中未显式设置时也为默认值 3。

旧策略可能仍为接口版本 2，需按 v3 术语更新，后续版本将强制要求设置该属性。

在模拟或实盘模式下启动机器人使用 `trade` 命令：

```bash
freqtrade trade --strategy AwesomeStrategy
```

### 机器人运行模式

Freqtrade 策略可在以下 5 种主要模式下由机器人处理：

- 回测（backtesting）
- 超参数优化（hyperopting）
- 模拟交易（dry，「前向测试」）
- 实盘（live）
- FreqAI（本文不展开）

如何在 dry 或 live 模式运行见[配置文档](configuration.md)。

**测试时务必使用模拟交易模式，可在不冒资金风险的情况下观察策略在现实中的表现。**

## 深入说明

**以下章节以 [user_data/strategies/sample_strategy.py](https://github.com/freqtrade/freqtrade/blob/develop/freqtrade/templates/sample_strategy.py) 为参考。**

!!! Note "策略与回测"
    为避免回测与模拟/实盘之间出现问题和意外差异，请注意：回测时会将完整时间范围一次性传入 `populate_*()` 方法。
    因此宜使用向量化运算（针对整个 DataFrame，而非循环），并避免索引引用（`df.iloc[-1]`），改用 `df.shift()` 获取上一根 K 线。

!!! Warning "警告：使用未来数据"
    由于回测会把完整时间范围传给 `populate_*()`，策略作者须避免策略使用未来数据。
    常见错误模式见本文 [常见错误](#common-mistakes-when-developing-strategies) 一节。

??? Hint "前视与递归分析"
    Freqtrade 提供两个辅助命令，用于评估常见前视（使用未来数据）与递归偏差（指标数值波动）问题。在模拟或实盘运行策略前，应优先使用。
    请参阅 [前视分析](lookahead-analysis.md) 与 [递归分析](recursive-analysis.md) 文档。

### DataFrame

Freqtrade 使用 [pandas](https://pandas.pydata.org/) 存储并提供 K 线（OHLCV）数据。
Pandas 适合以表格形式处理大量数据。

DataFrame 中每一行对应图表上的一根 K 线；最新一根**已收盘** K 线始终为最后一行（按日期排序）。

!!! Warning "行顺序很重要"
    请勿对 DataFrame 排序、打乱或以其他方式改变行顺序——否则机器人会基于错误的 K 线行动。Freqtrade 假定最后一行为最新已收盘 K 线，因此所有操作都基于最后一行。

若用 pandas 的 `head()` 查看主 DataFrame 前几行，会看到：

```output
> dataframe.head()
                       date      open      high       low     close     volume
0 2021-11-09 23:25:00+00:00  67279.67  67321.84  67255.01  67300.97   44.62253
1 2021-11-09 23:30:00+00:00  67300.97  67301.34  67183.03  67187.01   61.38076
2 2021-11-09 23:35:00+00:00  67187.02  67187.02  67031.93  67123.81  113.42728
3 2021-11-09 23:40:00+00:00  67123.80  67222.40  67080.33  67160.48   78.96008
4 2021-11-09 23:45:00+00:00  67160.48  67160.48  66901.26  66943.37  111.39292
```

DataFrame 的列不是单个标量，而是一列数据序列。因此下列简单 Python 比较无法工作：

``` python
    if dataframe['rsi'] > 30:
        dataframe['enter_long'] = 1
```

上述写法会报错：`The truth value of a Series is ambiguous [...]`。

应改为 pandas 兼容写法，使运算作用于整个 DataFrame，即「向量化」（`vectorisation`）。

``` python
    dataframe.loc[
        (dataframe['rsi'] > 30)
    , 'enter_long'] = 1
```

这样会在 DataFrame 中新增一列：RSI 高于 30 时赋值为 `1`。

Freqtrade 将该列视为入场信号，并假定持仓将在下一根 K 线开盘价附近开立。

Pandas 可快速计算指标（向量化）。为发挥这一优势，建议少用循环，多用向量化方法。

向量化运算覆盖整段数据，相比逐行循环，计算指标时通常快得多。

??? Hint "信号与成交"
    - 信号在 K 线收盘时由指标产生，表示入场意图。
    - 成交是已执行的订单（实盘下在交易所），持仓尽量在下一根 K 线开盘附近建立。

!!! Warning "订单时序假设"
    回测中，信号在 K 线收盘时生成，成交在下一根 K 线开盘立即发起。

    模拟/实盘中可能因需先分析全部交易对 DataFrame、再逐对处理交易而延迟。
    因此模拟/实盘应尽量降低计算延迟，通常做法是减少交易对数量并使用主频较高的 CPU。

#### 为何看不到「实时」K 线数据？

Freqtrade 不在 DataFrame 中保存未完成 K 线。

用不完整数据做策略决策称为「重绘」（repainting），部分平台允许这样做。

Freqtrade 不允许；DataFrame 中仅提供完整/已收盘 K 线。

### 自定义指标

入场与出场信号依赖指标。可在策略文件的 `populate_indicators()` 中扩展指标列表。

只应添加在 `populate_entry_trend()`、`populate_exit_trend()` 或其它指标计算中实际用到的指标，否则可能影响性能。

这三个函数都必须返回 DataFrame，且不得删除或修改 `"open", "high", "low", "close", "volume"` 列，否则这些字段会出现意外内容。

示例：

```python
def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
    """
    Adds several different TA indicators to the given DataFrame

    Performance Note: For the best performance be frugal on the number of indicators
    you are using. Let uncomment only the indicator you are using in your strategies
    or your hyperopt configuration, otherwise you will waste your memory and CPU usage.
    :param dataframe: Dataframe with data from the exchange
    :param metadata: Additional information, like the currently traded pair
    :return: a Dataframe with all mandatory indicators for the strategies
    """
    dataframe['sar'] = ta.SAR(dataframe)
    dataframe['adx'] = ta.ADX(dataframe)
    stoch = ta.STOCHF(dataframe)
    dataframe['fastd'] = stoch['fastd']
    dataframe['fastk'] = stoch['fastk']
    dataframe['bb_lower'] = ta.BBANDS(dataframe, timeperiod=20, nbdevup=2, nbdevdn=2)['lowerband']
    dataframe['sma'] = ta.SMA(dataframe, timeperiod=40)
    dataframe['tema'] = ta.TEMA(dataframe, timeperiod=9)
    dataframe['mfi'] = ta.MFI(dataframe)
    dataframe['rsi'] = ta.RSI(dataframe)
    dataframe['ema5'] = ta.EMA(dataframe, timeperiod=5)
    dataframe['ema10'] = ta.EMA(dataframe, timeperiod=10)
    dataframe['ema50'] = ta.EMA(dataframe, timeperiod=50)
    dataframe['ema100'] = ta.EMA(dataframe, timeperiod=100)
    dataframe['ao'] = awesome_oscillator(dataframe)
    macd = ta.MACD(dataframe)
    dataframe['macd'] = macd['macd']
    dataframe['macdsignal'] = macd['macdsignal']
    dataframe['macdhist'] = macd['macdhist']
    hilbert = ta.HT_SINE(dataframe)
    dataframe['htsine'] = hilbert['sine']
    dataframe['htleadsine'] = hilbert['leadsine']
    dataframe['plus_dm'] = ta.PLUS_DM(dataframe)
    dataframe['plus_di'] = ta.PLUS_DI(dataframe)
    dataframe['minus_dm'] = ta.MINUS_DM(dataframe)
    dataframe['minus_di'] = ta.MINUS_DI(dataframe)

    # remember to always return the dataframe
    return dataframe
```

!!! Note "需要更多指标示例？"
    参见 [user_data/strategies/sample_strategy.py](https://github.com/freqtrade/freqtrade/blob/develop/freqtrade/templates/sample_strategy.py)，
    取消注释所需指标即可。

#### 指标库

默认安装下列技术分析库：

- [ta-lib](https://ta-lib.github.io/ta-lib-python/)（所含函数详见 [Ta-Lib](https://ta-lib.org/)）
- [pandas-ta](https://twopirllc.github.io/pandas-ta/)
- [technical](https://technical.freqtrade.io)

可按需安装其它技术分析库，或由策略作者自行编写自定义指标。

### 策略预热期

部分指标在启动阶段不稳定：K 线数量不足时无法计算（NaN），或计算不正确。Freqtrade 不知道该不稳定期多长，会直接使用 DataFrame 中的指标值，可能导致不一致。

为此可为策略设置 `startup_candle_count` 属性。

应设为策略计算稳定指标所需的**最大** K 线数量。若通过 informative 引入更高时间周期，`startup_candle_count` 不一定改变；其值为各 informative 时间周期为稳定计算所需的最大周期（K 线数）。

可用 [recursive-analysis](recursive-analysis.md) 检查并确定合适的 `startup_candle_count`。递归分析方差为 0% 时，可认为预热 K 线数据足够。

本例策略应设为 400（`startup_candle_count = 400`），因 ema100 为保证正确至少需 400 根 K 线历史。

``` python
    dataframe['ema100'] = ta.EMA(dataframe, timeperiod=100)
```

告知机器人所需历史长度后，回测与 Hyperopt 可在指定时间范围内开始统计回测成交。

!!! Warning "多次调用获取 OHLCV"
    若出现类似 `WARNING - Using 3 calls to get OHLCV. This can result in slower operations for the bot. Please check if you really need 1500 candles for your strategy` 的警告，应审视信号是否真的需要如此长的历史。
    这会导致对同一交易对多次请求，明显慢于单次网络请求。
    因此刷新 K 线会更慢，应尽量避免；总调用次数上限为 5，以免压垮交易所或使 freqtrade 过慢。

!!! Warning
    `startup_candle_count` 应小于 `ohlcv_candle_limit * 5`（多数交易所为 500 * 5）——模拟/实盘仅能获取该数量的 K 线。

#### 示例

用含 EMA100 的示例策略回测 2019 年 1 月共 1 个月的 5m K 线：

``` bash
freqtrade backtesting --timerange 20190101-20190201 --timeframe 5m
```

设 `startup_candle_count = 400` 时，回测知悉需 400 根 K 线才能生成有效入场信号，会从 `20190101 - (400 * 5m)` 起加载数据，约为 2018-12-30 11:40:00。

若有数据，将在扩展时间范围内计算指标，并在执行回测前去掉不稳定预热期（至 2019-01-01 00:00:00）。

!!! Note "预热 K 线数据不可用"
    若预热期数据缺失，时间范围会向后调整以覆盖预热期。本例中回测将从 2019-01-02 09:20:00 开始。

### 入场信号规则

在策略文件中编辑 `populate_entry_trend()` 以更新入场逻辑。

须始终返回完整 DataFrame，不得删除或修改 `"open", "high", "low", "close", "volume"` 列，否则字段异常，策略可能输出无效值或完全失效。

该方法还会定义新列 `"enter_long"`（空头为 `"enter_short"`）：入场为 `1`，无操作为 `0`。即使只做空头，`enter_long` 仍为必填列。

可用 `"enter_tag"` 为入场信号命名，便于后续调试与评估。

摘自 `user_data/strategies/sample_strategy.py` 的示例：

```python
def populate_entry_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
    """
    Based on TA indicators, populates the buy signal for the given dataframe
    :param dataframe: DataFrame populated with indicators
    :param metadata: Additional information, like the currently traded pair
    :return: DataFrame with buy column
    """
    dataframe.loc[
        (
            (qtpylib.crossed_above(dataframe['rsi'], 30)) &  # Signal: RSI crosses above 30
            (dataframe['tema'] <= dataframe['bb_middleband']) &  # Guard
            (dataframe['tema'] > dataframe['tema'].shift(1)) &  # Guard
            (dataframe['volume'] > 0)  # Make sure Volume is not 0
        ),
        ['enter_long', 'enter_tag']] = (1, 'rsi_cross')

    return dataframe
```

??? Note "空头入场"
    通过设置 `enter_short`（对应多头的 `enter_long`）可产生空头入场。
    `enter_tag` 列用法相同。
    做空须交易所与市场配置支持！
    若要做空，请在策略中正确设置 [`can_short`](#can-short)。

    ```python
    # allow both long and short trades
    can_short = True

    def populate_entry_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        dataframe.loc[
            (
                (qtpylib.crossed_above(dataframe['rsi'], 30)) &  # Signal: RSI crosses above 30
                (dataframe['tema'] <= dataframe['bb_middleband']) &  # Guard
                (dataframe['tema'] > dataframe['tema'].shift(1)) &  # Guard
                (dataframe['volume'] > 0)  # Make sure Volume is not 0
            ),
            ['enter_long', 'enter_tag']] = (1, 'rsi_cross')

        dataframe.loc[
            (
                (qtpylib.crossed_below(dataframe['rsi'], 70)) &  # Signal: RSI crosses below 70
                (dataframe['tema'] > dataframe['bb_middleband']) &  # Guard
                (dataframe['tema'] < dataframe['tema'].shift(1)) &  # Guard
                (dataframe['volume'] > 0)  # Make sure Volume is not 0
            ),
            ['enter_short', 'enter_tag']] = (1, 'rsi_cross')

        return dataframe
    ```

!!! Note
    买入需要有卖盘。因此 `volume` 须大于 0（`dataframe['volume'] > 0`），避免在无成交时段买卖。

### 出场信号规则

在策略文件中编辑 `populate_exit_trend()` 以更新出场逻辑。

可在配置或策略中将 `use_exit_signal` 设为 false 以关闭出场信号。

`use_exit_signal` 不影响[信号冲突规则](#colliding-signals)，冲突规则仍生效并可能阻止入场。

须始终返回完整 DataFrame，不得删除或修改 OHLCV 五列，否则策略可能失效。

该方法定义 `"exit_long"`（空头为 `"exit_short"`）：出场为 `1`，无操作为 `0`。

可用 `"exit_tag"` 命名出场信号，便于调试与评估。

摘自 `user_data/strategies/sample_strategy.py` 的示例：

```python
def populate_exit_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
    """
    Based on TA indicators, populates the exit signal for the given dataframe
    :param dataframe: DataFrame populated with indicators
    :param metadata: Additional information, like the currently traded pair
    :return: DataFrame with buy column
    """
    dataframe.loc[
        (
            (qtpylib.crossed_above(dataframe['rsi'], 70)) &  # Signal: RSI crosses above 70
            (dataframe['tema'] > dataframe['bb_middleband']) &  # Guard
            (dataframe['tema'] < dataframe['tema'].shift(1)) &  # Guard
            (dataframe['volume'] > 0)  # Make sure Volume is not 0
        ),
        ['exit_long', 'exit_tag']] = (1, 'rsi_too_high')
    return dataframe
```

??? Note "空头出场"
    通过设置 `exit_short`（对应 `exit_long`）可产生空头出场。
    `exit_tag` 列用法相同。
    做空须交易所与市场配置支持！
    若要做空，请正确设置 [`can_short`](#can-short)。

    ```python
    # allow both long and short trades
    can_short = True

    def populate_exit_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        dataframe.loc[
            (
                (qtpylib.crossed_above(dataframe['rsi'], 70)) &  # Signal: RSI crosses above 70
                (dataframe['tema'] > dataframe['bb_middleband']) &  # Guard
                (dataframe['tema'] < dataframe['tema'].shift(1)) &  # Guard
                (dataframe['volume'] > 0)  # Make sure Volume is not 0
            ),
            ['exit_long', 'exit_tag']] = (1, 'rsi_too_high')
        dataframe.loc[
            (
                (qtpylib.crossed_below(dataframe['rsi'], 30)) &  # Signal: RSI crosses below 30
                (dataframe['tema'] < dataframe['bb_middleband']) &  # Guard
                (dataframe['tema'] > dataframe['tema'].shift(1)) &  # Guard
                (dataframe['volume'] > 0)  # Make sure Volume is not 0
            ),
            ['exit_short', 'exit_tag']] = (1, 'rsi_too_low')
        return dataframe
    ```

### 最小 ROI

策略变量 `minimal_roi` 定义持仓在出场信号之外应达到的最低投资回报率（ROI）。

格式为 Python `dict`：键（冒号左侧）为开仓后经过的分钟数，值为收益率比例。

```python
minimal_roi = {
    "40": 0.0,
    "30": 0.01,
    "20": 0.02,
    "0": 0.04
}
```

上述配置含义：

- 盈利达 4% 即出场
- 盈利达 2% 出场（开仓满 20 分钟后生效）
- 盈利达 1% 出场（满 30 分钟生效）
- 持仓不亏损即出场（满 40 分钟生效）

计算包含手续费。

#### 禁用最小 ROI

完全禁用 ROI 时设为空字典：

```python
minimal_roi = {}
```

#### 在最小 ROI 中使用计算

若希望时间基于 K 线周期（timeframe），可用下列片段。

这样可更改策略时间周期，而最小 ROI 时间仍按 K 线数表示，例如 3 根 K 线后。

``` python
from freqtrade.exchange import timeframe_to_minutes

class AwesomeStrategy(IStrategy):

    timeframe = "1d"
    timeframe_mins = timeframe_to_minutes(timeframe)
    minimal_roi = {
        "0": 0.05,                      # 5% for the first 3 candles
        str(timeframe_mins * 3): 0.02,  # 2% after 3 candles
        str(timeframe_mins * 6): 0.01,  # 1% After 6 candles
    }
```

??? info "未立即成交的订单"
    `minimal_roi` 以 `trade.open_date` 为计时起点，即交易初始化、首笔订单下达的时刻。
    对未立即成交的限价单（常配合 `custom_entry_price()` 偏离现价）以及通过 `adjust_entry_price()` 改价的情形同样适用。
    仍使用首次下单时的 `trade.open_date`，而非新单或调价后的时间。

### 止损

强烈建议设置止损，以在行情剧烈不利时保护资金。

10% 止损示例：

``` python
stoploss = -0.10
```

止损功能完整说明见[止损](stoploss.md)专页。

### 时间周期

策略中机器人使用的 K 线周期。

常见值为 `"1m"`、`"5m"`、`"15m"`、`"1h"`；交易所支持的周期均可使用。

同一套入场/出场信号在不同周期上表现可能差异很大。

策略方法内可通过 `self.timeframe` 访问该设置。

### 做空（can_short）

期货市场使用空头信号须设 `can_short = True`。

启用该选项的策略无法在现货市场加载。

若 `enter_short` 列为 `1` 但 `can_short = False`（默认），空头信号会被忽略，即使配置为期货市场亦然。

### metadata 字典

`metadata`（可用于 `populate_entry_trend`、`populate_exit_trend`、`populate_indicators`）含附加信息。
当前包含 `pair`，用 `metadata['pair']` 访问，格式为 `XRP/BTC`（期货为 `XRP/BTC:BTC`）。

勿修改 `metadata`，它不会在策略的多个函数间持久保存信息。

持久化见[存储信息](strategy-advanced.md#storing-information-persistent)。

--8<-- "includes/strategy-imports.md"

## 策略文件加载

默认 freqtrade 从 `userdir`（默认 `user_data/strategies`）下全部 `.py` 文件尝试加载策略。

策略名为 `AwesomeStrategy`、文件为 `user_data/strategies/AwesomeStrategy.py` 时，可按配置以模拟或实盘模式启动：

```bash
freqtrade trade --strategy AwesomeStrategy
```

注意使用类名，而非文件名。

`freqtrade list-strategies` 可列出可加载的策略（正确目录下的全部策略），并含 `status` 字段提示潜在问题。

??? Hint "自定义策略目录"
    可用 `--strategy-path user_data/otherPath` 指定其它目录；所有需要策略的命令均支持该参数。

## Informative 交易对

### 获取不可交易对的数据

部分策略需要额外 informative 交易对（参考对）在更宽时间周期上观察行情，此时下载这些对的数据很有用。

这些对的 OHLCV 数据会随白名单常规刷新一并下载，并与其他对一样通过 `DataProvider` 访问（见下文）。

除非同时列入交易对白名单，或由动态白名单（如 `VolumePairlist`）选中，否则这些对**不会**被交易。

须以元组 `("pair", "timeframe")` 指定，第一项为交易对，第二项为时间周期。

示例：

``` python
def informative_pairs(self):
    return [("ETH/USDT", "5m"),
            ("BTC/TUSD", "15m"),
            ]
```

完整示例见 [DataProvider 一节](#complete-dataprovider-sample)。

!!! Warning
    这些对会随白名单刷新而更新，列表宜尽量简短。
    只要交易所有提供且处于活跃状态，可指定任意周期与交易对。
    但尽可能通过重采样到更长周期，避免请求过多遭交易所限制。

??? Note "替代 K 线类型"
    `informative_pairs` 还可提供第三个元组元素显式指定 K 线类型。
    替代 K 线类型是否可用取决于交易模式与交易所。
    一般而言，现货对不能用于期货市场，期货 K 线也不能作为现货机器人的 informative 对。
    细节因所而异，见对应交易所文档。

    ``` python
    def informative_pairs(self):
        return [
            ("ETH/USDT", "5m", ""),   # Uses default candletype, depends on trading_mode (recommended)
            ("ETH/USDT", "5m", "spot"),   # Forces usage of spot candles (only valid for bots running on spot markets).
            ("BTC/TUSD", "15m", "futures"),  # Uses futures candles (only bots with `trading_mode=futures`)
            ("BTC/TUSD", "15m", "mark"),  # Uses mark candles (only bots with `trading_mode=futures`)
        ]
    ```
***

### Informative 装饰器（`@informative()`）

便捷定义 informative 对可使用 `@informative` 装饰器。被装饰的 `populate_indicators_*` 方法彼此隔离，
无法访问其它 informative 对的数据；但各对的 informative DataFrame 会合并后传入主 `populate_indicators()`。

!!! Note
    若生成某一 informative 对时需要另一 informative 对的数据，勿用 `@informative` 装饰器，应按 [DataProvider 一节](#complete-dataprovider-sample) 手动定义。

Hyperopt 中不支持可超参参数的 `.value` 属性，请用 `.range`。详见[优化指标参数](hyperopt.md#optimizing-an-indicator-parameter)。

??? info "完整文档"
    ``` python
    def informative(
        timeframe: str,
        asset: str = "",
        fmt: str | Callable[[Any], str] | None = None,
        *,
        candle_type: CandleType | str | None = None,
        ffill: bool = True,
        cache: bool = True,
        exchange: str | None = None,
    ) -> Callable[[PopulateIndicators], PopulateIndicators]:
        """
        A decorator for populate_indicators_Nn(self, dataframe, metadata), allowing these functions to
        define informative indicators.

        Example usage:

            @informative('1h')
            def populate_indicators_1h(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
                dataframe['rsi'] = ta.RSI(dataframe, timeperiod=14)
                return dataframe

        :param timeframe: Informative timeframe. Must always be equal or higher than strategy timeframe.
        :param asset: Informative asset, for example BTC, BTC/USDT, ETH/BTC. Do not specify to use
                    current pair. Also supports limited pair format strings (see below)
        :param fmt: Column format (str) or column formatter (callable(name, asset, timeframe)). When not
        specified, defaults to:
        * {base}_{quote}_{column}_{timeframe} if asset is specified.
        * {column}_{timeframe} if asset is not specified.
        Pair format supports these format variables:
        * {base} - base currency in lower case, for example 'eth'.
        * {BASE} - same as {base}, except in upper case.
        * {quote} - quote currency in lower case, for example 'usdt'.
        * {QUOTE} - same as {quote}, except in upper case.
        Format string additionally supports this variables.
        * {asset} - full name of the asset, for example 'BTC/USDT'.
        * {column} - name of dataframe column.
        * {timeframe} - timeframe of informative dataframe.
        * {exchange} - name of the informative exchange (empty when using the trading exchange).
        :param ffill: ffill dataframe after merging informative pair.
        :param candle_type: Candle type to use (spot, futures, funding_rate, ...)
            None or '' (the default) resolves to the trading mode's candle type.
            Attention: Availability for non-spot/futures candle-types across exchanges may vary.
            funding_rate candles only contain the "funding_rate" column (open for historic reasons)
            open_interest candles only contain the "open_interest_amount" and
            "open_interest_value" columns.
            All other columns will be missing from these dataframes.
        :param cache: Cache populated indicators in dry/live mode while the latest informative candle
                    remains unchanged. Entries expire after two effective informative timeframes
                    without an update. Disable for methods that use external state, have side effects,
                    or otherwise need to run for every base pair. Defaults to True.
        :param exchange: Exchange to load the informative data from, for example 'binance'.
                    Defaults to the trading exchange. Data from other exchanges is read-only.
                    When specified, the default column format is prefixed with '{exchange}_'.
        """
    ```

默认启用**缓存**，使用 informative 对时可显著提升性能。启用缓存时，仅在出现新 informative K 线时调用 informative 函数（仅 live/dry，其它模式忽略该标志）；否则使用已缓存的预计算 DataFrame。  
对使用非 OHLCV 数据、有副作用或须对每个基础对/每根主周期 K 线都执行的方法，请设 `cache=False`。
装饰器可堆叠，各自独立配置。缓存条目在连续两个有效 informative 周期无更新后过期，避免长期占用。
例如 15m informative 在最后一根 15m K 线刷新后 30 分钟过期。

合并 informative 装饰器时，列名 `date_merge` 为_保留_名。informative 回调、列格式化器不得返回该名，基础 DataFrame 合并前也不应存在此列；否则 Freqtrade 会抛异常以防意外合并行为。

??? Example "快速定义 informative 对"

    多数情况不必用到 `merge_informative_pair()` 的全部能力，用装饰器即可快速定义 informative 对。

    ``` python

    from datetime import datetime
    from freqtrade.persistence import Trade
    from freqtrade.strategy import IStrategy, informative

    class AwesomeStrategy(IStrategy):
        
        # This method is not required. 
        # def informative_pairs(self): ...

        # Define informative upper timeframe for each pair. Decorators can be stacked on same 
        # method. Available in populate_indicators as 'rsi_30m' and 'rsi_1h'.
        @informative('30m')
        @informative('1h')
        def populate_indicators_1h(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
            dataframe['rsi'] = ta.RSI(dataframe, timeperiod=14)
            return dataframe

        # Define BTC/STAKE informative pair. Available in populate_indicators and other methods as
        # 'btc_rsi_1h'. Current stake currency should be specified as {stake} format variable 
        # instead of hard-coding actual stake currency. Available in populate_indicators and other 
        # methods as 'btc_usdt_rsi_1h' (when stake currency is USDT).
        @informative('1h', 'BTC/{stake}')
        def populate_indicators_btc_1h(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
            dataframe['rsi'] = ta.RSI(dataframe, timeperiod=14)
            return dataframe

        # Define BTC/ETH informative pair. You must specify quote currency if it is different from
        # stake currency. Available in populate_indicators and other methods as 'eth_btc_rsi_1h'.
        @informative('1h', 'ETH/BTC')
        def populate_indicators_eth_btc_1h(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
            dataframe['rsi'] = ta.RSI(dataframe, timeperiod=14)
            return dataframe
    
        # Define BTC/STAKE informative pair. A custom formatter may be specified for formatting
        # column names. A callable `fmt(**kwargs) -> str` may be specified, to implement custom
        # formatting. Available in populate_indicators and other methods as 'rsi_upper_1h'.
        @informative('1h', 'BTC/{stake}', '{column}_{timeframe}')
        def populate_indicators_btc_1h_2(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
            dataframe['rsi_upper'] = ta.RSI(dataframe, timeperiod=14)
            return dataframe
    
        def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
            # Strategy timeframe indicators for current pair.
            dataframe['rsi'] = ta.RSI(dataframe, timeperiod=14)
            # Informative pairs are available in this method.
            dataframe['rsi_less'] = dataframe['rsi'] < dataframe['rsi_1h']
            return dataframe

    ```

!!! Note
    访问其它对的 informative DataFrame 时应用字符串格式化，便于在配置中更换 stake 货币而无需改策略代码。

    ``` python
    def populate_entry_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        stake = self.config['stake_currency']
        dataframe.loc[
            (
                (dataframe[f'btc_{stake}_rsi_1h'] < 35)
                &
                (dataframe['volume'] > 0)
            ),
            ['enter_long', 'enter_tag']] = (1, 'buy_signal_rsi')
    
        return dataframe
    ```

    也可通过列重命名去掉列名中的 stake 货币：`@informative('1h', 'BTC/{stake}', fmt='{base}_{column}_{timeframe}')`。

!!! Warning "方法名重复"
    带 `@informative()` 的方法名必须唯一！复用同名（例如复制已定义方法）会覆盖先前定义且 Python 不会报错；文件中较上方方法计算的指标可能不在 DataFrame 中。请仔细核对方法名。

#### 来自其它交易所的 informative 数据

`@informative` 可从非交易所在所加载 K 线。

该交易所仅用于读取 K 线，通过 `@informative` 的 `exchange` 参数指定。

``` python
class AwesomeStrategy(IStrategy):

    # Available as 'coinbase_btc_usd_close_1h' in populate_indicators.
    @informative('1h', 'BTC/USD', exchange='coinbase', candle_type='spot')
    def populate_indicators_btc_coinbase_1h(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        return dataframe

    def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        # Coinbase premium
        dataframe['cb_premium'] = dataframe['coinbase_btc_usd_close_1h'] / dataframe['close'] - 1
        return dataframe
```

指定 `exchange` 时，默认列名格式会加交易所前缀（`{exchange}_{base}_{quote}_{column}_{timeframe}` 或 `{exchange}_{column}_{timeframe}`）。
自定义格式可使用 `{exchange}` 变量。

Informative 交易所默认沿用机器人的交易模式。
可在配置中按交易所名覆盖（可选，仅当默认设置不适用时）：

``` json
"informative_exchanges": {
    "coinbase": {
        "trading_mode": "spot",
        "ccxt_config": {}
    }
}
```

!!! Warning "交易对可用性"
    交易对须在 informative 交易所存在。使用当前对（无 `asset`）或 `{base}` 格式时尤需注意：交易所在交易可能不存在或名称不同。
    不同交易所 K 线收盘时刻可能略有差异，新 K 线开始时最新 informative K 线可能尚未就绪。

!!! Note "回测"
    回测须单独下载 informative 交易所数据（如 `freqtrade download-data --exchange coinbase --trading-mode spot --pairs BTC/USD --timeframes 1h`）。
    从交易所专属目录加载，与交易所在数据目录并列（如 `user_data/data/coinbase`）。

### *merge_informative_pair()*

该方法帮助将 informative 对安全、一致地合并到主 DataFrame，避免前视偏差。

选项：

- 重命名列以保证唯一
- 无前视偏差地合并
- 前向填充（可选）

完整示例见下文 [DataProvider 完整示例](#complete-dataprovider-sample)。

informative DataFrame 的全部列会以重命名形式出现在返回的 DataFrame 中：

!!! Example "列重命名"
    设 `inf_tf = '1d'`，结果列为：

    ``` python
    'date', 'open', 'high', 'low', 'close', 'rsi'                     # from the original dataframe
    'date_1d', 'open_1d', 'high_1d', 'low_1d', 'close_1d', 'rsi_1d'   # from the informative dataframe
    ```

??? Example "列重命名 - 1h"
    设 `inf_tf = '1h'`，结果列为：

    ``` python
    'date', 'open', 'high', 'low', 'close', 'rsi'                     # from the original dataframe
    'date_1h', 'open_1h', 'high_1h', 'low_1h', 'close_1h', 'rsi_1h'   # from the informative dataframe
    ```

??? Example "自定义实现"
    可自行实现，例如：

    ``` python

    # Shift date by 1 candle
    # This is necessary since the data is always the "open date"
    # and a 15m candle starting at 12:15 should not know the close of the 1h candle from 12:00 to 13:00
    minutes = timeframe_to_minutes(inf_tf)
    # Only do this if the timeframes are different:
    informative['date_merge'] = informative["date"] + pd.to_timedelta(minutes, 'm')

    # Rename columns to be unique
    informative.columns = [f"{col}_{inf_tf}" for col in informative.columns]
    # Assuming inf_tf = '1d' - then the columns will now be:
    # date_1d, open_1d, high_1d, low_1d, close_1d, rsi_1d

    # Combine the 2 dataframes
    # all indicators on the informative sample MUST be calculated before this point
    dataframe = pd.merge(dataframe, informative, left_on='date', right_on=f'date_merge_{inf_tf}', how='left')
    # FFill to have the 1d value available in every row throughout the day.
    # Without this, comparisons would only work once per day.
    dataframe = dataframe.ffill()

    ```

!!! Warning "informative 周期小于主周期"
    不建议 informative 周期小于主 DataFrame 周期，否则无法利用更细粒度信息。
    若要正确使用更细数据，需更高级方法（超出本文范围）。

## 附加数据（DataProvider）

策略可访问 `DataProvider`，以获取策略所需的额外数据。

所有方法失败时返回 `None`，不会抛异常。

请根据运行模式选择正确的方法（见下方示例）。

!!! Warning "Hyperopt 限制"
    Hyperopt 期间可用 DataProvider，但**仅能**在策略内的 `populate_indicators()` 使用，不能在 hyperopt 类文件中使用。
    `populate_entry_trend()` 与 `populate_exit_trend()` 中亦不可用。

### DataProvider 可用接口

- [`available_pairs`](#available_pairs) — 属性，元组列表，列出已缓存交易对及其时间周期 `(pair, timeframe)`。
- [`current_whitelist()`](#current_whitelist) — 返回当前白名单交易对列表，便于动态白名单（如 VolumePairlist）。
- [`get_pair_dataframe(pair, timeframe)`](#get_pair_dataframepair-timeframe) — 通用方法，回测返回历史数据，模拟/实盘返回缓存的实时数据。
- [`get_analyzed_dataframe(pair, timeframe)`](#get_analyzed_dataframepair-timeframe) — 返回已分析 DataFrame（已调用 `populate_indicators()`、`populate_buy()`、`populate_sell()`）及最近分析时间。
- `historic_ohlcv(pair, timeframe)` — 返回磁盘上的历史数据。
- `market(pair)` — 返回该对市场数据：手续费、限额、精度、活跃标志等。Market 结构见 [ccxt 文档](https://github.com/ccxt/ccxt/wiki/Manual#markets)。
- `ohlcv(pair, timeframe)` — 当前缓存的 OHLCV，返回 DataFrame 或空 DataFrame。
- [`orderbook(pair, maximum)`](#orderbookpair-maximum) — 返回最新订单簿，买卖盘字典，共 `maximum` 档。
- [`ticker(pair)`](#tickerpair) — 返回当前 ticker。结构见 [ccxt 文档](https://github.com/ccxt/ccxt/wiki/Manual#price-tickers)。
- [`check_delisting(pair)`](#check_delistingpair) — 若有下架计划则返回 Datetime，否则 `None`。
- [`funding_rate(pair)`](#funding_ratepair) — 返回当前资金费率数据。
- `runmode` — 属性，当前运行模式。

### 使用示例

### *available_pairs*

``` python
for pair, timeframe in self.dp.available_pairs:
    print(f"available {pair}, {timeframe}")
```

### *current_whitelist()*

假设策略在成交量前十的交易对上，用 `1d` 周期信号交易 `5m` 周期。

逻辑可能如下：

*每 5 分钟用 `VolumePairList` 扫描成交量前十，并用 14 日 RSI 入场与出场。*

可用数据有限，很难把 `5m` K 线重采样为日线以计算 14 日 RSI。多数交易所仅提供 500–1000 根 K 线，约合 1.74 根日线，至少需要 14 天！

无法重采样时须用 informative 对，而白名单又是动态的，事先不知道用哪些对——此时调用 `self.dp.current_whitelist()` 获取当前白名单中的交易对即可。

```python
    def informative_pairs(self):

        # get access to all pairs available in whitelist.
        pairs = self.dp.current_whitelist()
        # Assign timeframe to each pair so they can be downloaded and cached for strategy.
        informative_pairs = [(pair, '1d') for pair in pairs]
        return informative_pairs
```

??? Note "与 current_whitelist 绘图"
    `plot-dataframe` 不支持当前白名单，因该命令通常配合显式 pairlist，会使本方法返回值产生误导。
    [Webserver 模式](utils.md#webserver-mode)下的 FreqUI 可视化亦不支持，因该模式配置不必设置 pairlist。

### *get_pair_dataframe(pair, timeframe)*

``` python
# fetch live / historical candle (OHLCV) data for the first informative pair
inf_pair, inf_timeframe = self.informative_pairs()[0]
informative = self.dp.get_pair_dataframe(pair=inf_pair,
                                         timeframe=inf_timeframe)
```

!!! Warning "回测注意事项"
    回测中 `dp.get_pair_dataframe()` 行为随调用位置而异。
    在 `populate_*()` 内返回完整时间范围，请勿「前视」，以免模拟/实盘结果意外。
    在[回调](strategy-callbacks.md)中返回到当前（模拟）K 线为止的完整范围。

### *get_analyzed_dataframe(pair, timeframe)*

freqtrade 内部用此方法判断最近信号。
特定回调中也可用来获取触发动作的信号（可用回调见[高级策略文档](strategy-advanced.md)）。

``` python
# fetch current dataframe
dataframe, last_updated = self.dp.get_analyzed_dataframe(pair=metadata['pair'],
                                                         timeframe=self.timeframe)
```

!!! Note "无可用数据"
    若请求的交易对未缓存，返回空 DataFrame。
    可用 `if dataframe.empty:` 判断并处理。
    白名单内的交易对通常不会出现此情况。

### *orderbook(pair, maximum)*

获取交易对当前订单簿。

``` python
if self.dp.runmode.value in ('live', 'dry_run'):
    ob = self.dp.orderbook(metadata['pair'], 1)
    dataframe['best_bid'] = ob['bids'][0][0]
    dataframe['best_ask'] = ob['asks'][0][0]
```

订单簿结构与 [ccxt](https://github.com/ccxt/ccxt/wiki/Manual#order-book-structure) 订单结构一致，结果格式如下：

``` js
{
    'bids': [
        [ price, amount ], // [ float, float ]
        [ price, amount ],
        ...
    ],
    'asks': [
        [ price, amount ],
        [ price, amount ],
        //...
    ],
    //...
}
```

因此上例 `ob['bids'][0][0]` 为最优买价，`ob['bids'][0][1]` 为该档数量。

!!! Warning "回测注意事项"
    订单簿不属于历史数据；回测/Hyperopt 中使用本方法会得到实时值，结果不正确。

### *ticker(pair)*

``` python
if self.dp.runmode.value in ('live', 'dry_run'):
    ticker = self.dp.ticker(metadata['pair'])
    dataframe['last_price'] = ticker['last']
    dataframe['volume24h'] = ticker['quoteVolume']
    dataframe['vwap'] = ticker['vwap']
```

!!! Warning
    ticker 结构虽属 ccxt 统一接口，各交易所返回值可能不同：许多不提供 `vwap`，部分 `last` 可能为 `None` 等。
    请核实交易所 ticker 并做错误处理/默认值。

!!! Warning "回测注意事项"
    本方法始终返回最新/实时值；回测/Hyperopt 中不作 runmode 检查会导致整列相同错误值。

### *check_delisting(pair)*

若有下架计划则返回对应 Datetime，否则返回 `None`。

```python
def custom_exit(self, pair: str, trade: Trade, current_time: datetime, current_rate: float, current_profit: float, **kwargs):
    if self.dp.runmode.value in ('live', 'dry_run'):
        delisting_dt = self.dp.check_delisting(pair)
        if delisting_dt is not None:
            return "delist"
```

!!! Note "下架信息可用性"
    仅部分交易所支持；无数据或未计划下架时返回 `None`。

!!! Warning "回测注意事项"
    始终返回最新/实时值；回测/Hyperopt 中无 runmode 检查会导致错误结果。

### *funding_rate(pair)*

获取交易对当前资金费率，仅适用于 `base/quote:settle` 格式的期货对（如 `ETH/USDT:USDT`）。

``` python
if self.dp.runmode.value in ('live', 'dry_run'):
    funding_rate = self.dp.funding_rate(metadata['pair'])
    dataframe['current_funding_rate'] = funding_rate['fundingRate']
    dataframe['next_funding_timestamp'] = funding_rate['fundingTimestamp']
    dataframe['next_funding_datetime'] = funding_rate['fundingDatetime']
```

资金费率结构与 [ccxt](https://github.com/ccxt/ccxt/wiki/Manual#funding-rate-structure) 一致，结果格式如下：

``` python
{
    "info": {
        # ... 
    },
    "symbol": "BTC/USDT:USDT",
    "markPrice": 110730.7,
    "indexPrice": 110782.52,
    "interestRate": 0.0001,
    "estimatedSettlePrice": 110822.67200153,
    "timestamp": 1757146321001,
    "datetime": "2025-09-06T08:12:01.001Z",
    "fundingRate": 5.609e-05,
    "fundingTimestamp": 1757174400000,
    "fundingDatetime": "2025-09-06T16:00:00.000Z",
    "nextFundingRate": None,
    "nextFundingTimestamp": None,
    "nextFundingDatetime": None,
    "previousFundingRate": None,
    "previousFundingTimestamp": None,
    "previousFundingDatetime": None,
    "interval": None,
}
```

因此 `funding_rate['fundingRate']` 为当前资金费率；各交易所字段可能不同，跨所代码未必一致。

!!! Warning "回测注意事项"
    当前资金费率不在历史数据中；回测/Hyperopt 使用本方法会得到实时值。
    回测建议使用历史资金费率（自动下载，频率通常 1h、4h 或 8h，取决于交易所）。

#### 历史资金费率数据

历史资金费率 DataFrame 含 `date` 与 `funding_rate` 列，每行对应一次费率结算（通常每 1h、4h 或 8h），而非每根 K 线一行。
须按日期合并到主 DataFrame；直接赋列会按位置对齐，得到错误结果（多为 `NaN`）：

``` python
from freqtrade.strategy import merge_informative_pair

funding_rates = self.dp.get_pair_dataframe(
    pair=metadata['pair'], timeframe='1h', candle_type="funding_rate"
)
# Adds the column as "funding_rate_1h", forward-filled between funding events.
dataframe = merge_informative_pair(
    dataframe, funding_rates, self.timeframe, '1h', ffill=True
)
```

也可通过 [informative 装饰器](#informative-pairs-decorator-informative)：`@informative('1h', candle_type='funding_rate')`。

若需较长周期聚合费率，应使用 `ffill=False` 保留无费率时刻为空。

!!! Note "`open` 列"
    资金费率曾按普通 K 线处理，费率在 `open`，`high`、`low`、`close`、`volume` 为 0。
    `open` 仍可作为 `funding_rate` 别名，多余列已移除。
    请改用 `funding_rate`；`open` 别名已弃用，未来版本将移除。

### 持仓量（Open Interest）

支持的历史持仓量须单独下载（见[持仓量数据](data-download.md#open-interest-data)）。
DataFrame 含 `date`、`open_interest_amount`（标的货币）与 `open_interest_value`（计价货币）：

``` python
open_interest = self.dp.get_pair_dataframe(
    pair=metadata['pair'], timeframe='1h', candle_type="open_interest"
)
dataframe['open_interest'] = open_interest['open_interest_amount']
```

亦可通过 [informative 装饰器](#informative-pairs-decorator-informative) 自动合并到 DataFrame：

``` python
@informative('1h', candle_type='open_interest')
def populate_indicators_oi_1h(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
    dataframe['oi_change'] = dataframe['open_interest_amount'].pct_change()
    return dataframe
```

!!! Warning "确认数据所在列"
    交易所以标的、计价或两者报告持仓量；Bybit 线性市场可能将 `open_interest_value` 置为 `NaN`。
    两列始终存在；全 `NaN` 表示该侧无报告，非下载失败。

!!! Note "启动时检查交易所支持"
    并非所有交易所提供持仓量历史。
    若策略请求的 K 线类型交易所无法提供（`@informative` 或 [`informative_pairs()`](#get-data-for-non-tradeable-pairs)），机器人拒绝启动，而非在永久空 DataFrame 上运行。

### 发送通知

DataProvider 的 `.send_msg()` 可从策略发送自定义通知。
相同通知每根 K 线只发一次，除非第二参数（`always_send`）为 True。

``` python
    self.dp.send_msg(f"{metadata['pair']} just got hot!")

    # Force send this notification, avoid caching (Please read warning below!)
    self.dp.send_msg(f"{metadata['pair']} just got hot!", always_send=True)
```

通知仅在交易模式（实盘/模拟）下发，回测可无 runmode 条件调用。

!!! Warning "刷屏"
    `always_send=True` 容易造成消息刷屏。请谨慎使用，并确保条件不会在整根 K 线内反复满足，避免每 5 秒一条消息。

### DataProvider 完整示例

```python
from freqtrade.strategy import IStrategy, merge_informative_pair
from pandas import DataFrame

class SampleStrategy(IStrategy):
    # strategy init stuff...

    timeframe = '5m'

    # more strategy init stuff..

    def informative_pairs(self):

        # get access to all pairs available in whitelist.
        pairs = self.dp.current_whitelist()
        # Assign tf to each pair so they can be downloaded and cached for strategy.
        informative_pairs = [(pair, '1d') for pair in pairs]
        # Optionally Add additional "static" pairs
        informative_pairs += [("ETH/USDT", "5m"),
                              ("BTC/TUSD", "15m"),
                            ]
        return informative_pairs

    def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        if not self.dp:
            # Don't do anything if DataProvider is not available.
            return dataframe

        inf_tf = '1d'
        # Get the informative pair
        informative = self.dp.get_pair_dataframe(pair=metadata['pair'], timeframe=inf_tf)
        # Get the 14 day rsi
        informative['rsi'] = ta.RSI(informative, timeperiod=14)

        # Use the helper function merge_informative_pair to safely merge the pair
        # Automatically renames the columns and merges a shorter timeframe dataframe and a longer timeframe informative pair
        # use ffill to have the 1d value available in every row throughout the day.
        # Without this, comparisons between columns of the original and the informative pair would only work once per day.
        # Full documentation of this method, see below
        dataframe = merge_informative_pair(dataframe, informative, self.timeframe, inf_tf, ffill=True)

        # Calculate rsi of the original dataframe (5m timeframe)
        dataframe['rsi'] = ta.RSI(dataframe, timeperiod=14)

        # Do other stuff
        # ...

        return dataframe

    def populate_entry_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:

        dataframe.loc[
            (
                (qtpylib.crossed_above(dataframe['rsi'], 30)) &  # Signal: RSI crosses above 30
                (dataframe['rsi_1d'] < 30) &                     # Ensure daily RSI is < 30
                (dataframe['volume'] > 0)                        # Ensure this candle had volume (important for backtesting)
            ),
            ['enter_long', 'enter_tag']] = (1, 'rsi_cross')

```

***

## 附加数据（Wallets）

策略可访问 `wallets` 对象，含交易所钱包/账户当前余额。

!!! Note "回测 / Hyperopt"
    Wallets 行为随调用函数而异。
    在 `populate_*()` 中返回配置的完整钱包。
    在[回调](strategy-callbacks.md)中返回模拟过程中该时刻的实际模拟钱包状态。

回测时请检查 `wallets` 是否可用，避免失败。

``` python
if self.wallets:
    free_eth = self.wallets.get_free('ETH')
    used_eth = self.wallets.get_used('ETH')
    total_eth = self.wallets.get_total('ETH')
```

### Wallets 可用接口

- `get_free(asset)` — 当前可用于交易的余额
- `get_used(asset)` — 当前冻结余额（挂单占用）
- `get_total(asset)` — 总可用余额（以上两者之和）

***

## 附加数据（Trades）

策略内可通过查询数据库获取历史成交。

在文件顶部导入：

```python
from freqtrade.persistence import Trade
```

下列示例查询当前交易对（`metadata['pair']`）近一日成交，可轻松添加其它筛选条件。

``` python
trades = Trade.get_trades_proxy(pair=metadata['pair'],
                                open_date=datetime.now(timezone.utc) - timedelta(days=1),
                                is_open=False,
            ]).order_by(Trade.close_date).all()
# Summarize profit for this pair.
curdayprofit = sum(trade.close_profit for trade in trades)
```

完整方法列表见 [Trade 对象](trade-object.md) 文档。

!!! Warning
    回测/Hyperopt 的 `populate_*` 中无法获取成交历史，查询结果为空。

## 阻止特定交易对成交

交易对出场后，Freqtrade 会自动锁定该对直至当前 K 线结束，防止同一 K 线内立即再次入场。

用于避免单根 K 线内频繁连续成交的「瀑布」效应。

锁定时会显示：`Pair <pair> is currently locked.`。

### 在策略内锁定交易对

某些事件后（如连续亏损）可能希望锁定交易对。

在策略中调用 `self.lock_pair(pair, until, [reason])` 即可。
`until` 为未来的 datetime，到期后恢复交易；`reason` 为可选说明字符串。

也可手动解锁：`self.unlock_pair(pair)` 或 `self.unlock_reason(<reason>)`。
`self.unlock_reason(<reason>)` 会解锁所有以该原因锁定的交易对。

用 `self.is_pair_locked(pair)` 检查是否锁定。

!!! Note
    锁定时间会向上取整到下一根 K 线。例如 `5m` 周期、`until` 为 10:18，会锁定至 10:15–10:20 这根 K 线结束。

!!! Warning
    回测不支持手动锁定，仅允许通过 Protections 锁定。

#### 交易对锁定示例

``` python
from freqtrade.persistence import Trade
from datetime import timedelta, datetime, timezone
# Put the above lines at the top of the strategy file, next to all the other imports
# --------

# Within populate indicators (or populate_entry_trend):
if self.config['runmode'].value in ('live', 'dry_run'):
    # fetch closed trades for the last 2 days
    trades = Trade.get_trades_proxy(
        pair=metadata['pair'], is_open=False, 
        open_date=datetime.now(timezone.utc) - timedelta(days=2))
    # Analyze the conditions you'd like to lock the pair .... will probably be different for every strategy
    sumprofit = sum(trade.close_profit for trade in trades)
    if sumprofit < 0:
        # Lock pair for 12 hours
        self.lock_pair(metadata['pair'], until=datetime.now(timezone.utc) + timedelta(hours=12))
```

## 打印主 DataFrame

在 `populate_entry_trend()` 或 `populate_exit_trend()` 中打印可检查当前主 DataFrame。
建议同时打印交易对，便于辨认数据。

``` python
def populate_entry_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
    dataframe.loc[
        (
            #>> whatever condition<<<
        ),
        ['enter_long', 'enter_tag']] = (1, 'somestring')

    # Print the Analyzed pair
    print(f"result for {metadata['pair']}")

    # Inspect the last 5 rows
    print(dataframe.tail())

    return dataframe
```

也可用 `print(dataframe)` 打印全部行，但不推荐，输出量很大（约每 5 秒每对 500 行）。

## 策略开发常见错误

### 回测时前视未来

为性能回测会一次性分析整段 DataFrame，策略作者须确保不前视，即不使用模拟/实盘中不可用的数据。

这是常见痛点，会导致回测与模拟/实盘差异巨大。前视策略回测往往极好，实盘却失败。

应避免下列模式：

- 勿用 `shift(-1)` 等负位移，回测会用到未来数据。
- 勿在 `populate_` 函数内用 `.iloc[-1]` 等绝对位置，模拟与回测行为不同；回调中可用绝对 `iloc`，见[策略回调](strategy-callbacks.md)。
- 勿用整列/全表统计，如 `dataframe['mean_volume'] = dataframe['volume'].mean()`，回测全表会使任意时刻含未来数据；改用 `rolling()`，如 `dataframe['volume'].rolling(<window>).mean()`。
- 勿用 `.resample('1h')`，会把周期左边界移到小时起点；改用 `.resample('1h', label='right')`。
- 勿用 `.merge()` 把长周期合并到短周期；改用 [informative 交易对](#informative-pairs) 辅助函数（普通 merge 因 date 为开盘时间易产生前视）。

!!! Tip "发现问题"
    请始终使用 [lookahead-analysis](lookahead-analysis.md) 与 [recursive-analysis](recursive-analysis.md) 辅助排查。
    它们仅帮助发现常见问题；结果为负并不保证没有上述错误。

### 信号冲突

冲突信号同时出现时（如 `'enter_long'` 与 `'exit_long'` 均为 `1`），freqtrade 不动作并忽略入场，避免刚入即出，但可能错过入场。

下列规则下，若三个相关信号中多于一个被置位，则忽略入场：

- `enter_long` 与 `exit_long`、`enter_short` 冲突
- `enter_short` 与 `exit_short`、`enter_long` 冲突

## 更多策略思路

更多示例见[策略仓库](https://github.com/freqtrade/freqtrade-strategies)。可作参考，但结果随市场、交易对变化，仅供学习，不宜直接实盘。请先对目标交易所/交易对回测，再模拟仔细评估，风险自担。

欢迎以其为灵感开发自有策略；我们也欢迎向仓库提交新策略的 Pull Request。

## 下一步

策略就绪后通常需要回测。
下一步请学习[如何使用回测](backtesting.md)。

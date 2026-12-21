# Hyperopt

本文说明如何通过寻找最优参数来调优策略，即超参数优化（Hyperopt）。机器人使用 `optuna` 包中的算法完成搜索。
搜索会占满 CPU，风扇啸叫且耗时较长。

一般而言，搜索会先随机尝试若干组参数（详见[下文](#reproducible-results)），再用 optuna 采样器（当前为 NSGAIIISampler）在超参数空间中快速寻找使[损失函数](#loss-functions)最小的组合。

Hyperopt 与回测一样需要历史数据（Hyperopt 会用不同参数反复回测）。
数据获取见 [数据下载](data-download.md)。

!!! Bug
    仅 1 个 CPU 核心时 Hyperopt 可能崩溃，见 [Issue #1133](https://github.com/freqtrade/freqtrade/issues/1133)。

!!! Note
    自 2021.4 起不必再写单独的 Hyperopt 类，可直接在策略中配置参数。
    旧方式支持至 2021.8，已于 2021.9 移除。

## 安装 Hyperopt 依赖

运行机器人本身不需要 Hyperopt 依赖；依赖较重且部分平台（如树莓派）难以编译，故默认不安装。运行 Hyperopt 前请按本节安装。

!!! Note
    Hyperopt 资源消耗大，不建议在树莓派上运行，亦不受支持。

### Docker

Docker 镜像已含 Hyperopt 依赖，无需额外操作。

### 简易安装脚本（setup.sh）/ 手动安装

```bash
source .venv/bin/activate
pip install -r requirements-hyperopt.txt
```

## Hyperopt 命令参考

--8<-- "commands/hyperopt.md"

### Hyperopt 检查清单

Hyperopt 任务与可选项检查清单

按要优化的 space，只需下列部分项：

* 使用 `space='buy'` 定义参数——优化入场信号
* 使用 `space='sell'` 定义参数——优化出场信号
* 使用 `space='enter'` 定义参数——优化入场逻辑
* 使用 `space='exit'` 定义参数——优化出场逻辑
* 使用 `space='protection'` 定义参数——优化保护机制
* 使用 `space='random_spacename'` 控制哪些参数一起优化

space 名称应与参数语义匹配。为清晰建议使用 `buy`/`sell` 或 `enter`/`exit`（技术上无强制）。

!!! Note
    `populate_indicators` 须生成各 space 可能用到的全部指标，否则 Hyperopt 无法运行。


少数情况下需创建名为 `HyperOpt` 的[嵌套类](advanced-hyperopt.md#overriding-pre-defined-spaces)并实现：

* `roi_space` — 自定义 ROI 优化（当 ROI 参数在超参数空间中的范围需与默认不同时）
* `generate_roi_table` — 自定义 ROI 表生成（当 ROI 表数值范围或步数非默认 4 步时）
* `stoploss_space` - for custom stoploss optimization (if you need the range for the stoploss parameter in the optimization hyperspace that differs from default)
* `trailing_space` — 自定义追踪止损优化（当追踪止损参数范围需与默认不同时）
* `max_open_trades_space` — 自定义 `max_open_trades` 优化（当该参数范围需与默认不同时）

!!! Tip "快速优化 ROI、止损与追踪止损"
    无需改策略即可优化 `roi`、`stoploss`、`trailing` space。

    ``` bash
    # 先准备可运行的策略。
    freqtrade hyperopt --hyperopt-loss SharpeHyperOptLossDaily --spaces roi stoploss trailing --strategy MyWorkingStrategy --config config.json -e 100
    ```

### Hyperopt 执行流程

Hyperopt 先将数据载入内存，再对每个交易对运行一次 `populate_indicators()` 生成全部指标（除非指定 `--analyze-per-epoch`）。

随后 fork 多个进程（处理器数或 `-j <n>`），反复回测并调整 `--spaces` 中的参数。

每组新参数会先执行 `populate_entry_trend()`、`populate_exit_trend()`，再按常规回测流程模拟成交。

回测结果传入[损失函数](#loss-functions)，与历史结果比较优劣。  
Hyperopt 据此选择下一轮回测的参数组合。

### 配置 Guards 与 Triggers

在策略中新增可优化参数须改两处：

* 在类级别定义待优化参数。
* 在 `populate_entry_trend()` 中用参数值替代写死的常量。

指标可分为两类：`guards` 与 `triggers`。

1. Guards 为过滤条件，例如「ADX < 10 永不入场」或「现价高于 EMA10 不入场」。
2. Triggers 在特定时刻真正触发入场，例如「EMA5 上穿 EMA10」或「收盘价触及布林下轨」。

!!! Hint "Guards 与 Triggers"
    技术上二者无区别；本文区分它们是为强调信号不宜「粘滞」。
    粘滞信号在多根 K 线上持续为真，易导致在信号末期才入场，成功率远低于信号刚出现时。

每个 epoch，Hyperopt 会选取一个 trigger 及若干 guards。

#### 出场信号优化

与入场类似，出场信号亦可优化。在下列方法中配置：

* 在类级别定义参数，命名为 `sell_*` 或显式 `space='sell'`。
* 在 `populate_exit_trend()` 中用参数值替代常量。

规则与买入信号相同。

## 示例：解开一个疑问

例如你想知道：多头入场用 MACD 交叉还是布林下轨更合适？
是否用 RSI 或 ADX 辅助决策？
若使用 RSI 或 ADX，阈值取多少？

下面用超参数优化来探索。

### 定义所用指标

先计算策略需要的指标。

``` python
class MyAwesomeStrategy(IStrategy):

    def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        """
        Generate all indicators used by the strategy
        """
        dataframe['adx'] = ta.ADX(dataframe)
        dataframe['rsi'] = ta.RSI(dataframe)
        macd = ta.MACD(dataframe)
        dataframe['macd'] = macd['macd']
        dataframe['macdsignal'] = macd['macdsignal']
        dataframe['macdhist'] = macd['macdhist']

        bollinger = ta.BBANDS(dataframe, timeperiod=20, nbdevup=2.0, nbdevdn=2.0)
        dataframe['bb_lowerband'] = bollinger['lowerband']
        dataframe['bb_middleband'] = bollinger['middleband']
        dataframe['bb_upperband'] = bollinger['upperband']
        return dataframe
```

### 可 Hyperopt 的参数

继续定义可优化参数：

```python
class MyAwesomeStrategy(IStrategy):
    buy_adx = DecimalParameter(20, 40, decimals=1, default=30.1, space="buy")
    buy_rsi = IntParameter(20, 40, default=30, space="buy")
    buy_adx_enabled = BooleanParameter(default=True, space="buy")
    buy_rsi_enabled = CategoricalParameter([True, False], default=False, space="buy")
    buy_trigger = CategoricalParameter(["bb_lower", "macd_cross_signal"], default="bb_lower", space="buy")
```

上例表示有 5 个参数需随机组合寻优。  
`buy_rsi` 为整数参数，在 20–40 间搜索，空间大小 20。  
`buy_adx` 为小数参数，20–40、1 位小数（20.1、20.2…），空间约 200。  
另有三个分类变量，前两个为 `True`/`False`。
用于开关 ADX、RSI 类 guard。
最后一个 `trigger` 选择买入触发方式。

!!! Note "参数 space 分配"
    - Parameters must either be assigned to a variable named `buy_*`, `sell_*`, `enter_*` or `exit_*` or `protection_*` - or contain have a space assigned explicitly via parameter (`space='buy'`, `space='sell'`, `space='protection'`).  
    - Parameters with conflicting assignments (e.g. `buy_adx = IntParameter(4, 24, default=14, space='sell')`) will use the explicit space assignment.  
    - If no parameter is available for a space, you'll receive the error that no space was found when running hyperopt.  
    Parameters with unclear space (e.g. `adx_period = IntParameter(4, 24, default=14)` - no explicit nor implicit space) will not be detected and will therefore be ignored.
    Spaces can also be custom named (e.g. `space='my_custom_space'`), with the only limitation that the space name cannot be `all`, `default` - and must result in a valid python identifier.

用这些参数编写买入逻辑：

```python
    def populate_entry_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        conditions = []
        # GUARDS AND TRENDS
        if self.buy_adx_enabled.value:
            conditions.append(dataframe['adx'] > self.buy_adx.value)
        if self.buy_rsi_enabled.value:
            conditions.append(dataframe['rsi'] < self.buy_rsi.value)

        # TRIGGERS
        if self.buy_trigger.value == 'bb_lower':
            conditions.append(dataframe['close'] < dataframe['bb_lowerband'])
        if self.buy_trigger.value == 'macd_cross_signal':
            conditions.append(qtpylib.crossed_above(
                dataframe['macd'], dataframe['macdsignal']
            ))

        # Check that volume is not 0
        conditions.append(dataframe['volume'] > 0)

        if conditions:
            dataframe.loc[
                reduce(lambda x, y: x & y, conditions),
                'enter_long'] = 1

        return dataframe
```

Hyperopt 将多次（`epochs`）以不同参数组合调用 `populate_entry_trend()`。  
在历史数据上根据上述函数产生的买入信号模拟入场。  
根据配置的[损失函数](#loss-functions)，Hyperopt 报告最优参数组合。

!!! Note
    The above setup expects to find ADX, RSI and Bollinger Bands in the populated indicators.
    When you want to test an indicator that isn't used by the bot currently, remember to
    add it to the `populate_indicators()` method in your strategy or hyperopt file.

## 参数类型

共有四类参数，适用场景不同。

* `IntParameter` — 整数参数，指定搜索上下界。
* `DecimalParameter` — 限定位数的小数参数（默认 3 位），多数情况优于 `RealParameter`。
* `RealParameter` — 无精度限制的浮点参数，搜索空间极大，少用。
* `CategoricalParameter` — 从预定选项中选择。
* `BooleanParameter` — `CategoricalParameter([True, False])` 简写，适合开关类参数。

### Parameter options

There are two parameter options that can help you to quickly test various ideas:

* `optimize` - when set to `False`, the parameter will not be included in optimization process. (Default: True)
* `load` - when set to `False`, results of a previous hyperopt run (in `buy_params` and `sell_params` either in your strategy or the JSON output file) will not be used as the starting value for subsequent hyperopts. The default value specified in the parameter will be used instead. (Default: True)

!!! Tip "`load=False` 对回测的影响"
    Be aware that setting the `load` option to `False` will mean backtesting will also use the default value specified in the parameter and *not* the value found through hyperoptimisation.

!!! Warning
    可 Hyperopt 的参数不能用于 `populate_indicators` - as hyperopt does not recalculate indicators for each epoch, so the starting value would be used in this case.
    Freqtrade will log a warning when the value of an optimized parameter is used during indicator calculation - the results of such an epoch would not correspond to the parameters shown for it. Either use the [`.range` functionality](#optimizing-an-indicator-parameter) or use `--analyze-per-epoch` in this case.

!!! Note "读取参数值"
    Parameter values are loaded per strategy instance.
    Always access them through the strategy instance (`self.buy_rsi.value`) - not through the class (`MyStrategy.buy_rsi.value`), which will always return the default value.

## 优化指标参数

Assuming you have a simple strategy in mind - an EMA cross strategy (2 Moving averages crossing) - and you'd like to find the ideal parameters for this strategy.
By default, we assume a stoploss of 5% - and a take-profit (`minimal_roi`) of 10% - which means freqtrade will sell the trade once 10% profit has been reached.

``` python
from pandas import DataFrame
from functools import reduce

import talib.abstract as ta

from freqtrade.strategy import (BooleanParameter, CategoricalParameter, DecimalParameter, 
                                IStrategy, IntParameter)
import freqtrade.vendor.qtpylib.indicators as qtpylib

class MyAwesomeStrategy(IStrategy):
    stoploss = -0.05
    timeframe = '15m'
    minimal_roi = {
        "0":  0.10
    }
    # Define the parameter spaces
    buy_ema_short = IntParameter(3, 50, default=5)
    buy_ema_long = IntParameter(15, 200, default=50)


    def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        """Generate all indicators used by the strategy"""
        
        # Calculate all ema_short values
        for val in self.buy_ema_short.range:
            dataframe[f'ema_short_{val}'] = ta.EMA(dataframe, timeperiod=val)
        
        # Calculate all ema_long values
        for val in self.buy_ema_long.range:
            dataframe[f'ema_long_{val}'] = ta.EMA(dataframe, timeperiod=val)
        
        return dataframe

    def populate_entry_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        conditions = []
        conditions.append(qtpylib.crossed_above(
                dataframe[f'ema_short_{self.buy_ema_short.value}'], dataframe[f'ema_long_{self.buy_ema_long.value}']
            ))

        # Check that volume is not 0
        conditions.append(dataframe['volume'] > 0)

        if conditions:
            dataframe.loc[
                reduce(lambda x, y: x & y, conditions),
                'enter_long'] = 1
        return dataframe

    def populate_exit_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        conditions = []
        conditions.append(qtpylib.crossed_above(
                dataframe[f'ema_long_{self.buy_ema_long.value}'], dataframe[f'ema_short_{self.buy_ema_short.value}']
            ))

        # Check that volume is not 0
        conditions.append(dataframe['volume'] > 0)

        if conditions:
            dataframe.loc[
                reduce(lambda x, y: x & y, conditions),
                'exit_long'] = 1
        return dataframe
```

说明：

Using `self.buy_ema_short.range` will return a range object containing all entries between the Parameters low and high value.
In this case (`IntParameter(3, 50, default=5)`), the loop would run for all numbers between 3 and 50 (`[3, 4, 5, ... 49, 50]`).
By using this in a loop, hyperopt will generate 48 new columns (`['buy_ema_3', 'buy_ema_4', ... , 'buy_ema_50']`).

Hyperopt itself will then use the selected value to create the buy and sell signals.

该策略过简未必稳定盈利，但展示了如何优化指标参数。

!!! Note
    `self.buy_ema_short.range` will act differently between hyperopt and other modes. For hyperopt, the above example may generate 48 new columns, however for all other modes (backtesting, dry/live), it will only generate the column for the selected value. You should therefore avoid using the resulting column with explicit values (values other than `self.buy_ema_short.value`).

!!! Note
    `range` property may also be used with `DecimalParameter` and `CategoricalParameter`. `RealParameter` does not provide this property due to infinite search space.

??? Hint "性能提示"
    During normal hyperopting, indicators are calculated once and supplied to each epoch, linearly increasing RAM usage as a factor of increasing cores. As this also has performance implications, there are two alternatives to reduce RAM usage

    * Move `ema_short` and `ema_long` calculations from `populate_indicators()` to `populate_entry_trend()`. Since `populate_entry_trend()` will be calculated every epoch, you don't need to use `.range` functionality.
    * hyperopt provides `--analyze-per-epoch` which will move the execution of `populate_indicators()` to the epoch process, calculating a single value per parameter per epoch instead of using the `.range` functionality. In this case, `.range` functionality will only return the actually used value.

    These alternatives will reduce RAM usage, but increase CPU usage. However, your hyperopting run will be less likely to fail due to Out Of Memory (OOM) issues.

    Whether you are using `.range` functionality or the alternatives above, you should try to use space ranges as small as possible since this will improve CPU/RAM usage.

## 优化保护机制

Freqtrade 可优化保护机制；下列仅为示例，可按需设计。

策略须以 property 返回 protections 配置列表。

``` python
from pandas import DataFrame
from functools import reduce

import talib.abstract as ta

from freqtrade.strategy import (BooleanParameter, CategoricalParameter, DecimalParameter, 
                                IStrategy, IntParameter)
import freqtrade.vendor.qtpylib.indicators as qtpylib

class MyAwesomeStrategy(IStrategy):
    stoploss = -0.05
    timeframe = '15m'
    # Define the parameter spaces
    cooldown_lookback = IntParameter(2, 48, default=5, space="protection", optimize=True)
    stop_duration = IntParameter(12, 200, default=5, space="protection", optimize=True)
    use_stop_protection = BooleanParameter(default=True, space="protection", optimize=True)


    @property
    def protections(self):
        prot = []

        prot.append({
            "method": "CooldownPeriod",
            "stop_duration_candles": self.cooldown_lookback.value
        })
        if self.use_stop_protection.value:
            prot.append({
                "method": "StoplossGuard",
                "lookback_period_candles": 24 * 3,
                "trade_limit": 4,
                "stop_duration_candles": self.stop_duration.value,
                "only_per_pair": False
            })

        return prot

    def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        # ...
        
```

运行示例：
`freqtrade hyperopt --hyperopt-loss SharpeHyperOptLossDaily --strategy MyAwesomeStrategy --spaces protection`

!!! Note
    The protection space is not part of the default space, and is only available with the Parameters Hyperopt interface, not with the legacy hyperopt interface (which required separate hyperopt files).
    Freqtrade will also automatically change the "--enable-protections" flag if the protection space is selected.

!!! Warning
    若以 property 定义 protections，配置中的保护项会被忽略。
    因此不建议在配置中再写 protections。

### Migrating from previous property setups

从旧配置迁移很简单, and can be accomplished by converting the protections entry to a property.
In simple terms, the following configuration will be converted to the below.

``` python
class MyAwesomeStrategy(IStrategy):
    protections = [
        {
            "method": "CooldownPeriod",
            "stop_duration_candles": 4
        }
    ]
```

结果

``` python
class MyAwesomeStrategy(IStrategy):
    
    @property
    def protections(self):
        return [
            {
                "method": "CooldownPeriod",
                "stop_duration_candles": 4
            }
        ]
```

随后将关心的字段改为参数即可参与优化。

### Optimizing `max_entry_position_adjustment`

`max_entry_position_adjustment` 虽非独立 space，仍可通过上文 property 方式参与 Hyperopt。

``` python
from pandas import DataFrame
from functools import reduce

import talib.abstract as ta

from freqtrade.strategy import (BooleanParameter, CategoricalParameter, DecimalParameter, 
                                IStrategy, IntParameter)
import freqtrade.vendor.qtpylib.indicators as qtpylib

class MyAwesomeStrategy(IStrategy):
    stoploss = -0.05
    timeframe = '15m'

    # Define the parameter spaces
    max_epa = CategoricalParameter([-1, 0, 1, 3, 5, 10], default=1, space="buy", optimize=True)

    @property
    def max_entry_position_adjustment(self):
        return self.max_epa.value
        

    def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        # ...
```

??? Tip "使用 `IntParameter`"
    亦可用 `IntParameter`，但 property 须显式返回 int：
    ``` python
    max_epa = IntParameter(-1, 10, default=1, space="buy", optimize=True)

    @property
    def max_entry_position_adjustment(self):
        return int(self.max_epa.value)
    ```

## 损失函数

超参数搜索需要目标，通常用损失函数（目标函数）：结果越好值应越低，越差越高。

须通过 `--hyperopt-loss <Class-name>` 或配置项 `"hyperopt_loss"` 指定。
该类应放在 `user_data/hyperopts/` 目录下的独立文件中。

当前内置损失函数包括：

* `ShortTradeDurHyperOptLoss` —（旧版默认）侧重短持仓、避免亏损。
* `OnlyProfitHyperOptLoss` — 仅考虑盈利金额。
* `SharpeHyperOptLoss` — 基于单笔收益相对标准差的 Sharpe。
* `SharpeHyperOptLossDaily` — 基于**日度**收益的 Sharpe。
* `SortinoHyperOptLoss` — 基于**下行**标准差的 Sortino。
* `SortinoHyperOptLossDaily` — 基于**日度**收益与**下行**标准差的 Sortino。
* `MaxDrawDownHyperOptLoss` — 优化最大绝对回撤。
* `MaxDrawDownRelativeHyperOptLoss` — 同时考虑最大绝对与相对回撤。
* `MaxDrawDownPerPairHyperOptLoss` — 按交易对计算盈利/回撤比，取最差者为目标，避免个别交易对拉高整体指标。
* `CalmarHyperOptLoss` — 基于收益与最大回撤的 Calmar。
* `ProfitDrawDownHyperOptLoss` — 最大化盈利并最小化回撤；可调文件内 `DRAWDOWN_MULT` 权衡回撤。
* `MultiMetricHyperOptLoss` — 多指标平衡；侧重盈利与回撤，并考虑 Profit Factor、期望比、胜率等；对成交过少的 epoch 惩罚。

自定义损失函数见 [高级 Hyperopt](advanced-hyperopt.md)。

## 运行 Hyperopt

配置完成后即可运行。组合众多，耗时较长。

强烈建议用 `screen` 或 `tmux` 防止 SSH 断连。

```bash
freqtrade hyperopt --config config.json --hyperopt-loss <hyperoptlossname> --strategy <strategyname> -e 500 --spaces all
```

`-e` 指定评估次数。Hyperopt 使用贝叶斯搜索，一次过多 epoch 未必更好；经验上 500–1000 轮后改善有限。  
`--early-stop` 为连续无改进的停止轮数，宜为总轮数的 20–30%。大于 0 且小于 20 会被置为 20。默认关闭（`--early-stop=0`）。

用不同 `--random-state` 多次运行数千轮，结果往往不同。

`--spaces all` 表示优化全部参数，可选值见下文。

!!! Note
    Hyperopt will store hyperopt results with the timestamp of the hyperopt start time.
    Reading commands (`hyperopt-list`, `hyperopt-show`) can use `--hyperopt-filename <filename>` to read and display older hyperopt results.
    You can find a list of filenames with `ls -l user_data/hyperopt_results/`.

### 运行 Hyperopt with different historical data source

使用磁盘上其他历史数据时加 `--datadir PATH`；默认 `user_data/data`。

### Running Hyperopt with a smaller test-set

用 `--timerange` 限制数据，例如一个月：`--timerange 20210101-20210201`。

Full command:

```bash
freqtrade hyperopt --strategy <strategyname> --timerange 20210101-20210201
```

### Running Hyperopt with Smaller Search Space

用 `--spaces` 缩小搜索空间；优化全部往往空间巨大。
可先只搜入场逻辑，或只优化止损/ROI 表。

合法取值：

* `all`: optimize everything (including custom spaces)
* `buy`：仅搜索买入逻辑
* `sell`：仅搜索卖出逻辑
* `enter`：仅搜索入场逻辑
* `exit`：仅搜索出场逻辑
* `roi`：仅优化 minimal_roi 表
* `stoploss`：搜索最优止损
* `trailing`：搜索最优追踪止损
* `trades`：搜索最优 max_open_trades
* `protection`：搜索保护参数（定义方式见[保护机制优化](#optimizing-protections)）
* `default`：等同 `all` 但不含 `trailing`、`trades`、`protection`
* `custom_space_name`：策略中使用的任意自定义 space
* space-separated list of any of the above values for example `--spaces roi stoploss`

未指定 `--space` 时默认搜索空间不含 `trailing`；建议在其他 space 寻优、验证并写入策略后，单独优化 `trailing`。

## 理解 Hyperopt 结果

完成后可用结果更新策略。例如：

```
Best result:

    44/100:    135 trades. Avg profit  0.57%. Total profit  0.03871918 BTC (0.7722%). Avg duration 180.4 mins. Objective: 1.94367

    # Buy hyperspace params:
    buy_params = {
        'buy_adx': 44,
        'buy_rsi': 29,
        'buy_adx_enabled': False,
        'buy_rsi_enabled': True,
        'buy_trigger': 'bb_lower'
    }
```

可这样理解：

* 最优买入触发为 `bb_lower`。
* 不应使用 ADX（`'buy_adx_enabled': False`）。
* **建议**使用 RSI（`'buy_rsi_enabled': True`），最优值 `29.0`（`'buy_rsi': 29`）

### Automatic parameter application to the strategy

When using Hyperoptable parameters, the result of your hyperopt-run will be written to a json file next to your strategy (so for `MyAwesomeStrategy.py`, the file would be `MyAwesomeStrategy.json`).  
This file is also updated when using the `hyperopt-show` sub-command, unless `--disable-param-export` is provided to either of the 2 commands.


Your strategy class can also contain these results explicitly. Simply copy hyperopt results block and paste them at class level, replacing old parameters (if any). New parameters will automatically be loaded next time strategy is executed.

Transferring your whole hyperopt result to your strategy would then look like:

```python
class MyAwesomeStrategy(IStrategy):
    # Buy hyperspace params:
    buy_params = {
        'buy_adx': 44,
        'buy_rsi': 29,
        'buy_adx_enabled': False,
        'buy_rsi_enabled': True,
        'buy_trigger': 'bb_lower'
    }
```

!!! Note
    Values in the configuration file will overwrite Parameter-file level parameters - and both will overwrite parameters within the strategy.
    The prevalence is therefore: config > parameter file > strategy `*_params` > parameter default

### Understand Hyperopt ROI results

If you are optimizing ROI (i.e. if optimization search-space contains 'all', 'default' or 'roi'), your result will look as follows and include a ROI table:

```
Best result:

    44/100:    135 trades. Avg profit  0.57%. Total profit  0.03871918 BTC (0.7722%). Avg duration 180.4 mins. Objective: 1.94367

    # ROI table:
    minimal_roi = {
        0: 0.10674,
        21: 0.09158,
        78: 0.03634,
        118: 0
    }
```

将 Hyperopt 得到的最优 ROI 表复制到策略的 `minimal_roi`，用于回测与 dry/live：

```
    # Minimal ROI designed for the strategy.
    # This attribute will be overridden if the config file contains "minimal_roi"
    minimal_roi = {
        0: 0.10674,
        21: 0.09158,
        78: 0.03634,
        118: 0
    }
```

也可写入配置文件的 `minimal_roi`。

#### Default ROI Search Space

优化 ROI 时，Freqtrade 会为你生成 `roi` 超参数空间 -- it's the hyperspace of components for the ROI tables. By default, each ROI table generated by the Freqtrade consists of 4 rows (steps). Hyperopt implements adaptive ranges for ROI tables with ranges for values in the ROI steps that depend on the timeframe used. By default the values vary in the following ranges (for some of the most used timeframes, values are rounded to 3 digits after the decimal point):

| # step | 1m     |               | 5m       |             | 1h         |               | 1d           |               |
| ------ | ------ | ------------- | -------- | ----------- | ---------- | ------------- | ------------ | ------------- |
| 1      | 0      | 0.011...0.119 | 0        | 0.03...0.31 | 0          | 0.068...0.711 | 0            | 0.121...1.258 |
| 2      | 2...8  | 0.007...0.042 | 10...40  | 0.02...0.11 | 120...480  | 0.045...0.252 | 2880...11520 | 0.081...0.446 |
| 3      | 4...20 | 0.003...0.015 | 20...100 | 0.01...0.04 | 240...1200 | 0.022...0.091 | 5760...28800 | 0.040...0.162 |
| 4      | 6...44 | 0.0           | 30...220 | 0.0         | 360...2640 | 0.0           | 8640...63360 | 0.0           |

These ranges should be sufficient in most cases. The minutes in the steps (ROI dict keys) are scaled linearly depending on the timeframe used. The ROI values in the steps (ROI dict values) are scaled logarithmically depending on the timeframe used.

If you have the `generate_roi_table()` and `roi_space()` methods in your custom hyperopt, remove them in order to utilize these adaptive ROI tables and the ROI hyperoptimization space generated by Freqtrade by default.

Override the `roi_space()` method if you need components of the ROI tables to vary in other ranges. Override the `generate_roi_table()` and `roi_space()` methods and implement your own custom approach for generation of the ROI tables during hyperoptimization if you need a different structure of the ROI tables or other amount of rows (steps).

A sample for these methods can be found in the [overriding pre-defined spaces section](advanced-hyperopt.md#overriding-pre-defined-spaces).

!!! Note "缩小搜索空间"
    为缩小空间，小数默认限 3 位 (a precision of 0.001). This is usually sufficient, every value more precise than this will usually result in overfitted results. You can however [overriding pre-defined spaces](advanced-hyperopt.md#overriding-pre-defined-spaces) to change this to your needs.

### Understand Hyperopt Stoploss results

If you are optimizing stoploss values (i.e. if optimization search-space contains 'all', 'default' or 'stoploss'), your result will look as follows and include stoploss:

```
Best result:

    44/100:    135 trades. Avg profit  0.57%. Total profit  0.03871918 BTC (0.7722%). Avg duration 180.4 mins. Objective: 1.94367

    # Buy hyperspace params:
    buy_params = {
        'buy_adx': 44,
        'buy_rsi': 29,
        'buy_adx_enabled': False,
        'buy_rsi_enabled': True,
        'buy_trigger': 'bb_lower'
    }

    stoploss: -0.27996
```

将 Hyperopt 得到的最优止损复制到策略 `stoploss` in backtesting and for live trades/dry-run, copy-paste it as the value of the `stoploss` attribute of your custom strategy:

``` python
    # Optimal stoploss designed for the strategy
    # This attribute will be overridden if the config file contains "stoploss"
    stoploss = -0.27996
```

As stated in the comment, you can also use it as the value of the `stoploss` setting in the configuration file.

#### Default Stoploss Search Space

If you are optimizing stoploss values, Freqtrade creates the 'stoploss' optimization hyperspace for you. By default, the stoploss values in that hyperspace vary in the range -0.35...-0.02, which is sufficient in most cases.

If you have the `stoploss_space()` method in your custom hyperopt file, remove it in order to utilize Stoploss hyperoptimization space generated by Freqtrade by default.

Override the `stoploss_space()` method and define the desired range in it if you need stoploss values to vary in other range during hyperoptimization. A sample for this method can be found in the [overriding pre-defined spaces section](advanced-hyperopt.md#overriding-pre-defined-spaces).

!!! Note "缩小搜索空间"
    为缩小空间，小数默认限 3 位 (a precision of 0.001). This is usually sufficient, every value more precise than this will usually result in overfitted results. You can however [overriding pre-defined spaces](advanced-hyperopt.md#overriding-pre-defined-spaces) to change this to your needs.

### Understand Hyperopt Trailing Stop results

If you are optimizing trailing stop values (i.e. if optimization search-space contains 'all' or 'trailing'), your result will look as follows and include trailing stop parameters:

```
Best result:

    45/100:    606 trades. Avg profit  1.04%. Total profit  0.31555614 BTC ( 630.48%). Avg duration 150.3 mins. Objective: -1.10161

    # Trailing stop:
    trailing_stop = True
    trailing_stop_positive = 0.02001
    trailing_stop_positive_offset = 0.06038
    trailing_only_offset_is_reached = True
```

将 Hyperopt 得到的最优追踪止损参数复制到策略 in backtesting and for live trades/dry-run, copy-paste them as the values of the corresponding attributes of your custom strategy:

``` python
    # Trailing stop
    # These attributes will be overridden if the config file contains corresponding values.
    trailing_stop = True
    trailing_stop_positive = 0.02001
    trailing_stop_positive_offset = 0.06038
    trailing_only_offset_is_reached = True
```

As stated in the comment, you can also use it as the values of the corresponding settings in the configuration file.

#### Default Trailing Stop Search Space

If you are optimizing trailing stop values, Freqtrade creates the 'trailing' optimization hyperspace for you. By default, the `trailing_stop` parameter is always set to True in that hyperspace, the value of the `trailing_only_offset_is_reached` vary between True and False, the values of the `trailing_stop_positive` and `trailing_stop_positive_offset` parameters vary in the ranges 0.02...0.35 and 0.01...0.1 correspondingly, which is sufficient in most cases.

Override the `trailing_space()` method and define the desired range in it if you need values of the trailing stop parameters to vary in other ranges during hyperoptimization. A sample for this method can be found in the [overriding pre-defined spaces section](advanced-hyperopt.md#overriding-pre-defined-spaces).

!!! Note "缩小搜索空间"
    为缩小空间，小数默认限 3 位 (a precision of 0.001). This is usually sufficient, every value more precise than this will usually result in overfitted results. You can however [overriding pre-defined spaces](advanced-hyperopt.md#overriding-pre-defined-spaces) to change this to your needs.

### Reproducible results

寻优先随机尝试若干组（当前 30 组） in the hyperspace of parameters, random Hyperopt epochs. These random epochs are marked with an asterisk character (`*`) in the first column in the Hyperopt output.

The initial state for generation of these random values (random state) is controlled by the value of the `--random-state` command line option. You can set it to some arbitrary value of your choice to obtain reproducible results.

If you have not set this value explicitly in the command line options, Hyperopt seeds the random state with some random value for you. The random state value for each Hyperopt run is shown in the log, so you can copy and paste it into the `--random-state` command line option to repeat the set of the initial random epochs used.

If you have not changed anything in the command line options, configuration, timerange, Strategy and Hyperopt classes, historical data and the Loss Function -- you should obtain same hyper-optimization results with same random state value used.

## 输出格式

默认 Hyperopt 彩色打印结果 -- epochs with positive profit are printed in the green color. This highlighting helps you find epochs that can be interesting for later analysis. Epochs with zero total profit or with negative profits (losses) are printed in the normal color. If you do not need colorization of results (for instance, when you are redirecting hyperopt output to a file) you can switch colorization off by specifying the `--no-color` option in the command line.

You can use the `--print-all` command line option if you would like to see all results in the hyperopt output, not only the best ones. When `--print-all` is used, current best results are also colorized by default -- they are printed in bold (bright) style. This can also be switched off with the `--no-color` command line option.

!!! Note "Windows and color output"
    Windows does not support color-output natively, therefore it is automatically disabled. To have color-output for hyperopt running under windows, please consider using WSL.

## 仓位叠加与取消最大持仓限制

In some situations, you may need to run Hyperopt (and Backtesting) with the `--eps`/`--enable-position-staking` argument, or you may need to set `max_open_trades` to a very high number to disable the limit on the number of open trades.

默认 Hyperopt 模拟 live/dry 行为, where only one
open trade per pair is allowed. The total number of trades open for all pairs
is also limited by the `max_open_trades` setting. During Hyperopt/Backtesting this may lead to
potential trades being hidden (or masked) by already open trades.

The `--eps`/`--enable-position-stacking` argument allows emulation of buying the same pair multiple times.
Using `--max-open-trades` with a very high number will disable the limit on the number of open trades.

!!! Note
    Dry/live runs will **NOT** use position stacking - therefore it does make sense to also validate the strategy without this as it's closer to reality.

You can also enable position stacking in the configuration file by explicitly setting
`"position_stacking"=true`.

## 内存不足

Hyperopt 占用大量内存 (the complete data needs to be in memory once per parallel backtesting process), it's likely that you run into "out of memory" errors.
To combat these, you have multiple options:

* Reduce the amount of pairs.
* Reduce the timerange used (`--timerange <timerange>`).
* Avoid using `--timeframe-detail` (this loads a lot of additional data into memory).
* Reduce the number of parallel processes (`-j <n>`).
* Increase the memory of your machine.
* Use `--analyze-per-epoch` if you're using a lot of parameters with `.range` functionality.


## 提示：目标在该点已被评估过

若出现 `The objective has been evaluated at this point before.` - then this is a sign that your space has been exhausted, or is close to that.
Basically all points in your space have been hit (or a local minima has been hit) - and hyperopt does no longer find points in the multi-dimensional space it did not try yet.
Freqtrade tries to counter the "local minima" problem by using new, randomized points in this case.

Example:

``` python
buy_ema_short = IntParameter(5, 20, default=10, space="buy", optimize=True)
# This is the only parameter in the buy space
```

The `buy_ema_short` space has 15 possible values (`5, 6, ... 19, 20`). If you now run hyperopt for the buy space, hyperopt will only have 15 values to try before running out of options.
Your epochs should therefore be aligned to the possible values - or you should be ready to interrupt a run if you norice a lot of `The objective has been evaluated at this point before.` warnings.

## 查看 Hyperopt 结果详情

运行足够 epoch 后，可用 `hyperopt-list`/`hyperopt-show` 查看 for analysis, select only best or profitable once, and show the details for any of the epochs previously evaluated. This can be done with the `hyperopt-list` and `hyperopt-show` sub-commands. The usage of these sub-commands is described in the [Utils](utils.md#list-hyperopt-results) chapter.

## 从策略输出调试信息

策略调试信息请用 `logging` 模块输出。 By default, Freqtrade will output all messages with a level of `INFO` or higher. 


``` python
import logging


logger = logging.getLogger(__name__)


class MyAwesomeStrategy(IStrategy):
    ...

    def populate_entry_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        logger.info("This is a debug message")
        ...

```

!!! Note "使用 print"
    除非 `-j 1` 关闭并行，`print()` 输出不会出现在 Hyperopt 日志中。 
    建议使用 `logging` 模块。

## 校验回测结果

将优化结果写入策略后应回测验证 this strategy to make sure everything is working as expected.

要与 Hyperopt 结果一致，回测须使用相同配置与 timerange 等 (number of trades, their durations, profit, etc.) as during Hyperopt, please use the same configuration and parameters (timerange, timeframe, ...) used for hyperopt for Backtesting.

### 为什么回测结果与 Hyperopt 不一致？

若不一致，请检查：

* You may have added parameters to hyperopt in `populate_indicators()` where they will be calculated only once **for all epochs**. If you are, for example, trying to optimise multiple SMA timeperiod values, the hyperoptable timeperiod parameter should be placed in `populate_entry_trend()` which is calculated every epoch. See [Optimizing an indicator parameter](https://www.freqtrade.io/en/stable/hyperopt/#optimizing-an-indicator-parameter).
* If you have disabled the auto-export of hyperopt parameters into the JSON parameters file, double-check to make sure you transferred all hyperopted values into your strategy correctly.
* Check the logs to verify what parameters are being set and what values are being used.
* Pay special care to the stoploss, max_open_trades and trailing stoploss parameters, as these are often set in configuration files, which override changes to the strategy. Check the logs of your backtest to ensure that there were no parameters inadvertently set by the configuration (like `stoploss`, `max_open_trades` or `trailing_stop`).
* Verify that you do not have an unexpected parameters JSON file overriding the parameters or the default hyperopt settings in your strategy.
* Verify that any protections that are enabled in backtesting are also enabled when hyperopting, and vice versa. When using `--space protection`, protections are auto-enabled for hyperopting.

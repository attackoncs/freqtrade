# 高级 Hyperopt

本页说明一些高级 Hyperopt 主题，编写自定义超参损失类或覆盖搜索空间时，可能比创建普通 hyperoptimization 类需要更高的编码能力与 Python 基础。

## 创建并使用自定义损失函数

要使用自定义损失函数类，须在自定义 hyperopt 损失类中定义函数 `hyperopt_loss_function`。
如下示例中，须在 hyperopt 命令行添加 `--hyperopt-loss SuperDuperHyperOptLoss` 才会使用该函数。

下方示例与默认 Hyperopt 损失实现相同。完整示例见 [userdata/hyperopts](https://github.com/freqtrade/freqtrade/blob/develop/freqtrade/templates/sample_hyperopt_loss.py)。

``` python
from datetime import datetime
from typing import Any, Dict

from pandas import DataFrame

from freqtrade.constants import Config
from freqtrade.optimize.hyperopt import IHyperOptLoss

TARGET_TRADES = 600
EXPECTED_MAX_PROFIT = 3.0
MAX_ACCEPTED_TRADE_DURATION = 300

class SuperDuperHyperOptLoss(IHyperOptLoss):
    """
    Defines the default loss function for hyperopt
    """

    @staticmethod
    def hyperopt_loss_function(
        *,
        results: DataFrame,
        trade_count: int,
        min_date: datetime,
        max_date: datetime,
        config: Config,
        processed: dict[str, DataFrame],
        backtest_stats: dict[str, Any],
        starting_balance: float,
        **kwargs,
    ) -> float:
        """
        Objective function, returns smaller number for better results
        This is the legacy algorithm (used until now in freqtrade).
        Weights are distributed as follows:
        * 0.4 to trade duration
        * 0.25: Avoiding trade loss
        * 1.0 to total profit, compared to the expected value (`EXPECTED_MAX_PROFIT`) defined above
        """
        total_profit = results['profit_ratio'].sum()
        trade_duration = results['trade_duration'].mean()

        trade_loss = 1 - 0.25 * exp(-(trade_count - TARGET_TRADES) ** 2 / 10 ** 5.8)
        profit_loss = max(0, 1 - total_profit / EXPECTED_MAX_PROFIT)
        duration_loss = 0.4 * min(trade_duration / MAX_ACCEPTED_TRADE_DURATION, 1)
        result = trade_loss + profit_loss + duration_loss
        return result
```

当前参数为：

* `results`：包含成交结果的 DataFrame。  
    可用列（对应带 `--export trades` 回测输出文件）：  
    `pair, profit_ratio, profit_abs, open_date, open_rate, fee_open, close_date, close_rate, fee_close, amount, trade_duration, is_open, exit_reason, stake_amount, min_rate, max_rate, stop_loss_ratio, stop_loss_abs`
* `trade_count`：成交笔数（等同于 `len(results)`）
* `min_date`：所用时间范围起始日期
* `min_date`：所用时间范围结束日期
* `config`：所用 Config 对象（注意：属于 hyperopt 空间的策略相关参数未必在此全部更新）。
* `processed`：以交易对为键、回测用 DataFrame 为值的字典。
* `backtest_stats`：与回测文件「strategy」子结构相同格式的统计。可用字段见 `optimize_reports.py` 中 `generate_strategy_stats()`。
* `starting_balance`：回测起始余额。

该函数须返回浮点数（`float`）。数值越小表示结果越好。权重与平衡由您自行决定。

!!! Note
    每个 epoch 调用一次——请尽量优化实现，避免不必要拖慢 hyperopt。

!!! Note "`*args` 与 `**kwargs`"
    请在接口中保留 `*args` 与 `**kwargs`，以便未来扩展。

## 覆盖预定义空间

要覆盖预定义空间（`roi_space`、`generate_roi_table`、`stoploss_space`、`trailing_space`、`max_open_trades_space`），定义名为 Hyperopt 的嵌套类并按如下定义所需空间：

```python
from freqtrade.optimize.space import Categorical, Dimension, Integer, SKDecimal

class MyAwesomeStrategy(IStrategy):
    class HyperOpt:
        # Define a custom stoploss space.
        def stoploss_space():
            return [SKDecimal(-0.05, -0.01, decimals=3, name='stoploss')]

        # Define custom ROI space
        def roi_space() -> List[Dimension]:
            return [
                Integer(10, 120, name='roi_t1'),
                Integer(10, 60, name='roi_t2'),
                Integer(10, 40, name='roi_t3'),
                SKDecimal(0.01, 0.04, decimals=3, name='roi_p1'),
                SKDecimal(0.01, 0.07, decimals=3, name='roi_p2'),
                SKDecimal(0.01, 0.20, decimals=3, name='roi_p3'),
            ]

        def generate_roi_table(params: Dict) -> dict[int, float]:

            roi_table = {}
            roi_table[0] = params['roi_p1'] + params['roi_p2'] + params['roi_p3']
            roi_table[params['roi_t3']] = params['roi_p1'] + params['roi_p2']
            roi_table[params['roi_t3'] + params['roi_t2']] = params['roi_p1']
            roi_table[params['roi_t3'] + params['roi_t2'] + params['roi_t1']] = 0

            return roi_table

        def trailing_space() -> List[Dimension]:
            # All parameters here are mandatory, you can only modify their type or the range.
            return [
                # Fixed to true, if optimizing trailing_stop we assume to use trailing stop at all times.
                Categorical([True], name='trailing_stop'),

                SKDecimal(0.01, 0.35, decimals=3, name='trailing_stop_positive'),
                # 'trailing_stop_positive_offset' should be greater than 'trailing_stop_positive',
                # so this intermediate parameter is used as the value of the difference between
                # them. The value of the 'trailing_stop_positive_offset' is constructed in the
                # generate_trailing_params() method.
                # This is similar to the hyperspace dimensions used for constructing the ROI tables.
                SKDecimal(0.001, 0.1, decimals=3, name='trailing_stop_positive_offset_p1'),

                Categorical([True, False], name='trailing_only_offset_is_reached'),
        ]

        # Define a custom max_open_trades space
        def max_open_trades_space() -> List[Dimension]:
            return [
                Integer(-1, 10, name='max_open_trades'),
            ]
```

!!! Note
    所有覆盖均为可选，可按需组合。

## 动态参数

参数也可动态定义，但须在调用 [`bot_start()` 回调](strategy-callbacks.md#bot-start) 后对实例可用。

``` python

class MyAwesomeStrategy(IStrategy):

    def bot_start(self, **kwargs) -> None:
        self.buy_adx = IntParameter(20, 30, default=30, optimize=True)

    # ...
```

!!! Warning
    如此创建的参数不会出现在 `list-strategies` 的参数计数中。

## 覆盖 Base estimator

可在 Hyperopt 子类中实现 `generate_estimator()` 以定义自己的 optuna 采样器。

```python
class MyAwesomeStrategy(IStrategy):
    class HyperOpt:
        def generate_estimator(dimensions: List['Dimension'], **kwargs):
            return "NSGAIIISampler"

```

可选值为 "NSGAIISampler"、"TPESampler"、"GPSampler"、"CmaEsSampler"、"NSGAIIISampler"、"QMCSampler" 之一（详见 [optuna-samplers 文档](https://optuna.readthedocs.io/en/stable/reference/samplers/index.html)），或「继承自 `optuna.samplers.BaseSampler` 的类的实例」。

例如可研究 optunahub 中的其他 Sampler。

!!! Note
    可提供自定义 estimator，但研究与理解可行参数及选用哪种由用户负责。
    若不确定，最好使用默认之一（`"NSGAIIISampler"` 已证较通用）且不传额外参数。

??? Example "使用 Optunahub 的 `AutoSampler`"

    [AutoSampler 文档](https://hub.optuna.org/samplers/auto_sampler/)
    
    安装依赖 
    ``` bash
    pip install optunahub cmaes torch scipy
    ```
    在策略中实现 `generate_estimator()`

    ``` python
    # ...
    from freqtrade.strategy.interface import IStrategy
    from typing import List
    import optunahub
    # ... 

    class my_strategy(IStrategy):
        class HyperOpt:
            def generate_estimator(dimensions: List["Dimension"], **kwargs):
                if "random_state" in kwargs.keys():
                    return optunahub.load_module("samplers/auto_sampler").AutoSampler(seed=kwargs["random_state"])
                else:
                    return optunahub.load_module("samplers/auto_sampler").AutoSampler()

    ```

     obviously 对 optuna 支持的其他 Sampler 也可同样处理。

## 空间选项

对于额外空间，scikit-optimize（结合 Freqtrade）提供以下空间类型：

* `Categorical`——从类别列表选取（如 `Categorical(['a', 'b', 'c'], name="cat")`）
* `Integer`——从整数范围选取（如 `Integer(1, 10, name='rsi')`）
* `SKDecimal`——从有限精度小数范围选取（如 `SKDecimal(0.1, 0.5, decimals=3, name='adx')`）。*仅 freqtrade 提供*。
* `Real`——全精度小数范围（如 `Real(0.1, 0.5, name='adx')`

可从 `freqtrade.optimize.space` 导入，`Categorical`、`Integer`、`Real` 仅为对应 scikit-optimize 空间的别名。`SKDecimal` 由 freqtrade 提供以加速优化。

``` python
from freqtrade.optimize.space import Categorical, Dimension, Integer, SKDecimal, Real  # noqa
```

!!! Hint "SKDecimal 与 Real"
    几乎在所有情况下建议使用 `SKDecimal` 而非 `Real`。Real 提供全精度（约 16 位小数），很少需要，且会导致 hyperopt 时间过长。

    假设较小空间（`SKDecimal(0.10, 0.15, decimals=2, name='xxx')`）——SKDecimal 有 5 个取值（`[0.10, 0.11, 0.12, 0.13, 0.14, 0.15]`）。

    对应 Real `Real(0.10, 0.15 name='xxx')` 则可能性几乎无限（`[0.10, 0.010000000001, ...]`）。

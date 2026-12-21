# 强化学习

!!! Note "安装体积"
    强化学习依赖包含 `torch` 等大型包，须在 `./setup.sh -i` 时对「是否安装 freqai-rl 依赖（约额外 700MB）[y/N]？」回答「y」。
    使用 Docker 的用户应选用带 `_freqairl` 后缀的镜像。

## 背景与术语

### 什么是 RL，FreqAI 为何需要它？

强化学习涉及两个重要组件：*智能体（agent）* 与训练 *环境（environment）*。智能体训练时逐根 K 线遍历历史数据，每步在动作集中择一：多头入场、多头出场、空头入场、空头出场、中性。环境跟踪这些动作的表现，并按用户自定义的 `calculate_reward()` 给予奖励（我们提供默认奖励供扩展，[见此处](#creating-a-custom-reward-function)）。奖励用于训练神经网络权重。

FreqAI 强化学习实现的另一要点是 *状态* 信息：每步向网络输入当前盈亏、当前持仓、当前持仓时长等。训练环境中用于训练智能体，模拟/实盘中用于强化（回测中不可用）。*FreqAI + Freqtrade 与该强化机制高度契合，因实盘部署中这些信息 readily available。*

强化学习是 FreqAI 的自然延伸，增加分类器/回归器难以匹敌的自适应与市场反应层。但分类器/回归器在稳健预测等方面有 RL 不具备的优势。训练不当的 RL 智能体可能通过「作弊」「窍门」最大化奖励却不真正盈利。因此 RL 更复杂，对理解力的要求高于常规分类器/回归器。

### RL 接口

当前框架通过通用「预测模型」文件暴露训练环境，即用户继承的 `BaseReinforcementLearner`（如 `freqai/prediction_models/ReinforcementLearner`）。用户类内可通过 `MyRLEnv` 使用并定制 RL 环境（[见下](#creating-a-custom-reward-function)）。

我们预期多数用户把精力放在 `calculate_reward()` 的创意设计（[见此处](#creating-a-custom-reward-function)），其余环境不动；也有用户完全不碰环境，只调配置与 FreqAI 已有特征工程；进阶用户可完全自建模型类。

框架基于 stable_baselines3（torch）与 OpenAI gym 的基础环境类。模型类相对隔离，竞争者库较易接入。环境继承 `gym.Env`，切换库需编写全新环境。

### 重要注意事项

如上所述，智能体在人工交易「环境」中「训练」。该环境看似与 Freqtrade 回测相似，但 *并非* 相同；RL 训练环境更简化，不包含 `custom_exit`、`custom_stoploss`、杠杆控制等复杂策略逻辑。RL 环境是市场的「原始」表征，智能体自由学习由 `calculate_reward()` 约束的策略（含止损、止盈等）。须牢记训练环境与真实世界不一致。

## 运行强化学习

搭建与运行 RL 模型与回归器/分类器相同。命令行须定义 `--freqaimodel` 与 `--strategy`：

```bash
freqtrade trade --freqaimodel ReinforcementLearner --strategy MyRLStrategy --config config.json
```

`ReinforcementLearner` 使用 `freqai/prediction_models/ReinforcementLearner` 模板（或 `user_data/freqaimodels` 中自定义）。策略侧与典型回归器相同，基于 `feature_engineering_*` 做 [特征工程](freqai-feature-engineering.md)。差异在目标：RL 不需要标签，但 FreqAI 要求在动作列设默认（中性）值：

```python
    def set_freqai_targets(self, dataframe, **kwargs) -> DataFrame:
        """
        *Only functional with FreqAI enabled strategies*
        Required function to set the targets for the model.
        All targets must be prepended with `&` to be recognized by the FreqAI internals.

        More details about feature engineering available:

        https://www.freqtrade.io/en/stable/freqai-feature-engineering

        :param df: strategy dataframe which will receive the targets
        usage example: dataframe["&-target"] = dataframe["close"].shift(-1) / dataframe["close"]
        """
        # For RL, there are no direct targets to set. This is filler (neutral)
        # until the agent sends an action.
        dataframe["&-action"] = 0
        return dataframe
```

与典型回归器大部分相同，但策略须把原始价格传给智能体，使训练环境可访问原始 OHLCV：

```python
    def feature_engineering_standard(self, dataframe: DataFrame, **kwargs) -> DataFrame:
        # The following features are necessary for RL models
        dataframe[f"%-raw_close"] = dataframe["close"]
        dataframe[f"%-raw_open"] = dataframe["open"]
        dataframe[f"%-raw_high"] = dataframe["high"]
        dataframe[f"%-raw_low"] = dataframe["low"]
    return dataframe
```

没有显式「标签」，须赋值 `&-action` 列，在 `populate_entry/exit_trends()` 中含智能体动作。本例中性动作为 0，须与环境一致。FreqAI 提供两种环境，均以 0 为中性动作。

用户理解无需设标签后，会明白智能体自行决定入场出场，策略构建较简单。入场/出场信号来自智能体的整数，策略中直接用于决策：

```python
    def populate_entry_trend(self, df: DataFrame, metadata: dict) -> DataFrame:

        enter_long_conditions = [df["do_predict"] == 1, df["&-action"] == 1]

        if enter_long_conditions:
            df.loc[
                reduce(lambda x, y: x & y, enter_long_conditions), ["enter_long", "enter_tag"]
            ] = (1, "long")

        enter_short_conditions = [df["do_predict"] == 1, df["&-action"] == 3]

        if enter_short_conditions:
            df.loc[
                reduce(lambda x, y: x & y, enter_short_conditions), ["enter_short", "enter_tag"]
            ] = (1, "short")

        return df

    def populate_exit_trend(self, df: DataFrame, metadata: dict) -> DataFrame:
        exit_long_conditions = [df["do_predict"] == 1, df["&-action"] == 2]
        if exit_long_conditions:
            df.loc[reduce(lambda x, y: x & y, exit_long_conditions), "exit_long"] = 1

        exit_short_conditions = [df["do_predict"] == 1, df["&-action"] == 4]
        if exit_short_conditions:
            df.loc[reduce(lambda x, y: x & y, exit_short_conditions), "exit_short"] = 1

        return df
```

`&-action` 取决于所选环境。上例为 5 动作：0 中性，1 做多入场，2 平多，3 做空入场，4 平空。

## 配置强化学习器

须在 `freqai` 配置中存在下列字典：

```json
        "rl_config": {
            "train_cycles": 25,
            "add_state_info": true,
            "max_trade_duration_candles": 300,
            "max_training_drawdown_pct": 0.02,
            "cpu_count": 8,
            "model_type": "PPO",
            "policy_type": "MlpPolicy",
            "model_reward_parameters": {
                "rr": 1,
                "profit_aim": 0.025
            }
        }
```

参数详情见 [此处](freqai-parameter-table.md)。`train_cycles` 决定智能体在人工环境中遍历 K 线数据训练权重的次数。`model_type` 从 [stable_baselines](https://stable-baselines3.readthedocs.io/en/master/)（外部链接）选择模型。

!!! Note
    若试验 `continual_learning`，应在主 `freqai` 配置字典中设为 `true`，使 RL 库从上一模型最终状态继续训练，而非每次再训练从零开始。

!!! Note
    通用 `model_training_parameters` 字典应包含对应 `model_type` 的全部超参。例如 `PPO` 参数见 [此处](https://stable-baselines3.readthedocs.io/en/master/modules/ppo.html)。

## 创建自定义奖励函数

!!! danger "非生产用途"
    警告！
    Freqtrade 源码附带的奖励函数为功能展示，用于尽可能多测试环境控制能力，并针对小机器快速运行。这是基准，*不是*实盘用途。须自行实现 `custom_reward()` 或使用源码外其他用户模板。

修改策略与预测模型时，会迅速发现 RL 与回归器/分类器的差异：策略不设目标（无标签），而在 `MyRLEnv` 内设置 `calculate_reward()`（见下）。`prediction_models/ReinforcementLearner.py` 提供默认 `calculate_reward()` 演示构建块，*非*生产设计。用户*必须*自建 RL 模型类或使用外部预构建类并存于 `user_data/freqaimodels`。市场创意理论在 `calculate_reward()` 中表达，例如盈利奖励、亏损惩罚，或鼓励开仓、惩罚久仓等。下为例示计算方式：

!!! note "提示"
    最佳奖励函数应连续可微且尺度合理。对罕见事件单次巨额负惩罚不宜，网络难以学习；宜对常见事件小额负惩罚以加快学习。还可让奖惩随严重程度按线性/指数缩放，例如随持仓时长缓慢加大惩罚，优于单时点巨额惩罚。

```python
from freqtrade.freqai.prediction_models.ReinforcementLearner import ReinforcementLearner
from freqtrade.freqai.RL.Base5ActionRLEnv import Actions, Base5ActionRLEnv, Positions


class MyCoolRLModel(ReinforcementLearner):
    """
    User created RL prediction model.

    Save this file to `freqtrade/user_data/freqaimodels`

    then use it with:

    freqtrade trade --freqaimodel MyCoolRLModel --config config.json --strategy SomeCoolStrat

    Here the users can override any of the functions
    available in the `IFreqaiModel` inheritance tree. Most importantly for RL, this
    is where the user overrides `MyRLEnv` (see below), to define custom
    `calculate_reward()` function, or to override any other parts of the environment.

    This class also allows users to override any other part of the IFreqaiModel tree.
    For example, the user can override `def fit()` or `def train()` or `def predict()`
    to take fine-tuned control over these processes.

    Another common override may be `def data_cleaning_predict()` where the user can
    take fine-tuned control over the data handling pipeline.
    """
    class MyRLEnv(Base5ActionRLEnv):
        """
        User made custom environment. This class inherits from BaseEnvironment and gym.Env.
        Users can override any functions from those parent classes. Here is an example
        of a user customized `calculate_reward()` function.

        Warning!
        This is function is a showcase of functionality designed to show as many possible
        environment control features as possible. It is also designed to run quickly
        on small computers. This is a benchmark, it is *not* for live production.
        """
        def calculate_reward(self, action: int) -> float:
            # first, penalize if the action is not valid
            if not self._is_valid(action):
                return -2
            pnl = self.get_unrealized_profit()

            factor = 100

            pair = self.pair.replace(':', '')

            # you can use feature values from dataframe
            # Assumes the shifted RSI indicator has been generated in the strategy.
            rsi_now = self.raw_features[f"%-rsi-period_10_shift-1_{pair}_"
                            f"{self.config['timeframe']}"].iloc[self._current_tick]

            # reward agent for entering trades
            if (action in (Actions.Long_enter.value, Actions.Short_enter.value)
                    and self._position == Positions.Neutral):
                if rsi_now < 40:
                    factor = 40 / rsi_now
                else:
                    factor = 1
                return 25 * factor

            # discourage agent from not entering trades
            if action == Actions.Neutral.value and self._position == Positions.Neutral:
                return -1
            max_trade_duration = self.rl_config.get('max_trade_duration_candles', 300)
            trade_duration = self._current_tick - self._last_trade_tick
            if trade_duration <= max_trade_duration:
                factor *= 1.5
            elif trade_duration > max_trade_duration:
                factor *= 0.5
            # discourage sitting in position
            if self._position in (Positions.Short, Positions.Long) and \
            action == Actions.Neutral.value:
                return -1 * trade_duration / max_trade_duration
            # close long
            if action == Actions.Long_exit.value and self._position == Positions.Long:
                if pnl > self.profit_aim * self.rr:
                    factor *= self.rl_config['model_reward_parameters'].get('win_reward_factor', 2)
                return float(pnl * factor)
            # close short
            if action == Actions.Short_exit.value and self._position == Positions.Short:
                if pnl > self.profit_aim * self.rr:
                    factor *= self.rl_config['model_reward_parameters'].get('win_reward_factor', 2)
                return float(pnl * factor)
            return 0.
```

## 使用 Tensorboard

RL 模型适合跟踪训练指标。FreqAI 集成 Tensorboard，可跨币种与再训练跟踪训练与评估表现。启动命令：

```bash
tensorboard --logdir user_data/models/unique-id
```

`unique-id` 为 `freqai` 配置中的 `identifier`。须在独立 shell 运行，浏览器访问 127.0.0.1:6006（Tensorboard 默认端口）。

![tensorboard](assets/tensorboard.jpg)

## 自定义日志

FreqAI 提供内置回合摘要日志 `self.tensorboard_log`，可向 Tensorboard 添加自定义信息。默认环境内每步调用一次记录智能体动作；单回合所有步累计值在回合结束时上报，随后指标清零以备下一回合。

`self.tensorboard_log` 也可在环境任意处使用，例如在 `calculate_reward` 中统计奖励各部分调用频率：

```python
    class MyRLEnv(Base5ActionRLEnv):
        """
        User made custom environment. This class inherits from BaseEnvironment and gym.Env.
        Users can override any functions from those parent classes. Here is an example
        of a user customized `calculate_reward()` function.
        """
        def calculate_reward(self, action: int) -> float:
            if not self._is_valid(action):
                self.tensorboard_log("invalid")
                return -2

```

!!! Note
    `self.tensorboard_log()` 用于跟踪递增对象（事件、动作）。若关注浮点事件，可作为第二参数传入，如 `self.tensorboard_log("float_metric1", 0.23)`，此时不累加。

## 选择基础环境

FreqAI 提供三种基础环境：`Base3ActionRLEnvironment`、`Base4ActionEnvironment`、`Base5ActionEnvironment`。名称表示智能体可选 3、4 或 5 种动作。`Base3ActionEnvironment` 最简单：持有、多、空；也可用于仅多头机器人（自动遵循策略 `can_short`），多为入场、空为出场。`Base4ActionEnvironment` 可多入场、空入场、中性持有或平仓。`Base5ActionEnvironment` 与 Base4 类似，但将平多、平空分为两个动作。环境选择带来的主要变化：

* `calculate_reward` 中可用动作
* 用户策略消费的动作

FreqAI 提供的环境均继承与动作/持仓无关的 `BaseEnvironment`。架构便于定制；最简单是 `calculate_reward()`（[见此处](#creating-a-custom-reward-function)），也可在预测模型文件的 `MyRLEnv` 中覆盖环境内任意函数，或进阶时从 `BaseEnvironment` 全新继承。

!!! Note
    仅 `Base3ActionRLEnv` 可做仅多头训练/交易（策略设 `can_short = False`）。

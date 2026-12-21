# 运行 FreqAI

训练并部署自适应机器学习模型有两种方式：实盘部署与历史回测。两种方式下，FreqAI 都会按下图运行/模拟模型的周期性再训练：

![freqai-window](assets/freqai_moving-window.jpg)

## 实盘部署

FreqAI 可通过以下命令以模拟/实盘模式运行：

```bash
freqtrade trade --strategy FreqaiExampleStrategy --config config_freqai.example.json --freqaimodel LightGBMRegressor
```

启动后，FreqAI 将根据配置训练新模型（新 `identifier`）。训练完成后，模型用于对 incoming K 线预测，直至有新模型可用。新模型通常尽可能频繁生成；FreqAI 内部维护交易对队列，尽量使各模型更新时间一致。FreqAI 始终用最近训练的模型对实盘数据进行预测。若不希望尽可能频繁再训练，可设置 `live_retrain_hours`，使 FreqAI 至少等待该小时数后再训练新模型。还可设置 `expired_hours`，使 FreqAI 不对超过该时长的旧模型做预测。

训练好的模型默认写入磁盘，便于回测复用或崩溃后恢复。可在配置中设置 `"purge_old_models": true` 以 [清理旧模型](#purging-old-model-data) 节省磁盘。

要从已保存的回测模型（或此前崩溃的模拟/实盘会话）启动模拟/实盘，只需指定该模型的 `identifier`：

```json
    "freqai": {
        "identifier": "example",
        "live_retrain_hours": 0.5
    }
```

此情况下，尽管 FreqAI 以预训练模型启动，仍会检查自模型训练结束以来经过的时间。若自加载模型结束起已满 `live_retrain_hours`，FreqAI 将开始训练新模型。

### 自动数据下载

FreqAI 会自动下载确保按 `train_period_days` 与 `startup_candle_count` 训练所需的数据量（参数说明见 [参数表](freqai-parameter-table.md)）。

### 保存预测数据

在特定 `identifier` 模型生命周期内产生的全部预测保存在 `historic_predictions.pkl`，以便崩溃或改配置后重载。

### 清理旧模型数据

FreqAI 在每次成功训练后保存新模型文件。随市场变化生成新模型后，旧文件即过时。若计划长期高频再训练 FreqAI，应在配置中启用 `purge_old_models`：

```json
    "freqai": {
        "purge_old_models": 4,
    }
```

这将自动清除除最近四次训练所得模型外的所有旧模型以节省空间。设为 `0` 则永不清理。

## 回测

FreqAI 回测模块可通过以下命令运行：

```bash
freqtrade backtesting --strategy FreqaiExampleStrategy --strategy-path freqtrade/templates --config config_examples/config_freqai.example.json --freqaimodel LightGBMRegressor --timerange 20210501-20210701
```

若对该配置文件从未执行过此命令，FreqAI 会在扩展后的 `--timerange` 内、每个交易对、每个回测窗口训练新模型。

回测模式需事先 [下载所需数据](#downloading-data-to-cover-the-full-backtest-period)（不同于模拟/实盘下 FreqAI 自动下载）。需注意下载数据的时间范围应大于回测时间范围，因为 FreqAI 需要回测区间之前的数据以训练模型，从而在回测区间第一根 K 线即可预测。如何计算需下载的数据量见 [此处](#deciding-the-size-of-the-sliding-training-window-and-backtesting-duration)。

!!! Note "模型复用"
    训练完成后，可用同一配置文件再次回测，FreqAI 会找到已训练模型并加载，无需重复训练。便于在策略内调整（甚至 Hyperopt）买卖条件。若要用同一配置**重新**训练，应更改 `identifier`。这样只需指定 `identifier` 即可切换要用的模型。

!!! Note
    回测会对每个回测窗口调用一次 `set_freqai_targets()`（窗口数等于完整回测 timerange 除以 `backtest_period_days`）。这使目标模拟模拟/实盘行为且无前视偏差。但 `feature_engineering_*()` 中的特征定义是在整个训练 timerange 上执行一次。因此须确保特征不前视未来。
    前视偏差的更多说明见 [常见错误](strategy-customization.md#common-mistakes-when-developing-strategies)。

---

### 保存回测预测数据

为便于调整策略（**而非**特征），FreqAI 在回测时自动保存预测，以便用同一 `identifier` 模型复用于后续回测与实盘，从而对入场/出场条件做**高层 Hyperopt** 时提升性能。

在 `unique-id` 文件夹下会额外创建 `backtesting_predictions` 目录，以 `feather` 格式保存全部预测。

若要更改**特征**，必须在配置中设置新的 `identifier`，以让 FreqAI 训练新模型。

若要将某次回测生成的模型保存下来以便直接用于实盘（而非重新训练），须在配置中将 `save_backtest_models` 设为 `True`。

!!! Note
    为确保模型可复用，freqAI 会以长度为 1 的 DataFrame 调用策略。
    若策略生成相同特征需要更多数据，则无法将回测预测用于实盘部署，每次新回测都需更新 `identifier`。

!!! Danger "安全提示"
    若加载来自远程的模型文件（从互联网下载或不可信来源），从磁盘加载已保存模型可能带来安全问题，因需使用 `weights_only=False`。
    只要只加载自己训练的模型，则无风险。

### 用实盘采集的预测做回测

FreqAI 允许通过回测参数 `--freqai-backtest-live-models` 复用实盘历史预测，便于与模拟/实盘结果对比或做其他研究。

不得指定 `--timerange`，将依据 historic predictions 文件中的数据自动计算。

### 下载覆盖完整回测区间的数据

模拟/实盘部署时 FreqAI 会自动下载数据。使用回测须用 `download-data` 下载数据（说明见 [此处](data-download.md#data-downloading)）。需仔细估算在回测区间**之前**还需额外下载多少数据以保证训练量充足。粗略做法：将时间范围起点向前移动 `train_period_days` 以及自期望回测起点起的 `startup_candle_count`（参数见 [参数表](freqai-parameter-table.md)）。

示例：用 `--timerange 20210501-20210701` 回测，[示例配置](freqai-configuration.md#setting-up-the-configuration-file) 中 `train_period_days` 为 30，`startup_candle_count: 40`，`include_timeframes` 最大为 1h，则下载数据起点须为 `20210501` 减去 30 天再减去 40×1h/24 小时 = `20210330`（比期望训练起点早约 31.7 天）。

### 确定滑动训练窗口与回测时长

回测时间范围用配置中常见的 `--timerange` 定义。滑动训练窗口长度由 `train_period_days` 设定；滑动回测窗口由 `backtest_period_days` 设定，单位均为天（`backtest_period_days` 可为小数，表示模拟/实盘下的亚日再训练）。[示例配置](freqai-configuration.md#setting-up-the-configuration-file)（`config_examples/config_freqai.example.json`）中，用户要求 30 天训练、随后 7 天回测。模型训练后 FreqAI 回测随后 7 天；滑动窗口再向前一周（模拟实盘每周再训练），新模型用前 30 天数据训练（含上一模型用于回测的 7 天）。重复至 `--timerange` 结束。因此 `--timerange 20210501-20210701` 结束时 FreqAI 共训练 8 个独立模型（全范围 8 周）。

!!! Note
    允许 `backtest_period_days` 为小数，但需注意 `--timerange` 会除以该值以确定回测全范围需训练的模型数。例如 timerange 10 天、`backtest_period_days` 0.1，则每交易对需训练 100 个模型才能完成全回测。因此完整回测 FreqAI 自适应训练可能**非常**耗时。充分检验模型的更好方式是模拟运行并持续训练；此时回测耗时与模拟运行相当。

## 定义模型过期

模拟/实盘下，FreqAI 按交易对顺序训练（与主 Freqtrade 机器人在不同线程/GPU 上）。因此各模型年龄不一致。若训练 50 个交易对且每对需 5 分钟，最旧模型将超过 4 小时。若策略特征时间尺度（目标持仓时长）小于 4 小时，这可能不理想。可在配置中设置 `expiration_hours`，仅当模型短于该小时数时才用其做入场：

```json
    "freqai": {
        "expiration_hours": 0.5,
    }
```

上述示例中，用户仅允许使用训练后不足 1/2 小时的模型做预测。

## 控制模型学习过程

训练参数因所选机器学习库而异。FreqAI 允许在配置的 `model_training_parameters` 字典中为任意库设置任意参数。[示例配置](config_examples/config_freqai.example.json) 展示了与 `Catboost`、`LightGBM` 相关的部分参数，也可添加这些库或你自行实现的其他库支持的任意参数。

数据划分参数在 `data_split_parameters` 中，可为 scikit-learn `train_test_split()` 的任意参数。`train_test_split()` 的 `shuffle` 参数可打乱或保持顺序，对避免时间自相关数据污染训练尤其有用。更多说明见 [scikit-learn 网站](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.train_test_split.html)（外部网站）。

FreqAI 专用参数 `label_period_candles` 定义用于 `labels` 的偏移（向未来几根 K 线）。[示例配置](freqai-configuration.md#setting-up-the-configuration-file) 中用户要求未来 24 根 K 线的 `labels`。

## 持续学习

可在配置中设置 `"continual_learning": true` 采用持续学习方案。启用后，首次从零训练之后，后续训练从上一轮训练的最终模型状态起步，使新模型具有对前一状态的“记忆”。默认 `False` 表示每次从零训练，不沿用先前模型。

???+ danger "持续学习要求参数空间固定"
    因 `continual_learning` 意味着训练间模型参数空间**不能**变化，启用时会自动禁用 `principal_component_analysis`。提示：PCA 会改变参数空间与特征数量，PCA 说明见 [此处](freqai-feature-engineering.md#data-dimensionality-reduction-with-principal-component-analysis)。

???+ danger "实验性功能"
    请注意，当前对增量学习仍是较朴素的做法，在市场偏离模型时有过拟合/陷入局部极值的高概率。FreqAI 提供该机制主要为实验目的，并为加密等混沌市场上更成熟的持续学习方法做准备。

## Hyperopt

Hyperopt 命令与 [常规 Freqtrade Hyperopt](hyperopt.md) 相同：

```bash
freqtrade hyperopt --hyperopt-loss SharpeHyperOptLoss --strategy FreqaiExampleStrategy --freqaimodel LightGBMRegressor --strategy-path freqtrade/templates --config config_examples/config_freqai.example.json --timerange 20220428-20220507
```

`hyperopt` 要求数据已按 [回测](#backtesting) 同样方式预先下载。此外 Hyperopt FreqAI 策略时须注意：

- Hyperopt 参数 `--analyze-per-epoch` 与 FreqAI 不兼容。
- 无法对 `feature_engineering_*()` 与 `set_freqai_targets()` 中的指标做 Hyperopt，即不能用 Hyperopt 优化模型参数。除此例外，可优化其他全部 [搜索空间](hyperopt.md#running-hyperopt-with-smaller-search-space)。
- 回测相关说明同样适用于 Hyperopt。

结合 Hyperopt 与 FreqAI 的较好做法是聚焦优化入场/出场阈值与条件；应优化未用于特征的参数。例如不应尝试 Hyperopt 特征创建中的滚动窗口长度或会改变预测的任何 FreqAI 配置部分。为高效 Hyperopt FreqAI 策略，FreqAI 将预测存为 DataFrame 并复用，因此仅适合对入场/出场阈值/条件做 Hyperopt。

FreqAI 中可 Hyperopt 参数的好例子是 [相异指数（DI）](freqai-feature-engineering.md#identifying-outliers-with-the-dissimilarity-index-di) `DI_values` 的阈值，超过则视为异常点：

```python
di_max = IntParameter(low=1, high=20, default=10, space='buy', optimize=True, load=True)
dataframe['outlier'] = np.where(dataframe['DI_values'] > self.di_max.value/10, 1, 0)
```

此类 Hyperopt 有助于理解特定参数空间下合适的 `DI_values`。

## 使用 Tensorboard

!!! note "可用性"
    FreqAI 为多种模型集成 Tensorboard，包括 XGBoost、全部 PyTorch 模型、强化学习、Catboost。若希望为其他模型类型集成 Tensorboard，请在 [Freqtrade GitHub](https://github.com/freqtrade/freqtrade/issues) 提 Issue。

!!! danger "依赖要求"
    Tensorboard 日志需要 FreqAI torch 安装/Docker 镜像。


最简用法：在配置中将 `freqai.activate_tensorboard` 设为 `True`（默认），运行 FreqAI，另开终端执行：

```bash
cd freqtrade
tensorboard --logdir user_data/models/unique-id
```

其中 `unique-id` 为 `freqai` 配置中的 `identifier`。若要在浏览器 `127.0.0.1:6060` 查看（6060 为 Tensorboard 默认端口），须在独立 shell 中运行。

![tensorboard](assets/tensorboard.jpg)


!!! note "为性能可关闭"
    Tensorboard 日志可能拖慢训练，生产环境建议关闭。

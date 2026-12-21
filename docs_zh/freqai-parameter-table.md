# 参数表

下表列出 FreqAI 可用的全部配置参数。部分参数示例见 `config_examples/config_freqai.example.json`。

必填参数标记为 **Required**，须按文档建议方式设置。

### 常规配置参数

|  Parameter | Description |
|------------|-------------|
|  |  **`config.freqai` 树内的常规配置参数**
| `freqai` | **Required.** <br> 包含控制 FreqAI 的全部参数的父字典。 <br> **Datatype:** Dictionary.
| `train_period_days` | **Required.** <br> 训练数据使用的天数（滑动窗口宽度）。 <br> **Datatype:** Positive integer.
| `backtest_period_days` | **Required.** <br> 在滑动上述 `train_period_days` 窗口并再训练之前，使用已训练模型做推理的天数（回测说明见 [此处](freqai-running.md#backtesting)）。可为小数天；注意提供的 `timerange` 会除以该值得到完成回测所需训练次数。 <br> **Datatype:** Float.
| `identifier` | **Required.** <br> 当前模型的唯一 ID。模型保存到磁盘时，`identifier` 用于重载特定预训练模型/数据。 <br> **Datatype:** String.
| `live_retrain_hours` | 模拟/实盘运行时的再训练频率。 <br> **Datatype:** Float > 0. <br> Default: `0`（尽可能频繁再训练）。
| `expiration_hours` | 若模型已超过 `expiration_hours` 则不做预测。 <br> **Datatype:** Positive integer. <br> Default: `0`（模型永不过期）。
| `purge_old_models` | 磁盘保留的模型数量（与回测无关）。默认 2，即模拟/实盘保留最新 2 个模型。设为 0 保留全部。该参数也接受布尔值以保持向后兼容。 <br> **Datatype:** Integer. <br> Default: `2`.
| `save_backtest_models` | 回测时将模型保存到磁盘。回测最高效的做法是保存预测数据并在后续运行中直接复用（调整入场/出场参数时）。保存回测模型还可用相同模型文件以相同 `identifier` 启动模拟/实盘。 <br> **Datatype:** Boolean. <br> Default: `False`（不保存模型）。
| `fit_live_predictions_candles` | 用预测数据而非训练集计算目标（标签）统计时使用的历史 K 线数量（更多信息见 [此处](freqai-configuration.md#creating-a-dynamic-target-threshold)）。 <br> **Datatype:** Positive integer.
| `continual_learning` | 以最近训练模型的最终状态作为新模型起点，实现增量学习（见 [此处](freqai-running.md#continual-learning)）。注意当前增量学习仍较朴素，市场偏离模型时过拟合/陷入局部极值的概率较高。提供该选项主要为实验，并为加密等混沌市场上更成熟的持续学习做准备。 <br> **Datatype:** Boolean. <br> Default: `False`.
| `write_metrics_to_disk` | 将训练耗时、推理耗时与 CPU 使用写入 json 文件。 <br> **Datatype:** Boolean. <br> Default: `False`
| `data_kitchen_thread_count` | <br> 数据处理（异常值方法、归一化等）使用的线程数。不影响训练线程数。未设置时（默认）FreqAI 使用最大线程数 - 2（为 Freqtrade 与 FreqUI 留 1 个物理核心）。 <br> **Datatype:** Positive integer.
| `activate_tensorboard` | <br> 是否为支持 Tensorboard 的模块启用 Tensorboard（当前含强化学习、XGBoost、Catboost、PyTorch）。Tensorboard 需要安装 Torch，须使用 torch/RL Docker 镜像或在安装时对 Torch 相关提问回答「是」。 <br> **Datatype:** Boolean. <br> Default: `True`.
| `wait_for_training_iteration_on_reload` | <br> 使用 /reload 或 ctrl-c 时，等待当前训练迭代结束再优雅关闭。设为 `False` 会中断当前训练迭代，关闭更快但会丢失本次迭代进度。 <br> **Datatype:** Boolean. <br> Default: `True`.

### 特征参数

|  Parameter | Description |
|------------|-------------|
|  |  **`freqai.feature_parameters` 子字典内的特征参数**
| `feature_parameters` | 用于工程特征集的参数字典。详情与示例见 [此处](freqai-feature-engineering.md)。 <br> **Datatype:** Dictionary.
| `include_timeframes` | `feature_engineering_expand_*()` 中全部指标将为其创建的时间周期列表。该列表作为特征加入基础指标数据集。 <br> **Datatype:** List of timeframes (strings).
| `include_corr_pairlist` | FreqAI 将作为额外特征加入全部 `pair_whitelist` 交易对的相关币种列表。特征工程期间在 `feature_engineering_expand_*()` 中设置的指标（见 [此处](freqai-feature-engineering.md)）会为每个相关币种创建。相关币种特征加入基础指标数据集。 <br> **Datatype:** List of assets (strings).
| `label_period_candles` | 标签面向未来的 K 线数。可在 `set_freqai_targets()` 中使用（详细用法见 `templates/FreqaiExampleStrategy.py`）。非必须；可自定义标签并自行决定是否使用该参数。示例见 `templates/FreqaiExampleStrategy.py`。 <br> **Datatype:** Positive integer.
| `include_shifted_candles` | 将以往 K 线的特征加入后续 K 线以携带历史信息。启用后 FreqAI 会复制并平移 `include_shifted_candles` 根历史 K 线上的全部特征。 <br> **Datatype:** Positive integer.
| `weight_factor` | 按时间远近对训练数据点加权（见 [此处](freqai-feature-engineering.md#weighting-features-for-temporal-importance)）。 <br> **Datatype:** Positive float (typically < 1).
| `indicator_max_period_candles` | **不再使用 (#7325)**。已由 [策略](freqai-configuration.md#building-a-freqai-strategy) 中的 `startup_candle_count` 替代。`startup_candle_count` 与时间周期无关，定义 `feature_engineering_*()` 中指标创建的 maximum *period*。FreqAI 结合 `include_time_frames` 中最大时间周期计算需下载的数据点数，使第一个数据点不含 NaN。 <br> **Datatype:** Positive integer.
| `indicator_periods_candles` | 计算指标的时间周期列表。指标加入基础指标数据集。 <br> **Datatype:** List of positive integers.
| `principal_component_analysis` | 使用 PCA 自动降低数据集维度。原理见 [此处](freqai-feature-engineering.md#data-dimensionality-reduction-with-principal-component-analysis) <br> **Datatype:** Boolean. <br> Default: `False`.
| `plot_feature_importances` | 为每个模型绘制前/后 `plot_feature_importances` 个特征的重要性图。图保存在 `user_data/models/<identifier>/sub-train-<COIN>_<timestamp>.html`。 <br> **Datatype:** Integer. <br> Default: `0`.
| `DI_threshold` | 设为 > 0 时启用相异指数（DI）做异常值检测。原理见 [此处](freqai-feature-engineering.md#identifying-outliers-with-the-dissimilarity-index-di)。 <br> **Datatype:** Positive float (typically < 1).
| `use_SVM_to_remove_outliers` | 训练 SVM 以从训练集及新数据点中检测并剔除异常值。见 [此处](freqai-feature-engineering.md#identifying-outliers-using-a-support-vector-machine-svm)。 <br> **Datatype:** Boolean.
| `svm_params` | Sklearn `SGDOneClassSVM()` 的全部可用参数。部分参数见 [此处](freqai-feature-engineering.md#identifying-outliers-using-a-support-vector-machine-svm)。 <br> **Datatype:** Dictionary.
| `use_DBSCAN_to_remove_outliers` | 使用 DBSCAN 聚类识别并剔除训练与预测数据中的异常值。见 [此处](freqai-feature-engineering.md#identifying-outliers-with-dbscan)。 <br> **Datatype:** Boolean. 
| `noise_standard_deviation` | 若设置，FreqAI 向训练特征加噪声以防过拟合。从高斯分布生成标准差为 `noise_standard_deviation` 的随机偏差并加到各数据点。应相对归一化空间（-1 到 1）取值。FreqAI 数据恒归一化到 -1–1，`noise_standard_deviation: 0.05` 约使 32% 数据被随机增减超过 2.5%（首标准差内比例）。 <br> **Datatype:** Integer. <br> Default: `0`.
| `outlier_protection_percentage` | 防止异常值检测丢弃过多数据。若 SVM 或 DBSCAN 检出的异常点超过 `outlier_protection_percentage`%，FreqAI 会记警告并忽略异常值检测，保留原始数据集。触发保护时，不会基于该训练集做预测。 <br> **Datatype:** Float. <br> Default: `30`.
| `reverse_train_test_order` | 划分特征数据集（见下）并用最新数据划分训练、在历史划分上测试。使模型训练到最近数据点同时试图避免过拟合。使用前须理解该参数的非常规含义。 <br> **Datatype:** Boolean. <br> Default: `False`（不反转）。
| `shuffle_after_split` | 划分训练/测试集后分别打乱两个集合。 <br> **Datatype:** Boolean. <br> Default: `False`.
| `buffer_train_data_candles` | 在指标填充*之后*从训练数据首尾各裁掉 `buffer_train_data_candles` 根 K 线。主要示例：预测极值时，`argrelextrema` 在 timerange 边缘无法得知极值。为提高精度，宜在全 timerange 上计算 `argrelextrema` 再用本参数按核宽度裁边。若目标为移位价格变动，timerange 末尾移位 K 线为 NaN，FreqAI 会自动从训练集裁掉，此时无需 buffer。<br> **Datatype:** Integer. <br> Default: `0`.

### 数据划分参数

|  Parameter | Description |
|------------|-------------|
|  |  **`freqai.data_split_parameters` 子字典内的数据划分参数**
| `data_split_parameters` | 可包含 scikit-learn `test_train_split()` 的全部额外参数，见 [此处](https://scikit-learn.org/stable/modules/generated/sklearn.model_selection.train_test_split.html)（外部网站）。 <br> **Datatype:** Dictionary.
| `test_size` | 用于测试而非训练的数据比例。 <br> **Datatype:** Positive float < 1.
| `shuffle` | 训练时是否打乱数据点。时间序列预测通常设为 `False` 以保持时间顺序。 <br> **Datatype:** Boolean. <br> Default: `False`.

### 模型训练参数

|  Parameter | Description |
|------------|-------------|
|  |  **`freqai.model_training_parameters` 子字典内的模型训练参数**
| `model_training_parameters` | 灵活字典，包含所选模型库的全部可用参数。例如使用 `LightGBMRegressor` 时，可包含 [此处](https://lightgbm.readthedocs.io/en/latest/pythonapi/lightgbm.LGBMRegressor.html)（外部网站）列出的任意参数。换用其他模型则可包含该模型的任意参数。当前可用模型列表见 [此处](freqai-configuration.md#using-different-prediction-models)。  <br> **Datatype:** Dictionary.
| `n_estimators` | 训练时拟合的提升树数量。 <br> **Datatype:** Integer.
| `learning_rate` | 训练时的 Boosting 学习率。 <br> **Datatype:** Float.
| `n_jobs`, `thread_count`, `task_type` | 并行线程数及 `task_type`（`gpu` 或 `cpu`）。不同模型库参数名不同。 <br> **Datatype:** Float.

### 强化学习参数

|  Parameter | Description |
|------------|-------------|
|  |  **`freqai.rl_config` 子字典内的强化学习参数**
| `rl_config` | 强化学习模型控制参数字典。 <br> **Datatype:** Dictionary.
| `train_cycles` | 训练步数设为 `train_cycles * 训练数据点数。 <br> **Datatype:** Integer.
| `max_trade_duration_candles`| 引导智能体训练使持仓低于期望长度。示例见 `prediction_models/ReinforcementLearner.py` 中可定制的 `calculate_reward()`。 <br> **Datatype:** int.
| `model_type` | stable_baselines3 或 SBcontrib 的模型字符串。包括：`'TRPO', 'ARS', 'RecurrentPPO', 'MaskablePPO', 'PPO', 'A2C', 'DQN'`。须确保 `model_training_parameters` 与对应 stable_baselines3 模型文档一致。[PPO doc](https://stable-baselines3.readthedocs.io/en/master/modules/ppo.html)（外部网站） <br> **Datatype:** string.
| `policy_type` | stable_baselines3 可用策略类型之一 <br> **Datatype:** string.
| `max_training_drawdown_pct` | 训练期间智能体允许的最大回撤。 <br> **Datatype:** float. <br> Default: 0.8
| `cpu_count` | 强化学习训练占用的线程/CPU 数（取决于是否选用 `ReinforcementLearner_multiproc`）。建议保持默认（物理核心总数 - 1）。 <br> **Datatype:** int.
| `model_reward_parameters` | `ReinforcementLearner.py` 中可定制 `calculate_reward()` 内使用的参数 <br> **Datatype:** int.
| `add_state_info` | 让 FreqAI 在训练与推理特征集中包含状态信息。当前状态变量含持仓时长、当前盈亏、持仓方向。仅模拟/实盘可用，回测自动为 false。 <br> **Datatype:** bool. <br> Default: `False`.
| `net_arch` | 网络架构说明见 [`stable_baselines3` 文档](https://stable-baselines3.readthedocs.io/en/master/guide/custom_policy.html#examples)。简述：`[<shared layers>, dict(vf=[<non-shared value network layers>], pi=[<non-shared policy network layers>])]`。默认 `[128, 128]`，即两个 128 单元的共享隐藏层。
| `randomize_starting_position` | 随机化每回合起点以防过拟合。 <br> **Datatype:** bool. <br> Default: `False`.
| `drop_ohlc_from_features` | 训练时传给智能体的特征集不包含归一化 OHLC（OHLC 仍用于驱动环境） <br> **Datatype:** Boolean. <br> **Default:** `False`
| `progress_bar` | 显示含当前进度、已用时间与估计剩余时间的进度条。 <br> **Datatype:** Boolean. <br> Default: `False`.

### PyTorch 参数

#### general

|  Parameter | Description |
|------------|-------------|
|  |  **`freqai.model_training_parameters` 子字典内的模型训练参数**
| `learning_rate` | 传给优化器的学习率。 <br> **Datatype:** float. <br> Default: `3e-4`.
| `model_kwargs` | 传给模型类的参数。 <br> **Datatype:** dict. <br> Default: `{}`.
| `trainer_kwargs` | 传给 trainer 类的参数。 <br> **Datatype:** dict. <br> Default: `{}`.

#### trainer_kwargs

| Parameter    | Description |
|--------------|-------------|
|              |  **`freqai.model_training_parameters.model_kwargs` 子字典内的模型训练参数**
| `n_epochs`   | PyTorch 训练循环中的关键设置：整个训练集用于更新模型参数的次数。一个 epoch 即完整遍历训练集一次。覆盖 `n_steps`。须设置 `n_epochs` 或 `n_steps` 之一。 <br><br> **Datatype:** int. optional. <br> Default: `10`.
| `n_steps`    | 设置 `n_epochs` 的替代方式——训练迭代次数。此处迭代指调用 `optimizer.step()` 的次数。若已设 `n_epochs` 则忽略。简化关系：<br><br> n_epochs = n_steps / (n_obs / batch_size) <br><br> 动机是 `n_steps` 更易优化并在不同 n_obs（数据点数）间保持稳定。  <br> <br> **Datatype:** int. optional. <br> Default: `None`.
| `batch_size` | 训练批大小。 <br><br> **Datatype:** int. <br> Default: `64`.
| `early_stopping_patience` | 验证损失无改善时提前停止训练的 epoch 数。有助于防过拟合。设为 `0` 禁用。需要测试/验证划分（`test_size > 0`）。 <br><br> **Datatype:** int. <br> Default: `0`（禁用）。

### 其他参数

|  Parameter | Description |
|------------|-------------|
|  |  **额外参数**
| `freqai.keras` | 所选模型使用 Keras（常见于 TensorFlow 预测模型）时须启用，使存取遵循 Keras 规范。 <br> **Datatype:** Boolean. <br> Default: `False`.
| `freqai.conv_width` | 神经网络输入张量宽度。用张量第二维带入历史数据点，可替代移位 K 线（`include_shifted_candles`）。技术上回归器也可用，但仅增计算开销，不改变训练/预测。 <br> **Datatype:** Integer. <br> Default: `2`.
| `freqai.reduce_df_footprint` | 将所有数值列转为 float32/int32，以降低内存/磁盘并缩短训练/推理时间。设置在 Freqtrade 主配置文件层级（不在 FreqAI 内）。 <br> **Datatype:** Boolean. <br> Default: `False`.
| `freqai.override_exchange_check` | 覆盖交易所检查，强制 FreqAI 使用历史数据可能不足的交易所。仅在确认模型与策略不依赖历史数据时设为 True。 <br> **Datatype:** Boolean. <br> Default: `False`.

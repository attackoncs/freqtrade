# 配置

FreqAI 通过常规 [Freqtrade 配置文件](configuration.md) 与标准 [Freqtrade 策略](strategy-customization.md) 进行配置。FreqAI 配置与策略示例分别位于 `config_examples/config_freqai.example.json` 与 `freqtrade/templates/FreqaiExampleStrategy.py`。

## 配置文件设置

除 [参数表](freqai-parameter-table.md#parameter-table) 中的众多可选参数外，FreqAI 配置至少须包含下列参数（取值仅为示例）：

```json
    "freqai": {
        "enabled": true,
        "purge_old_models": 2,
        "train_period_days": 30,
        "backtest_period_days": 7,
        "identifier" : "unique-id",
        "feature_parameters" : {
            "include_timeframes": ["5m","15m","4h"],
            "include_corr_pairlist": [
                "ETH/USD",
                "LINK/USD",
                "BNB/USD"
            ],
            "label_period_candles": 24,
            "include_shifted_candles": 2,
            "indicator_periods_candles": [10, 20]
        },
        "data_split_parameters" : {
            "test_size": 0.25
        }
    }
```

完整示例配置见 `config_examples/config_freqai.example.json`。

!!! Note
    新手常会忽略 `identifier`，但它在配置中很重要。这是你为某次运行选择的唯一 ID。保持不变可维持崩溃恢复能力与更快回测。一旦尝试新运行（新特征、新模型等），应更改该值（或删除 `user_data/models/unique-id` 文件夹）。更多细节见 [参数表](freqai-parameter-table.md#feature-parameters)。

## 构建 FreqAI 策略

FreqAI 策略须在标准 [Freqtrade 策略](strategy-customization.md) 中包含下列代码：

```python
    # user should define the maximum startup candle count (the largest number of candles
    # passed to any single indicator)
    startup_candle_count: int = 20

    def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:

        # the model will return all labels created by user in `set_freqai_targets()`
        # (& appended targets), an indication of whether or not the prediction should be accepted,
        # the target mean/std values for each of the labels created by user in
        # `set_freqai_targets()` for each training period.

        dataframe = self.freqai.start(dataframe, metadata, self)

        return dataframe

    def feature_engineering_expand_all(self, dataframe: DataFrame, period, **kwargs) -> DataFrame:
        """
        *Only functional with FreqAI enabled strategies*
        This function will automatically expand the defined features on the config defined
        `indicator_periods_candles`, `include_timeframes`, `include_shifted_candles`, and
        `include_corr_pairs`. In other words, a single feature defined in this function
        will automatically expand to a total of
        `indicator_periods_candles` * `include_timeframes` * `include_shifted_candles` *
        `include_corr_pairs` numbers of features added to the model.

        All features must be prepended with `%` to be recognized by FreqAI internals.

        :param df: strategy dataframe which will receive the features
        :param period: period of the indicator - usage example:
        dataframe["%-ema-period"] = ta.EMA(dataframe, timeperiod=period)
        """

        dataframe["%-rsi-period"] = ta.RSI(dataframe, timeperiod=period)
        dataframe["%-mfi-period"] = ta.MFI(dataframe, timeperiod=period)
        dataframe["%-adx-period"] = ta.ADX(dataframe, timeperiod=period)
        dataframe["%-sma-period"] = ta.SMA(dataframe, timeperiod=period)
        dataframe["%-ema-period"] = ta.EMA(dataframe, timeperiod=period)

        return dataframe

    def feature_engineering_expand_basic(self, dataframe: DataFrame, **kwargs) -> DataFrame:
        """
        *Only functional with FreqAI enabled strategies*
        This function will automatically expand the defined features on the config defined
        `include_timeframes`, `include_shifted_candles`, and `include_corr_pairs`.
        In other words, a single feature defined in this function
        will automatically expand to a total of
        `include_timeframes` * `include_shifted_candles` * `include_corr_pairs`
        numbers of features added to the model.

        Features defined here will *not* be automatically duplicated on user defined
        `indicator_periods_candles`

        All features must be prepended with `%` to be recognized by FreqAI internals.

        :param df: strategy dataframe which will receive the features
        dataframe["%-pct-change"] = dataframe["close"].pct_change()
        dataframe["%-ema-200"] = ta.EMA(dataframe, timeperiod=200)
        """
        dataframe["%-pct-change"] = dataframe["close"].pct_change()
        dataframe["%-raw_volume"] = dataframe["volume"]
        dataframe["%-raw_price"] = dataframe["close"]
        return dataframe

    def feature_engineering_standard(self, dataframe: DataFrame, **kwargs) -> DataFrame:
        """
        *Only functional with FreqAI enabled strategies*
        This optional function will be called once with the dataframe of the base timeframe.
        This is the final function to be called, which means that the dataframe entering this
        function will contain all the features and columns created by all other
        freqai_feature_engineering_* functions.

        This function is a good place to do custom exotic feature extractions (e.g. tsfresh).
        This function is a good place for any feature that should not be auto-expanded upon
        (e.g. day of the week).

        All features must be prepended with `%` to be recognized by FreqAI internals.

        :param df: strategy dataframe which will receive the features
        usage example: dataframe["%-day_of_week"] = (dataframe["date"].dt.day_of_week + 1) / 7
        """
        dataframe["%-day_of_week"] = (dataframe["date"].dt.day_of_week + 1) / 7
        dataframe["%-hour_of_day"] = (dataframe["date"].dt.hour + 1) / 25
        return dataframe

    def set_freqai_targets(self, dataframe: DataFrame, **kwargs) -> DataFrame:
        """
        *Only functional with FreqAI enabled strategies*
        Required function to set the targets for the model.
        All targets must be prepended with `&` to be recognized by the FreqAI internals.

        :param df: strategy dataframe which will receive the targets
        usage example: dataframe["&-target"] = dataframe["close"].shift(-1) / dataframe["close"]
        """
        dataframe["&-s_close"] = (
            dataframe["close"]
            .shift(-self.freqai_info["feature_parameters"]["label_period_candles"])
            .rolling(self.freqai_info["feature_parameters"]["label_period_candles"])
            .mean()
            / dataframe["close"]
            - 1
            )
        return dataframe
```

请注意，`feature_engineering_*()` 用于添加 [特征](freqai-feature-engineering.md#feature-engineering)，`set_freqai_targets()` 添加标签/目标。完整示例策略见 `templates/FreqaiExampleStrategy.py`。

!!! Note
    `self.freqai.start()` 不能在 `populate_indicators()` 之外调用。

!!! Note
    特征**必须**在 `feature_engineering_*()` 中定义。在 `populate_indicators()` 中定义 FreqAI 特征会导致模拟/实盘失败。若要添加与特定交易对或时间周期无关的通用特征，应使用 `feature_engineering_standard()`（示例见 `freqtrade/templates/FreqaiExampleStrategy.py`）。

## 重要的 DataFrame 键名约定

典型策略 DataFrame（`df[]`）中常见/可用的键如下：

|  DataFrame Key | Description |
|------------|-------------|
| `df['&*']` | 在 `set_freqai_targets()` 中以 `&` 为前缀的列在 FreqAI 中视为训练目标（标签），通常遵循 `&-s*` 命名。例如预测 40 根 K 线后的收盘价：配置 `"label_period_candles": 40` 并设置 `df['&-s_close'] = df['close'].shift(-self.freqai_info["feature_parameters"]["label_period_candles"])`。FreqAI 预测后以相同键（`df['&-s_close']`）回传，供 `populate_entry/exit_trend()` 使用。 <br> **Datatype:** 取决于模型输出。
| `df['&*_std/mean']` | 训练期间（或通过 `fit_live_predictions_candles` 实盘跟踪）所定义标签的标准差与均值。常用于判断预测稀有度（用 z-score，见 `templates/FreqaiExampleStrategy.py` 与 [此处](#creating-a-dynamic-target-threshold)）。 <br> **Datatype:** Float.
| `df['do_predict']` | 指示该数据点是否为异常值。返回 -2 到 2 的整数，表示预测是否可信。`do_predict==1` 表示可信。若输入点 DI（见 [此处](freqai-feature-engineering.md#identifying-outliers-with-the-dissimilarity-index-di)）超过配置阈值，FreqAI 将 `do_predict` 减 1，得 `do_predict==0`。启用 `use_SVM_to_remove_outliers` 时 SVM（见 [此处](freqai-feature-engineering.md#identifying-outliers-using-a-support-vector-machine-svm)）也可能检测异常并减 1。仅 DI 或仅 SVM 判为异常时结果为 `do_predict==0`；DI 与 SVM 均判为异常时为 `do_predict==-1`。启用 `use_DBSCAN_to_remove_outliers` 时 DBSCAN（见 [此处](freqai-feature-engineering.md#identifying-outliers-with-dbscan)）也会减 1；SVM 与 DBSCAN 同时对超 DI 阈值的点判异常则为 `do_predict==-2`。`do_predict == 2` 表示模型因超过 `expired_hours` 已过期。 <br> **Datatype:** -2 到 2 的整数。
| `df['DI_values']` | 相异指数（DI）值，反映 FreqAI 对预测的信心代理；DI 越低表示越接近训练数据、信心越高。见 [此处](freqai-feature-engineering.md#identifying-outliers-with-the-dissimilarity-index-di)。 <br> **Datatype:** Float.
| `df['%*']` | `feature_engineering_*()` 中以 `%` 为前缀的列为训练特征。例如 `df['%-rsi']` 加入 RSI（同 `templates/FreqaiExampleStrategy.py`）。详见 [此处](freqai-feature-engineering.md)。 <br> **Note:** `%` 特征数量可迅速膨胀（`include_shifted_candles`、`include_timeframes` 等，见 [参数表](freqai-parameter-table.md)），故返回策略的 DataFrame 会移除这些列。绘图保留请用 `%%` 前缀（见下）。 <br> **Datatype:** 取决于用户创建的特征。
| `df['%%*']` | 与 `%` 同为训练特征，但会回传给策略，供 FreqUI/plot-dataframe 在模拟/实盘/回测中绘图与监控。 <br> **Datatype:** 取决于用户创建的特征。 <br>*请注意*`feature_engineering_expand()` 创建的特征会按扩展配置自动命名（`include_timeframes`、`include_corr_pairlist`、`indicators_periods_candles`、`include_shifted_candles`）。要绘制 `feature_engineering_expand_all()` 的 `%%-rsi`，绘图配置命名示例：`%%-rsi-period_10_ETH/USDT:USDT_1h`（period=10，timeframe=1h，pair=ETH/USDT:USDT；期货对会加 `:USDT`）。可在 `self.freqai.start()` 后的 `populate_indicators()` 中 `print(dataframe.columns)` 查看可绘图列。

## 设置 `startup_candle_count`

FreqAI 策略中的 `startup_candle_count` 须与标准 Freqtrade 策略相同方式设置（见 [此处](strategy-customization.md#strategy-startup-period)）。Freqtrade 用该值确保调用 `dataprovider` 时有足够数据，避免首次训练开头出现 NaN。可通过指标创建函数（如 TA-Lib）所用最长周期（K 线数）确定该值。上文示例中 `startup_candle_count` 为 20，即 `indicators_periods_candles` 的最大值。

!!! Note
    TA-Lib 有时需要比传入 `period` 更多的数据，否则特征集会出现 NaN。经验上，将 `startup_candle_count` 乘以 2 往往可得到无 NaN 的训练集。因此通常最安全的做法是将预期 `startup_candle_count` 乘以 2。留意下列日志以确认数据干净：

    ```
    2022-08-31 15:14:04 - freqtrade.freqai.data_kitchen - INFO - dropped 0 training points due to NaNs in populated dataset 4319.
    ```

## 创建动态目标阈值

可根据当前市场动态决定何时入场/出场。FreqAI 允许从模型训练返回额外信息（见 [此处](freqai-feature-engineering.md#returning-additional-info-from-training)）。例如 `&*_std/mean` 描述*最近一次训练*中目标/标签的统计分布。将预测与这些值比较可知预测稀有程度。在 `templates/FreqaiExampleStrategy.py` 中，`target_roi` 与 `sell_roi` 定义为距均值 1.25 个 z-score，从而过滤接近均值的预测。

```python
dataframe["target_roi"] = dataframe["&-s_close_mean"] + dataframe["&-s_close_std"] * 1.25
dataframe["sell_roi"] = dataframe["&-s_close_mean"] - dataframe["&-s_close_std"] * 1.25
```

若要用*历史预测*总体而非训练信息创建动态目标，可在配置中设置 `fit_live_predictions_candles` 为用于生成目标统计的历史预测 K 线数。

```json
    "freqai": {
        "fit_live_predictions_candles": 300,
    }
```

设置后，FreqAI 起初使用训练数据中的预测，随后逐步引入实时生成的预测。若用相同 `identifier` 停止并重启模型，FreqAI 会保存该历史数据以便重载。

## 使用不同的预测模型

FreqAI 提供多种示例预测模型库，可通过 `--freqaimodel` 直接使用，包括 `LightGBM`、`XGBoost` 的回归、分类与多目标模型，位于 `freqai/prediction_models/`。

回归与分类模型预测的目标类型不同：回归预测连续值（如明日 BTC 价格），分类预测离散值（如明日涨跌）。须按模型类型不同方式指定目标（见 [下文](#setting-model-targets)）。

上述模型库均实现梯度提升决策树。它们基于集成学习：组合多个简单学习器的预测得到更稳定、泛化更好的结果；此处简单学习器即决策树。梯度提升指按序构建学习器，后续学习器修正前一学习器的误差。更多信息见各库文档：

* LightGBM: <https://lightgbm.readthedocs.io/en/v3.3.2/#>
* XGBoost: <https://xgboost.readthedocs.io/en/stable/#>
* CatBoost: <https://catboost.ai/en/docs/>（自 2025.12 起不再积极支持）

网上也有大量对比这些算法的文章，例如 [CatBoost vs. LightGBM vs. XGBoost — Which is the best algorithm?](https://towardsdatascience.com/catboost-vs-lightgbm-vs-xgboost-c80f40662924#:~:text=In%20CatBoost%2C%20symmetric%20trees%2C%20or,the%20same%20depth%20can%20differ.) 与 [XGBoost, LightGBM or CatBoost — which boosting algorithm should I use?](https://medium.com/riskified-technology/xgboost-lightgbm-or-catboost-which-boosting-algorithm-should-i-use-e7fda7bb36bc)。各模型性能高度依赖应用场景，文献指标未必适用于你的用法。

除 FreqAI 已有模型外，可通过 `IFreqaiModel` 自定义预测模型。建议继承 `fit()`、`train()`、`predict()` 定制训练流程。自定义模型放在 `user_data/freqaimodels`，freqtrade 会按 `--freqaimodel` 名称（须与类名一致）加载。
请使用唯一名称，避免覆盖内置模型。

### 设置模型目标

#### 回归器

使用回归器时须指定连续值目标。FreqAI 提供多种回归器，如通过 `--freqaimodel LightGBMRegressor` 使用 `LightGBMRegressor`。预测 100 根 K 线后价格的回归目标示例：

```python
df['&s-close_price'] = df['close'].shift(-100)
```

多目标预测须用相同语法定义多个标签。

#### 分类器

使用分类器时须指定离散值目标。FreqAI 提供多种分类器，如 `--freqaimodel LightGBMClassifier` 的 `LightGBMClassifier`。分类须用字符串表示类别。例如预测 100 根 K 线后涨跌：

```python
df['&s-up_or_down'] = np.where( df["close"].shift(-100) > df["close"], 'up', 'down')
```

多目标须在同一标签列中编码全部标签。例如可增加 `same` 表示价格不变：

```python
df['&s-up_or_down'] = np.where( df["close"].shift(-100) > df["close"], 'up', 'down')
df['&s-up_or_down'] = np.where( df["close"].shift(-100) == df["close"], 'same', df['&s-up_or_down'])
```

## PyTorch 模块

### 快速开始

快速运行 PyTorch 回归模型的命令：

```bash
freqtrade trade --config config_examples/config_freqai.example.json --strategy FreqaiExampleStrategy --freqaimodel PyTorchMLPRegressor --strategy-path freqtrade/templates 
```

!!! Note "安装 / Docker"
    PyTorch 模块需要 `torch` 等大型包，须在 `./setup.sh -i` 时对「是否安装 freqai-rl 或 PyTorch（约额外 700MB）[y/N]？」回答「y」。
    Docker 用户应使用带 `_freqaitorch` 后缀的镜像。
    `docker/docker-compose-freqai.yml` 提供专用 compose，可用 `docker compose -f docker/docker-compose-freqai.yml run ...` 或复制替换原 compose。
    其中含（默认禁用的）容器内 GPU 配置；显然需要系统具备 GPU。

    PyTorch 2.3 起不再支持 macOS x64（Intel Mac），freqtrade 亦不再支持该平台的 PyTorch。

!!! Danger "安全提示"
    若加载来自互联网或不可信来源的远程模型文件，从磁盘加载可能带来安全问题，因需 `weights_only=False`。
    仅加载自己训练的模型则无风险。

### 结构

#### 模型

可在自定义 [`IFreqaiModel` 文件](#using-different-prediction-models) 中定义 `nn.Module`，并在 `def train()` 中使用。以下为 PyTorch 逻辑回归示例（分类任务，宜配合 nn.BCELoss）：

```python

class LogisticRegression(nn.Module):
    def __init__(self, input_size: int):
        super().__init__()
        # Define your layers
        self.linear = nn.Linear(input_size, 1)
        self.activation = nn.Sigmoid()

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # Define the forward pass
        out = self.linear(x)
        out = self.activation(out)
        return out

class MyCoolPyTorchClassifier(BasePyTorchClassifier):
    """
    This is a custom IFreqaiModel showing how a user might setup their own 
    custom Neural Network architecture for their training.
    """

    @property
    def data_convertor(self) -> PyTorchDataConvertor:
        return DefaultPyTorchDataConvertor(target_tensor_type=torch.float)

    def __init__(self, **kwargs) -> None:
        super().__init__(**kwargs)
        config = self.freqai_info.get("model_training_parameters", {})
        self.learning_rate: float = config.get("learning_rate",  3e-4)
        self.model_kwargs: dict[str, Any] = config.get("model_kwargs",  {})
        self.trainer_kwargs: dict[str, Any] = config.get("trainer_kwargs",  {})

    def fit(self, data_dictionary: dict, dk: FreqaiDataKitchen, **kwargs) -> Any:
        """
        User sets up the training and test data to fit their desired model here
        :param data_dictionary: the dictionary holding all data for train, test,
            labels, weights
        :param dk: The datakitchen object for the current coin/model
        """

        class_names = self.get_class_names()
        self.convert_label_column_to_int(data_dictionary, dk, class_names)
        n_features = data_dictionary["train_features"].shape[-1]
        model = LogisticRegression(
            input_dim=n_features
        )
        model.to(self.device)
        optimizer = torch.optim.AdamW(model.parameters(), lr=self.learning_rate)
        criterion = torch.nn.CrossEntropyLoss()
        init_model = self.get_init_model(dk.pair)
        trainer = PyTorchModelTrainer(
            model=model,
            optimizer=optimizer,
            criterion=criterion,
            model_meta_data={"class_names": class_names},
            device=self.device,
            init_model=init_model,
            data_convertor=self.data_convertor,
            **self.trainer_kwargs,
        )
        trainer.fit(data_dictionary, self.splits)
        return trainer

```

#### Trainer

`PyTorchModelTrainer` 执行惯用的 PyTorch 训练循环：
定义模型、损失与优化器并移到设备（GPU/CPU）；循环中遍历 DataLoader batch，将数据移到设备，计算预测与损失、反向传播并用优化器更新参数。

此外 trainer 负责：
 - 保存与加载模型
 - 将 `pandas.DataFrame` 转为 `torch.Tensor`

#### 与 FreqAI 模块集成

与其他 freqai 模型一样，PyTorch 模型继承 `IFreqaiModel`，其声明三个抽象方法：`train`、`fit`、`predict`。实现分三层：

1. `BasePyTorchModel` — 实现 `train`。所有 `BasePyTorch*` 继承它。负责一般数据准备（如归一化）并调用 `fit`。设置子类使用的 `device` 与父类使用的 `model_type`。
2. `BasePyTorch*` — 实现 `predict`。`*` 表示算法族（分类器或回归器等）。负责预处理、预测与可选后处理。
3. `PyTorch*Classifier` / `PyTorch*Regressor` — 实现 `fit`，负责主训练流程（初始化 trainer 与 model）。

![image](assets/freqai_pytorch-diagram.png)

#### 完整示例

使用 MLP（多层感知机）、MSELoss 与 AdamW 优化器构建 PyTorch 回归器。

```python
class PyTorchMLPRegressor(BasePyTorchRegressor):
    def __init__(self, **kwargs) -> None:
        super().__init__(**kwargs)
        config = self.freqai_info.get("model_training_parameters", {})
        self.learning_rate: float = config.get("learning_rate",  3e-4)
        self.model_kwargs: dict[str, Any] = config.get("model_kwargs",  {})
        self.trainer_kwargs: dict[str, Any] = config.get("trainer_kwargs",  {})

    def fit(self, data_dictionary: dict, dk: FreqaiDataKitchen, **kwargs) -> Any:
        n_features = data_dictionary["train_features"].shape[-1]
        model = PyTorchMLPModel(
            input_dim=n_features,
            output_dim=1,
            **self.model_kwargs
        )
        model.to(self.device)
        optimizer = torch.optim.AdamW(model.parameters(), lr=self.learning_rate)
        criterion = torch.nn.MSELoss()
        init_model = self.get_init_model(dk.pair)
        trainer = PyTorchModelTrainer(
            model=model,
            optimizer=optimizer,
            criterion=criterion,
            device=self.device,
            init_model=init_model,
            target_tensor_type=torch.float,
            **self.trainer_kwargs,
        )
        trainer.fit(data_dictionary)
        return trainer
```

此处创建实现 `fit` 的 `PyTorchMLPRegressor`。`fit` 指定训练组件：model、optimizer、criterion、trainer。同时继承 `BasePyTorchRegressor` 与 `BasePyTorchModel`：前者实现回归用的 `predict`，后者实现 `train`。

??? Note "为分类器设置类名"
    使用分类器时须在 FreqAI 策略的 `set_freqai_targets` 中设置 `self.freqai.class_names`（覆盖 `IFreqaiModel.class_names`）。
    
    二分类预测涨跌时类名示例：
    ```python
    def set_freqai_targets(self, dataframe: DataFrame, metadata: dict, **kwargs) -> DataFrame:
        self.freqai.class_names = ["down", "up"]
        dataframe['&s-up_or_down'] = np.where(dataframe["close"].shift(-100) >
                                                  dataframe["close"], 'up', 'down')
    
        return dataframe
    ```
    完整示例见 [分类器测试策略类](https://github.com/freqtrade/freqtrade/blob/develop/tests/strategy/strats/freqai_test_classifier.py)。


#### 使用 `torch.compile()` 提升性能

Torch 的 `torch.compile()` 可在特定 GPU 上提升性能，详见 [此处](https://pytorch.org/tutorials/intermediate/torch_compile_tutorial.html)。简言之，用 `torch.compile()` 包装 `model`：


```python
        model = PyTorchMLPModel(
            input_dim=n_features,
            output_dim=1,
            **self.model_kwargs
        )
        model.to(self.device)
        model = torch.compile(model)
```

之后照常使用模型。注意这会关闭 eager 执行，错误与回溯信息可能不够直观。

# 特征工程

## 定义特征

低级特征工程在用户策略的 `feature_engineering_*` 函数族中完成。这些函数设置 `base features`，如 `RSI`、`MFI`、`EMA`、`SMA`、日内时间、成交量等。`base features` 可为自定义指标或任意技术分析库。FreqAI 提供一组函数以简化大规模快速特征工程：

|  Function | Description |
|---------------|-------------|
| `feature_engineering_expand_all()` | 可选。按配置中的 `indicator_periods_candles`、`include_timeframes`、`include_shifted_candles`、`include_corr_pairs` 自动扩展已定义特征。
| `feature_engineering_expand_basic()` | 可选。按 `include_timeframes`、`include_shifted_candles`、`include_corr_pairs` 自动扩展特征；*不*跨 `indicator_periods_candles` 扩展。
| `feature_engineering_standard()` | 可选。对基础时间周期 DataFrame 调用一次，为最后被调用的函数，此时已包含其他 `feature_engineering_expand` 创建的全部特征。适合自定义特征（如 tsfresh）及不宜自动扩展的特征（如星期几）。
| `set_freqai_targets()` | 必填。设置模型目标；所有目标须以 `&` 前缀供 FreqAI 识别。

高层特征工程在 FreqAI 配置的 `"feature_parameters":{}` 中处理，可在此基础上做大规模扩展，如「相关交易对」「参考时间周期」「近期 K 线」等。

建议从示例策略（`templates/FreqaiExampleStrategy.py`）中的 `feature_engineering_*` 模板起步，确保特征定义符合约定。下列示例展示如何在策略中设置指标与标签：

```python
    def feature_engineering_expand_all(self, dataframe: DataFrame, period, metadata, **kwargs) -> DataFrame:
        """
        *Only functional with FreqAI enabled strategies*
        This function will automatically expand the defined features on the config defined
        `indicator_periods_candles`, `include_timeframes`, `include_shifted_candles`, and
        `include_corr_pairs`. In other words, a single feature defined in this function
        will automatically expand to a total of
        `indicator_periods_candles` * `include_timeframes` * `include_shifted_candles` *
        `include_corr_pairs` numbers of features added to the model.

        All features must be prepended with `%` to be recognized by FreqAI internals.

        Access metadata such as the current pair/timeframe/period with:

        `metadata["pair"]` `metadata["tf"]`  `metadata["period"]`

        :param df: strategy dataframe which will receive the features
        :param period: period of the indicator - usage example:
        :param metadata: metadata of current pair
        dataframe["%-ema-period"] = ta.EMA(dataframe, timeperiod=period)
        """

        dataframe["%-rsi-period"] = ta.RSI(dataframe, timeperiod=period)
        dataframe["%-mfi-period"] = ta.MFI(dataframe, timeperiod=period)
        dataframe["%-adx-period"] = ta.ADX(dataframe, timeperiod=period)
        dataframe["%-sma-period"] = ta.SMA(dataframe, timeperiod=period)
        dataframe["%-ema-period"] = ta.EMA(dataframe, timeperiod=period)

        bollinger = qtpylib.bollinger_bands(
            qtpylib.typical_price(dataframe), window=period, stds=2.2
        )
        dataframe["bb_lowerband-period"] = bollinger["lower"]
        dataframe["bb_middleband-period"] = bollinger["mid"]
        dataframe["bb_upperband-period"] = bollinger["upper"]

        dataframe["%-bb_width-period"] = (
            dataframe["bb_upperband-period"]
            - dataframe["bb_lowerband-period"]
        ) / dataframe["bb_middleband-period"]
        dataframe["%-close-bb_lower-period"] = (
            dataframe["close"] / dataframe["bb_lowerband-period"]
        )

        dataframe["%-roc-period"] = ta.ROC(dataframe, timeperiod=period)

        dataframe["%-relative_volume-period"] = (
            dataframe["volume"] / dataframe["volume"].rolling(period).mean()
        )

        return dataframe

    def feature_engineering_expand_basic(self, dataframe: DataFrame, metadata, **kwargs) -> DataFrame:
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

        Access metadata such as the current pair/timeframe with:

        `metadata["pair"]` `metadata["tf"]`

        All features must be prepended with `%` to be recognized by FreqAI internals.

        :param df: strategy dataframe which will receive the features
        :param metadata: metadata of current pair
        dataframe["%-pct-change"] = dataframe["close"].pct_change()
        dataframe["%-ema-200"] = ta.EMA(dataframe, timeperiod=200)
        """
        dataframe["%-pct-change"] = dataframe["close"].pct_change()
        dataframe["%-raw_volume"] = dataframe["volume"]
        dataframe["%-raw_price"] = dataframe["close"]
        return dataframe

    def feature_engineering_standard(self, dataframe: DataFrame, metadata, **kwargs) -> DataFrame:
        """
        *Only functional with FreqAI enabled strategies*
        This optional function will be called once with the dataframe of the base timeframe.
        This is the final function to be called, which means that the dataframe entering this
        function will contain all the features and columns created by all other
        freqai_feature_engineering_* functions.

        This function is a good place to do custom exotic feature extractions (e.g. tsfresh).
        This function is a good place for any feature that should not be auto-expanded upon
        (e.g. day of the week).

        Access metadata such as the current pair with:

        `metadata["pair"]`

        All features must be prepended with `%` to be recognized by FreqAI internals.

        :param df: strategy dataframe which will receive the features
        :param metadata: metadata of current pair
        usage example: dataframe["%-day_of_week"] = (dataframe["date"].dt.day_of_week + 1) / 7
        """
        dataframe["%-day_of_week"] = (dataframe["date"].dt.day_of_week + 1) / 7
        dataframe["%-hour_of_day"] = (dataframe["date"].dt.hour + 1) / 25
        return dataframe

    def set_freqai_targets(self, dataframe: DataFrame, metadata, **kwargs) -> DataFrame:
        """
        *Only functional with FreqAI enabled strategies*
        Required function to set the targets for the model.
        All targets must be prepended with `&` to be recognized by the FreqAI internals.

        Access metadata such as the current pair with:

        `metadata["pair"]`

        :param df: strategy dataframe which will receive the targets
        :param metadata: metadata of current pair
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

示例中用户不把 `bb_lowerband` 作为特征传给模型，故未加 `%` 前缀；而 `bb_width` 需要训练/预测，故加 `%`。

定义 `base features` 后，下一步用配置中的 `feature_parameters` 做扩展：

```json
    "freqai": {
        //...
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
        //...
    }
```

上例配置中 `include_timeframes` 为策略里每次 `feature_engineering_expand_*()` 调用的时间周期（`tf`）。用户要求将 `rsi`、`mfi`、`roc`、`bb_width` 的 `5m`、`15m`、`4h` 纳入特征集。

通过 `include_corr_pairlist` 可为参考交易对纳入各特征：对配置中每个相关交易对（示例 `ETH/USD`、`LINK/USD`、`BNB/USD`），在全部 `include_timeframes` 上包含 `feature_engineering_expand_*()` 的特征。

`include_shifted_candles` 表示纳入特征集的过往 K 线数。例如 `2` 表示每个特征附带过去 2 根 K 线。

示例策略创建的特征总数为：`include_timeframes` 长度 × `feature_engineering_expand_*()` 中特征数 × `include_corr_pairlist` 长度 × `include_shifted_candles` × `indicator_periods_candles` 长度
 $= 3 * 3 * 3 * 2 * 2 = 108$.
 
!!! note "进一步了解创意特征工程"
    可参考我们的 [Medium 文章](https://emergentmethods.medium.com/freqai-from-price-to-prediction-6fadac18b665)。

### 通过 `metadata` 更细粒度控制 `feature_engineering_*`

所有 `feature_engineering_*` 与 `set_freqai_targets()` 会收到 `metadata` 字典，含 `pair`、`tf`（时间周期）、`period` 等信息，可在函数内作为条件限制特定时间周期、周期、交易对的特征。

```python
def feature_engineering_expand_all(self, dataframe: DataFrame, period, metadata, **kwargs) -> DataFrame:
    if metadata["tf"] == "1h":
        dataframe["%-roc-period"] = ta.ROC(dataframe, timeperiod=period)
```

这将阻止 `ta.ROC()` 被加入 `"1h"` 以外的时间周期。

### 从训练返回额外信息

可在自定义预测模型类中将指标赋给 `dk.data['extra_returns_per_train']['my_new_value'] = XYZ`，在每次训练结束时回传给策略。

FreqAI 将字典中的 `my_new_value` 扩展至回传策略的 DataFrame，策略中可通过 `dataframe['my_new_value']` 使用。例如 `&*_mean`、`&*_std` 用于[创建动态目标阈值](freqai-configuration.md#creating-a-dynamic-target-threshold)。

若要从交易数据库使用实盘指标，示例如下：

```json
    "freqai": {
        "extra_returns_per_train": {"total_profit": 4}
    }
```

须在配置中预设标准字典以保证 DataFrame 形状；通常会被预测模型覆盖，模型未设置时需要默认值则返回预设值。

### 按时间重要性对特征加权

FreqAI 可用 `weight_factor` 通过指数函数让近期数据权重高于历史数据：

$$ W_i = \exp(\frac{-i}{\alpha*n}) $$

其中 $W_i$ 为 $n$ 个数据点中第 $i$ 个的权重。下图展示不同 weight factor 对特征集中数据点的影响。

![weight-factor](assets/freqai_weight-factor.jpg)

## 构建数据流水线

默认 FreqAI 按用户配置构建动态流水线：含 `MinMaxScaler(-1,1)` 与剔除零方差列的 `VarianceThreshold`。更多配置可启用其他步骤，如 `use_SVM_to_remove_outliers: true` 加入 [`SVMOutlierExtractor`](#identifying-outliers-using-a-support-vector-machine-svm)；`principal_component_analysis: true` 启用 PCA；`DI_threshold: 1` 启用 [DI](#identifying-outliers-with-the-dissimilarity-index-di)；`noise_standard_deviation: 0.1` 加噪声；`use_DBSCAN_to_remove_outliers: true` 启用 [DBSCAN](#identifying-outliers-with-dbscan)。

!!! note "更多信息"
    详见 [参数表](freqai-parameter-table.md)。


### 自定义流水线

建议按需自定义流水线：在 `IFreqaiModel` 的 `train()` 中设置 `dk.feature_pipeline`，或覆盖 `define_data_pipeline`/`define_label_pipeline` 而不改 `train()`：

!!! note "更多信息"
    FreqAI 使用遵循 Sklearn Pipeline API 的 [`DataSieve`](https://github.com/emergentmethods/datasieve) 流水线，并在 X、y、sample_weight 剔除、特征剔除、特征名跟踪等方面保持一致。

```python
from datasieve.transforms import SKLearnWrapper, DissimilarityIndex
from datasieve.pipeline import Pipeline
from sklearn.preprocessing import QuantileTransformer, StandardScaler
from freqai.base_models import BaseRegressionModel


class MyFreqaiModel(BaseRegressionModel):
    """
    Some cool custom model
    """
    def fit(self, data_dictionary: Dict, dk: FreqaiDataKitchen, **kwargs) -> Any:
        """
        My custom fit function
        """
        model = cool_model.fit()
        return model

    def define_data_pipeline(self) -> Pipeline:
        """
        User defines their custom feature pipeline here (if they wish)
        """
        feature_pipeline = Pipeline([
            ('qt', SKLearnWrapper(QuantileTransformer(output_distribution='normal'))),
            ('di', ds.DissimilarityIndex(di_threshold=1))
        ])

        return feature_pipeline
    
    def define_label_pipeline(self) -> Pipeline:
        """
        User defines their custom label pipeline here (if they wish)
        """
        label_pipeline = Pipeline([
            ('qt', SKLearnWrapper(StandardScaler())),
        ])

        return label_pipeline
```

此处定义训练与预测使用的精确流水线。多数 Sklearn 变换可经 `SKLearnWrapper` 包装使用，也可使用 [`DataSieve`](https://github.com/emergentmethods/datasieve) 中的变换。

可继承 datasieve `BaseTransform` 并实现 `fit()`、`transform()`、`inverse_transform()` 添加自定义变换：

```python
from datasieve.transforms.base_transform import BaseTransform
# import whatever else you need

class MyCoolTransform(BaseTransform):
    def __init__(self, **kwargs):
        self.param1 = kwargs.get('param1', 1)

    def fit(self, X, y=None, sample_weight=None, feature_list=None, **kwargs):
        # do something with X, y, sample_weight, or/and feature_list
        return X, y, sample_weight, feature_list

    def transform(self, X, y=None, sample_weight=None,
                  feature_list=None, outlier_check=False, **kwargs):
        # do something with X, y, sample_weight, or/and feature_list
        return X, y, sample_weight, feature_list

    def inverse_transform(self, X, y=None, sample_weight=None, feature_list=None, **kwargs):
        # do/dont do something with X, y, sample_weight, or/and feature_list
        return X, y, sample_weight, feature_list
```

!!! note "提示"
    可与 `IFreqaiModel` 放在同一文件。

### 将自定义 `IFreqaiModel` 迁移到新 Pipeline

若自定义 `IFreqaiModel` 仍依赖 `data_cleaning_train/predict()`，须迁移到新流水线；若不依赖则无需迁移。

迁移细节见 [此处](strategy_migration.md#freqai-new-data-pipeline)。

## 异常值检测

股票与加密市场存在大量非模式化异常点噪声。FreqAI 提供多种异常值识别方法以降低风险。

### 使用相异指数（DI）识别异常值

相异指数（DI）旨在量化模型每次预测的不确定性。

在配置中加入下列项可用 DI 从训练/测试集剔除异常点：

```json
    "freqai": {
        "feature_parameters" : {
            "DI_threshold": 1
        }
    }
```

将向 `feature_pipeline` 加入 `DissimilarityIndex` 且阈值为 1。DI 可因确定性不足丢弃特征空间中不存在的异常预测。FreqAI 计算每个训练点（特征向量）$X_{a}$ 与其他训练点的距离：

$$ d_{ab} = \sqrt{\sum_{j=1}^p(X_{a,j}-X_{b,j})^2} $$

$d_{ab}$ 为归一化点 $a$ 与 $b$ 的距离，$p$ 为特征维数。训练集特征距离 $\overline{d}$ 为平均距离均值：

$$ \overline{d} = \sum_{a=1}^n(\sum_{b=1}^n(d_{ab}/n)/n) $$

$\overline{d}$ 刻画训练数据散布，并与新预测特征向量 $X_k$ 到训练数据的距离比较：

$$ d_k = \arg \min d_{k,i} $$

从而估计 DI：

$$ DI_k = d_k/\overline{d} $$

通过 `DI_threshold` 调节外推：更高更宽松，允许离训练数据更远的预测；更低则丢弃更多预测。

下图为三维数据集的 DI 示意。

![DI](assets/freqai_DI.jpg)

### 使用支持向量机（SVM）识别异常值

下列配置可用 SVM 从训练/测试集剔除异常点：

```json
    "freqai": {
        "feature_parameters" : {
            "use_SVM_to_remove_outliers": true
        }
    }
```

将向 `feature_pipeline` 加入 `SVMOutlierExtractor`；SVM 在训练集上训练，判定超出特征空间的点将被移除。

可通过 `feature_parameters.svm_params` 提供 `shuffle`、`nu` 等 SVM 参数。

`shuffle` 默认 `False` 以保证结果一致。`True` 时若 `max_iter` 过小可能每次结果不同；增大 `max_iter` 可解决但耗时更长。

参数 `nu` 大致表示应视为异常点的比例，取值 0 到 1。

### 使用 DBSCAN 识别异常值

启用 `use_DBSCAN_to_remove_outliers` 可用 DBSCAN 聚类并剔除训练/测试或预测中的异常点：

```json
    "freqai": {
        "feature_parameters" : {
            "use_DBSCAN_to_remove_outliers": true
        }
    }
```

将向 `feature_pipeline` 加入 `DataSieveDBSCAN`；这是无需预设簇数的无监督聚类算法。

给定数据点数 $N$ 与距离 $\varepsilon$，DBSCAN 将 $\varepsilon$ 内至少有 $N-1$ 个邻居的点标为*核心点*；在核心点 $\varepsilon$ 内但自身邻居不足者为*边缘点*；簇为核心点与边缘点集合；$\varepsilon$ 内无邻居者为异常点。下图 $N=3$。

![dbscan](assets/freqai_dbscan.jpg)

FreqAI 使用 `sklearn.cluster.DBSCAN`（见 [scikit-learn](https://scikit-learn.org/stable/modules/generated/sklearn.cluster.DBSCAN.html)），`min_samples`（$N$）取特征集 K 线数的 1/4；`eps`（$\varepsilon$）由全部点成对距离的 k-distance 图肘点自动确定。


### 使用 PCA 进行数据降维

在配置中启用 `principal_component_analysis` 可降维：

```json
    "freqai": {
        "feature_parameters" : {
            "principal_component_analysis": true
        }
    }
```

对特征做 PCA，使解释方差 ≥ 0.999。降维可加快训练，便于保持模型更新。

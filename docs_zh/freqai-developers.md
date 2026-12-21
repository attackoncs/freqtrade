# 开发

## 项目架构

FreqAI 的架构与函数被泛化，以鼓励开发独特功能、函数与模型等。

类结构与详细算法概览见下图：

![image](assets/freqai_algorithm-diagram.jpg)

如图所示，FreqAI 由三个不同对象组成：

* **IFreqaiModel** — 单一持久对象，包含采集、存储、处理数据、工程特征、训练与推理所需的全部逻辑。
* **FreqaiDataKitchen** — 非持久对象，为每个资产/模型唯一创建。除元数据外，还包含多种数据处理工具。
* **FreqaiDataDrawer** — 单一持久对象，包含全部历史预测、模型及存取方法。

多种内置 [预测模型](freqai-configuration.md#using-different-prediction-models) 直接继承 `IFreqaiModel`。各模型可完全访问 `IFreqaiModel` 的全部方法，可随意覆盖。进阶用户多半仍主要覆盖 `fit()`、`train()`、`predict()` 及 `data_cleaning_train/predict()`。

## 数据处理

FreqAI 旨在以简化后处理并增强崩溃恢复（自动重载数据）的方式组织模型文件、预测数据与元数据。数据保存在 `user_data_dir/models/` 文件结构中，包含训练与回测相关的全部数据。`FreqaiDataKitchen()` 严重依赖该结构以正确训练与推理，因此不应手动修改。

### 文件结构

文件结构根据 [配置](freqai-configuration.md#setting-up-the-configuration-file) 中的模型 `identifier` 自动生成。下列结构展示后处理所需数据的存放位置：

| 结构 | 说明 |
|-----------|-------------|
| `config_*.json` | 模型专用配置文件的副本。 |
| `historic_predictions.pkl` | 包含该 `identifier` 模型在实盘部署全生命周期内产生的全部历史预测。用于崩溃或改配置后重载模型。主文件损坏时始终保留备份；FreqAI **自动**检测损坏并用备份替换。 |
| `pair_dictionary.json` | 包含训练队列及磁盘上最近训练模型的位置。 |
| `sub-train-*_TIMESTAMP` | 单个模型相关全部文件所在文件夹，例如：<br>
|| `*_metadata.json` — 模型元数据，如归一化最大/最小值、期望训练特征列表等。<br>
|| `*_model.*` — 写入磁盘以便崩溃后重载的模型文件。可为 `joblib`（常见 boosting 库）、`zip`（stable_baselines）、`hd5`（Keras 类型）等。<br>
|| `*_pca_object.pkl` — [PCA](freqai-feature-engineering.md#data-dimensionality-reduction-with-principal-component-analysis) 变换（配置中 `principal_component_analysis: True` 时），用于变换未见预测特征。<br>
|| `*_svm_model.pkl` — [SVM](freqai-feature-engineering.md#identifying-outliers-using-a-support-vector-machine-svm) 模型（`use_SVM_to_remove_outliers: True` 时），用于检测未见预测特征中的异常值。<br>
|| `*_trained_df.pkl` — 包含训练该 `identifier` 模型所用全部训练特征的 DataFrame，用于计算 [DI](freqai-feature-engineering.md#identifying-outliers-with-the-dissimilarity-index-di)，也可用于后处理。<br>
|| `*_trained_dates.df.pkl` — 与 `trained_df.pkl` 关联的日期，便于后处理。 |

示例文件结构如下：

```
├── models
│   └── unique-id
│       ├── config_freqai.example.json
│       ├── historic_predictions.backup.pkl
│       ├── historic_predictions.pkl
│       ├── pair_dictionary.json
│       ├── sub-train-1INCH_1662821319
│       │   ├── cb_1inch_1662821319_metadata.json
│       │   ├── cb_1inch_1662821319_model.joblib
│       │   ├── cb_1inch_1662821319_pca_object.pkl
│       │   ├── cb_1inch_1662821319_svm_model.joblib
│       │   ├── cb_1inch_1662821319_trained_dates_df.pkl
│       │   └── cb_1inch_1662821319_trained_df.pkl
│       ├── sub-train-1INCH_1662821371
│       │   ├── cb_1inch_1662821371_metadata.json
│       │   ├── cb_1inch_1662821371_model.joblib
│       │   ├── cb_1inch_1662821371_pca_object.pkl
│       │   ├── cb_1inch_1662821371_svm_model.joblib
│       │   ├── cb_1inch_1662821371_trained_dates_df.pkl
│       │   └── cb_1inch_1662821371_trained_df.pkl
│       ├── sub-train-ADA_1662821344
│       │   ├── cb_ada_1662821344_metadata.json
│       │   ├── cb_ada_1662821344_model.joblib
│       │   ├── cb_ada_1662821344_pca_object.pkl
│       │   ├── cb_ada_1662821344_svm_model.joblib
│       │   ├── cb_ada_1662821344_trained_dates_df.pkl
│       │   └── cb_ada_1662821344_trained_df.pkl
│       └── sub-train-ADA_1662821399
│           ├── cb_ada_1662821399_metadata.json
│           ├── cb_ada_1662821399_model.joblib
│           ├── cb_ada_1662821399_pca_object.pkl
│           ├── cb_ada_1662821399_svm_model.joblib
│           ├── cb_ada_1662821399_trained_dates_df.pkl
│           └── cb_ada_1662821399_trained_df.pkl

```

![freqai-logo](assets/freqai_doc_logo.svg)

# FreqAI

## 简介

FreqAI 是一套用于自动化多种任务的软件：训练预测型机器学习模型，在给定一组输入信号的情况下生成市场预测。总体而言，FreqAI 旨在成为在实时数据上轻松部署稳健机器学习库的沙箱（[详情](#freqai-在开源机器学习生态中的定位)）。

!!! Note
    FreqAI 自始至终都是非营利开源项目。FreqAI **没有**加密货币代币，**不**销售信号，除现有 [Freqtrade 文档](https://www.freqtrade.io/en/stable/freqai/) 外也**没有**独立域名。

特性包括：

* **自适应再训练** — 在 [实盘部署](freqai-running.md#live-deployments) 期间再训练模型，以监督方式自我适应市场
* **快速特征工程** — 基于用户编写的简单策略创建大规模丰富 [特征集](freqai-feature-engineering.md#feature-engineering)（1 万+ 特征）
* **高性能** — 多线程使自适应模型再训练可在独立线程（或可用 GPU 时）上进行，与模型推理（预测）及机器人交易操作分离；最新模型与数据保留在内存中以便快速推理
* **贴近现实的回测** — 通过 [回测模块](freqai-running.md#backtesting) 在历史数据上模拟自适应训练并自动再训练
* **可扩展性** — 通用稳健架构可接入 Python 中任意 [机器学习库/方法](freqai-configuration.md#using-different-prediction-models)；当前提供八个示例，含分类器、回归器与卷积神经网络
* **智能异常值剔除** — 使用多种 [异常值检测技术](freqai-feature-engineering.md#outlier-detection) 从训练与预测数据集中移除异常值
* **崩溃恢复** — 将训练好的模型写入磁盘以便快速从崩溃中恢复，并 [清理过时文件](freqai-running.md#purging-old-model-data) 以支撑长期模拟/实盘运行
* **自动数据归一化** — 以智能且统计上安全的方式 [归一化数据](freqai-feature-engineering.md#building-the-data-pipeline)
* **自动数据下载** — 计算数据下载时间范围，并在实盘部署中更新历史数据
* **入站数据清理** — 在训练与模型推理前安全处理 NaN
* **降维** — 通过 [主成分分析（PCA）](freqai-feature-engineering.md#data-dimensionality-reduction-with-principal-component-analysis) 缩减训练数据规模
* **机器人集群部署** — 一台机器人训练模型，多台 [消费者](producer-consumer.md) 使用其信号

## 快速开始

最快体验 FreqAI 的方式是在模拟交易模式下运行：

```bash
freqtrade trade --config config_examples/config_freqai.example.json --strategy FreqaiExampleStrategy --freqaimodel LightGBMRegressor --strategy-path freqtrade/templates
```

你将看到自动数据下载的启动过程，随后训练与交易并行进行。

!!! danger "非生产用途"
    Freqtrade 源码附带的示例策略用于展示/测试多种 FreqAI 功能，并针对小型计算机设计，便于开发者与用户之间做基准对比。**不宜**用于生产环境。

可作为起点的示例策略、预测模型与配置分别位于
`freqtrade/templates/FreqaiExampleStrategy.py`、`freqtrade/freqai/prediction_models/LightGBMRegressor.py` 与
`config_examples/config_freqai.example.json`。

## 总体思路

你为 FreqAI 提供一组自定义 *基础指标*（与 [典型 Freqtrade 策略](strategy-customization.md) 相同）以及目标值（*标签*）。对白名单中每个交易对，FreqAI 训练模型，根据自定义指标输入预测目标值。模型按预定频率持续再训练以适应市场。FreqAI 既可回测策略（在历史数据上周期性再训练以模拟现实），也可部署模拟/实盘。在模拟/实盘下，可将 FreqAI 设为在后台线程中不断再训练，使模型尽可能新。

下列图示概述算法，说明数据处理流水线与模型用法。

![freqai-algo](assets/freqai_algo.jpg)

### 重要的机器学习术语

**特征（Features）** — 基于历史数据、用于训练模型的参数。单根 K 线的全部特征存为一个向量。在 FreqAI 中，你在策略中构建的任何内容都可组成特征数据集。

**标签（Labels）** — 模型训练所拟合的目标值。每个特征向量关联一个由你在策略内定义的标签；标签有意面向未来，即你训练模型去预测的内容。

**训练（Training）** — 让模型学会将特征集与关联标签匹配的过程。不同类型模型“学习”方式不同，因此对特定应用可能优劣各异。FreqAI 已实现模型的更多信息见 [此处](freqai-configuration.md#using-different-prediction-models)。

**训练数据（Train data）** — 特征数据集的子集，在训练时喂给模型以“教会”模型如何预测目标；该数据直接影响模型中的权重连接。

**测试数据（Test data）** — 特征数据集的子集，用于训练后评估模型表现；不影响模型内部节点权重。

**推理（Inferencing）** — 将训练好的模型用于新的未见数据并产生预测的过程。

## 安装前提

常规 Freqtrade 安装流程会询问是否安装 FreqAI 依赖。若需使用 FreqAI，应回答「是」。若当时未选是，可在安装后手动执行：

``` bash
pip install -r requirements-freqai.txt
```

!!! Note
    低功耗 ARM 设备（如树莓派）上不会安装 Catboost，因该平台未提供 wheel。

### 与 Docker 一起使用

使用 Docker 时，可使用带 FreqAI 依赖的专用标签 `:freqai`。因此可将 docker compose 文件中的镜像行替换为 `image: freqtradeorg/freqtrade:stable_freqai`。该镜像包含常规 FreqAI 依赖。与原生安装类似，基于 ARM 的设备上 Catboost 不可用。若需 PyTorch 或强化学习，应使用 torch 或 RL 标签：`image: freqtradeorg/freqtrade:stable_freqaitorch`、`image: freqtradeorg/freqtrade:stable_freqairl`。

!!! note "docker-compose-freqai.yml"
    在 `docker/docker-compose-freqai.yml` 中提供了专用 docker-compose 文件，可通过 `docker compose -f docker/docker-compose-freqai.yml run ...` 使用，或复制以替换原 compose 文件。该文件还包含（默认禁用的）在 Docker 容器内启用 GPU 的配置；显然前提是系统具备 GPU 资源。

### FreqAI 在开源机器学习生态中的定位

预测股票/加密货币等混沌时间序列系统，需要一整套面向广泛假设检验的工具。近年稳健机器学习库（如 `scikit-learn`）的成熟为各类研究打开了空间，不同领域科学家可便捷地在众多成熟算法上原型化研究；这些易用库也让“公民科学家”用基础 Python 技能做数据探索。然而，在历史与实时混沌数据源上运用这些库在后勤上往往困难且昂贵，稳健的数据采集、存储与处理又是另一项挑战。[`FreqAI`](#freqai) 旨在提供通用、可扩展的开源框架，面向自适应建模的实盘部署以进行市场预测。`FreqAI` 框架实质上是以开源机器学习丰富生态为边界的沙箱；在 `FreqAI` 沙箱内，用户可组合多种第三方库，在免费的 7×24 混沌数据源——加密货币交易所数据——上检验创意假设。

### 引用 FreqAI

FreqAI 已 [发表于 Journal of Open Source Software](https://joss.theoj.org/papers/10.21105/joss.04864)。若研究中觉得 FreqAI 有用，请使用下列引用：

```bibtex
@article{Caulk2022, 
    doi = {10.21105/joss.04864},
    url = {https://doi.org/10.21105/joss.04864},
    year = {2022}, publisher = {The Open Journal},
    volume = {7}, number = {80}, pages = {4864},
    author = {Robert A. Caulk and Elin Törnquist and Matthias Voppichler and Andrew R. Lawless and Ryan McMullan and Wagner Costa Santos and Timothy C. Pogue and Johan van der Vlugt and Stefan P. Gehring and Pascal Schmidt},
    title = {FreqAI: generalizing adaptive modeling for chaotic time-series market forecasts},
    journal = {Journal of Open Source Software} } 
```

## 常见陷阱

FreqAI 不能与动态 `VolumePairlists`（或任何会动态增删交易对的 pairlist 过滤器）组合使用。
这是出于性能考虑：FreqAI 依赖快速预测/再训练。为此，它需要在模拟/实盘实例开始时一次性下载全部训练数据；FreqAI 会存储并追加新 K 线以供后续再训练。因此，若模拟运行中因成交量 pairlist 后出现新交易对，对应数据尚未就绪。但 FreqAI 可与 `ShufflePairlist` 或使用、且保持 pairlist 总数不变的 `VolumePairlist`（仅按成交量重排）配合使用。

## 更多学习资料

以下汇总部分外部材料，更深入介绍 FreqAI 各组件：

- [Real-time head-to-head: Adaptive modeling of financial market data using XGBoost and CatBoost](https://emergentmethods.medium.com/real-time-head-to-head-adaptive-modeling-of-financial-market-data-using-xgboost-and-catboost-995a115a7495)
- [FreqAI - from price to prediction](https://emergentmethods.medium.com/freqai-from-price-to-prediction-6fadac18b665)


## 支持

可在多处获取 FreqAI 支持，包括 [Freqtrade Discord](https://discord.gg/Jd8JYeWHc4)、专用 [FreqAI Discord](https://discord.gg/7AMWACmbjT) 以及 [GitHub Issues](https://github.com/freqtrade/freqtrade/issues)。

## 致谢

FreqAI 由一群各有所长的贡献者共同开发。

构思与软件开发：
Robert Caulk @robcaulk

理论研讨与数据分析：
Elin Törnquist @th0rntwig

代码审查与软件架构研讨：
@xmatthias

软件开发：
Wagner Costa @wagnercosta
Emre Suzen @aemr3
Timothy Pogue @wizrds

Beta 测试与缺陷报告：
Stefan Gehring @bloodhunter4rc, @longyu, Andrew Lawless @paranoidandy, Pascal Schmidt @smidelis, Ryan McMullan @smarmau, Juha Nykänen @suikula, Johan van der Vlugt @jooopiert, Richárd Józsa @richardjosza

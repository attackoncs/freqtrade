# 已弃用功能

本文列出开发团队标记为 DEPRECATED、已不再支持的命令行参数、配置项与功能。请勿在配置中继续使用。

## 已移除功能

### `--refresh-pairs-cached` 命令行选项

在回测、Hyperopt、edge 上下文中，该选项用于刷新回测用 K 线数据。因易混淆且拖慢回测（又不属于回测本身），已拆分为独立子命令 `freqtrade download-data`。

2019.7-dev（develop）弃用，2019.9 移除。

### **--dynamic-whitelist** 命令行选项

2018 年弃用，freqtrade 2019.6-dev / 2019.7 移除。请改用 [pairlists](plugins.md#pairlists-and-pairlist-handlers)。

### `--live` 命令行选项

回测上下文中用于下载最新 tick 数据，仅下载最近 500 根 K 线，不利于高质量回测数据。  
2019-7-dev / freqtrade 2019.8 移除。

### `ticker_interval`（现为 `timeframe`）

2020.6 起以 `timeframe` 取代 `ticker_interval`，兼容代码 2022.3 移除。

### 顺序运行多个 pairlist

配置中原 `"pairlist"` 已移除，由 `"pairlists"` 列表按序指定多个 pairlist 取代。  
`"pairlist"` 2019.11 弃用，2020.4 移除。

### volume-pairlist 中 bidVolume、askVolume 弃用

仅 quoteVolume 可跨资产比较，bidVolume、askVolume 2020.4 弃用，2020.9 移除。

### 用 order book 步进确定出场价

`order_book_min`、`order_book_max` 曾用于步进 orderbook 寻找下一 ROI 档位以提前挂单，会增加风险且无收益，2021.7 为维护性移除。

### 旧版 Hyperopt 模式

独立 hyperopt 文件 2021.4 弃用，2021.9 移除。请改用[参数化策略](hyperopt.md)以使用新 Hyperopt 界面。

## V2 与 V3 策略变更

2022.4 引入逐仓合约/空头交易，配置与策略接口有较大变更。

我们尽量保持与现有策略兼容；若仅做现货，可不必修改。未来可能弃用当前接口，会另行公告并设过渡期。

请按[策略迁移](strategy_migration.md)迁移以使用新功能。

### Webhook — 2022.4 变更

#### `buy_tag` 重命名为 `enter_tag`

主要影响策略与 Webhook。会保留 1–2 个版本的兼容（`buy_tag` 与 `enter_tag` 均可用），之后 Webhook 将不再支持 `buy_tag`。

#### 命名变更

Webhook 术语由 sell/buy 改为 exit/entry，并去掉 webhook 前缀：

* `webhookbuy`, `webhookentry` -> `entry`
* `webhookbuyfill`, `webhookentryfill` -> `entry_fill`
* `webhookbuycancel`, `webhookentrycancel` -> `entry_cancel`
* `webhooksell`, `webhookexit` -> `exit`
* `webhooksellfill`, `webhookexitfill` -> `exit_fill`
* `webhooksellcancel`, `webhookexitcancel` -> `exit_cancel`

## 移除 `populate_any_indicators`

2023.3 移除，改为拆分的特征与目标方法。详见[迁移文档](strategy_migration.md#freqai-strategy)。

## 从配置中移除 `protections`

通过 `"protections": []` 在配置中设置 protections 已于 2024.10 移除（弃用警告超过 3 年）。

## hdf5 数据存储

2024.12 弃用，2025.1 移除。建议改用 feather。  
更新前请用 [`convert-data` 子命令](data-download.md#sub-command-convert-data)转换现有数据。

## 通过配置的高级日志

经 `--logfile systemd` / `--logfile journald` 配置 syslog、journald 于 2025.3 弃用。请改用基于配置的[日志设置](advanced-setup.md#advanced-logging)。

## 移除 edge 模块

edge 2023.9 弃用，2025.6 移除。功能已全部删除，配置 edge 会报错。

## 动态资金费率处理调整

2025.12 起支持低至 1h 的动态资金费率；标记价与资金费率 K 线时间周期对各支持合约的交易所统一为 1h。

标记价与 funding_fee K 线周期变更（常从 8h 到 1h）后，已下载数据需调整或部分重下。  
可全部重下（`freqtrade download-data [...] --erase`，:warning: 耗时长）或选择性下载。

### 策略

多数策略无需改动。使用 `@informative("8h", candle_type="funding_rate")` 或类似写法须改为 1h。  
`dp.get_pair_dataframe(metadata["pair"], "8h", candle_type="funding_rate")` 同样改为 1h。

freqtrade 会自动调整时间周期并返回 `funding_rates`，即使时间周期写错；会发警告，仍可能破坏策略。

### 选择性重下数据

以下脚本为示例，请按交易所与时间周期调整！

``` bash
# Cleanup no longer needed data
rm user_data/data/<exchange>/futures/*-mark*
rm user_data/data/<exchange>/futures/*-funding_rate*

# download new data (only required once to fix the mark and funding fee data)
freqtrade download-data -t 1h --trading-mode futures --candle-types funding_rate mark [...] --timerange <full timerange you've got other data for>

```

完成后 funding_rates 与 mark 数据为 1h。可用 `freqtrade list-data --exchange <yourexchange> --show` 验证。

!!! Note "Additional arguments"
    若配置或 user_data 非默认，可能还需额外参数（如配置文件）。

**Hyperliquid** 为特例：不再要求 1h mark 数据，而使用常规 K 线（该数据本不存在，与 1h 合约 K 线相同）。Hyperliquid 不支持 download-data（无历史数据），用户无需操作。

## FreqAI 中的 Catboost 模型

2025.12 移除 CatBoost 模型，不再主动支持。  
已有 CatBoost 模型的机器人可从 git 历史复制到自定义模型并手动安装 Catboost。  
建议改用 LightGBM、XGBoost 等受支持库。

* [CatboostRegressor](https://github.com/freqtrade/freqtrade/blob/c6f3b0081927e161a16b116cc47fb663f7831d30/freqtrade/freqai/prediction_models/CatboostRegressor.py)
* [CatboostClassifier](https://github.com/freqtrade/freqtrade/blob/c6f3b0081927e161a16b116cc47fb663f7831d30/freqtrade/freqai/prediction_models/CatboostClassifier.py)
* [CatboostClassifierMultiTarget](https://github.com/freqtrade/freqtrade/blob/c6f3b0081927e161a16b116cc47fb663f7831d30/freqtrade/freqai/prediction_models/CatboostClassifierMultiTarget.py)

## armhf（32 位树莓派）Docker 镜像

2025.9 起弃用预构建 armhf（`linux/arm/v7`）镜像，2026.10 后不再构建发布。仅影响 32 位系统的旧树莓派。这些系统需按[安装文档](installation.md)原生安装。建议尽可能升级到 64 位（arm64），多架构 Docker 镜像仍可用。

## 资金费率数据存储格式

2026.8 起，资金费率按实际列存储：`date` 与 `funding_rate`。  
此前按普通 K 线存储，费率在 `open`，`high`、`low`、`close`、`volume` 为 0。

无需主动迁移旧数据；读取时识别旧格式，下次存储（如下次 `download-data`）会重写为新格式。

### 资金费率 — 策略变更

通过 `dp.get_pair_dataframe(..., candle_type="funding_rate")` 或 `@informative("1h", candle_type="funding_rate")` 使用资金费率的策略，应使用 `funding_rate` 列而非 `open`。

`open` 仍作为 `funding_rate` 的弃用别名保留，未来会移除。`high`、`low`、`close`、`volume` 对资金费率恒为 0，已不再提供。

!!! Warning "Funding rate dataframes not padded"
    资金费率 DataFrame 每事件一行（通常每 1h、4h 或 8h），回测与 dry/live 均如此。  
    策略须按日期合并到主 DataFrame；按列位置直接赋值会产生错误（多为 `NaN`）。  
    详见[策略定制](strategy-customization.md#historic-funding-rate-data)。

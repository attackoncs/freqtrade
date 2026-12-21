# 开发帮助

本页面向 Freqtrade 开发者、希望贡献代码或文档的参与者，以及希望理解所运行应用源码的用户。

欢迎各类贡献、缺陷报告与修复、文档改进、增强与想法。我们在 [GitHub](https://github.com) [跟踪 Issue](https://github.com/freqtrade/freqtrade/issues)，也可在 [Discord 开发频道](https://discord.gg/p7nuUNVfP7)提问。

## 文档

文档位于 [https://freqtrade.io](https://www.freqtrade.io/)，每个新功能 PR 须提供相应文档。

文档特殊块（如 Note）见 [此处](https://squidfunk.github.io/mkdocs-material/reference/admonitions/)。

本地测试文档：

``` bash
pip install -r docs/requirements-docs.txt
mkdocs serve
```

将启动本地服务器（通常端口 8000）以便预览效果。

## 开发环境

配置开发环境可使用 [DevContainer](#devcontainer-setup)，或在 `setup.sh` 中对「Do you want to install dependencies for dev [y/N]?」回答「y」。
亦可手动安装后执行 `pip3 install -r requirements-dev.txt` 与 `pip3 install -e .[all]`。

将安装 `pytest`、`ruff`、`mypy`、`coveralls` 等开发工具。

安装 git hook：

``` bash
pre-commit install
```

pre-commit 在每次提交前自动检查；格式问题会导致提交失败并提示修复，减少 CI 失败与维护负担。

需要时可手动运行 `pre-commit run -a`。

提 PR 前请阅读 [贡献指南](https://github.com/freqtrade/freqtrade/blob/develop/CONTRIBUTING.md)。

### DevContainer 搭建

最快方式是 [VSCode](https://code.visualstudio.com/) + Remote Container 扩展，无需在本机安装 Freqtrade 专用依赖即可启动机器人。

#### DevContainer 依赖

* [VSCode](https://code.visualstudio.com/)
* [docker](https://docs.docker.com/install/)
* [Remote container extension documentation](https://code.visualstudio.com/docs/remote)

Remote Container 扩展详见官方文档。

### 测试

新代码应有基础单元测试；复杂功能 Reviewer 可能要求更深入测试。必要时团队可协助指导（但不会代写测试）。

#### 如何运行测试

在仓库根目录运行 `pytest` 执行全部用例并确认环境正确。

!!! Note "功能分支"
    测试应在 `develop` 与 `stable` 通过；其他分支可能仍在开发。

#### 测试中检查日志

测试中用 `log_has()` 与 `log_has_re()`（正则）检查日志，可从 `conftest.py` 导入。

示例：

``` python
from tests.conftest import log_has, log_has_re

def test_method_to_test(caplog):
    method_to_test()

    assert log_has("This event happened", caplog)
    # Check regex with trailing number ...
    assert log_has_re(r"This dynamic event happened and produced \d+", caplog)

```

### 调试配置

推荐使用 VSCode（Python 扩展）与下列 launch 配置（`.vscode/launch.json`），具体因环境而异。

``` json
{
    "name": "freqtrade trade",
    "type": "debugpy",
    "request": "launch",
    "module": "freqtrade",
    "console": "integratedTerminal",
    "args": [
        "trade",
        // Optional:
        // "--userdir", "user_data",
        "--strategy", 
        "MyAwesomeStrategy",
    ]
},
```

可在 `"args"` 中添加 CLI 参数；在策略内打断点可调试策略。

PyCharm 类似：模块名 `freqtrade`，参数设在启动配置中。

??? Tip "正确使用 venv"
    使用虚拟环境时确保编辑器选中正确 venv，避免 unknown import。

    #### VSCode

    在 VSCode 用「Python: Select Interpreter」选择环境，或手动指定路径。

    #### PyCharm

    在 PyCharm「Run/Debug Configurations」中选择环境。
    ![Pycharm debug configuration](assets/pycharm_debug.png)

!!! Note "启动目录"
    假定仓库已检出且编辑器在仓库根（`pyproject.toml` 在顶层）打开。

## 错误处理

Freqtrade 异常均继承 `FreqtradeException`，不应直接使用基类，应使用专门子类。

异常继承层次概览：

```
+ FreqtradeException
|
+---+ OperationalException
|   |
|   +---+ ConfigurationError
|
+---+ DependencyException
|   |
|   +---+ PricingError
|   |
|   +---+ ExchangeError
|       |
|       +---+ TemporaryError
|       |
|       +---+ DDosProtection
|       |
|       +---+ InvalidOrderException
|           |
|           +---+ RetryableOrderError
|           |
|           +---+ InsufficientFundsError
|
+---+ StrategyError
```

---

## 插件

### Pairlist

有新的交易对筛选算法？欢迎尝试并尽量回馈上游。

下文帮助你开发新的 Pairlist Handler。

先阅读 [VolumePairList](https://github.com/freqtrade/freqtrade/blob/develop/freqtrade/plugins/pairlist/VolumePairList.py) Handler 并复制为你的 Handler。

该 Handler 简单，适合作为入门示例。

修改 Handler 类名（宜与模块文件名一致）。

基类提供 `self._exchange`、`self._pairlistmanager`、`self._config`、`self._pairlistconfig` 及在 pairlist 链中的位置。

```python
        self._exchange = exchange
        self._pairlistmanager = pairlistmanager
        self._config = config
        self._pairlistconfig = pairlistconfig
        self._pairlist_pos = pairlist_pos
```

!!! Tip
    须在 `constants.py` 的 `AVAILABLE_PAIRLISTS` 注册，否则不可选。

需实现的方法如下：

#### Pairlist 配置

Pairlist 链在配置 `"pairlists"` 数组中配置，每项对应链中一个 Handler。

惯例用 `"number_assets"` 指定 pairlist 最大交易对数，请保持一致体验。

可按需添加参数，如 `VolumePairList` 的 `"sort_key"`。

#### short_desc

返回用于 Telegram 消息的描述。

应含 Handler 名称与资产数量简述，格式 `"PairlistName - top/bottom X pairs"`。

#### gen_pairlist

若 Handler 可作为链首生成初始 pairlist（如 `StaticPairList`、`VolumePairList`），覆盖此方法。

每次迭代调用（仅链首时），重计算宜加缓存。

须返回 pairlist 供后续 Handler 处理。

验证可选；父类提供 `verify_blacklist`、`_whitelist_for_active_markets`。限制数量时建议使用以免结果过短。

#### filter_pairlist

pairlist manager 对链中每个 Handler 调用此方法。

每次迭代调用，重计算宜缓存。

参数为上游 pairlist 与预取的 `tickers`（`get_tickers()`）。

基类默认对每项调用 `_validate_pair()`，可覆盖 `filter_pairlist()` 或实现 `_validate_pair()`。

覆盖时须返回 pairlist 传给下一 Handler。

验证可选；父类提供 `verify_blacklist(pairlist)` 与 `_whitelist_for_active_markets(pairlist)` 做默认过滤。限制返回交易对数量时建议使用，以免最终结果短于预期。

`VolumePairList` 中实现排序与早期验证以控制返回数量。

##### 示例

``` python
    def filter_pairlist(self, pairlist: list[str], tickers: dict) -> List[str]:
        # Generate dynamic whitelist
        pairs = self._calculate_pairlist(pairlist, tickers)
        return pairs
```

### Protections

请先读 [Protection 文档](plugins.md#protections)。本指南面向开发新 Protection 的开发者。

Protection 不应直接用 datetime，应使用提供的 `date_now`，以支持回测。

!!! Tip "编写新 Protection"
    建议复制现有 Protection 作模板。

#### 实现新 Protection

所有 Protection 须继承 `IProtection` 并实现：

* `short_desc()`
* `global_stop()`
* `stop_per_pair()`.

`global_stop()` 与 `stop_per_pair()` 须返回 `ProtectionReturn`，含：

* 锁定交易对 — 布尔
* lock until — datetime — 锁定至何时（向上取整到下一根新 K 线）
* reason — string — 用于日志与数据库
* lock_side — long、short 或 '*'。

`until` 应通过 `calculate_lock_end()` 计算。

应用 `"stop_duration"` / `"stop_duration_candles"` 定义锁定时长，内容作为 `self._stop_duration`。

若需回看期，使用 `"lookback_period"` / `"lockback_period_candles"` 保持一致。

#### 全局与局部停止

Protection 有两种限时停止交易方式：

* 按交易对（局部）
* 全部交易对（全局）

##### 按交易对 Protection

按交易对实现须 `has_local_stop=True`；平仓完成时调用 `stop_per_pair()`。

##### 全局 Protection

全局 Protection 跨全部交易对评估并锁定（全局 PairLock）；须 `has_global_stop=True`；平仓完成时调用 `global_stop()`。

##### 计算锁定结束时间

锁定结束时间应基于所考虑的最后一笔交易，避免回看期长于锁定期时重复锁定。

`IProtection` 在 `calculate_lock_end()` 中提供辅助方法。

---

## 实现新交易所（进行中）

!!! Note
    本节尚不完整，非新交易所测试的完整指南。

!!! Note
    运行下列测试前请使用最新 CCXT。
    虚拟环境中 `pip install -U ccxt` 更新；原生 Docker 不支持这些测试，DevContainer 可完成所需操作。

多数 CCXT 支持的交易所应可直接使用。

特定交易所类在 `freqtrade/exchange`，并须在 `freqtrade/exchange/__init__.py` 导入。建议参考现有实现。

!!! Warning
    实现与测试交易所需反复试错，且需一定开发经验。

快速测试公开端点：在 `tests/exchange_online/conftest.py` 添加配置并运行 `pytest --longrun tests/exchange_online/test_ccxt_compat.py`。
通过是基本要求，但仅测公开端点，不保证私有端点（下单等）正确。

亦可用 `freqtrade download-data` 下载数月数据并检查无缺口、范围正确。

这是列为支持或社区测试交易所的前提。
以下为增强项，非两类列表的绝对必需。

额外测试/步骤：

* 验证 `fetch_ohlcv()` 数据并必要时调整 `ohlcv_candle_limit`
* Check L2 orderbook limit range (API documentation) - and eventually set as necessary
* Check if balance shows correctly (*)
* Create market order (*)
* Create limit order (*)
* Cancel order (*)
* Complete trade (enter + exit) (*)
  * Compare result calculation between exchange and bot
  * Ensure fees are applied correctly (check the database against the exchange)

（*）需要 API 密钥与余额。

### 交易所止损

确认新交易所 API 是否支持交易所止损。

CCXT 尚未统一交易所止损，须自行实现交易所专用参数；参考 `binance.py` 与交易所 API 文档、[CCXT Issues](https://github.com/ccxt/ccxt/issues)。

### 不完整 K 线

拉取 OHLCV 可能得到不完整 K 线（因交易所而异）。以 `"1d"` 为例：调用 `fetch_ohlcv()` 看最后一根日期；若变化或为未完成 K 线则应丢弃，否则指标假设全为完整 K 线会产生大量假信号。默认移除最后一根。

可用下列片段检查新交易所行为：

``` python
import ccxt
from datetime import datetime, timezone
from freqtrade.data.converter import ohlcv_to_dataframe
ct = ccxt.binance()  # Use the exchange you're testing
timeframe = "1d"
pair = "BTC/USDT"  # Make sure to use a pair that exists on that exchange!
raw = ct.fetch_ohlcv(pair, timeframe=timeframe)

# convert to dataframe
df1 = ohlcv_to_dataframe(raw, timeframe, pair=pair, drop_incomplete=False)

print(df1.tail(1))
print(datetime.now(timezone.utc))
```

``` output
                         date      open      high       low     close  volume  
499 2019-06-08 00:00:00+00:00  0.000007  0.000007  0.000007  0.000007   26264344.0  
2019-06-09 12:30:27.873327
```

输出含交易所最后一条与当前 UTC 日期。同一天则最后一根视为不完整应丢弃（保持 `"ohlcv_partial_candle"` 为 True/默认）。否则设 `False`。亦可多次运行观察成交量在同日是否变化。

部分交易所在无成交区间不返回零成交量 K 线；freqtrade 会按 K 线节奏重查。刚收盘的 K 线可能延迟或更新，仅在收盘后 `ohlcv_late_candle_grace_secs` 秒（默认 15，不超过半周期）后才视为最终并从 REST 轮询提供，策略不会看到不完整 K 线。对已知更晚发布 K 线的交易所可提高该值。

### 更新 Binance 缓存杠杆档位

应定期更新杠杆档位，需已启用期货的认证账户。

``` python
import ccxt
import json
from pathlib import Path

exchange = ccxt.binance({
    'apiKey': '<apikey>',
    'secret': '<secret>',
    'options': {'defaultType': 'swap'}
    })
_ = exchange.load_markets()

lev_tiers = exchange.fetch_leverage_tiers()

# Assumes this is running in the root of the repository.
file = Path('freqtrade/exchange/binance_leverage_tiers.json')
json.dump(dict(sorted(lev_tiers.items())), file.open('w'), indent=2)

```

然后将文件贡献上游供他人使用。

## 更新示例 Notebook

更新示例 Notebook 后应运行下列命令以与文档同步：

``` bash
jupyter nbconvert --ClearOutputPreprocessor.enabled=True --inplace freqtrade/templates/strategy_analysis_example.ipynb
jupyter nbconvert --ClearOutputPreprocessor.enabled=True --to markdown freqtrade/templates/strategy_analysis_example.ipynb --stdout > docs/strategy_analysis_example.md
```

## 回测文档结果

生成回测输出：

``` bash
# Assume a dedicated user directory for this output
freqtrade create-userdir --userdir user_data_bttest/
# set can_short = True
sed -i "s/can_short: bool = False/can_short: bool = True/" user_data_bttest/strategies/sample_strategy.py

freqtrade download-data --timerange 20250625-20250801 --config tests/testdata/config.tests.usdt.json --userdir user_data_bttest/ -t 5m

freqtrade backtesting --config tests/testdata/config.tests.usdt.json -s SampleStrategy --userdir user_data_bttest/ --cache none --timerange 20250701-20250801
```

## 持续集成

记录 CI 流水线的一些决策。

* CI 在 Linux（ubuntu）、macOS、Windows 上运行。
* Docker 镜像为 `stable`、`develop` 构建多架构。
* Docker images containing Plot dependencies are also available as `stable_plot` and `develop_plot`.
* Docker images contain a file, `/freqtrade/freqtrade_commit` containing the commit this image is based of.
* Full docker image rebuilds are run once a week via schedule.
* Deployments run on ubuntu.
* All tests must pass for a PR to be merged to `stable` or `develop`.

## 创建发布

本节面向维护者，说明如何创建发布。

!!! Note "通过 Github Actions 自动化"
    发布 PR 与 GitHub Release 已由 Actions 自动化；下列手动步骤供自动化失败时参考。

### 创建发布 PR

在 Github Actions 对 `develop` 运行 "Create release PR" 工作流（`.github/workflows/release-pr.yml`）。
This workflow will:

* Create the `new_release` branch from the current state of `develop`.
* Merge `stable` into this branch.
* Remove the `-dev` suffix from the version in `freqtrade/__init__.py` and `ft_client/freqtrade_client/__init__.py`, and commit this change.
* Push the branch and create a PR against the **stable branch**, using the release template (`docs/includes/release_template.md`) including the full changelog as description.

PR 创建后：

* 填写 PR 描述中 "Highlighted changes"，将成为发布说明。
* 将 develop 版本更新为下一版如 `2025.8-dev`。

!!! Note
    工作流在受保护 `release` 环境运行，仅维护者可执行；已有 `new_release` 分支会中止。

### FreqUI 发布

若 FreqUI 有重大更新，合并发布分支前须发布 FreqUI 并确保其 CI 通过。

### 创建 GitHub release / 标签

发布 PR 合并入 `stable` 后，"Create release" 工作流自动创建 release/标签；版本取自 `freqtrade/__init__.py`，描述取自 PR；发布触发 PyPI 与 Docker；随后删除 `new_release` 分支。

??? example "手动发布"
    **Create release branch**

    !!! Note
        Make sure that the `stable` branch is up-to-date!

    First, pick a commit that's about one week old (to not include latest additions to releases).

    ``` bash
    # create new branch
    git checkout -b new_release <commitid>
    ```

    Determine if crucial bugfixes have been made between this commit and the current state, and eventually cherry-pick these.

    * Merge the release branch (stable) into this branch.
    * Edit `freqtrade/__init__.py` and add the version matching the current date (for example `2025.7` for July 2025). Minor versions can be `2025.7.1` should we need to do a second release that month. Version numbers must follow allowed versions from PEP0440 to avoid failures pushing to pypi.
    * Commit this part.
    * Push that branch to the remote and create a PR against the **stable branch**.
    * 将 develop 版本更新为下一版如 `2025.8-dev`。

    **Create changelog from git commits**

    ``` bash
    # Needs to be done before merging / pulling that branch.
    git log --oneline --no-decorate --no-merges stable..new_release
    ```

    To keep the release-log short, best wrap the full git changelog into a collapsible details section.

    ```markdown
    <details>
    <summary>Expand full changelog</summary>

    ... Full git changelog

    </details>
    ```

    **FreqUI release**

    If FreqUI has been updated substantially, make sure to create a release before merging the release branch.
    Make sure that freqUI CI on the release is finished and passed before merging the release.

    **Create github release / tag**

    Once the PR against stable is merged (best right after merging):

    * Use the button "Draft a new release" in the Github UI (subsection releases).
    * Use the version-number specified as tag.
    * Use "stable" as reference (this step comes after the above PR is merged).
    * Use the above changelog as release comment (as codeblock).
    * Use the below snippet for the new release

    ??? Tip "Release template"
        ````
        --8<-- "includes/release_template.md"
        ````

## 发布

### PyPI

!!! Warning "手动发布"
    该流程已自动化，通常无需手动推 PyPI。

??? example "手动发布"
    手动发布 PyPI：

    额外需要 `wheel`、`twine` 及有权限的 PyPI 账户。

    ``` bash
    pip install -U build
    python -m build --sdist --wheel

    # For pypi test (to check if some change to the installation did work)
    twine upload --repository-url https://test.pypi.org/legacy/ dist/*

    # For production:
    twine upload dist/*
    ```

    请勿向正式 PyPI 推送非发布版本。

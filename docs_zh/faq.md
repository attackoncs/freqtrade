# Freqtrade 常见问题

## 支持的市场

Freqtrade 支持现货，部分交易所支持合约。最新支持列表见[文档首页](index.md#supported-futures-exchanges)。

### 机器人能否开空头仓位？

Freqtrade 可在合约市场开空头。  
需要策略支持，且配置中 `"trading_mode": "futures"`。  
请先阅读[杠杆相关文档](leverage.md)。

现货市场有时可使用杠杆现货代币（反映反向对，如 BTCUP/USD、BTCDOWN/USD、ETHBULL/USD、ETHBEAR/USD 等），也可用 Freqtrade 交易。

### 机器人能否交易期权或合约？

部分交易所支持合约，列表见[文档首页](index.md#supported-futures-exchanges)。

## 新手提示

* 编写策略与 Hyperopt 文件时，建议使用 VSCode、PyCharm 等编辑器，便于语法高亮、行号与定位语法错误（启动时 Freqtrade 通常会指出）。

## 常见问题

### Freqtrade 能否在同一交易对上并行开多个仓位？

不能。每个交易对同时仅有一个仓位。  
可用 [`adjust_trade_position()` 回调](strategy-callbacks.md#adjust-trade-position) 调整持仓。

回测中的 `--eps` 选项仅用于标出「隐藏」信号，实盘无效。

### 是否支持沙盒账户？

不支持，但可用 dry-run 模拟交易而不动用真实资金。

沙盒是独立模拟市场，环境不真实，订单簿、流动性与交易行为（参与者很少）不同，不适合真实策略测试。

### 机器人无法启动

运行 `freqtrade trade --config config.json` 出现 `freqtrade: command not found`。

可能原因：

* 虚拟环境未激活。  
  * 执行 `source .venv/bin/activate`。
* 安装未完成。  
  * 参阅[安装文档](installation.md)。

### 机器人启动但处于 STOPPED 状态

请在 `config.json` 中将 `initial_state` 设为 `"running"`。

### 等了 5 分钟为何仍无交易？

* 视入场策略、白名单币种数量、行情等，可能要数小时甚至更久才有合适入场，请耐心。

* 回测可粗略估计交易次数，但不保证时间均匀分布——可能某天 20 笔、之后一周 0 笔。

* 可能是配置错误，请查日志：仅有心跳无买入信号，或存在错误/异常。

### 已做 12 笔交易，为何总盈亏为负？

12 笔样本太少。回测往往在数千笔后才见整体为正，个别币种仍可能长期亏损。  
我们会持续改进，但交易始终有风险，按月看可能小幅盈利，几笔无法说明问题。

### 想改配置，是否必须停掉机器人？

不必。可编辑配置后用 `/reload_config` 重载；机器人会停止、重载配置与策略后以新配置重启。

### 为何卖出后仍剩一部分币？

称为「粉尘」（coin dust），各交易所都可能出现。  
许多交易所从「到账币种」扣手续费——买 100 个币可能只到 99.9。  
若只能整手交易（如 1 个币一手），无法卖出 0.9（或 99.9），只能向下取整卖 99。

非机器人独有问题，手动交易也会遇到。  
Freqtrade 会卖 99，但手续费常低于最小可交易单位。  
剩余粉尘留在交易所通常合理，下次再买会逐步吃掉余额，很难再恰好归零。

可行时（如 Binance）用交易所专用手续费币种可避免：账户有 BNB 并开启「用 BNB 支付手续费」，BNB 会缓降，粉尘问题减轻（Freqtrade 盈亏计算会含手续费）。其他交易所可能无法避免，只能接受或换所。

### 向交易所充值后机器人未识别

Freqtrade 在需要下单前会更新余额。  
RPC（Telegram `/balance`、API `/balance`）最多每小时触发一次更新。

若启用 `adjust_trade_position` 且有可调整持仓，钱包每小时刷新一次。  
要立即更新可用 `/reload_config` 重启机器人。

### 想使用未完成的 K 线

Freqtrade 不向策略提供未完成 K 线。使用未完成 K 线会导致重绘，产生回测无法复现、事后难以验证的「幽灵」买入。

可通过 [DataProvider](strategy-customization.md#orderbookpair-maximum) 的 orderbook 或 ticker 使用「当前」行情，但回测中不可用。

### 能否只平仓、不做新入场？

Telegram 可用 `/stopentry` 禁止新入场，再 `/forceexit all` 平掉所有持仓。

### 手动卖了机器人管理的资金后日志报错

Freqtrade 假定其开仓由机器人管理。  
若误卖资金，会尽力通过交易所订单重新关联。

这是尽力而为，并非总能成功，尤其在不支持的订单类型（OCO、冰山等）或较旧交易（交易所已无完整订单信息）时。限制因所而异，见各所 API 文档。

### 同一机器运行多个机器人

见[高级设置](advanced-setup.md#running-multiple-instances-of-freqtrade)。

### 启动时报 "Impossible to load Strategy"

表示无法加载策略。  
可用 `freqtrade list-strategies` 列出策略，输出含是否可加载的状态列。

请检查：

* 策略名是否正确？区分大小写，须与策略**类名**一致（非文件名）。
* 是否在 `user_data/strategies` 且扩展名为 `.py`？
* 此前日志是否有警告？可能缺依赖。
* Docker：策略目录是否正确挂载（检查 docker-compose 的 volumes）？

### 日志出现 "Missing data fillup"

警告表示最新 K 线中有缺失。  
部分交易所某时间周期无成交时只返回有成交量的 K 线，低流动性交易对较常见。

若 pairlist 中全部交易对都出现，可能是交易所近期故障，请查看交易所公告。

无论原因，Freqtrade 会用「空」K 线填充：开高低收为前一根收盘价，成交量为空；图表上常显示为 `_`，与交易所零成交量表示方式一致。

### 日志出现 "Price jump between 2 candles detected"

警告表示两根 K 线间价格跳变超过 30%，可能停盘或代币置换（如 2021 年 COCOS 从 0.0000154 跳到 0.01621）。  
常伴随 [Missing data fillup](#im-getting-missing-data-fillup-messages-in-the-log)。

### 是否支持拆股、重新面额或合约变更？

不支持。不会检测或处理交易所的拆分、反向拆分、代币置换或合约单位变更。  
事件发生时有持仓仍保留原交易对、数量与开仓价，而交易所价格已用新单位，可能导致盈亏计算错误，实盘中出场数量错误或失败。

Dry-run 也不知道市场暂停，模拟订单可能在交易所禁止交易期间成交。

交易所通常会提前公告。建议在事件前平掉相关仓位（如 `/forceexit <tradeid>`），并将交易对拉黑直至完成。若已受影响，需手动修正，例如 `/delete <tradeid>` 或通过 FreqUI 删除后在交易所自行处理。

### 想重置机器人数据库

删除数据库（默认 `tradesv3.sqlite` 或 `tradesv3.dryrun.sqlite`），或用 `--db-url` 指定新库（如 `sqlite:///mynewdatabase.sqlite`）。

### 日志出现 "Outdated history for pair xxx"

表示最后一根 K 线过时（非最后一根完整 K 线），因此不会对该交易对入场——基于陈旧信息交易通常不可取。

可能原因：

* 交易所故障 → 查状态页/博客/Twitter。
* 系统时间错误 → 校对时间。
* 几乎无成交的交易对 → 在交易所网页查看策略所用周期；某周期无成交量（成交量为 0、K 线为 `_`）则该周期无成交，宜避免，以免影响成交。
* API 问题 → 返回错误数据（完整列出，支持交易所上少见）。

### 日志出现 "Couldn't reuse watch for xxx"

信息性消息：尝试使用 WebSocket K 线但交易所未提供正确数据。  
可能因 WebSocket 中断，或该周期无成交。

Freqtrade 会回退到 REST API，迭代略慢，但不影响正常运行。

### "Exchange XXX does not support market orders." 无法运行策略

表示交易所不支持市价单，而 [order_types](configuration.md/#understand-order_types) 中某处设为 `"market"`。策略可能针对其他交易所编写，将 stoploss 设为 market（多数支持市价单的所更合适，Gate.io 等则不行）。

在策略中将 order_types 改为 limit：

``` python
    order_types = {
        ...
        "stoploss": "limit",
        ...
    }
```

若在自定义配置而非策略中定义 order_types，配置中也需同样修改。

### 实盘启动 API 权限错误

`Invalid API-key, IP, or permissions for action` 即字面意思：密钥无效（复制错误？检查首尾空格）、过期，或运行机器人的 IP 未在交易所 API 控制台放行。  
通常需要「现货交易」或等价权限；合约一般需单独开启。

### 如何在日志中搜索内容？

默认日志写入 stderr，便于与回测、Hyperopt 等输出分离，也便于策略中 `print()` 与工具子命令区分。用 grep 时需重定向 stderr：

* Unix 常见写法：
```shell
$ freqtrade --some-options 2>&1 >/dev/null | grep 'something'
```
（`2>&1` 与 `>/dev/null` 须按此顺序）

* Bash 进程替换：
```shell
$ freqtrade --some-options 2> >(grep 'something') >/dev/null
```
或
```shell
$ freqtrade --some-options 2> >(grep -v 'something' 1>&2)
```

* 或用 `--logfile`：
```shell
$ freqtrade --logfile /path/to/mylogfile.log --some-options
```
再：
```shell
$ cat /path/to/mylogfile.log | grep 'something'
```
或实时：
```shell
$ tail -f /path/to/mylogfile.log | grep 'something'
```

Windows 也支持 `--logfile`，可用 `findstr`：
```
> type \path\to\mylogfile.log | findstr "something"
```

## Hyperopt 模块

### 为何没有 GPU 支持？

多数指标库无 GPU 支持，指标计算收益有限；GPU 主要惠及 pandas 原生或自写计算。

GPU 擅长大规模浮点运算；Hyperopt 既要算下一组参数又要跑回测 Python 代码，GPU 对 Hyperopt 大部分环节帮助有限。

收益难以抵消引入 GPU 的复杂度。  
策略中仍可使用 GPU 指标，但收益可能有限。

### 需要多少 epoch 才有好的 Hyperopt 结果？

默认不加 `-e`/`--epochs` 只跑 100 次，往往不够（除非极幸运），常需 10000+，耗时会很长。

Hyperopt 使用贝叶斯搜索，epoch 过多也未必更好。

建议反复运行 500–1000 epoch，累计至少 10000 或直到满意。若持续改善可继续。

```bash
freqtrade hyperopt --hyperopt-loss SharpeHyperOptLossDaily --strategy SampleStrategy -e 1000
```

### 为何 Hyperopt 很慢？

* 好策略需要时间。可阅读 freqtrade.io 文档、加入 [Discord](https://discord.gg/p7nuUNVfP7)。

* 1000 epoch 需 20 分钟到数天，取决于 CPU、磁盘、内存、时间周期、时间范围、指标设置与数量、测试交易对及交易笔数等。

0.15.1 时代举例：8 个 trigger、约 10 个 guard 取值、10 个 stoploss 取值，搜索空间约 8×10^9×10，极其粗略约 800 亿次。跑 10 万次大约 1/100 000 搜索空间。

## 官方渠道

Freqtrade 仅使用以下官方渠道：

* [Freqtrade Discord](https://discord.gg/p7nuUNVfP7)
* [Freqtrade 文档 (https://freqtrade.io)](https://freqtrade.io)
* [Freqtrade GitHub 组织](https://github.com/freqtrade)

freqtrade 项目相关人员不会向您索要交易所密钥或可能危及资金的信息。  
若被要求暴露密钥或向陌生钱包转账，请勿照做。

未遵循上述指引所导致的后果，freqtrade 不承担责任。

## 支持政策

我们在 [Discord](https://discord.gg/p7nuUNVfP7) 与 GitHub Issues 提供免费支持。  
仅支持最新发布版（如 2025.8）与当前开发分支（如 2025.9-dev）。

若版本较旧，请按[更新说明](updating.md)升级并确认问题是否已修复。

## 「Freqtrade 代币」

Freqtrade 没有加密货币代币发行。

网上自称与 Freqtrade、FreqAI 或 FreqUI 相关的代币应视为诈骗，借项目知名度牟利。

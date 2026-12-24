# 启动机器人

本文说明机器人的各项参数及如何运行。

!!! tip "模拟盘 + 飞书"
    Dry-Run 自动买卖与飞书买卖提示的逐步复现指南见：[模拟盘自动买卖 + 飞书通知](dryrun-feishu.md)。

!!! Note
    若使用过 `setup.sh`，运行 freqtrade 命令前请先激活虚拟环境（`source .venv/bin/activate`）。

!!! Warning "时钟须准确"
    运行机器人的系统时钟必须准确，并经常与 NTP 同步，以免与交易所通信出问题。

## 机器人命令

--8<-- "commands/main.md"

### 交易相关命令

--8<-- "commands/trade.md"

### 如何指定配置文件？

可通过 `-c/--config` 选择配置文件：

```bash
freqtrade trade -c path/far/far/away/config.json
```

默认从当前工作目录加载 `config.json`。

### 如何使用多个配置文件？

可在命令行指定多个 `-c/--config`。后出现的文件中的同名参数会覆盖先出现的文件。

例如，可将交易所密钥单独放在一个配置文件；Dry 模式运行时主配置中密钥为空即可：

```bash
freqtrade trade -c ./config.json
```

Live 模式可同时指定两个配置文件：

```bash
freqtrade trade -c ./config.json -c path/to/secrets/keys.config.json
```

这样可在本机为含密钥的文件设置权限，并在发布配置示例或上网求助时降低泄露敏感信息的风险。

更多示例见[配置](configuration.md)文档。

### 自定义数据存放位置

使用 `freqtrade create-userdir --userdir someDirectory` 可创建用户数据目录，结构如下：

```
user_data/
├── backtest_results
├── data
├── hyperopts
├── hyperopt_results
├── plot
└── strategies
```

可在配置中加入 `user_data_dir`，使机器人始终使用该目录；或在每条命令加 `--userdir`。  
目录不存在时机器人无法启动，但会创建必要的子目录。

该目录应包含自定义策略、Hyperopt 与损失函数、回测历史数据（通过回测命令或下载脚本获取）及绘图输出。

建议对策略使用版本控制。

### 如何使用 **--strategy**？

该参数加载自定义策略类。  
测试安装可用 `create-userdir` 安装的 `SampleStrategy`（通常为 `user_data/strategy/sample_strategy.py`）。

机器人在 `user_data/strategies` 中查找策略文件。其他目录见下一节 `--strategy-path`。

加载策略时传入类名（如 `CustomStrategy`）。

**示例：**  
在 `user_data/strategies` 中有 `my_awesome_strategy.py`，其中策略类名为 `AwesomeStrategy`：

```bash
freqtrade trade --strategy AwesomeStrategy
```

若找不到策略文件，错误信息会说明原因（文件不存在或代码错误）。

策略文件详见[策略定制](strategy-customization.md)。

### 如何使用 **--strategy-path**？

可增加额外的策略搜索路径，在默认位置之前检查（路径必须是目录）：

```bash
freqtrade trade --strategy AwesomeStrategy --strategy-path /some/directory
```

#### 如何安装策略？

将策略文件复制到 `user_data/strategies`，或使用 `--strategy-path` 即可。

### 如何使用 **--db-url**？

Dry-run 默认不在数据库中保存交易。若要在数据库中记录行为，使用 `--db-url`；实盘也可指定自定义数据库。示例：

```bash
freqtrade trade -c config.json --db-url sqlite:///tradesv3.dry_run.sqlite
```

## 下一步

机器人的最优策略会随市场变化。下一步是[策略定制](strategy-customization.md)。

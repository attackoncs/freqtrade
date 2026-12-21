# 使用 Jupyter Notebook 分析机器人数据

可用 Jupyter Notebook 轻松分析回测与交易历史结果。示例 Notebook 位于 `user_data/notebooks/`，在使用 `freqtrade create-userdir --userdir user_data` 初始化用户目录后即可使用。

## 使用 Docker 快速开始

Freqtrade 提供 docker-compose 文件以启动 Jupyter Lab 服务器。
可用以下命令运行：`docker compose -f docker/docker-compose-jupyter.yml up`

这将创建运行 Jupyter Lab 的 Docker 容器，通过 `https://127.0.0.1:8888/lab` 访问。
请使用启动后在控制台打印的链接以便简化登录。

更多信息见 [使用 Docker Compose 做数据分析](docker_quickstart.md#data-analysis-using-docker-compose)。

### 实用技巧

* 使用说明见 [jupyter.org](https://jupyter.org/documentation)。
* 请在 conda 或 venv 环境内启动 Jupyter，或使用 [nb_conda_kernels](https://github.com/Anaconda-Platform/nb_conda_kernels)*，以免忘记切换环境。
* 使用前请复制示例 Notebook，避免下次 Freqtrade 更新覆盖你的修改。

### 在系统级 Jupyter 中使用虚拟环境

有时希望使用系统级安装的 Jupyter，而内核来自虚拟环境。
这样可避免在同一系统上多次安装完整 Jupyter，并便于在 Freqtrade 与其他分析任务间切换。

做法：先激活虚拟环境并执行：

``` bash
# 激活虚拟环境
source .venv/bin/activate

pip install ipykernel
ipython kernel install --user --name=freqtrade
# 重启 jupyter（lab / notebook）
# 在 Notebook 中选择内核 "freqtrade"
```

!!! Note
    本节为完整性而提供；Freqtrade 团队不对该搭建提供完整支持，建议使用直接在虚拟环境中安装 Jupyter 的最简方式。此类问题请参考 [Project Jupyter](https://jupyter.org/) [文档](https://jupyter.org/documentation)或 [社区渠道](https://jupyter.org/community)。

!!! Warning
    部分任务在 Notebook 中表现不佳，例如任何异步执行都有问题。此外 Freqtrade 主要入口是 Shell CLI，在 Notebook 中用纯 Python 会绕过为辅助函数提供必需对象与参数的 CLI 参数，可能需要手动设置这些值或构造预期对象。

## 推荐工作流

| 任务 | 工具 |
  --- | ---
机器人运维 | CLI
重复性任务 | Shell 脚本
数据分析与可视化 | Notebook

1. 使用 CLI

    * 下载历史数据
    * 运行回测
    * 使用实时数据运行
    * 导出结果

1. 用 Shell 脚本汇总上述操作

    * 保存带参数的复杂命令
    * 执行多步操作
    * 自动化策略测试与为分析准备数据

1. 使用 Notebook

    * 可视化数据
    * 整理、绘图以获得洞察

## 示例工具代码片段

### 将目录切换到项目根

Notebook 从 Notebook 所在目录执行。下列片段查找项目根，以保持相对路径一致。

```python
import os
from pathlib import Path

# 切换目录
# 修改本单元格，确保输出显示正确路径。
# 以下所有路径均相对于单元格输出中的项目根
project_root = "somedir/freqtrade"
i=0
try:
    os.chdir(project_root)
    assert Path('LICENSE').is_file()
except:
    while i<4 and (not Path('LICENSE').is_file()):
        os.chdir(Path(Path.cwd(), '../'))
        i+=1
    project_root = Path.cwd()
print(Path.cwd())
```

### 加载多个配置文件

适用于检查传入多个配置后的结果。
也会执行完整的 Configuration 初始化，便于将配置传给其他方法。

``` python
import json
from freqtrade.configuration import Configuration

# 从多个文件加载配置
config = Configuration.from_files(["config1.json", "config2.json"])

# 显示内存中的配置
print(json.dumps(config['original_config'], indent=2))
```

在交互环境中，可另加一份指定 `user_data_dir` 的配置并**最后**传入，这样运行机器人时无需切换目录。
最好避免相对路径，因为起点是 Jupyter Notebook 的存储位置（除非已切换目录）。

``` json
{
    "user_data_dir": "~/.freqtrade/"
}
```

### 更多数据分析文档

* [策略调试](strategy_analysis_example.md) — 亦有 Jupyter Notebook 版本（`user_data/notebooks/strategy_analysis_example.ipynb`）
* [绘图](plotting.md)
* [标签分析](advanced-backtesting.md)

欢迎提交 Issue 或 Pull Request 补充本文档，分享数据分析思路。

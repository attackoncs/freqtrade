![freqtrade](assets/freqtrade_poweredby.svg)

[![Freqtrade CI](https://github.com/freqtrade/freqtrade/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/freqtrade/freqtrade/actions/workflows/ci.yml)
[![DOI](https://joss.theoj.org/papers/10.21105/joss.04864/status.svg)](https://doi.org/10.21105/joss.04864)
[![codecov](https://codecov.io/gh/freqtrade/freqtrade/branch/develop/graph/badge.svg?token=AD5BG3ATKI)](https://codecov.io/gh/freqtrade/freqtrade)
[![Documentation](https://readthedocs.org/projects/freqtrade/badge/)](https://www.freqtrade.io)
[![Discord Server](https://img.shields.io/badge/Freqtrade_Discord-4E4E4E?logo=discord)](https://discord.gg/p7nuUNVfP7)

<!-- GitHub action buttons -->
[:octicons-star-16: Star](https://github.com/freqtrade/freqtrade){ .md-button .md-button--sm }
[:octicons-repo-forked-16: Fork](https://github.com/freqtrade/freqtrade/fork){ .md-button .md-button--sm }
[:octicons-download-16: Download](https://github.com/freqtrade/freqtrade/archive/stable.zip){ .md-button .md-button--sm }

## 简介

Freqtrade 是一款免费、开源的 Python 加密货币交易机器人。它旨在支持所有主流交易所，并可通过 Telegram 或 WebUI 进行控制。除回测、绘图与资金管理工具外，还提供基于机器学习的策略优化能力。

!!! Danger "免责声明"
    本软件仅供教育用途。请勿投入您无法承受损失的资金。使用本软件的风险由您自行承担。作者及所有关联方不对您的交易结果承担任何责任。

    请始终先以 Dry-run 模式运行交易机器人，在理解其工作原理及可能盈亏之前，不要使用真实资金进行交易。

    我们强烈建议您具备基础编程能力与 Python 知识。请阅读源代码并理解本机器人所实现的机制、算法与技术。

![freqtrade screenshot](assets/freqtrade-screenshot.png)

## 功能特性

- 开发策略：使用 [pandas](https://pandas.pydata.org/) 以 Python 编写策略。[策略仓库](https://github.com/freqtrade/freqtrade-strategies) 中有示例策略供参考。
- 下载市场数据：下载您可能交易的交易所及市场的历史数据。
- 回测：在已下载的历史数据上测试策略。
- 优化：通过采用机器学习方法的超参数优化（Hyperopt）寻找策略的最佳参数。可优化买入、卖出、止盈（ROI）、止损与追踪止损等参数。
- 选择市场：创建静态列表，或基于成交量和/或价格排名自动生成列表（回测时不可用）。也可将不希望交易的市场显式加入黑名单。
- 运行：以模拟资金测试策略（Dry-Run 模式），或以真实资金部署（Live-Trade 模式）。
- 控制/监控：使用 Telegram 或 WebUI（启动/停止机器人、查看盈亏、每日摘要、当前持仓结果等）。
- 分析：可对回测数据或 Freqtrade 交易历史（SQL 数据库）做进一步分析，包括自动标准图表，以及将数据加载到[交互式环境](data-analysis.md)的方法。

## 支持的交易所市场

请阅读[各交易所说明](exchanges.md)，了解各交易所可能需要的特殊配置。

### 支持的现货交易所

- [X] [Binance](https://www.binance.com/)
- [X] [BingX](https://bingx.com/invite/0EM9RX)
- [X] [Bitget](https://www.bitget.com/)
- [X] [Bybit EU](https://bybit.eu/)
- [X] [Bybit](https://bybit.com/)
- [X] [Gate EU](https://www.gate.com/en-eu)
- [X] [Gate](https://www.gate.com/ref/6266643)
- [X] [HTX](https://www.htx.com/)
- [X] [Hyperliquid](https://hyperliquid.xyz/)（去中心化交易所，DEX）
- [X] [Kraken](https://kraken.com/)
- [X] [MyOKX](https://okx.com/)（OKX EEA）
- [X] [OKX](https://okx.com/)
- [ ] [可能还有许多其他交易所](https://github.com/ccxt/ccxt/)。_（我们无法保证它们都能正常工作）_

### 支持的合约交易所

- [X] [Binance](https://www.binance.com/)
- [X] [Bitget](https://www.bitget.com/)
- [X] [Bybit](https://bybit.com/)
- [X] [Gate](https://www.gate.com/ref/6266643)
- [X] [Hyperliquid](https://hyperliquid.xyz/)（去中心化交易所，DEX）
- [X] [Kraken](https://www.kraken.com/features/futures)
- [X] [OKX](https://okx.com/)

请务必阅读[各交易所说明](exchanges.md)以及[杠杆交易](leverage.md)文档后再开始实盘交易。

### 社区验证

社区确认可用的交易所：

- [X] [Bitvavo](https://bitvavo.com/)
- [X] [Kucoin](https://www.kucoin.com/)

## 社区展示

--8<-- "includes/showcase.md"

## 环境要求

### 硬件要求

运行本机器人建议使用至少具备以下配置的 Linux 云实例：

- 2GB RAM
- 1GB 磁盘空间
- 2 vCPU

### 软件要求

- Docker（推荐）

或

- Python 3.12+
- pip（pip3）
- git
- TA-Lib
- virtualenv（推荐）

## 支持

### 帮助 / Discord

对文档未涵盖的问题、需要更多信息，或希望与同好交流，欢迎加入 Freqtrade [Discord 服务器](https://discord.gg/p7nuUNVfP7)。

## 准备试用？

请先阅读安装指南：[Docker 方式](docker_quickstart.md)（推荐），或[不使用 Docker 的安装](installation.md)。

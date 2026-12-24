# Freqtrade 中文文档

本目录为 `docs/` 的简体中文译本，结构与英文文档一一对应。

## 阅读说明

- 专有名词与缩写（如 Freqtrade、FreqUI、FreqAI、API、REST、WebSocket、OHLCV、ROI、Docker、Telegram）一般保留英文。
- 代码、命令、配置项键名、路径与 URL 保持原文，请勿按译文修改配置。
- 图片与静态资源与英文文档共用（指向 `docs/` 下的同名资源）。

## 本地预览

可参考仓库根目录的 `mkdocs_zh.yml`（若已提供）构建中文站点；也可直接阅读本目录中的 Markdown 文件。

## 与界面中文的关系

FreqUI 的界面中文由 `install-ui` 注入的语言包提供，与本文档相互独立。安装或更新 UI 后，可在页面右上角使用「中文 / English」切换。

## 中文补充文档

部分仅中文维护、无英文对译的说明也放在本目录，例如：

- [模拟盘自动买卖 + 飞书通知](dryrun-feishu.md)：Dry-Run 自动开平仓与飞书 Webhook 逐步复现（适合家用电脑照做）。
- [美股 / 长桥相关开源项目](stock-broker-opensource.md)：Freqtrade 能力边界，以及长桥/美股方向的开源替代选型。
- [开源策略来源](strategy-opensource.md)：官方策略仓库、横向回测、社区排行与使用注意。

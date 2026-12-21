# FreqUI

Freqtrade 内置 Web 服务器，可托管 [FreqUI](https://github.com/freqtrade/frequi) 前端。

默认在安装时（脚本或 Docker）会自动安装 FreqUI。  
也可通过 `freqtrade install-ui` 手动安装；同一命令可用于将 FreqUI 更新到新版本。安装或更新后，界面**右上角**提供 **中文 / English** 语言切换，可在简体中文与英文界面之间切换。

以 trade / dry-run 模式启动机器人（`freqtrade trade`）后，UI 可通过配置的 API 端口访问（默认 `http://127.0.0.1:8080`）。

??? Note "希望为 FreqUI 贡献代码？"
    开发者不应使用上述安装方式，而应按 [FreqUI 仓库](https://github.com/freqtrade/frequi) 说明获取源码。构建前端需要可用的 Node 环境。

!!! tip "运行 freqtrade 不必安装 FreqUI"
    FreqUI 是可选组件，非运行机器人所必需。  
    它用于监控与交互，没有它 freqtrade 也可正常工作。

## 配置

FreqUI 没有独立配置文件，假定已按 [REST API](rest-api.md) 文档完成可用配置。  
请参阅该页完成 FreqUI 相关设置。

## 界面

FreqUI 是现代化响应式 Web 应用，用于监控与操作机器人。

提供浅色与深色主题，可通过页面顶部醒目按钮切换。  
本文截图的主题会随文档主题变化；要看深色或浅色版 FreqUI 截图，请切换文档主题。

### 登录

下图展示 FreqUI 登录页。

![FreqUI - login](assets/frequi-login-CORS.png#only-dark)
![FreqUI - login](assets/frequi-login-CORS-light.png#only-light)

!!! Hint "CORS"
    截图中的 CORS 错误是因为 UI 与 API 端口不同，且尚未正确配置 [CORS](#cors)。

### 交易视图

交易视图可可视化机器人交易并与机器人交互。  
可在此启动/停止机器人；若已配置，还可强制入场与出场。

![FreqUI - trade view](assets/freqUI-trade-pane-dark.png#only-dark)
![FreqUI - trade view](assets/freqUI-trade-pane-light.png#only-light)

### 仪表盘

仪表盘展示机器人表现与状态。  
若连接多台机器人，会汇总显示，便于切换或筛选。

#### 钱包余额

Freqtrade 2026.4 新增：展示机器人余额随时间变化。

与「累计盈亏」图相比，该图包含未实现盈亏及充提，反映实际余额。

历史数据根据可用交易所数据回填，为尽力而为，可能并非 100% 准确。  
尤其不包含充提，并假设起始余额为「当前余额 − 盈亏」。

图中会标注「Capture start」线，表示迁移到新钱包余额追踪体系的时间点；仅该点之后的数据预期更准确。

### 绘图配置器

FreqUI 图表可通过策略中的 `plot_config`（可用「from strategy」按钮加载）或在 UI 中配置。  
可创建并切换多套绘图配置，灵活查看图表。

在交易视图右上角「Plot Configurator」（齿轮）按钮进入。

![FreqUI - plot configuration](assets/freqUI-plot-configurator-dark.png#only-dark)
![FreqUI - plot configuration](assets/freqUI-plot-configurator-light.png#only-light)

### 设置

在设置页可修改多项 UI 相关选项，例如：

* UI 时区
* 在网站图标（浏览器标签）中显示持仓
* K 线涨跌颜色（红绿）
* 启用/禁用应用内通知类型

![FreqUI - Settings view](assets/frequi-settings-dark.png#only-dark)
![FreqUI - Settings view](assets/frequi-settings-light.png#only-light)

## Webserver 模式

以 [webserver 模式](utils.md#webserver-mode)启动时（`freqtrade webserver`），Web 服务器进入特殊模式，支持例如：

* 下载数据
* 测试 pairlist
* [回测策略](#backtesting)
* ……后续会扩展

### 回测

[webserver 模式](utils.md#webserver-mode)下可使用回测视图，回测策略并可视化结果。  
可加载历史回测结果并对比。

![FreqUI - Backtesting](assets/freqUI-backtesting-dark.png#only-dark)
![FreqUI - Backtesting](assets/freqUI-backtesting-light.png#only-light)


--8<-- "includes/cors.md"

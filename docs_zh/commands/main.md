``` output
usage: freqtrade [-h] [-V]
                 {trade,create-userdir,new-config,show-config,new-strategy,download-data,convert-data,convert-trade-data,trades-to-ohlcv,list-data,backtesting,backtesting-show,backtesting-analysis,edge,hyperopt,hyperopt-list,hyperopt-show,list-exchanges,list-markets,list-pairs,list-strategies,list-hyperoptloss,list-freqaimodels,list-timeframes,show-trades,test-pairlist,convert-db,install-ui,plot-dataframe,plot-profit,webserver,strategy-updater,lookahead-analysis,recursive-analysis} ...

免费开源的加密货币交易机器人

positional arguments:
  {trade,create-userdir,new-config,show-config,new-strategy,download-data,convert-data,convert-trade-data,trades-to-ohlcv,list-data,backtesting,backtesting-show,backtesting-analysis,edge,hyperopt,hyperopt-list,hyperopt-show,list-exchanges,list-markets,list-pairs,list-strategies,list-hyperoptloss,list-freqaimodels,list-timeframes,show-trades,test-pairlist,convert-db,install-ui,plot-dataframe,plot-profit,webserver,strategy-updater,lookahead-analysis,recursive-analysis}
    trade               交易模块。
    create-userdir      创建 user-data 目录。
    new-config          创建新配置
    show-config         显示解析后的配置
    new-strategy        创建新策略
    download-data       下载回测数据。
    convert-data        将 K 线（OHLCV）数据从一种格式转换为另一种。
    convert-trade-data  将成交数据从一种格式转换为另一种。
    trades-to-ohlcv     将成交数据转换为 OHLCV 数据。
    list-data           列出已下载的数据。
    backtesting         回测模块。
    backtesting-show    显示历史回测结果
    backtesting-analysis
                        回测分析模块。
    hyperopt            Hyperopt 模块。
    hyperopt-list       列出 Hyperopt 结果
    hyperopt-show       显示 Hyperopt 结果详情
    list-exchanges      打印可用交易所。
    list-markets        打印交易所市场。
    list-pairs          打印交易所交易对。
    list-strategies     打印可用策略。
    list-hyperoptloss   打印可用 Hyperopt 损失函数。
    list-freqaimodels   打印可用 FreqAI 模型。
    list-timeframes     打印交易所可用时间周期。
    show-trades         显示交易记录。
    test-pairlist       测试交易对列表配置。
    convert-db          将数据库迁移到其他系统
    install-ui          安装 FreqUI
    plot-dataframe      绘制带指标的 K 线。
    plot-profit         生成盈亏图。
    webserver           Webserver 模块。
    strategy-updater    将过时的策略文件更新到当前版本
    lookahead-analysis  检查潜在的前视偏差。
    recursive-analysis  检查潜在的递归公式问题。

options:
  -h, --help            显示此帮助信息并退出
  -V, --version         显示程序版本号并退出

```

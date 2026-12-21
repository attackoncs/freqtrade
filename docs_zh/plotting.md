# 绘图

本文说明如何绘制价格、指标与盈亏。

!!! Warning "Deprecated"
    本页命令（`plot-dataframe`、`plot-profit`）视为已弃用，处于维护模式。  
    中大型图也有性能问题；「存文件再用浏览器打开」的 UI 体验也一般。  
    暂无立即移除计划，但若需大改才能维持，可能短期移除。  
    绘图请用 [FreqUI](freq-ui.md)，无同等性能问题。

## 安装 / 设置

绘图模块使用 Plotly。可执行：

``` bash
pip install -U -r requirements-plot.txt
```

## 绘制价格与指标

`freqtrade plot-dataframe` 显示含三个子图的交互图：

* 主图：K 线与跟随价格的指标（SMA/EMA）
* 成交量柱
* `--indicators2` 指定的附加指标

![plot-dataframe](assets/plot-dataframe.png)

可选参数：

--8<-- "commands/plot-dataframe.md"

示例：

``` bash
freqtrade plot-dataframe -p BTC/ETH --strategy AwesomeStrategy
```

`-p/--pairs` 指定要绘制的交易对。

!!! Note
    每个交易对生成一个图文件。

自定义指标：`--indicators1` 主图，`--indicators2` 为下方子图（数值范围与价格不同时）。

``` bash
freqtrade plot-dataframe --strategy AwesomeStrategy -p BTC/ETH --indicators1 sma ema --indicators2 macd
```

### 更多示例

多交易对空格分隔：

``` bash
freqtrade plot-dataframe --strategy AwesomeStrategy -p BTC/ETH XRP/ETH
```

时间范围缩放：

``` bash
freqtrade plot-dataframe --strategy AwesomeStrategy -p BTC/ETH --timerange=20180801-20180805
```

数据库中的交易需 `--db-url` 与 `--trade-source DB`：

``` bash
freqtrade plot-dataframe --strategy AwesomeStrategy --db-url sqlite:///tradesv3.dry_run.sqlite -p BTC/ETH --trade-source DB
```

回测结果用 `--export-filename <filename>`：

``` bash
freqtrade plot-dataframe --strategy AwesomeStrategy --export-filename user_data/backtest_results/backtest-result.json -p BTC/ETH
```

### plot-dataframe 基础

![plot-dataframe2](assets/plot-dataframe2.png)

需要回测数据、策略，以及回测结果文件或含对应交易的数据库。

图中元素：

* 绿色三角：策略买入信号（未必每笔都成交，对照青色圆点）
* 红色三角：卖出信号（对照红绿方块）
* 青色圆点：入场
* 红色方块：亏损或 0% 出场
* 绿色方块：盈利出场
* `--indicators1` 与价格同尺度的指标
* 成交量（主图底部）
* `--indicators2` 不同尺度的指标（如 MACD、RSI）

!!! Note "Bollinger Bands"
    存在 `bb_lowerband`、`bb_upperband` 列时会自动绘制布林带（浅蓝区域）。

#### 高级 plot 配置

可在策略 `plot_config` 中高级配置：

* 每指标颜色
* 额外子图
* 指标间填充

示例（固定颜色便于对比；MACD 与 RSI 双子图）：

Plot 类型用 `type`：`scatter` 或 `bar`。  
`plotly` 字典可传 `plotly.graph_objects.*` 额外参数，仅 plotly 库支持，FreqUI 绘图会忽略。

``` python
@property
def plot_config(self):
    """
        There are a lot of solutions how to build the return dictionary.
        The only important point is the return value.
        Example:
            plot_config = {'main_plot': {}, 'subplots': {}}

    """
    plot_config = {}
    plot_config['main_plot'] = {
        # Configuration for main plot indicators.
        # Assumes 2 parameters, emashort and emalong to be specified.
        f'ema_{self.emashort.value}': {'color': 'red'},
        f'ema_{self.emalong.value}': {'color': '#CCCCCC'},
        # By omitting color, a random color is selected.
        'sar': {},
        # fill area between senkou_a and senkou_b
        'senkou_a': {
            'color': 'green', #optional
            'fill_to': 'senkou_b',
            'fill_label': 'Ichimoku Cloud', #optional
            'fill_color': 'rgba(255,76,46,0.2)', #optional
        },
        # plot senkou_b, too. Not only the area to it.
        'senkou_b': {}
    }
    plot_config['subplots'] = {
         # Create subplot MACD
        "MACD": {
            'macd': {'color': 'blue', 'fill_to': 'macdhist'},
            'macdsignal': {'color': 'orange'},
            'macdhist': {'type': 'bar', 'plotly': {'opacity': 0.9}}
        },
        # Additional subplot RSI
        "RSI": {
            'rsi': {'color': 'red'}
        }
    }

    return plot_config
```

??? Note "As attribute (former method)"
    也可将 `plot_config` 设为类属性（旧默认方式），但无策略参数，部分配置不可用。

    ``` python
        plot_config = {
            'main_plot': {
                # Configuration for main plot indicators.
                # Specifies `ema10` to be red, and `ema50` to be a shade of gray
                'ema10': {'color': 'red'},
                'ema50': {'color': '#CCCCCC'},
                # By omitting color, a random color is selected.
                'sar': {},
            # fill area between senkou_a and senkou_b
            'senkou_a': {
                'color': 'green', #optional
                'fill_to': 'senkou_b',
                'fill_label': 'Ichimoku Cloud', #optional
                'fill_color': 'rgba(255,76,46,0.2)', #optional
            },
            # plot senkou_b, too. Not only the area to it.
            'senkou_b': {}
            },
            'subplots': {
                # Create subplot MACD
                "MACD": {
                    'macd': {'color': 'blue', 'fill_to': 'macdhist'},
                    'macdsignal': {'color': 'orange'},
                    'macdhist': {'type': 'bar', 'plotly': {'opacity': 0.9}}
                },
                # Additional subplot RSI
                "RSI": {
                    'rsi': {'color': 'red'}
                }
            }
        }

    ```


!!! Note
    假定策略 DataFrame 含 `ema10`、`ema50`、`senkou_a`、`senkou_b`、`macd`、`macdsignal`、`macdhist`、`rsi` 等列。

!!! Warning
    `plotly` 参数仅 plotly 库支持，FreqUI 无效。

!!! Note "Trade position adjustments"
    若使用 `position_adjustment_enable` / `adjust_trade_position()`，开仓均价会多次成交平均，起始价可能落在 K 线范围外。

## 绘制盈亏

![plot-profit](assets/plot-profit.png)

`plot-profit` 含三个图：

* 所有交易对平均收盘价
* 回测汇总盈亏（非真实世界利润，多为估计）
* 各交易对盈亏
* 交易并行度
* 水下曲线（回撤期）

第一图看整体市场；第二图看策略是否有效及最大回撤区间；第三图看异常盈利；第四图看 `max_open_trades` 是否常满。

`freqtrade plot-profit` 选项：

--8<-- "commands/plot-profit.md"

`-p/--pairs` 可限制参与计算的交易对。

示例：

``` bash
freqtrade plot-profit  -p LTC/BTC --export-filename user_data/backtest_results/backtest-result.json
```

自定义数据库：

``` bash
freqtrade plot-profit  -p LTC/BTC --db-url sqlite:///tradesv3.sqlite --trade-source DB
```

``` bash
freqtrade --datadir user_data/data/binance_save/ plot-profit -p LTC/BTC
```

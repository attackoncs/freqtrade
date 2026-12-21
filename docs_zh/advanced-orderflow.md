# 订单流数据

本指南介绍如何在 Freqtrade 中利用公开成交数据进行高级订单流分析。

!!! Warning "实验性功能"
    订单流功能目前处于 beta，未来版本可能变更。请在 [Freqtrade GitHub 仓库](https://github.com/freqtrade/freqtrade/issues) 反馈问题。
    亦尚未与 freqAI 联测——现阶段将二者结合视为超出范围。

!!! Warning "性能"
    订单流需要原始成交数据。数据量较大，freqtrade 下载最近 X 根 K 线对应成交数据时，首次启动可能较慢。启用该功能还会增加内存占用，请确保资源充足。

## 入门

### 启用公开成交

在 `config.json` 的 `exchange` 段将 `use_public_trades` 设为 true。

```json
"exchange": {
   ...
   "use_public_trades": true,
}
```

### 配置订单流处理

在 config.json 的 orderflow 段定义订单流处理设置。可调整例如：

- `cache_size`：将多少根历史订单流 K 线存入缓存而非每根新 K 线重算
- `max_candles`：为多少根 K 线获取成交数据。
- `scale`：控制 footprint 图的价格分档大小。
- `stacked_imbalance_range`：视为有效堆叠失衡所需的最小连续失衡价位数。
- `imbalance_volume`：过滤低于该成交量的失衡。
- `imbalance_ratio`：过滤买卖量差比率低于该值的失衡。

```json
"orderflow": {
    "cache_size": 1000, 
    "max_candles": 1500, 
    "scale": 0.5, 
    "stacked_imbalance_range": 3, //  至少连续这么多失衡相邻才计入
    "imbalance_volume": 1, //  过滤低于此成交量
    "imbalance_ratio": 3 //  过滤比率低于此
  },
```

## 为回测下载成交数据

使用 freqtrade download-data 的 --dl-trades 标志下载历史成交数据以回测。

```bash
freqtrade download-data -p BTC/USDT:USDT --timerange 20230101- --trading-mode futures --timeframes 5m --dl-trades
```

!!! Warning "数据可用性"
    并非所有交易所提供公开成交数据。对支持的交易所，若用 `--dl-trades` 下载时无公开成交数据，freqtrade 会告警。

## 访问订单流数据

启用后，DataFrame 中新增多列：

``` python

dataframe["trades"] # 每笔成交的信息。
dataframe["orderflow"] # footprint 图字典（见下）
dataframe["imbalances"] # 订单流失衡信息。
dataframe["bid"] # 买方总成交量 
dataframe["ask"] # 卖方总成交量
dataframe["delta"] # 卖量与买量之差。
dataframe["min_delta"] # K 线内最小 delta
dataframe["max_delta"] # K 线内最大 delta
dataframe["total_trades"] # 成交笔数
dataframe["stacked_imbalances_bid"] # 堆叠买方失衡区间起点的价位列表
dataframe["stacked_imbalances_ask"] # 堆叠卖方失衡区间起点的价位列表
```

可在策略中访问这些列做进一步分析。示例：

``` python
def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
    # 计算累计 delta
    dataframe["cum_delta"] = cumulative_delta(dataframe["delta"])
    # 访问总成交笔数
    total_trades = dataframe["total_trades"]
    ...

def cumulative_delta(delta: Series):
    cumdelta = delta.cumsum()
    return cumdelta

```

### Footprint 图（`dataframe["orderflow"]`）

该列按价位分解买卖挂单量，洞察订单流动态。配置中的 `scale` 参数决定该表示的价格分档大小。

`orderflow` 列为字典，结构如下：

``` output
{
    "price": {
        "bid_amount": 0.0,
        "ask_amount": 0.0,
        "bid": 0,
        "ask": 0,
        "delta": 0.0,
        "total_volume": 0.0,
        "total_trades": 0
    }
}
```

#### orderflow 列说明

- key：价格档位——按 `scale` 间隔分档
- `bid_amount`：各价位买入总成交量。
- `ask_amount`：各价位卖出总成交量。
- `bid`：各价位买单数。
- `ask`：各价位卖单数。
- `delta`：各价位卖量减买量。
- `total_volume`：各价位总成交量（ask amount + bid amount）。
- `total_trades`：各价位成交笔数（ask + bid）。

利用这些特性可基于订单流分析市场情绪与潜在交易机会。

### 原始成交数据（`dataframe["trades"]`）

K 线内各笔成交的列表，用于更细粒度的订单流分析。

每条为字典，键包括：

- `timestamp`：成交时间戳。
- `date`：成交日期。
- `price`：成交价。
- `amount`：成交量。
- `side`：买或卖。
- `id`：成交唯一标识。
- `cost`：成交总成本（price * amount）。

### 失衡（`dataframe["imbalances"]`）

该列为订单流失衡信息字典。失衡指某价位买卖量显著差异。

每行以价格为索引，对应买卖失衡值为列：

``` output
{
    "price": {
        "bid_imbalance": False,
        "ask_imbalance": False
    }
}
```

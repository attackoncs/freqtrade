## 交易对列表与 Pairlist Handler

Pairlist Handler 定义机器人应交易的交易对列表（pairlist），在配置的 `pairlists` 段中设置。

配置中可使用静态交易对列表（由 [`StaticPairList`](#static-pair-list) 定义）与动态交易对列表（由 [`VolumePairList`](#volume-pair-list)、[`CrossMarketPairList`](#crossmarketpairlist)、[`MarketCapPairlist`](#marketcappairlist)、[`PercentChangePairList`](#percent-change-pair-list) 定义）。

此外，[`AgeFilter`](#agefilter)、[`DelistFilter`](#delistfilter)、[`PrecisionFilter`](#precisionfilter)、[`PriceFilter`](#pricefilter)、[`ShuffleFilter`](#shufflefilter)、[`SpreadFilter`](#spreadfilter)、[`VolatilityFilter`](#volatilityfilter) 作为 Pairlist 过滤器，可移除特定交易对和/或调整其在列表中的位置。

使用多个 Pairlist Handler 时会链式组合，共同形成用于交易与回测的最终 pairlist。按配置顺序执行。起始 Handler 可为 `StaticPairList`、`VolumePairList`、`ProducerPairList`、`RemotePairList`、`MarketCapPairList`、`PercentChangePairList` 或 `CrossMarketPairList`。

未活跃的市场总会从结果 pairlist 中移除。显式黑名单中的交易对（`pair_blacklist` 配置）也会始终移除。

### 交易对黑名单

交易对黑名单（通过配置中的 `exchange.pair_blacklist` 设置）禁止某些交易对参与交易。
例如排除 `DOGE/BTC` 即仅移除该交易对。

黑名单支持通配符（正则风格），例如 `BNB/.*` 会排除所有以 BNB 开头的交易对。
也可使用 `.*DOWN/BTC` 或 `.*UP/BTC` 排除杠杆代币（请查阅所在交易所的交易对命名规则）。

### 可用的 Pairlist Handler

* [`StaticPairList`](#static-pair-list) (default, if not configured differently)
* [`VolumePairList`](#volume-pair-list)
* [`PercentChangePairList`](#percent-change-pair-list)
* [`ProducerPairList`](#producerpairlist)
* [`RemotePairList`](#remotepairlist)
* [`MarketCapPairList`](#marketcappairlist)
* [`CrossMarketPairList`](#crossmarketpairlist)
* [`AgeFilter`](#agefilter)
* [`DelistFilter`](#delistfilter)
* [`FullTradesFilter`](#fulltradesfilter)
* [`OffsetFilter`](#offsetfilter)
* [`PairInformationFilter`](#pairinformationfilter)
* [`PerformanceFilter`](#performancefilter)
* [`PrecisionFilter`](#precisionfilter)
* [`PriceFilter`](#pricefilter)
* [`ShuffleFilter`](#shufflefilter)
* [`SpreadFilter`](#spreadfilter)
* [`RangeStabilityFilter`](#rangestabilityfilter)
* [`VolatilityFilter`](#volatilityfilter)

!!! Tip "测试 pairlist"
    Pairlist 配置较难一次配对。建议使用 [webserver 模式](freq-ui.md#webserver-mode) 下的 freqUI 或 [`test-pairlist`](utils.md#test-pairlist) 子命令快速测试。

#### 静态交易对列表

默认使用 `StaticPairList`，从配置中的静态白名单生成 pairlist。也支持通配符（正则风格），例如 `.*/BTC` 包含所有以 BTC 为计价的交易对。

使用 `exchange.pair_whitelist` 与 `exchange.pair_blacklist`；下例将交易 BTC/USDT、ETH/USDT，并禁止 BNB/USDT。

两个 `pair_*list` 参数均支持正则，例如 `.*/USDT` 可交易黑名单外的所有 USDT 交易对。

```json
"exchange": {
    "name": "...",
    // ... 
    "pair_whitelist": [
        "BTC/USDT",
        "ETH/USDT",
        // ...
    ],
    "pair_blacklist": [
        "BNB/USDT",
        // ...
    ]
},
"pairlists": [
    {"method": "StaticPairList"}
],
```

默认仅允许当前已启用的交易对。
在 `StaticPairList` 配置中设置 `"allow_inactive": true` 可跳过相对活跃市场的交易对校验。
适用于回测已到期交易对（如季度现货市场）。

作为“后续”位置使用时（如在 VolumePairlist 之后），`'pair_whitelist'` 中的交易对会追加到 pairlist 末尾。

#### 成交量交易对列表

`VolumePairList` 按成交量对交易对排序/筛选，选取 `number_assets` 个名列前茅的交易对，排序键 `sort_key` 仅可为 `quoteVolume`。

在非首位（StaticPairList 及其他过滤器之后）链式使用时，`VolumePairList` 基于前一 Handler 的输出，再按成交量排序/筛选。

作为链首时忽略 `pair_whitelist`，`VolumePairList` 从交易所所有匹配计价货币的市场中选取头部资产。

`refresh_period` 以秒为单位定义 pairlist 刷新周期。默认 1800 秒（30 分钟）。
`VolumePairList` 的 pairlist 缓存（`refresh_period`）仅作用于生成 pairlist。
过滤实例（非列表首位）不使用缓存（高级模式下除按 K 线周期缓存 K 线外），始终使用最新数据。

默认 `VolumePairList` 基于 ccxt 报告的交易所 ticker 数据：

* `quoteVolume` 为过去 24 小时内成交的计价（stake）货币数量（买入或卖出）。

```json
"pairlists": [
    {
        "method": "VolumePairList",
        "number_assets": 20,
        "sort_key": "quoteVolume",
        "min_value": 0,
        "max_value": 8000000,
        "refresh_period": 1800
    }
],
```

可用 `min_value` 设置最低成交量，过滤指定时间范围内低于该值的交易对。
也可用 `max_value` 设置最高成交量，过滤高于该值的交易对。

##### VolumePairList 高级模式

`VolumePairList` 高级模式可在指定 K 线周期的时间范围内累积成交量：使用历史 K 线，典型价 (open+high+low)/3 乘以每根 K 线成交量并求和，得到区间内 `quoteVolume`。长区间大周期更平滑，短区间小周期相反。

可设置 `lookback_days`，隐含使用 1d K 线回溯。下例基于最近 7 天生成 pairlist：

```json
"pairlists": [
    {
        "method": "VolumePairList",
        "number_assets": 20,
        "sort_key": "quoteVolume",
        "min_value": 0,
        "refresh_period": 86400,
        "lookback_days": 7
    }
],
```

!!! Warning "回溯区间与刷新周期"
    与 `lookback_days`、`lookback_timeframe` 联用时，`refresh_period` 不得小于 K 线周期（秒），否则会向交易所 API 发送多余请求。

!!! Warning "使用回溯区间的性能影响"
    首位与回溯联用时，区间成交量计算需为所有可交易对下载 K 线，耗时耗资源。建议先用标准方式与 `VolumeFilter` 缩小列表。

??? Tip "不支持的交易所"
    部分交易所（如 Gemini）API 不提供 24h 成交量，常规 VolumePairList 不可用，可用 K 线数据构建成交量。
    可用下列配置近似模拟 24h 成交量。
    请注意此类 pairlist 每天仅刷新一次。

    ```json
    "pairlists": [
        {
            "method": "VolumePairList",
            "number_assets": 20,
            "sort_key": "quoteVolume",
            "min_value": 0,
            "refresh_period": 86400,
            "lookback_days": 1
        }
    ],
    ```

可使用 `lookback_timeframe` 指定 K 线周期、`lookback_period` 指定 K 线根数。下例基于 3 天 1h K 线滚动窗口构建成交量 pairlist：

```json
"pairlists": [
    {
        "method": "VolumePairList",
        "number_assets": 20,
        "sort_key": "quoteVolume",
        "min_value": 0,
        "refresh_period": 3600,
        "lookback_timeframe": "1h",
        "lookback_period": 72
    }
],
```

!!! Note
    `VolumePairList` 不支持回测模式。

#### 涨跌幅交易对列表

`PercentChangePairList` 按过去 24 小时或高级选项中定义的时间范围内的涨跌幅筛选排序，便于关注波动明显的资产。

**配置选项**

* `number_assets`：按 24 小时涨跌幅选取的头部交易对数量。
* `min_value`：最低涨跌幅阈值，低于此值的交易对将被过滤。
* `max_value`：最高涨跌幅阈值，高于此值的交易对将被过滤。
* `sort_direction`：按涨跌幅排序方向，`asc` 升序，`desc` 降序。
* `refresh_period`：pairlist 刷新间隔（秒），默认 1800 秒（30 分钟）。
* `lookback_days`：回溯天数；隐含 `lookback_timeframe` 为 1 天，与其他 timeframe 组合会报错。
* `lookback_timeframe`：回溯使用的时间周期。
* `lookback_period`：回溯的周期根数。

在其他 Handler 之后使用时处理其输出；作为首位时从全部匹配计价货币的市场中选取。

`PercentChangePairList` 使用 ccxt 提供的交易所 ticker 数据：
涨跌幅按过去 24 小时价格变化计算。

??? Note "不支持的交易所"
    部分交易所（如 HTX）不提供 24h 涨跌幅，可用 K 线计算；下列配置可近似模拟 24h 涨跌幅，此类 pairlist 每天仅刷新一次。
    ```json
    "pairlists": [
        {
            "method": "PercentChangePairList",
            "number_assets": 20,
            "min_value": 0,
            "refresh_period": 86400,
            "lookback_days": 1
        }
    ],
    ```

**从 Ticker 读取的示例配置**

```json
"pairlists": [
    {
        "method": "PercentChangePairList",
        "number_assets": 15,
        "min_value": -10,
        "max_value": 50
    }
],
```

此配置下：

1. 按过去 24 小时涨幅选取前 15 个交易对。
2. 仅考虑涨跌幅在 -10% 至 50% 之间的交易对。

**从 K 线读取的示例配置**

```json
"pairlists": [
    {
        "method": "PercentChangePairList",
        "number_assets": 15,
        "sort_key": "percentage",
        "min_value": 0,
        "refresh_period": 3600,
        "lookback_timeframe": "1h",
        "lookback_period": 72
    }
],
```

本例用 `lookback_timeframe` 与 `lookback_period` 基于 3 天 1 小时 K 线滚动窗口构建涨跌幅 pairlist。

价格涨跌幅按下式计算，表示当前 K 线与回溯周期内前一根 K 线收盘价的百分比差：

$$ Percent Change = (\frac{Current Close - Previous Close}{Previous Close}) * 100 $$

!!! Warning "回溯区间与刷新周期"
    与 `lookback_days`、`lookback_timeframe` 联用时，`refresh_period` 不得小于 K 线周期（秒），否则会向交易所 API 发送多余请求。

!!! Warning "使用回溯区间的性能影响"
    首位与回溯联用时，区间涨跌幅计算需下载全部可交易对 K 线，耗时耗资源。建议先用标准 `PercentChangePairList` 缩小列表。

!!! Note "回测"
    `PercentChangePairList` 不支持回测模式。

#### ProducerPairList

使用 `ProducerPairList` 可在各消费者上复用 [Producer](producer-consumer.md) 的 pairlist，无需逐个定义。

须启用[消费者模式](producer-consumer.md)方可使用此 pairlist。

pairlist 会按当前交易所配置校验活跃交易对，避免在无效市场上交易。

可选参数 `number_assets` 可限制列表长度；`"number_assets"=0` 或省略该键则复用当前设置下全部有效的 producer 交易对。

```json
"pairlists": [
    {
        "method": "ProducerPairList",
        "number_assets": 5,
        "producer_name": "default",
    }
],
```

!!! Tip "组合 pairlist"
    可与其他 pairlist、过滤器组合以进一步缩减，也可在已有交易对之上作为“附加” pairlist。
    `ProducerPairList` 可连续使用多次，合并多个 producer 的交易对。
    复杂配置下 Producer 可能无法为所有交易对提供数据，策略须适配。

#### RemotePairList

可从远程服务器或 freqtrade 目录内本地 JSON 文件获取 pairlist，支持动态更新与自定义。

RemotePairList 在配置的 pairlists 段定义，使用下列选项：

```json
"pairlists": [
    {
        "method": "RemotePairList",
        "mode": "whitelist",
        "processing_mode": "filter",
        "pairlist_url": "https://example.com/pairlist",
        "number_assets": 10,
        "refresh_period": 1800,
        "keep_pairlist_on_failure": true,
        "read_timeout": 60,
        "bearer_token": "my-bearer-token",
        "save_to_file": "user_data/filename.json" 
    }
]
```

可选 `mode` 指定将 pairlist 用作 `blacklist` 或 `whitelist`，默认 "whitelist"。

可选 `processing_mode` 决定如何处理获取的 pairlist："filter" 或 "append"，默认 "filter"。

可选 `number_assets` 在 whitelist `mode` 下限制返回数量，默认返回全部；blacklist `mode` 下忽略。

"filter" 模式下，仅保留原 pairlist 与远程 pairlist 的交集。

"append" 模式下，将远程 pairlist 追加到原列表，合并全部交易对。

`pairlist_url` 指定远程 URL 或本地路径（前缀 file:///），可从远程或本地获取 pairlist。
本地文件须在 `user_data` 目录内，相对路径相对于当前工作目录。

有效 `save_to_file` 文件名可将处理后的 pairlist 存为 JSON；默认不保存。
文件须位于 `user_data` 目录。

??? Example "多机器人共享 pairlist 示例"

    Bot1 可用 `save_to_file` 将 pairlist 保存到文件：

    ```json
    "pairlists": [
        {
            "method": "RemotePairList",
            "mode": "whitelist",
            "pairlist_url": "https://example.com/pairlist",
            "number_assets": 10,
            "refresh_period": 1800,
            "keep_pairlist_on_failure": true,
            "read_timeout": 60,
            "save_to_file": "user_data/filename.json" 
        }
    ]
    ```

    Bot2 或其他机器人可用下列配置加载该文件：

    ```json
    "pairlists": [
        {
            "method": "RemotePairList",
            "mode": "whitelist",
            "pairlist_url": "file:///user_data/filename.json",
            "number_assets": 10,
            "refresh_period": 10,
            "keep_pairlist_on_failure": true,
        }
    ]
    ```    

用户须提供返回如下 JSON 结构的服务器或本地文件：

```json
{
    "pairs": ["XRP/USDT", "ETH/USDT", "LTC/USDT"],
    "refresh_period": 1800
}
```

`pairs` 为机器人使用的交易对字符串列表；可选 `refresh_period` 为缓存秒数。

可选 `keep_pairlist_on_failure`：远程不可达或出错时是否沿用上次 pairlist，默认 true。

可选 `read_timeout` 为等待远程响应的最长秒数，默认 60。

可选 `bearer_token` 将包含在请求的 Authorization 头中。

!!! Note
    服务器错误时，若 `keep_pairlist_on_failure` 为 true 保留上次 pairlist，为 false 则返回空列表。

#### MarketCapPairList

`MarketCapPairList` 按 CoinGecko 市值排名排序/筛选；whitelist `mode` 下按市值排名排序。

```json
"pairlists": [
    {
        "method": "MarketCapPairList",
        "number_assets": 20,
        "max_rank": 50,
        "refresh_period": 86400,
        "mode": "whitelist",
        "categories": ["layer-1"]
    }
]
```

whitelist `mode` 下 `number_assets` 为最大返回数量；blacklist `mode` 下忽略。

`max_rank` 为参与构建/筛选的最大市值排名。前 `max_rank` 内部分币种可能因在所选市场/stake/交易所无活跃交易对而不在结果中。  
支持大于 250 但不推荐，会多次调用 CoinGecko API 并可能触发限流。

`refresh_period` 定义市值排名刷新间隔（秒），默认 86400（1 天）；首位生成与非首位过滤均适用缓存。

`mode` 决定纳入（whitelist）或排除（blacklist）高市值币种，默认 whitelist。

`categories` 指定 [CoinGecko 类别](https://www.coingecko.com/en/categories)，默认 `[]` 表示不按类别过滤。
类别字符串错误时插件会打印 CoinGecko 可用类别并失败。应使用类别 ID，如 layer-1 页面对应 `layer-1`；可传多个如 `["layer-1", "meme-token"]`。

如 1000PEPE/USDT、KPEPE/USDT:USDT 等会尽力识别，前缀 `1000` 与 `K` 用于匹配。

!!! Warning "类别过多"
    每增加一个类别对应一次 CoinGecko API 调用，类别越多生成越慢，可能触发限流。

!!! Danger "CoinGecko 重复符号"
    CoinGecko 常有重复符号。Freqtrade 按符号在交易所查找，存在即使用，不会验证是否与 CoinGecko 意图一致，低成交量或 meme 类别时可能出人意料。

#### CrossMarketPairList

根据交易对在另一市场上的可用性生成或过滤交易对。

`pairs_exist_on` 定义交易对须同时存在于现货与期货（`both_markets`）或仅当前交易模式（`current_market_only`），默认 `both_markets`。

#### AgeFilter

移除上市不足 `min_days_listed` 天（默认 `10`）或超过 `max_days_listed` 天（默认 `None` 表示无上限）的交易对。

新上市交易对往往在价格发现期前几天剧烈波动下跌，机器人可能在跌势结束前买入。

此过滤器使 freqtrade 忽略上市未满 `min_days_listed` 天或晚于 `max_days_listed` 的交易对。

#### DelistFilter

移除将在最多 `max_days_from_now` 天后（从今天开始）下架的交易对（默认 `0` 表示移除所有未来将下架的交易对）。目前仅支持以下交易所：

!!! Note "可用交易所"
    Delist 过滤器可用于 Bybit 期货、Bitget 期货与 Binance；Binance 期货支持模拟与实盘，Binance 现货仅实盘（技术原因）。

!!! Warning "Backtesting"
    `DelistFilter` 不支持回测模式。

#### FullTradesFilter

当交易槽位已满（配置中 `max_open_trades` 非 `-1`）时，将白名单收缩为仅含持仓中的交易对。

槽位满时除 informative 交易对外无需为其余交易对计算指标。收缩白名单可提速并降低 CPU；槽位释放或增大 `max_open_trades` 后白名单恢复正常。

使用多个过滤器时，建议将此过滤器紧接主 pairlist 之后作为第二位，槽位满时无需为后续过滤器下载数据。

!!! Warning "Backtesting"
    `FullTradesFilter` 不支持回测模式。

#### OffsetFilter

按给定 `offset` 偏移输入的 pairlist。

例如与 `VolumeFilter` 联用可去掉成交量最高的 X 个交易对，或将大 pairlist 拆到两个机器人实例。

示例：跳过前 10 个交易对，再取 20 个（即原列表第 10–30 项）：

```json
"pairlists": [
    // ...
    {
        "method": "OffsetFilter",
        "offset": 10,
        "number_assets": 20
    }
],
```

!!! Warning
    当 `OffsetFilter` 与 `VolumeFilter` 配合在多机器人间拆分较大 pairlist 时，
    因 `VolumeFilter` 刷新间隔略有差异，无法保证交易对不重叠。

!!! Note
    offset 大于输入 pairlist 长度将得到空列表。

#### PairInformationFilter

根据 ccxt markets 中是否包含特定信息过滤交易对。

可用下列代码片段打印某交易对的市场信息以确定过滤字段与值：

``` python
import ccxt
from pprint import pprint
exchange = ccxt.binance({
    'options': {'defaultType': 'swap'} 
    })
lm = exchange.load_markets()
pprint(lm['XAU/USDT:USDT'])
```

``` json hl_lines="13 16"
{
    "id": "XAUUSDT",
    "lowercaseId": "xauusdt",
    "symbol": "XAU/USDT:USDT",
    "base": "XAU",
    "quote": "USDT",
    "settle": "USDT",
    "baseId": "XAU",
    "quoteId": "USDT",
    "settleId": "USDT",
    "type": "swap",
    // ...
    "info": {
        "symbol": "XAUUSDT",
        "pair": "XAUUSDT",
        "contractType": "TRADIFI_PERPETUAL",
        "deliveryDate": 4133404800000,
        "onboardDate": 1765440300000,
        "status": "TRADING",
        // ...
    }
}

```

高亮行显示，市场数据 `info` 中的 `contractType` 可为 `TRADIFI_PERPETUAL`，用于筛选 TradeFi 永续合约。
嵌套字典可用 `info_key` 的点号访问，如 `info.contractType`。

本例 `PairInformationFilter` 将包含 `info.contractType` 为 `TRADIFI_PERPETUAL` 的交易对。

``` json
[
    // ...
    {
        "method": "PairInformationFilter",
        "selection_mode": "whitelist",  // can be whitelist or blacklist
        "info_key" : "info.contractType", // can be any key in market data
        "info_compare_value": "TRADIFI_PERPETUAL", // can be any matching value
    }
]
```

`info_compare_value` 必填，可为字符串、数字、布尔与 `null`，含 `""`、`0`、`false`。
未加引号的 JSON `null` 匹配 Python `None` 字段；引号 `"null"` 匹配字符串。

例如下列过滤器保留 `info.preListingInfo` 存在且为 `None` 的交易对：

``` json
{
    "method": "PairInformationFilter",
    "selection_mode": "whitelist",
    "info_key": "info.preListingInfo",
    "info_compare_value": null
}
```

#### PerformanceFilter

按历史交易表现排序，顺序为：

1. 正收益。
2. 尚无已平仓交易。
3. 负收益。

以交易笔数作并列决胜。

可用 `minutes` 仅考虑过去 X 分钟的表现（滚动窗口）。
未设置（或为 0）则使用全部历史表现。

可选 `min_profit`（比率，`0.01` 即 1%）定义纳入所需的最低盈利。
低于此值的交易对将被过滤。
强烈不建议在不设 `minutes` 时使用该参数，可能导致空 pairlist 且难以恢复。

```json
"pairlists": [
    // ...
    {
        "method": "PerformanceFilter",
        "minutes": 1440,  // rolling 24h
        "min_profit": 0.01  // minimal profit 1%
    }
],
```

此过滤器依赖机器人历史表现，有启动期，建议在数据库中有数百笔交易后再用。

!!! Warning "Backtesting"
    `PerformanceFilter` 不支持回测模式。

#### PrecisionFilter

过滤低价值币种，使其无法合理设置止损。

若交易所精度舍入导致止损价 1% 以上变动（`rounded(stop_price) <= rounded(stop_price * 0.99)`），则列入黑名单，避免价格贴近平价下限时无法设置有效止损。

!!! Tip "期货交易中 PrecisionFilter 意义不大"
    上述不适用于空头；多头理论上会先被强平。

!!! Warning "Backtesting"
    多策略回测模式下 `PrecisionFilter` 不支持。

#### PriceFilter

`PriceFilter` 按价格过滤，支持：

* `min_price`
* `max_price`
* `max_value`
* `low_price_ratio`

`min_price` 移除低于指定价格的交易对，用于避免极低价交易对。默认禁用，> 0 时生效。

`max_price` 移除高于指定价格的交易对，用于只交易低价币。默认禁用，> 0 时生效。

`max_value` 移除最小变动金额超过阈值的交易对。适用于交易所限额不均衡，例如 step-size=1 且价格较高时只能按整数倍买入；Binance 等从到账币种扣费时可能导致略低于限额而无法卖出。

`low_price_ratio` 移除 1 个价格单位（pip）涨幅超过该比率的交易对。默认禁用，> 0 时生效。

`PriceFilter` 须至少设置 `min_price`、`max_price` 或 `low_price_ratio` 之一。

计算示例：

SHITCOIN/BTC 最小价格精度 8 位。价 0.00000011 时上一档 0.00000012 约高 9%，可用 `low_price_ratio` 0.09 或 `min_price` 0.00000011 过滤。

!!! Warning "低价交易对"
    低价且 1 pip 波动大的交易对流动性差，止损可能无法按预期挂出；价格舍入可能使 -5% 止损实际变为约 -9%。

#### ShuffleFilter

随机打乱 pairlist 中的交易对，避免某些交易对成交过于频繁，使各交易对优先级一致。

默认 ShuffleFilter 每根 K 线打乱一次；每轮迭代打乱可设 `"shuffle_frequency"` 为 `"iteration"`（默认为 `"candle"`）。

``` json
    {
        "method": "ShuffleFilter", 
        "shuffle_frequency": "candle",
        "seed": 42
    }

```

!!! Tip
    可设置 `seed` 获得可复现顺序，便于重复回测。未设置则不可复现随机。ShuffleFilter 仅在回测模式下应用 `seed`（若已设置）。

#### SpreadFilter

移除买卖价差超过 `max_spread_ratio`（默认 `0.005`）的交易对。

示例：

若 `DOGE/BTC` 最高 bid 0.00000026、最低 ask 0.00000027，则 `1 - bid/ask ~= 0.037` > `0.005`，该交易对将被过滤。

#### RangeStabilityFilter

移除在 `lookback_timeframe`（默认 `1d`）的 `lookback_period` 根 K 线上，最低低点与最高高点之差低于 `min_rate_of_change` 或高于 `max_rate_of_change` 的交易对。需额外数据，结果按 `refresh_period` 缓存。

可用 `lookback_days` 代替，等价于 `lookback_timeframe` `1d` 的 `lookback_period`。须设 `lookback_days` 或 `lookback_period` 之一，不可同时设或与其他 timeframe 组合；均未设已弃用，当前回退 10 天，未来将移除。

下例：若过去 10 天波动区间 <1% 或 >99%，从白名单移除。

```json
"pairlists": [
    {
        "method": "RangeStabilityFilter",
        "lookback_timeframe": "1d",
        "lookback_period": 10,
        "min_rate_of_change": 0.01,
        "max_rate_of_change": 0.99,
        "refresh_period": 86400
    }
]
```

基于 72 根 1h K 线（3 天）的相同过滤器如下：

```json
"pairlists": [
    {
        "method": "RangeStabilityFilter",
        "lookback_timeframe": "1h",
        "lookback_period": 72,
        "min_rate_of_change": 0.01,
        "max_rate_of_change": 0.99,
        "refresh_period": 3600
    }
]
```

添加 `"sort_direction": "asc"` 或 `"desc"` 可对此 pairlist 排序。

!!! Tip
    可自动移除波动极小的稳定币交易对，以及给定时间内波动过高/过低的交易对。

#### VolatilityFilter

波动率为交易对历史价格变化程度，用 K 线间对数收益的标准差衡量。收益假定正态分布；正态下约 68% 落在一倍标准差内、95% 落在两倍标准差内。波动率 0.05 表示约 20/30 天预期收益低于 5%。波动率为正，可大于 1.00。参见维基 [`volatility`](https://en.wikipedia.org/wiki/Volatility_(finance))。

若 `lookback_timeframe`（默认 `1d`）上 `lookback_period` 根 K 线的平均波动率低于 `min_volatility` 或高于 `max_volatility` 则移除。结果按 `refresh_period` 缓存。

可用 `lookback_days` 代替，等价于 `lookback_timeframe` `1d` 的 `lookback_period`。须设 `lookback_days` 或 `lookback_period` 之一，不可同时设或与其他 timeframe 组合；均未设已弃用，当前回退 10 天，未来将移除。

可用于收窄到特定波动率或避开高波动交易对。

下例：若过去 10 天波动率不在 0.05–0.50，从白名单移除；过滤器每 24 小时应用。

```json
"pairlists": [
    {
        "method": "VolatilityFilter",
        "lookback_timeframe": "1d",
        "lookback_period": 10,
        "min_volatility": 0.05,
        "max_volatility": 0.50,
        "refresh_period": 86400
    }
]
```

基于 72 根 1h K 线（3 天）波动率的相同过滤器如下：

```json
"pairlists": [
    {
        "method": "VolatilityFilter",
        "lookback_timeframe": "1h",
        "lookback_period": 72,
        "min_volatility": 0.05,
        "max_volatility": 0.50,
        "refresh_period": 3600
    }
]
```

添加 `"sort_direction": "asc"` 或 `"desc"` 可启用此 pairlist 的排序模式。

### Pairlist Handler 完整示例

下例将 `BNB/BTC` 列入黑名单，用 `VolumePairList` 取 20 个资产按 `quoteVolume` 排序，[`DelistFilter`](#delistfilter) 与 [`AgeFilter`](#agefilter) 过滤上市不足 10 天的交易对，[`PrecisionFilter`](#precisionfilter) 与 [`PriceFilter`](#pricefilter) 过滤 1 价格单位变动 >1% 的资产，再应用 [`SpreadFilter`](#spreadfilter) 与 [`VolatilityFilter`](#volatilityfilter)，最后用固定种子打乱。

```json
"exchange": {
    "pair_whitelist": [],
    "pair_blacklist": ["BNB/BTC"]
},
"pairlists": [
    {
        "method": "VolumePairList",
        "number_assets": 20,
        "sort_key": "quoteVolume"
    },
    {
        "method": "DelistFilter",
        "max_days_from_now": 0,
    },
    {"method": "AgeFilter", "min_days_listed": 10},
    {"method": "PrecisionFilter"},
    {"method": "PriceFilter", "low_price_ratio": 0.01},
    {"method": "SpreadFilter", "max_spread_ratio": 0.005},
    {
        "method": "RangeStabilityFilter",
        "lookback_days": 10,
        "min_rate_of_change": 0.01,
        "refresh_period": 86400
    },
    {
        "method": "VolatilityFilter",
        "lookback_days": 10,
        "min_volatility": 0.05,
        "max_volatility": 0.50,
        "refresh_period": 86400
    },
    {"method": "ShuffleFilter", "seed": 42}
],
```

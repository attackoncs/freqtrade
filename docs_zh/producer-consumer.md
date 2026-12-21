# 生产者 / 消费者模式

Freqtrade 提供一种机制：一个实例（称为 `consumer` / 消费者）可通过消息 WebSocket 监听上游 Freqtrade 实例（称为 `producer` / 生产者）的消息，主要是 `analyzed_df` 与 `whitelist`。这样可在多个机器人间复用已计算的指标（与信号），无需重复计算。

在 REST API 文档 [Message Websocket](rest-api.md#message-websocket) 中查看如何为消息 WebSocket 配置 `api_server`（即你的生产者）。

!!! Note
    强烈建议将 `ws_token` 设为仅自己知道的随机值，以防未授权访问机器人。

## 配置

在消费者的配置文件中添加 `external_message_consumer` 段以订阅实例。

```json
{
    //...
   "external_message_consumer": {
        "enabled": true,
        "producers": [
            {
                "name": "default", // 任意名称，默认为 "default"
                "host": "127.0.0.1", // 生产者 api_server 配置中的 host
                "port": 8080, // 生产者 api_server 配置中的 port
                "secure": false, // 使用安全 WebSocket，默认 false
                "ws_token": "sercet_Ws_t0ken" // 生产者 api_server 配置中的 ws_token
            }
        ],
        // 以下为可选，通常不需要
        // "wait_timeout": 300,
        // "ping_timeout": 10,
        // "sleep_time": 10,
        // "remove_entry_exit_signals": false,
        // "message_size_limit": 8
    }
    //...
}
```

| 参数 | 说明 |
|------------|-------------|
| `enabled` | **必填。** 启用消费者模式。为 false 时本节其他设置均忽略。<br>*默认 `false`。*<br> **Datatype:** boolean .
| `producers` | **必填。** 生产者列表<br> **Datatype:** Array.
| `producers.name` | **必填。** 该生产者名称。使用多个生产者时，`get_producer_pairs()` 与 `get_producer_df()` 须用此名称。<br> **Datatype:** string
| `producers.host` | **必填。** 生产者的主机名或 IP。<br> **Datatype:** string
| `producers.port` | **必填。** 上述 host 对应端口。<br>*默认 `8080`。*<br> **Datatype:** Integer
| `producers.secure` | **可选。** WebSocket 连接使用 SSL。默认 False。<br> **Datatype:** string
| `producers.ws_token` | **必填。** 与生产者在 api_server 中配置的 `ws_token` 一致。<br> **Datatype:** string
| `producers.request_full_dataframe` | **可选。** 每次更新接收该生产者完整 analyzed DataFrame（最多 1500 根 K 线），而非仅最新一根。适用于生产者策略会更新历史 K 线（如延迟到达的数据）的场景。会增加带宽与生产者负载。要求生产者运行在 2026.11 及以上。<br>*默认 `false`。*<br> **Datatype:** Boolean
| | **可选设置**
| `wait_timeout` | 未收到消息时再次 ping 前的超时。<br>*默认 `300`。*<br> **Datatype:** Integer - 秒。
| `ping_timeout` | Ping 超时<br>*默认 `10`。*<br> **Datatype:** Integer - 秒。
| `sleep_time` | 重连前休眠时间。<br>*默认 `10`。*<br> **Datatype:** Integer - 秒。
| `remove_entry_exit_signals` | 收到 DataFrame 时移除信号列（置 0）。<br>*默认 `false`。*<br> **Datatype:** Boolean.
| `initial_candle_limit` | 向生产者请求的初始 K 线数。须在 `100`–`1500` 之间。<br>*默认 `1500`。*<br> **Datatype:** Integer - K 线数量。
| `message_size_limit` | 单条消息大小上限<br>*默认 `8`。*<br> **Datatype:** Integer - 兆字节。

消费者可在 `populate_indicators()` 中不算指标（或与之并行），而是监听一个或多个生产者实例的连接，并请求生产者对活跃白名单中各交易对最近分析过的 DataFrame。

消费者因而拥有完整 analyzed DataFrame 副本，无需自行计算。

## 示例

### 示例 — 生产者策略

带多个指标的简单策略，策略本身无特殊要求。

```py
class ProducerStrategy(IStrategy):
    #...
    def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        """
        Calculate indicators in the standard freqtrade way which can then be broadcast to other instances
        """
        dataframe['rsi'] = ta.RSI(dataframe)
        bollinger = qtpylib.bollinger_bands(qtpylib.typical_price(dataframe), window=20, stds=2)
        dataframe['bb_lowerband'] = bollinger['lower']
        dataframe['bb_middleband'] = bollinger['mid']
        dataframe['bb_upperband'] = bollinger['upper']
        dataframe['tema'] = ta.TEMA(dataframe, timeperiod=9)

        return dataframe

    def populate_entry_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        """
        Populates the entry signal for the given dataframe
        """
        dataframe.loc[
            (
                (qtpylib.crossed_above(dataframe['rsi'], self.buy_rsi.value)) &
                (dataframe['tema'] <= dataframe['bb_middleband']) &
                (dataframe['tema'] > dataframe['tema'].shift(1)) &
                (dataframe['volume'] > 0)
            ),
            'enter_long'] = 1

        return dataframe
```

!!! Tip "FreqAI"
    可在高性能机器上部署 [FreqAI](freqai.md) 训练，在树莓派等轻量机器上运行消费者，以不同方式解读生产者信号。


### 示例 — 消费者策略

逻辑等价的策略：自身不计算指标，但拥有与生产者相同的 analyzed DataFrame 以供交易决策。本例入场条件与生产者相同，但并非必须；消费者可用不同逻辑入场/出场，仅按需使用指标。

```py
class ConsumerStrategy(IStrategy):
    #...
    process_only_new_candles = False # required for consumers

    _columns_to_expect = ['rsi_default', 'tema_default', 'bb_middleband_default']

    def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        """
        Use the websocket api to get pre-populated indicators from another freqtrade instance.
        Use `self.dp.get_producer_df(pair)` to get the dataframe
        """
        pair = metadata['pair']
        timeframe = self.timeframe

        producer_pairs = self.dp.get_producer_pairs()
        # You can specify which producer to get pairs from via:
        # self.dp.get_producer_pairs("my_other_producer")

        # This func returns the analyzed dataframe, and when it was analyzed
        producer_dataframe, _ = self.dp.get_producer_df(pair)
        # You can get other data if the producer makes it available:
        # self.dp.get_producer_df(
        #   pair,
        #   timeframe="1h",
        #   candle_type=CandleType.SPOT,
        #   producer_name="my_other_producer"
        # )

        if not producer_dataframe.empty:
            # If you plan on passing the producer's entry/exit signal directly,
            # specify ffill=False or it will have unintended results
            merged_dataframe = merge_informative_pair(dataframe, producer_dataframe,
                                                      timeframe, timeframe,
                                                      append_timeframe=False,
                                                      suffix="default")
            return merged_dataframe
        else:
            dataframe[self._columns_to_expect] = 0

        return dataframe

    def populate_entry_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        """
        Populates the entry signal for the given dataframe
        """
        # Use the dataframe columns as if we calculated them ourselves
        dataframe.loc[
            (
                (qtpylib.crossed_above(dataframe['rsi_default'], self.buy_rsi.value)) &
                (dataframe['tema_default'] <= dataframe['bb_middleband_default']) &
                (dataframe['tema_default'] > dataframe['tema_default'].shift(1)) &
                (dataframe['volume'] > 0)
            ),
            'enter_long'] = 1

        return dataframe
```

!!! Tip "使用上游信号"
    将 `remove_entry_exit_signals=false` 时可直接使用生产者信号。假设使用 `suffix="default"`，列名如 `enter_long_default`，可作为信号直接使用或作为额外指标。

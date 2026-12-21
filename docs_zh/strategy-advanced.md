# 高级策略

本页说明策略可用的一些高级概念。
若刚入门，请先熟悉 [Freqtrade 基础](bot-basics.md) 与 [策略自定义](strategy-customization.md) 中的方法。

本文所述方法的调用顺序见[机器人执行逻辑](bot-basics.md#bot-execution-logic)，有助于选择最适合的定制入口。

!!! Note
    仅当策略实际使用回调方法时才应实现。

!!! Tip
    运行 `freqtrade new-strategy --strategy MyAwesomeStrategy --template advanced` 可从含全部可用回调的模板起步。

## 存储信息（持久化）

Freqtrade 允许在数据库中与特定交易关联存储/读取用户自定义信息。

通过 trade 对象，可用 `trade.set_custom_data(key='my_key', value=my_value)` 存储，用 `trade.get_custom_data(key='my_key')` 读取。每条数据与一笔交易及用户提供的字符串 `key` 关联，因此只能在同样提供 trade 对象的回调中使用。

要存入数据库，freqtrade 须序列化数据（转为 JSON 字符串）。检索时会尝试反序列化，对策略而言通常无感。

```python
from freqtrade.persistence import Trade
from datetime import timedelta

class AwesomeStrategy(IStrategy):

    def bot_loop_start(self, **kwargs) -> None:
        for trade in Trade.get_open_order_trades():
            fills = trade.select_filled_orders(trade.entry_side)
            if trade.pair == 'ETH/USDT':
                trade_entry_type = trade.get_custom_data(key='entry_type')
                if trade_entry_type is None:
                    trade_entry_type = 'breakout' if 'entry_1' in trade.enter_tag else 'dip'
                elif len(fills) > 1:
                    trade_entry_type = 'buy_up'
                trade.set_custom_data(key='entry_type', value=trade_entry_type)
        return super().bot_loop_start(**kwargs)

    def adjust_entry_price(self, trade: Trade, order: Order | None, pair: str,
                           current_time: datetime, proposed_rate: float, current_order_rate: float,
                           entry_tag: str | None, side: str, **kwargs) -> float:
        # Limit orders to use and follow SMA200 as price target for the first 10 minutes since entry trigger for BTC/USDT pair.
        if (
            pair == 'BTC/USDT' 
            and entry_tag == 'long_sma200' 
            and side == 'long' 
            and (current_time - timedelta(minutes=10)) > trade.open_date_utc 
            and order.filled == 0.0
        ):
            dataframe, _ = self.dp.get_analyzed_dataframe(pair=pair, timeframe=self.timeframe)
            current_candle = dataframe.iloc[-1].squeeze()
            # store information about entry adjustment
            existing_count = trade.get_custom_data('num_entry_adjustments', default=0)
            if not existing_count:
                existing_count = 1
            else:
                existing_count += 1
            trade.set_custom_data(key='num_entry_adjustments', value=existing_count)

            # adjust order price
            return current_candle['sma_200']

        # default: maintain existing order
        return current_order_rate

    def custom_exit(self, pair: str, trade: Trade, current_time: datetime, current_rate: float, current_profit: float, **kwargs):

        entry_adjustment_count = trade.get_custom_data(key='num_entry_adjustments')
        trade_entry_type = trade.get_custom_data(key='entry_type')
        if entry_adjustment_count is None:
            if current_profit > 0.01 and (current_time - timedelta(minutes=100) > trade.open_date_utc):
                return True, 'exit_1'
        else
            if entry_adjustment_count > 0 and if current_profit > 0.05:
                return True, 'exit_2'
            if trade_entry_type == 'breakout' and current_profit > 0.1:
                return True, 'exit_3

        return False, None
```

上例较简单——另有更简方式获取如入场调整等交易数据。

!!! Note
    建议使用简单类型 `[bool, int, float, str]` 存储，避免序列化问题。
    勿存过大块数据，以免数据库膨胀变慢。

!!! Warning "不可序列化数据"
    若数据无法序列化会记录警告，对应 `key` 的值为 `None`。

??? Note "全部访问器"
    通过 Trade 对象（下文记为 `trade`）访问 custom-data：

    * `trade.get_custom_data(key='something', default=0)` - 返回给定类型的实际值。
    * `trade.get_custom_data_entry(key='something')` - 返回含元数据的条目，值在 `.value`。
    * `trade.set_custom_data(key='something', value={'some': 'value'})` - 设置或更新该交易的 key。值须可 JSON 序列化，建议保持较小。
    * `trade.delete_custom_data(key='something')` - 删除该交易的 key；无 key 时删除该交易全部 custom data。

    设置与读取时 "value" 可为任意可 JSON 序列化的类型。

## 存储信息（非持久化）

!!! Warning "已弃用"
    此存储方式已弃用，不建议使用非持久化存储。  
    请改用[持久化存储](#storing-information-persistent)。

    因此正文已折叠。

??? Abstract "存储信息"
    可在策略类内新建字典存储信息。

    变量名可自定，但应以 `custom_` 为前缀，避免与预定义策略变量冲突。

    ```python
    class AwesomeStrategy(IStrategy):
        # Create custom dictionary
        custom_info = {}

        def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
            # Check if the entry already exists
            if not metadata["pair"] in self.custom_info:
                # Create empty entry for this pair
                self.custom_info[metadata["pair"]] = {}

            if "crosstime" in self.custom_info[metadata["pair"]]:
                self.custom_info[metadata["pair"]]["crosstime"] += 1
            else:
                self.custom_info[metadata["pair"]]["crosstime"] = 1
    ```

    !!! Warning
        机器人重启（或重载配置）后数据不保留。数据量宜小（勿存 DataFrame 等），否则内存占用大乃至崩溃。

    !!! Note
        若数据按交易对区分，字典中应以 pair 为键之一。

## 访问 DataFrame

可在多种策略函数中通过 dataprovider 查询 DataFrame。

``` python
from freqtrade.exchange import timeframe_to_prev_date

class AwesomeStrategy(IStrategy):
    def confirm_trade_exit(self, pair: str, trade: 'Trade', order_type: str, amount: float,
                           rate: float, time_in_force: str, exit_reason: str,
                           current_time: 'datetime', **kwargs) -> bool:
        # Obtain pair dataframe.
        dataframe, _ = self.dp.get_analyzed_dataframe(pair, self.timeframe)

        # Obtain last available candle. Do not use current_time to look up latest candle, because 
        # current_time points to current incomplete candle whose data is not available.
        last_candle = dataframe.iloc[-1].squeeze()
        # <...>

        # In dry/live runs trade open date will not match candle open date therefore it must be 
        # rounded.
        trade_date = timeframe_to_prev_date(self.timeframe, trade.open_date_utc)
        # Look up trade candle.
        trade_candle = dataframe.loc[dataframe['date'] == trade_date]
        # trade_candle may be empty for trades that just opened as it is still incomplete.
        if not trade_candle.empty:
            trade_candle = trade_candle.squeeze()
            # <...>
```

!!! Warning "使用 .iloc[-1]"
    此处可用 `.iloc[-1]`，因 `get_analyzed_dataframe()` 仅返回回测允许看到的 K 线。
    在 `populate_*` 中不可用，勿在该处使用 `.iloc[]`。
    此行为自 2021.5 起可用。

***

## 入场标签（Enter Tag）

多入场信号时可命名触发的信号，并在 `custom_exit` 中通过 `trade.enter_tag` 访问。

```python
def populate_entry_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
    dataframe["enter_tag"] = ""
    signal_rsi = (qtpylib.crossed_above(dataframe["rsi"], 35))
    signal_bblower = (dataframe["bb_lowerband"] < dataframe["close"])
    # Additional conditions
    dataframe.loc[
        (
            signal_rsi
            | signal_bblower
            # ... additional signals to enter a long position
        )
        & (dataframe["volume"] > 0)
            , "enter_long"
        ] = 1
    # Concatenate the tags so all signals are kept
    dataframe.loc[signal_rsi, "enter_tag"] += "long_signal_rsi "
    dataframe.loc[signal_bblower, "enter_tag"] += "long_signal_bblower "

    return dataframe

def custom_exit(self, pair: str, trade: Trade, current_time: datetime, current_rate: float,
                current_profit: float, **kwargs):
    dataframe, _ = self.dp.get_analyzed_dataframe(pair, self.timeframe)
    last_candle = dataframe.iloc[-1].squeeze()
    if "long_signal_rsi" in trade.enter_tag and last_candle["rsi"] > 80:
        return "exit_signal_rsi"
    if "long_signal_bblower" in trade.enter_tag and last_candle["high"] > last_candle["bb_upperband"]:
        return "exit_signal_bblower"
    # ...
    return None

```

!!! Note
    `enter_tag` 限 255 字符，超出截断。

!!! Warning
    仅有一列 `enter_tag`，多空共用。
    该列宜视为「后写覆盖」（本质为 DataFrame 列）。
    多信号冲突或条件撤销信号时，可能出现错误标签粘在入场信号上——策略覆盖先前标签时，最后一笔标签会「粘住」，freqtrade 将使用该标签。

## 出场标签（Exit tag）

类似[入场标签](#enter-tag)，可指定出场标签。

``` python
def populate_exit_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
    dataframe["exit_tag"] = ""
    rsi_exit_signal = (dataframe["rsi"] > 70)
    ema_exit_signal  = (dataframe["ema20"] < dataframe["ema50"])
    # Additional conditions
    dataframe.loc[
        (
            rsi_exit_signal
            | ema_exit_signal
            # ... additional signals to exit a long position
        ) &
        (dataframe["volume"] > 0)
        ,
    "exit_long"] = 1
    # Concatenate the tags so all signals are kept
    dataframe.loc[rsi_exit_signal, "exit_tag"] += "exit_signal_rsi "
    dataframe.loc[rsi_exit_signal2, "exit_tag"] += "exit_signal_rsi "

    return dataframe
```

提供的出场标签用作 exit-reason，并在回测结果中显示。

!!! Note
    `exit_reason` 限 100 字符，超出截断。

## 策略版本

可通过 `version` 方法实现自定义版本号。

``` python
def version(self) -> str:
    """
    Returns version of the strategy.
    """
    return "1.1"
```

!!! Note
    应配合版本控制（如 git），freqtrade 不保留策略历史版本，回滚由用户负责。

## 派生策略

策略可从其他策略派生，避免重复代码。可只覆盖主策略的小部分：

``` python title="user_data/strategies/myawesomestrategy.py"
class MyAwesomeStrategy(IStrategy):
    ...
    stoploss = 0.13
    trailing_stop = False
    # All other attributes and methods are here as they
    # should be in any custom strategy...
    ...

```

``` python title="user_data/strategies/MyAwesomeStrategy2.py"
from myawesomestrategy import MyAwesomeStrategy
class MyAwesomeStrategy2(MyAwesomeStrategy):
    # Override something
    stoploss = 0.08
    trailing_stop = True
```

可覆盖属性与方法以改变原策略行为。

子类与父类同文件技术上可行，但可能导致 hyperopt 参数文件问题，建议分文件并如上导入父策略。

!!! Warning "回测缓存"
    分文件回测时，仅策略文件变更会使缓存失效。若改父策略或导入模块，须用一次 `--cache none` 强制新回测。

## 嵌入策略

Freqtrade 可将策略以 BASE64 嵌入配置文件：在策略配置字段提供编码字符串。

### 将字符串编码为 BASE64

Python 快速示例：

```python
from base64 import urlsafe_b64encode

with open(file, 'r') as f:
    content = f.read()
content = urlsafe_b64encode(content.encode('utf-8'))
```

变量 `content` 为 BASE64 编码的策略文件，可在配置中设置：

```json
"strategy": "NameOfStrategy:BASE64String"
```

请确保 `NameOfStrategy` 与策略类名一致！

## 性能警告

运行策略时日志可能出现：

> PerformanceWarning: DataFrame is highly fragmented.

这是 [`pandas`](https://github.com/pandas-dev/pandas) 的警告，并建议 use `pd.concat(axis=1)`。
对性能影响通常仅在 hyperopt（优化指标时）明显。

例如：

```python
for val in self.buy_ema_short.range:
    dataframe[f'ema_short_{val}'] = ta.EMA(dataframe, timeperiod=val)
```

应改写为：

```python
frames = [dataframe]
for val in self.buy_ema_short.range:
    frames.append(DataFrame({
        f'ema_short_{val}': ta.EMA(dataframe, timeperiod=val)
    }))

# Combine all dataframes, and reassign the original dataframe column
dataframe = pd.concat(frames, axis=1)
```

Freqtrade 在 `populate_indicators()` 后会执行 `dataframe.copy()`，因此上述影响通常很小或可忽略。

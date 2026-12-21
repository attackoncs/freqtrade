# 策略回调

主策略函数（`populate_indicators()`、`populate_entry_trend()`、`populate_exit_trend()`）应以向量化方式使用，且[回测时仅调用一次](bot-basics.md#backtesting-hyperopt-execution-logic)；回调则在「需要时」调用。

因此应避免在回调中做重计算，以免拖慢运行。
不同回调可能在入场/出场时调用，或在持仓全程反复调用。

当前可用回调：

* [`bot_start()`](#bot-start)
* [`bot_loop_start()`](#bot-loop-start)
* [`custom_stake_amount()`](#stake-size-management)
* [`custom_exit()`](#custom-exit-signal)
* [`custom_stoploss()`](#custom-stoploss)
* [`custom_roi()`](#custom-roi)
* [`custom_entry_price()` and `custom_exit_price()`](#custom-order-price-rules)
* [`check_entry_timeout()` and `check_exit_timeout()`](#custom-order-timeout-rules)
* [`confirm_trade_entry()`](#trade-entry-buy-order-confirmation)
* [`confirm_trade_exit()`](#trade-exit-sell-order-confirmation)
* [`adjust_trade_position()`](#adjust-trade-position)
* [`adjust_entry_price()`](#adjust-entry-price)
* [`leverage()`](#leverage-callback)
* [`order_filled()`](#order-filled-callback)

!!! Tip "回调调用顺序"
    回调调用顺序见 [bot-basics](bot-basics.md#bot-execution-logic)

--8<-- "includes/strategy-imports.md"

--8<-- "includes/strategy-exit-comparisons.md"


## Bot start

策略加载时调用一次的简单回调。
用于仅执行一次的操作，在 DataProvider 与 wallet 就绪后运行。

``` python
import requests

class AwesomeStrategy(IStrategy):

    # ... populate_* methods

    def bot_start(self, **kwargs) -> None:
        """
        Called only once after bot instantiation.
        :param **kwargs: Ensure to keep this here so updates to this won't break your strategy.
        """
        if self.config["runmode"].value in ("live", "dry_run"):
            # Assign this to the class by using self.*
            # can then be used by populate_* methods
            self.custom_remote_data = requests.get("https://some_remote_source.example.com")

```

Hyperopt 启动时同样只运行一次。

## Bot loop start

模拟/实盘下每次机器人节流迭代开始时调用一次（默认约每 5 秒，可配置）；回测/Hyperopt 下每根 K 线一次。
可用于与交易对无关的计算（适用于全部交易对）、加载外部数据等。

``` python
# Default imports
import requests

class AwesomeStrategy(IStrategy):

    # ... populate_* methods

    def bot_loop_start(self, current_time: datetime, **kwargs) -> None:
        """
        Called at the start of the bot iteration (one loop).
        Might be used to perform pair-independent tasks
        (e.g. gather some remote resource for comparison)
        :param current_time: datetime object, containing the current datetime
        :param **kwargs: Ensure to keep this here so updates to this won't break your strategy.
        """
        if self.config["runmode"].value in ("live", "dry_run"):
            # Assign this to the class by using self.*
            # can then be used by populate_* methods
            self.remote_data = requests.get("https://some_remote_source.example.com")

```

## 投入金额管理

入场前调用，可在下新单时管理仓位规模。

```python
# Default imports

class AwesomeStrategy(IStrategy):
    def custom_stake_amount(self, pair: str, current_time: datetime, current_rate: float,
                            proposed_stake: float, min_stake: float | None, max_stake: float,
                            leverage: float, entry_tag: str | None, side: str,
                            **kwargs) -> float:

        dataframe, _ = self.dp.get_analyzed_dataframe(pair=pair, timeframe=self.timeframe)
        current_candle = dataframe.iloc[-1].squeeze()

        if current_candle["fastk_rsi_1h"] > current_candle["fastd_rsi_1h"]:
            if self.config["stake_amount"] == "unlimited":
                # Use entire available wallet during favorable conditions when in compounding mode.
                return max_stake
            else:
                # Compound profits during favorable conditions instead of using a static stake.
                return self.wallets.get_total_stake_amount() / self.config["max_open_trades"]

        # Use default stake amount.
        return proposed_stake
```

代码抛异常时 Freqtrade 回退到 `proposed_stake`，并记录异常。

!!! Tip
    不必强制 `min_stake <= 返回值 <= max_stake`；返回值会被钳制到允许范围并记录日志。

!!! Tip
    返回 `0` 或 `None` 将阻止下单。

## 自定义出场信号

对已开仓持仓在每个节流迭代调用（约每 5 秒），直至平仓。

用于自定义出场信号，表示应全部平仓。适合按单笔持仓定制出场，或出场需成交数据。

例如可用 `custom_exit()` 实现 1:2 风险回报。

*不建议*用 `custom_exit()` 替代止损；`custom_stoploss()` 更合适，且可保留交易所止损。

!!! Note
    返回非空 `string` 或 `True` 等价于在该时刻 K 线设置出场信号。已有出场信号或关闭出场信号（`use_exit_signal=False`）时不再调用。`string` 最长 64 字符，超长截断。
    `custom_exit()` 忽略 `exit_profit_only`；除非 `use_exit_signal=False`，即使有新入场信号也会调用。

下列示例按当前盈亏使用不同指标，并平掉持仓超过一天的单子：

``` python
# Default imports

class AwesomeStrategy(IStrategy):
    def custom_exit(self, pair: str, trade: Trade, current_time: datetime, current_rate: float,
                    current_profit: float, **kwargs):
        dataframe, _ = self.dp.get_analyzed_dataframe(pair, self.timeframe)
        last_candle = dataframe.iloc[-1].squeeze()

        # Above 20% profit, sell when rsi < 80
        if current_profit > 0.2:
            if last_candle["rsi"] < 80:
                return "rsi_below_80"

        # Between 2% and 10%, sell if EMA-long above EMA-short
        if 0.02 < current_profit < 0.1:
            if last_candle["emalong"] > last_candle["emashort"]:
                return "ema_long_below_80"

        # Sell any positions at a loss if they are held for more than one day.
        if current_profit < 0.0 and (current_time - trade.open_date_utc).days >= 1:
            return "unclog"
```

回调中 DataFrame 用法详见[ DataFrame 访问](strategy-advanced.md#dataframe-access)。

## 自定义止损

对已开仓持仓每次迭代调用（约每 5 秒），直至平仓。

须在策略对象上设 `use_custom_stoploss=True` 启用。

止损价只能上移；若 `custom_stoploss` 返回值会使止损低于已设价格，则忽略。传统 `stoploss` 为绝对下限，作为初始止损（本方法首次调用前生效），仍为必填。  
自定义止损类似可变的追踪止损，行为接近 `trailing_stop`，以此出场时 `exit_reason` 为 `"trailing_stop_loss"`。

须返回相对当前价的止损比例（浮点数）。
例如 `current_rate` 为 200 USD，返回 `0.02` 表示止损在 196 USD（低 2%）。
回测中 `current_rate`（及 `current_profit`）相对 K 线最高价（空头为最低价），止损则相对 K 线最低价（空头为最高价）评估。

取返回值绝对值（忽略符号），`0.05` 与 `-0.05` 等价。
返回 `None` 表示不修改止损，是唯一安全的「保持不变」方式。
`NaN`、`inf` 无效，等同 `None`。

交易所止损类似 `trailing_stop`，按 `stoploss_on_exchange_interval` 更新（详见[交易所止损](stoploss.md#stop-loss-on-exchangefreqtrade)）。

期货市场请注意[止损与杠杆](stoploss.md#stoploss-and-leverage)：`custom_stoploss` 返回的是该笔**风险**，非相对价格波动。

!!! Note "时间使用"
    时间计算应基于 `current_time`，勿用 `datetime.now()` / `datetime.utcnow()`，否则会破坏回测。

!!! Tip "追踪止损"
    使用自定义止损时建议关闭 `trailing_stop`。两者可同时存在，但可能与自定义逻辑冲突。

### 仓位调整后修改止损

[仓位调整](#adjust-trade-position) 后可能需双向调整止损。
订单成交后 freqtrade 会额外以 `after_fill=True` 调用一次，允许止损任意方向移动（含拉大止损与现价间距，通常禁止的情形）。

!!! Note "向后兼容"
    仅当 `custom_stoploss` 函数签名含 `after_fill` 参数时才会额外调用，不影响既有策略。

### 自定义止损示例

下列示例展示 `custom_stoploss` 的能力，可自由组合。

#### 用自定义止损模拟追踪止损

模拟常规 4% 追踪止损（距最高价回撤 4%）可用下列极简写法：

``` python
# Default imports

class AwesomeStrategy(IStrategy):

    # ... populate_* methods

    use_custom_stoploss = True

    def custom_stoploss(self, pair: str, trade: Trade, current_time: datetime,
                        current_rate: float, current_profit: float, after_fill: bool, 
                        **kwargs) -> float | None:
        """
        Custom stoploss logic, returning the new distance relative to current_rate (as ratio).
        e.g. returning -0.05 would create a stoploss 5% below current_rate.
        The custom stoploss can never be below self.stoploss, which serves as a hard maximum loss.

        For full documentation please go to https://www.freqtrade.io/en/stable/strategy-advanced/

        When not implemented by a strategy, returns the initial stoploss value.
        Only called when use_custom_stoploss is set to True.

        :param pair: Pair that's currently analyzed
        :param trade: trade object.
        :param current_time: datetime object, containing the current datetime
        :param current_rate: Rate, calculated based on pricing settings in exit_pricing.
        :param current_profit: Current profit (as ratio), calculated based on current_rate.
        :param after_fill: True if the stoploss is called after the order was filled.
        :param **kwargs: Ensure to keep this here so updates to this won't break your strategy.
        :return float: New stoploss value, relative to the current_rate
        """
        return -0.04 * trade.leverage
```

#### 按时间切换追踪止损

前 60 分钟用初始止损，之后改为 10% 追踪止损，满 2 小时（120 分钟）后改为 5% 追踪止损。

``` python
# Default imports

class AwesomeStrategy(IStrategy):

    # ... populate_* methods

    use_custom_stoploss = True

    def custom_stoploss(self, pair: str, trade: Trade, current_time: datetime,
                        current_rate: float, current_profit: float, after_fill: bool, 
                        **kwargs) -> float | None:

        # Make sure you have the longest interval first - these conditions are evaluated from top to bottom.
        if current_time - timedelta(minutes=120) > trade.open_date_utc:
            return -0.05 * trade.leverage
        elif current_time - timedelta(minutes=60) > trade.open_date_utc:
            return -0.10 * trade.leverage
        return None
```

#### 按时间追踪止损并支持成交后调整

时间规则同上；若加仓成交，将止损设为新 `open_rate` 下方 10%（[各次入场加权平均](#position-adjust-calculations)）。

``` python
# Default imports

class AwesomeStrategy(IStrategy):

    # ... populate_* methods

    use_custom_stoploss = True

    def custom_stoploss(self, pair: str, trade: Trade, current_time: datetime,
                        current_rate: float, current_profit: float, after_fill: bool, 
                        **kwargs) -> float | None:

        if after_fill: 
            # After an additional order, start with a stoploss of 10% below the new open rate
            return stoploss_from_open(0.10, current_profit, is_short=trade.is_short, leverage=trade.leverage)
        # Make sure you have the longest interval first - these conditions are evaluated from top to bottom.
        if current_time - timedelta(minutes=120) > trade.open_date_utc:
            return -0.05 * trade.leverage
        elif current_time - timedelta(minutes=60) > trade.open_date_utc:
            return -0.10 * trade.leverage
        return None
```

#### 按交易对区分止损

按交易对使用不同止损。
本例：`ETH/BTC`、`XRP/BTC` 10% 追踪；`LTC/BTC` 5%；其余 15%。

``` python
# Default imports

class AwesomeStrategy(IStrategy):

    # ... populate_* methods

    use_custom_stoploss = True

    def custom_stoploss(self, pair: str, trade: Trade, current_time: datetime,
                        current_rate: float, current_profit: float, after_fill: bool,
                        **kwargs) -> float | None:

        if pair in ("ETH/BTC", "XRP/BTC"):
            return -0.10 * trade.leverage
        elif pair in ("LTC/BTC"):
            return -0.05 * trade.leverage
        return -0.15 * trade.leverage
```

#### 带正向偏移的追踪止损

盈利未超 4% 前用初始止损；之后用当前盈利的 50% 作为追踪幅度，下限 2.5%、上限 5%。

止损只能收紧，低于当前止损的返回值会被忽略。

``` python
# Default imports

class AwesomeStrategy(IStrategy):

    # ... populate_* methods

    use_custom_stoploss = True

    def custom_stoploss(self, pair: str, trade: Trade, current_time: datetime,
                        current_rate: float, current_profit: float, after_fill: bool,
                        **kwargs) -> float | None:

        if current_profit < 0.04:
            return None # return None to keep using the initial stoploss

        # After reaching the desired offset, allow the stoploss to trail by half the profit
        desired_stoploss = current_profit / 2

        # Use a minimum of 2.5% and a maximum of 5%
        return max(min(desired_stoploss, 0.05), 0.025) * trade.leverage
```

#### 阶梯止损

不按现价连续追踪，而按盈利设固定止损档位：

* 盈利未达 20% 前用常规止损
* 盈利 > 20%：止损设在开仓价上方 7%
* 盈利 > 25%：上方 15%
* 盈利 > 40%：上方 25%

``` python
# Default imports

class AwesomeStrategy(IStrategy):

    # ... populate_* methods

    use_custom_stoploss = True

    def custom_stoploss(self, pair: str, trade: Trade, current_time: datetime,
                        current_rate: float, current_profit: float, after_fill: bool,
                        **kwargs) -> float | None:

        # evaluate highest to lowest, so that highest possible stop is used
        if current_profit > 0.40:
            return stoploss_from_open(0.25, current_profit, is_short=trade.is_short, leverage=trade.leverage)
        elif current_profit > 0.25:
            return stoploss_from_open(0.15, current_profit, is_short=trade.is_short, leverage=trade.leverage)
        elif current_profit > 0.20:
            return stoploss_from_open(0.07, current_profit, is_short=trade.is_short, leverage=trade.leverage)

        # return maximum stoploss value, keeping current stoploss price unchanged
        return None
```

#### 用 DataFrame 指标的自定义止损示例

绝对止损价可来自 DataFrame 指标；示例用价格下方的抛物线 SAR 作为止损。

``` python
# Default imports

class AwesomeStrategy(IStrategy):

    def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        # <...>
        dataframe["sar"] = ta.SAR(dataframe)

    use_custom_stoploss = True

    def custom_stoploss(self, pair: str, trade: Trade, current_time: datetime,
                        current_rate: float, current_profit: float, after_fill: bool,
                        **kwargs) -> float | None:

        dataframe, _ = self.dp.get_analyzed_dataframe(pair, self.timeframe)
        last_candle = dataframe.iloc[-1].squeeze()

        # Use parabolic sar as absolute stoploss price
        stoploss_price = last_candle["sar"]

        # Convert absolute price to percentage relative to current_rate
        if stoploss_price < current_rate:
            return stoploss_from_absolute(stoploss_price, current_rate, is_short=trade.is_short)

        # return maximum stoploss value, keeping current stoploss price unchanged
        return None
```

回调中 DataFrame 用法详见 [DataFrame 访问](strategy-advanced.md#dataframe-access)。

### 止损计算常用辅助函数

#### 相对开仓价的止损

`custom_stoploss()` 返回值须相对 `current_rate` 的百分比，有时需相对**入场价**表达。
`stoploss_from_open()` 可计算等价于「相对入场目标盈利」的返回值。

??? Example "在 custom_stoploss 中返回相对开仓价的止损"

    开仓价 $100，现价 $121（`current_profit` 为 `0.21`）。

    若希望止损在开仓价上方 7%，可调用 `stoploss_from_open(0.07, current_profit, False)`，得 `0.1157024793`：$121 下方 11.57% 为 $107，等同 $100 上方 7%。

    该函数计入杠杆：10 倍杠杆时，相对 $100 实际约 0.7%（0.7% × 10 = 7%）。


    ``` python
    # Default imports

    class AwesomeStrategy(IStrategy):

        # ... populate_* methods

        use_custom_stoploss = True

        def custom_stoploss(self, pair: str, trade: Trade, current_time: datetime,
                            current_rate: float, current_profit: float, after_fill: bool,
                            **kwargs) -> float | None:

            # once the profit has risen above 10%, keep the stoploss at 7% above the open price
            if current_profit > 0.10:
                return stoploss_from_open(0.07, current_profit, is_short=trade.is_short, leverage=trade.leverage)

            return 1

    ```

    更多示例见文档 [自定义止损](strategy-callbacks.md#custom-stoploss) 一节。

!!! Note
    `stoploss_from_open()` 入参无效可能触发「CustomStoploss function did not return valid stoploss」警告。
    当 `current_profit` 低于 `open_relative_stop` 时会发生，例如 `confirm_trade_exit()` 阻止平仓。
    可在 `confirm_trade_exit()` 中根据 `exit_reason` 勿阻止止损卖单，或使用 `return stoploss_from_open(...) or 1`，在 `current_profit < open_relative_stop` 时不改止损。

#### 由绝对价格换算止损百分比

`custom_stoploss()` 返回值始终相对 `current_rate`。
要设在指定绝对价位，需用 `stoploss_from_absolute()` 换算为可返回的相对比例。

??? Example "在 custom_stoploss 中用绝对价返回止损"

    若要在现价下方 2×ATR 追踪止损，可调用 `stoploss_from_absolute(current_rate + (side * candle["atr"] * 2), current_rate=current_rate, is_short=trade.is_short, leverage=trade.leverage)`。
    期货须调整方向并考虑杠杆，因 [`custom_stoploss`](strategy-callbacks.md#custom-stoploss) 返回的是[该笔风险](stoploss.md#stoploss-and-leverage)，非相对价格波动。

    ``` python
    # Default imports

    class AwesomeStrategy(IStrategy):

        use_custom_stoploss = True

        def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
            dataframe["atr"] = ta.ATR(dataframe, timeperiod=14)
            return dataframe

        def custom_stoploss(self, pair: str, trade: Trade, current_time: datetime,
                            current_rate: float, current_profit: float, after_fill: bool,
                            **kwargs) -> float | None:
            dataframe, _ = self.dp.get_analyzed_dataframe(pair, self.timeframe)
            trade_date = timeframe_to_prev_date(self.timeframe, trade.open_date_utc)
            candle = dataframe.iloc[-1].squeeze()
            side = 1 if trade.is_short else -1
            return stoploss_from_absolute(current_rate + (side * candle["atr"] * 2), 
                                          current_rate=current_rate, 
                                          is_short=trade.is_short,
                                          leverage=trade.leverage)

    ```

---

## 自定义 ROI

对已开仓持仓每次迭代调用（约每 5 秒），直至平仓。

须在策略对象上设 `use_custom_roi=True` 启用。

可自定义最低 ROI 出场阈值（比例，如 `0.05` 表示 5%）。若同时配置 `minimal_roi` 与 `custom_roi`，**较低**阈值触发出场。例如 `minimal_roi = {"0": 0.10}` 且 `custom_roi` 返回 `0.05` 时，盈利 5% 即出场；反之 `custom_roi` 返回 `0.10`、`minimal_roi` 为 5% 时，仍于 5% 出场。

须返回新的 ROI 阈值（float）或 `None` 回退 `minimal_roi`。`NaN`/`inf` 无效，视为 `None`。

### 自定义 ROI 示例

#### 按方向区分 ROI

按 `side` 设置不同阈值；本例多头 5%、空头 2%。

```python
# Default imports

class AwesomeStrategy(IStrategy):

    use_custom_roi = True

    # ... populate_* methods

    def custom_roi(self, pair: str, trade: Trade, current_time: datetime, trade_duration: int,
                   entry_tag: str | None, side: str, **kwargs) -> float | None:
        """
        Custom ROI logic, returns a new minimum ROI threshold (as a ratio, e.g., 0.05 for +5%).
        Only called when use_custom_roi is set to True.

        If used at the same time as minimal_roi, an exit will be triggered when the lower
        threshold is reached. Example: If minimal_roi = {"0": 0.01} and custom_roi returns 0.05,
        an exit will be triggered if profit reaches 5%.

        :param pair: Pair that's currently analyzed.
        :param trade: trade object.
        :param current_time: datetime object, containing the current datetime.
        :param trade_duration: Current trade duration in minutes.
        :param entry_tag: Optional entry_tag (buy_tag) if provided with the buy signal.
        :param side: 'long' or 'short' - indicating the direction of the current trade.
        :param **kwargs: Ensure to keep this here so updates to this won't break your strategy.
        :return float: New ROI value as a ratio, or None to fall back to minimal_roi logic.
        """
        return 0.05 if side == "long" else 0.02
```

#### 按交易对区分 ROI

按 `pair` 设置不同 ROI 阈值。

```python
# Default imports

class AwesomeStrategy(IStrategy):

    use_custom_roi = True

    # ... populate_* methods

    def custom_roi(self, pair: str, trade: Trade, current_time: datetime, trade_duration: int,
                   entry_tag: str | None, side: str, **kwargs) -> float | None:

        stake = trade.stake_currency
        roi_map = {
            f"BTC/{stake}": 0.02, # 2% for BTC
            f"ETH/{stake}": 0.03, # 3% for ETH
            f"XRP/{stake}": 0.04, # 4% for XRP
        }

        return roi_map.get(pair, 0.01) # 1% for any other pair
```

#### 按入场标签区分 ROI

按买入信号附带的 `entry_tag` 设置不同 ROI。

```python
# Default imports

class AwesomeStrategy(IStrategy):

    use_custom_roi = True

    # ... populate_* methods

    def custom_roi(self, pair: str, trade: Trade, current_time: datetime, trade_duration: int,
                   entry_tag: str | None, side: str, **kwargs) -> float | None:

        roi_by_tag = {
            "breakout": 0.08,       # 8% if tag is "breakout"
            "rsi_overbought": 0.05, # 5% if tag is "rsi_overbought"
            "mean_reversion": 0.03, # 3% if tag is "mean_reversion"
        }

        return roi_by_tag.get(entry_tag, 0.01)  # 1% if tag is unknown
```

#### 基于 ATR 的 ROI

ROI 可来自 DataFrame 指标；本例用 ATR 与收盘价比作为 ROI。

``` python
# Default imports
# <...>
import talib.abstract as ta

class AwesomeStrategy(IStrategy):

    use_custom_roi = True

    def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        # <...>
        dataframe["atr"] = ta.ATR(dataframe, timeperiod=10)

    def custom_roi(self, pair: str, trade: Trade, current_time: datetime, trade_duration: int,
                   entry_tag: str | None, side: str, **kwargs) -> float | None:

        dataframe, _ = self.dp.get_analyzed_dataframe(pair, self.timeframe)
        last_candle = dataframe.iloc[-1].squeeze()
        atr_ratio = last_candle["atr"] / last_candle["close"]

        return atr_ratio # Returns the ATR value as ratio
```

---

## 自定义订单价格规则

默认 freqtrade 用订单簿自动定价（见[相关文档](configuration.md#prices-used-for-orders)）；也可在策略中自定义价格。

在策略中实现 `custom_entry_price()` 自定义入场价、`custom_exit_price()` 自定义出场价。

二者均在向交易所下单前调用。

!!! Note
    自定义定价返回 `None` 或无效值时，回退到基于常规定价配置的 `proposed_rate`。

!!! Note
    使用 `custom_entry_price()` 时，首笔入场订单创建后即存在 Trade 对象；**首次**入场时 `trade` 参数为 `None`。

### 自定义入场与出场价示例

``` python
# Default imports

class AwesomeStrategy(IStrategy):

    # ... populate_* methods

    def custom_entry_price(self, pair: str, trade: Trade | None, current_time: datetime, proposed_rate: float,
                           entry_tag: str | None, side: str, **kwargs) -> float:

        dataframe, last_updated = self.dp.get_analyzed_dataframe(pair=pair,
                                                                timeframe=self.timeframe)
        new_entryprice = dataframe["bollinger_10_lowerband"].iat[-1]

        return new_entryprice

    def custom_exit_price(self, pair: str, trade: Trade,
                          current_time: datetime, proposed_rate: float,
                          current_profit: float, exit_tag: str | None, **kwargs) -> float:

        dataframe, last_updated = self.dp.get_analyzed_dataframe(pair=pair,
                                                                timeframe=self.timeframe)
        new_exitprice = dataframe["bollinger_10_upperband"].iat[-1]

        return new_exitprice

```

!!! Warning
    仅对限价单生效。定价不当会导致大量未成交单。默认现价与自定义价最大偏离 2%，可用配置项 `custom_price_max_distance_ratio` 修改。
    **示例**：自定义入场价 97、提议价 100、比例 2% 时，有效入场价为 98（低于现价 2%）。

!!! Warning "回测"
    自 2021.12 起回测支持自定义价；价格在 K 线高低区间内即成交。
    未立即成交的订单按常规定时处理，每根（detail）K 线一次。
    `custom_exit_price()` 仅用于 `exit_signal`、自定义出场与部分出场卖单；其它出场类型用常规回测价。

## 自定义订单超时规则

简单的时间超时可在策略或配置 `unfilledtimeout` 中设置。

freqtrade 也为两类订单提供自定义回调，按自定义条件判断是否超时。

!!! Note
    回测在价格落入 K 线高低区间时成交。
    未立即成交且使用自定义定价的订单，下列回调每根（detail）K 线调用一次。

!!! Tip "改价而非撤单"
    若希望改价而非仅撤单，可考虑 [`adjust_order_price()`](#adjust-order-price)，可同时撤单并以新价重挂。

### 自定义订单超时示例

对每个未成交亦未撤销的挂单持续调用。
`check_entry_timeout()` 用于入场单，`check_exit_timeout()` 用于出场单。

下例按资产价格采用不同未成交超时：价高品种超时紧，低价币更宽松。

须返回 `True`（撤单）或 `False`（保留）。

``` python
    # Default imports

class AwesomeStrategy(IStrategy):

    # ... populate_* methods

    # Set unfilledtimeout to 25 hours, since the maximum timeout from below is 24 hours.
    unfilledtimeout = {
        "entry": 60 * 25,
        "exit": 60 * 25
    }

    def check_entry_timeout(self, pair: str, trade: Trade, order: Order,
                            current_time: datetime, **kwargs) -> bool:
        if trade.open_rate > 100 and trade.open_date_utc < current_time - timedelta(minutes=5):
            return True
        elif trade.open_rate > 10 and trade.open_date_utc < current_time - timedelta(minutes=3):
            return True
        elif trade.open_rate < 1 and trade.open_date_utc < current_time - timedelta(hours=24):
           return True
        return False


    def check_exit_timeout(self, pair: str, trade: Trade, order: Order,
                           current_time: datetime, **kwargs) -> bool:
        if trade.open_rate > 100 and trade.open_date_utc < current_time - timedelta(minutes=5):
            return True
        elif trade.open_rate > 10 and trade.open_date_utc < current_time - timedelta(minutes=3):
            return True
        elif trade.open_rate < 1 and trade.open_date_utc < current_time - timedelta(hours=24):
           return True
        return False
```

!!! Note
    上例须将 `unfilledtimeout` 设为大于 24 小时，否则通用超时会先生效。

### 自定义超时示例（使用额外数据）

``` python
    # Default imports

class AwesomeStrategy(IStrategy):

    # ... populate_* methods

    # Set unfilledtimeout to 25 hours, since the maximum timeout from below is 24 hours.
    unfilledtimeout = {
        "entry": 60 * 25,
        "exit": 60 * 25
    }

    def check_entry_timeout(self, pair: str, trade: Trade, order: Order,
                            current_time: datetime, **kwargs) -> bool:
        ob = self.dp.orderbook(pair, 1)
        current_price = ob["bids"][0][0]
        # Cancel buy order if price is more than 2% above the order.
        if current_price > order.price * 1.02:
            return True
        return False


    def check_exit_timeout(self, pair: str, trade: Trade, order: Order,
                           current_time: datetime, **kwargs) -> bool:
        ob = self.dp.orderbook(pair, 1)
        current_price = ob["asks"][0][0]
        # Cancel sell order if price is more than 2% below the order.
        if current_price < order.price * 0.98:
            return True
        return False
```

---

## 机器人订单确认

确认入场/出场。
下单前最后调用的方法。

### 入场（买单）确认

`confirm_trade_entry()` 可在最后一刻取消入场（例如价格不符预期）。

``` python
# Default imports

class AwesomeStrategy(IStrategy):

    # ... populate_* methods

    def confirm_trade_entry(self, pair: str, order_type: str, amount: float, rate: float,
                            time_in_force: str, current_time: datetime, entry_tag: str | None,
                            side: str, **kwargs) -> bool:
        """
        Called right before placing an entry order.
        Timing for this function is critical, so avoid doing heavy computations or
        network requests in this method.

        For full documentation please go to https://www.freqtrade.io/en/stable/strategy-advanced/

        When not implemented by a strategy, returns True (always confirming).

        :param pair: Pair that's about to be bought/shorted.
        :param order_type: Order type (as configured in order_types). usually limit or market.
        :param amount: Amount in target (base) currency that's going to be traded.
        :param rate: Rate that's going to be used when using limit orders 
                     or current rate for market orders.
        :param time_in_force: Time in force. Defaults to GTC (Good-til-cancelled).
        :param current_time: datetime object, containing the current datetime
        :param entry_tag: Optional entry_tag (buy_tag) if provided with the buy signal.
        :param side: "long" or "short" - indicating the direction of the proposed trade
        :param **kwargs: Ensure to keep this here so updates to this won't break your strategy.
        :return bool: When True is returned, then the buy-order is placed on the exchange.
            False aborts the process
        """
        return True

```

### 出场（卖单）确认

`confirm_trade_exit()` 可在最后一刻取消出场。

同一迭代内若多种出场原因并存，可能对同一笔持仓多次调用；顺序为：

* `exit_signal` / `custom_exit`
* `stop_loss`
* `roi`
* `trailing_stop_loss`

``` python
# Default imports

class AwesomeStrategy(IStrategy):

    # ... populate_* methods

    def confirm_trade_exit(self, pair: str, trade: Trade, order_type: str, amount: float,
                           rate: float, time_in_force: str, exit_reason: str,
                           current_time: datetime, **kwargs) -> bool:
        """
        Called right before placing a regular exit order.
        Timing for this function is critical, so avoid doing heavy computations or
        network requests in this method.

        For full documentation please go to https://www.freqtrade.io/en/stable/strategy-advanced/

        When not implemented by a strategy, returns True (always confirming).

        :param pair: Pair for trade that's about to be exited.
        :param trade: trade object.
        :param order_type: Order type (as configured in order_types). usually limit or market.
        :param amount: Amount in base currency.
        :param rate: Rate that's going to be used when using limit orders
                     or current rate for market orders.
        :param time_in_force: Time in force. Defaults to GTC (Good-til-cancelled).
        :param exit_reason: Exit reason.
            Can be any of ["roi", "stop_loss", "stoploss_on_exchange", "trailing_stop_loss",
                           "exit_signal", "force_exit", "emergency_exit"]
        :param current_time: datetime object, containing the current datetime
        :param **kwargs: Ensure to keep this here so updates to this won't break your strategy.
        :return bool: When True, then the exit-order is placed on the exchange.
            False aborts the process
        """
        if exit_reason == "force_exit" and trade.calc_profit_ratio(rate) < 0:
            # Reject force-sells with negative profit
            # This is just a sample, please adjust to your needs
            # (this does not necessarily make sense, assuming you know when you're force-selling)
            return False
        return True

```

!!! Warning
    `confirm_trade_exit()` 可阻止止损出场，忽略止损可能导致重大亏损。
    强平由交易所执行，不会调用 `confirm_trade_exit()`，无法拒绝。

## 调整持仓

策略属性 `position_adjustment_enable` 启用 `adjust_trade_position()` 回调。
默认关闭（性能考虑）；启用时启动会警告。
可用于追加订单，例如 DCA（定投）风险管理或增减仓位。

追加订单产生额外手续费，且不计入 `max_open_trades`。

存在待成交挂单时也会调用：若数量、价格或方向变化，会撤销原单并重下；部分成交单会被撤并以回调返回的新数量替换。

持仓期间调用频繁，实现须尽量高效。

调仓沿持仓方向：正值加仓、负值减仓（多空一致）。
可返回二元组 `(金额, 标签)`，如 `return 250, "increase_favorable_conditions"`。

不可改杠杆；返回的投入金额视为**加杠杆前**。

当前仓位总投入在 `trade.stake_amount`，每次加仓或部分出场后都会更新。

!!! Danger "逻辑过松"
    模拟/实盘下约每 `throttle_process_secs`（默认 5s）调用。逻辑过松（如最后一根 RSI<30 就加仓）会每 5 秒重复加仓，直至资金耗尽、触及 `max_position_adjustment` 或 RSI 回升。
    部分出场同理。请使用严格逻辑，并检查最近成交单与是否已有挂单。

!!! Warning "大量仓位调整的性能"
    仓位调整可提升产出，但过度使用会增加内存（订单挂在 Trade 上）。
    长期持仓且数十上百次调整不推荐，应定期平仓。

!!! Warning "回测"
    回测中按 `timeframe` 或 `timeframe_detail` 每根 K 线调用，影响性能。
    回测每 K 线最多调仓一次，实盘可多次，结果可能不一致。

### 加仓

需要追加入场时，返回 `min_stake` 与 `max_stake` 之间的正 **stake_amount**（计价货币）。多头为买单加仓，空头为卖单加仓。

超过 `max_stake` 则忽略信号。
`max_entry_position_adjustment` 限制每笔除首单外的追加次数，默认 -1 表示不限。

达到 `max_entry_position_adjustment` 上限后忽略追加入场，但回调仍会执行以寻找部分出场。

!!! Note "关于投入规模"
    固定投入金额时，首单金额与未启用仓位调整时相同。
    DCA 加仓请预留钱包余额。
    `"unlimited"` 投入配合 DCA 时须实现 `custom_stake_amount()`，避免首单占满资金。

### 减仓

部分出场返回负的 stake_amount。
返回 `-trade.stake_amount` 为全部平仓。
更负导致剩余 stake 为负时忽略信号。

部分出场数量公式：`部分出场数量 = negative_stake_amount * trade.amount / trade.stake_amount`（`negative_stake_amount` 为回调返回值），与当前盈亏无关，只依赖 `trade.amount` 与 `trade.stake_amount`。

例：以 50 买入 2 枚，stake 100 USDT；价涨至 200 欲卖一半，应返回 `-0.5 * trade.stake_amount` 即 -50，卖量 `50*2/100=1` 枚。若返回 -200（误按市值 50%），因 stake 仅 100 会被忽略。

若按现价卖出价值 100 USDT：卖量 `100*2/400=0.5` 枚，回调返回值 `-0.5 * trade.stake_amount / trade.amount = -25`，卖 0.5 枚留 1.5 枚，收回约 100 USDT。

!!! Warning "止损计算"
    止损仍按**初始**开仓价，非均价；常规止损规则不变（不能下移）。
    `/stopentry` 阻止新入场，但不阻止对已有持仓继续仓位调整加仓。

``` python
# Default imports

class DigDeeperStrategy(IStrategy):

    position_adjustment_enable = True

    # Attempts to handle large drops with DCA. High stoploss is required.
    stoploss = -0.30

    # ... populate_* methods

    # Example specific variables
    max_entry_position_adjustment = 3
    # This number is explained a bit further down
    max_dca_multiplier = 5.5

    # This is called when placing the initial order (opening trade)
    def custom_stake_amount(self, pair: str, current_time: datetime, current_rate: float,
                            proposed_stake: float, min_stake: float | None, max_stake: float,
                            leverage: float, entry_tag: str | None, side: str,
                            **kwargs) -> float:

        # We need to leave most of the funds for possible further DCA orders
        # This also applies to fixed stakes
        return proposed_stake / self.max_dca_multiplier

    def adjust_trade_position(self, trade: Trade, current_time: datetime,
                              current_rate: float, current_profit: float,
                              min_stake: float | None, max_stake: float,
                              current_entry_rate: float, current_exit_rate: float,
                              current_entry_profit: float, current_exit_profit: float,
                              **kwargs
                              ) -> float | None | tuple[float | None, str | None]:
        """
        Custom trade adjustment logic, returning the stake amount that a trade should be
        increased or decreased.
        This means extra entry or exit orders with additional fees.
        Only called when `position_adjustment_enable` is set to True.

        For full documentation please go to https://www.freqtrade.io/en/stable/strategy-advanced/

        When not implemented by a strategy, returns None

        :param trade: trade object.
        :param current_time: datetime object, containing the current datetime
        :param current_rate: Current entry rate (same as current_entry_profit)
        :param current_profit: Current profit (as ratio), calculated based on current_rate 
                               (same as current_entry_profit).
        :param min_stake: Minimal stake size allowed by exchange (for both entries and exits)
        :param max_stake: Maximum stake allowed (either through balance, or by exchange limits).
        :param current_entry_rate: Current rate using entry pricing.
        :param current_exit_rate: Current rate using exit pricing.
        :param current_entry_profit: Current profit using entry pricing.
        :param current_exit_profit: Current profit using exit pricing.
        :param **kwargs: Ensure to keep this here so updates to this won't break your strategy.
        :return float: Stake amount to adjust your trade,
                       Positive values to increase position, Negative values to decrease position.
                       Return None for no action.
                       Optionally, return a tuple with a 2nd element with an order reason
        """
        if trade.has_open_orders:
            # Only act if no orders are open
            return

        if current_profit > 0.05 and trade.nr_of_successful_exits == 0:
            # Take half of the profit at +5%
            return -(trade.stake_amount / 2), "half_profit_5%"

        if current_profit > -0.05:
            return None

        # Obtain pair dataframe (just to show how to access it)
        dataframe, _ = self.dp.get_analyzed_dataframe(trade.pair, self.timeframe)
        # Only buy when not actively falling price.
        last_candle = dataframe.iloc[-1].squeeze()
        previous_candle = dataframe.iloc[-2].squeeze()
        if last_candle["close"] < previous_candle["close"]:
            return None

        filled_entries = trade.select_filled_orders(trade.entry_side)
        count_of_entries = trade.nr_of_successful_entries
        # Allow up to 3 additional increasingly larger buys (4 in total)
        # Initial buy is 1x
        # If that falls to -5% profit, we buy 1.25x more, average profit should increase to roughly -2.2%
        # If that falls down to -5% again, we buy 1.5x more
        # If that falls once again down to -5%, we buy 1.75x more
        # Total stake for this trade would be 1 + 1.25 + 1.5 + 1.75 = 5.5x of the initial allowed stake.
        # That is why max_dca_multiplier is 5.5
        # Hope you have a deep wallet!
        try:
            # This returns first order stake size
            stake_amount = filled_entries[0].stake_amount_filled
            # This then calculates current safety order size
            stake_amount = stake_amount * (1 + (count_of_entries * 0.25))
            return stake_amount, "1/3rd_increase"
        except Exception as exception:
            return None

        return None

```

### 仓位调整计算

* 入场价按加权平均计算。
* 出场不影响平均入场价。
* 部分出场的相对盈亏相对此刻的平均入场价。
* 最终出场的相对盈亏基于总投入资本（见下例）。

??? example "计算示例"
    *为简化假设零手续费、虚构币种多头。*  
    
    * 100@8\$ 买入
    * 100@9\$ 买入 → 均价 8.5\$
    * 100@10\$ 卖出 → 均价仍 8.5\$，已实现盈利 150\$，17.65%
    * 150@11\$ 买入 → 均价 10\$，已实现盈利仍 150\$，17.65%
    * 100@12\$ 卖出 → 均价 10\$，累计已实现 350\$，20%
    * 150@14\$ 卖出 → 均价 10\$，累计已实现 950\$，40% ← *最后一条「Exit」消息*

    总投入 3350\$（`100@8$ + 100@9$ + 150@11$`），总盈利 950\$，最终相对盈利 28.35%（`950 / 3350`）。

## 调整订单价格

`adjust_order_price()` 可在新 K 线到来时刷新/替换限价单。
每轮迭代调用一次，除非订单已在当前 K 线内（重新）下单——每单每 K 线最多改价一次。
首次调用在初始下单后的下一根 K 线开始。

信号时刻的初始限价仍由 `custom_entry_price()` / `custom_exit_price()` 决定。

返回 `None` 可撤单。

返回 `current_order_rate` 保持交易所订单不变。
返回其它价格会撤单并以新价重挂。

若撤原单失败则不会重挂（交易所侧可能已撤）。首单会发生订单删除；仓位调整单则仓位不变。  
部分成交不会替换订单；必要时可用 [`adjust_trade_position()`](#adjust-trade-position) 调到目标仓位。

!!! Warning "常规超时"
    入场 `unfilledtimeout` 及 `check_entry_timeout()` / `check_exit_timeout()` 优先于本回调。
    经上述方式撤销的订单不会触发本回调；请调整超时配置以符合预期。

```python
# Default imports

class AwesomeStrategy(IStrategy):

    # ... populate_* methods

    def adjust_order_price(
        self,
        trade: Trade,
        order: Order | None,
        pair: str,
        current_time: datetime,
        proposed_rate: float,
        current_order_rate: float,
        entry_tag: str | None,
        side: str,
        is_entry: bool,
        **kwargs,
    ) -> float | None:
        """
        Exit and entry order price re-adjustment logic, returning the user desired limit price.
        This only executes when an order is already placed, still open (unfilled fully or partially)
        and not timed out on subsequent candles after entry trigger.

        For full documentation please go to https://www.freqtrade.io/en/stable/strategy-callbacks/

        When not implemented by a strategy, returns current_order_rate as default.
        If current_order_rate is returned then the existing order is maintained.
        If None is returned then order gets canceled but not replaced by a new one.

        :param pair: Pair that's currently analyzed
        :param trade: Trade object.
        :param order: Order object
        :param current_time: datetime object, containing the current datetime
        :param proposed_rate: Rate, calculated based on pricing settings in entry_pricing.
        :param current_order_rate: Rate of the existing order in place.
        :param entry_tag: Optional entry_tag (buy_tag) if provided with the buy signal.
        :param side: 'long' or 'short' - indicating the direction of the proposed trade
        :param is_entry: True if the order is an entry order, False if it's an exit order.
        :param **kwargs: Ensure to keep this here so updates to this won't break your strategy.
        :return float or None: New entry price value if provided
        """

        # Limit entry orders to use and follow SMA200 as price target for the first 10 minutes since entry trigger for BTC/USDT pair.
        if (
            is_entry
            and pair == "BTC/USDT" 
            and entry_tag == "long_sma200" 
            and side == "long" 
            and (current_time - timedelta(minutes=10)) <= trade.open_date_utc
        ):
            # just cancel the order if it has been filled more than half of the amount
            if order.filled > order.remaining:
                return None
            else:
                dataframe, _ = self.dp.get_analyzed_dataframe(pair=pair, timeframe=self.timeframe)
                current_candle = dataframe.iloc[-1].squeeze()
                # desired price
                return current_candle["sma_200"]
        # default: maintain existing order
        return current_order_rate
```

!!! danger "与 `adjust_*_price()` 不兼容"
    若同时实现 `adjust_order_price()` 与 `adjust_entry_price()` / `adjust_exit_price()`，仅使用 `adjust_order_price()`。
    改价逻辑要么写在 `adjust_order_price()`，要么用分拆的 `adjust_entry_price()` / `adjust_exit_price()`，不可混用。
    混用不受支持，启动时报错。

### 调整入场价格

`adjust_entry_price()` 用于刷新/替换入场限价单。
为 `adjust_order_price()` 子集，仅入场单调用，其余行为相同。

`trade.open_date_utc` 保持为**首笔**下单时间；其它回调中若需时间轴，宜以首次成交时间为准。

### 调整出场价格

`adjust_exit_price()` 用于刷新/替换出场限价单。
为 `adjust_order_price()` 子集，仅出场单调用，其余行为相同。

## 杠杆回调

允许杠杆的市场中，本方法须返回期望杠杆（默认 1，无杠杆）。

本金 500 USDT、杠杆 3 时名义仓位 500 × 3 = 1500 USDT。

超过 `max_leverage` 会钳制到 `max_leverage`。
不支持杠杆的市场/交易所会忽略本方法。

``` python
# Default imports

class AwesomeStrategy(IStrategy):
    def leverage(self, pair: str, current_time: datetime, current_rate: float,
                 proposed_leverage: float, max_leverage: float, entry_tag: str | None, side: str,
                 **kwargs) -> float:
        """
        Customize leverage for each new trade. This method is only called in futures mode.

        :param pair: Pair that's currently analyzed
        :param current_time: datetime object, containing the current datetime
        :param current_rate: Rate, calculated based on pricing settings in exit_pricing.
        :param proposed_leverage: A leverage proposed by the bot.
        :param max_leverage: Max leverage allowed on this pair
        :param entry_tag: Optional entry_tag (buy_tag) if provided with the buy signal.
        :param side: "long" or "short" - indicating the direction of the proposed trade
        :return: A leverage amount, which is between 1.0 and max_leverage.
        """
        return 1.0
```

盈亏计算均含杠杆；止损/ROI 计算亦然。
10 倍杠杆下 10% 止损等价于价格向不利方向变动约 1% 即触发。

## 订单成交回调

`order_filled()` 在订单成交后根据当前持仓状态执行特定操作。
与订单类型无关（入场、出场、止损、仓位调整均会调用）。

例如可在入场时记录该 K 线最高价：

``` python
# Default imports

class AwesomeStrategy(IStrategy):
    def order_filled(self, pair: str, trade: Trade, order: Order, current_time: datetime, **kwargs) -> None:
        """
        Called right after an order fills. 
        Will be called for all order types (entry, exit, stoploss, position adjustment).
        :param pair: Pair for trade
        :param trade: trade object.
        :param order: Order object.
        :param current_time: datetime object, containing the current datetime
        :param **kwargs: Ensure to keep this here so updates to this won't break your strategy.
        """
        # Obtain pair dataframe (just to show how to access it)
        dataframe, _ = self.dp.get_analyzed_dataframe(trade.pair, self.timeframe)
        last_candle = dataframe.iloc[-1].squeeze()
        
        if (trade.nr_of_successful_entries == 1) and (order.ft_order_side == trade.entry_side):
            trade.set_custom_data(key="entry_candle_high", value=last_candle["high"])

        return None

```

!!! Tip "进一步了解数据存储"
    见[存储自定义成交数据](strategy-advanced.md#storing-information-persistent)。
    属高级用法，请谨慎使用。

## 图表标注回调

FreqUI 请求图表数据时调用 plot annotations 回调。
与交易循环无关，仅用于绘图。

策略返回 `AnnotationType` 对象列表，图表可显示水平/垂直区域、方框或线段。

### 标注类型

当前支持 `area`、`line`（及 `point`，见下）。

#### 区域（area）

``` json
{
    "type": "area", // Type of the annotation, currently only "area" is supported
    "start": "2024-01-01 15:00:00", // Start date of the area
    "end": "2024-01-01 16:00:00",  // End date of the area
    "y_start": 94000.2,  // Price / y axis value
    "y_end": 98000, // Price / y axis value
    "color": "",
    "z_level": 5, // z-level, higher values are drawn on top of lower values. Positions relative to the Chart elements need to be set in freqUI.
    "label": "some label"
}
```

#### 线段（line）

``` json
{
    "type": "line", // Type of the annotation, currently only "line" is supported
    "start": "2024-01-01 15:00:00", // Start date of the line
    "end": "2024-01-01 16:00:00",  // End date of the line
    "y_start": 94000.2,  // Price / y axis value
    "y_end": 98000, // Price / y axis value
    "color": "",
    "z_level": 5, // z-level, higher values are drawn on top of lower values. Positions relative to the Chart elements need to be set in freqUI.
    "label": "some label",
    "width": 2, // Optional, line width in pixels. Defaults to 1
    "line_style": "dashed", // Optional, can be "solid", "dashed" or "dotted". Defaults to "solid"

}
```

#### 点（point）

``` json
{
    "type": "point", // Type of the annotation, currently only "point" is supported
    "x": "2024-01-01 15:00:00", // Start date of the point
    "y": 94000.2,  // Price / y axis value
    "color": "",
    "z_level": 5, // z-level, higher values are drawn on top of lower values. Positions relative to the Chart elements need to be set in freqUI.
    "label": "some label",
    "size": 2, // Optional, line width in pixels. Defaults to 10
    "shape": "circle", // Optional, can be "circle", "rect", "roundRect", "triangle", "pin", "arrow", "none".
    "rotate": 0, // Optional, rotation of the shape/symbol in degrees. Defaults to 0

}
```

下例在 8 点与 15 点用灰色区域标出，示意开收盘时段（极简示例）。

``` python
# Default imports

class AwesomeStrategy(IStrategy):
    def plot_annotations(
        self, pair: str, start_date: datetime, end_date: datetime, dataframe: DataFrame, **kwargs
    ) -> list[AnnotationType]:
        """
        Retrieve area annotations for a chart.
        Must be returned as array, with type, label, color, start, end, y_start, y_end.
        All settings except for type are optional - though it usually makes sense to include either
        "start and end" or "y_start and y_end" for either horizontal or vertical plots
        (or all 4 for boxes).
        :param pair: Pair that's currently analyzed
        :param start_date: Start date of the chart data being requested
        :param end_date: End date of the chart data being requested
        :param dataframe: DataFrame with the analyzed data for the chart
        :param **kwargs: Ensure to keep this here so updates to this won't break your strategy.
        :return: List of AnnotationType objects
        """
        annotations = []
        while start_dt < end_date:
            start_dt += timedelta(hours=1)
            if start_dt.hour in (8, 15):
                annotations.append(
                    {
                        "type": "area",
                        "label": "Trade open and close hours",
                        "start": start_dt,
                        "end": start_dt + timedelta(hours=1),
                        # Omitting y_start and y_end will result in a vertical area spanning the whole height of the main Chart
                        "color": "rgba(133, 133, 133, 0.4)",
                    }
                )

        return annotations

```

条目会校验，不符合 schema 不会传到 UI 并记错误日志。

!!! Warning "标注过多"
    标注过多可能导致 UI 卡顿，尤其是大量历史数据时。请节制使用。

### 图表标注示例

![FreqUI - plot Annotations](assets/freqUI-chart-annotations-dark.png#only-dark)
![FreqUI - plot Annotations](assets/freqUI-chart-annotations-light.png#only-light)

??? Info "上图所用代码"
    仅为示例代码，勿直接用于生产。

    ``` python
    # Default imports

    class AwesomeStrategy(IStrategy):
        def plot_annotations(
            self, pair: str, start_date: datetime, end_date: datetime, dataframe: DataFrame, **kwargs
        ) -> list[AnnotationType]:
            annotations = []
            while start_dt < end_date:
                start_dt += timedelta(hours=1)
                if (start_dt.hour % 4) == 0:
                    annotations.append(
                        {
                            "type": "area",
                            "label": "4h",
                            "start": start_dt,
                            "end": start_dt + timedelta(hours=1),
                            "color": "rgba(133, 133, 133, 0.4)",
                        }
                    )
                elif (start_dt.hour % 2) == 0:
                price = dataframe.loc[dataframe["date"] == start_dt, "close"].mean()
                    annotations.append(
                        {
                            "type": "area",
                            "label": "2h",
                            "start": start_dt,
                            "end": start_dt + timedelta(hours=1),
                            "y_end": price * 1.01,
                            "y_start": price * 0.99,
                            "color": "rgba(0, 255, 0, 0.4)",
                            "z_level": 5,
                        }
                    )

            return annotations

    ```

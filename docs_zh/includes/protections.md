## Protections（保护机制）

Protections 可在意外行情或市场条件下临时停止交易（单个交易对或全部交易对），从而保护策略。
所有保护的结束时间会向上取整到下一根 K 线，以避免 K 线内突然、意外的买入。

!!! Tip "使用建议"
    并非所有 Protection 都适用于所有策略，参数需针对策略调优以改善表现。  

    同一 Protection 可配置多组不同参数，实现不同强度的保护（短期/长期）。

!!! Note "回测"
    回测与 Hyperopt 支持 Protections，但必须使用 `--enable-protections` 显式启用。

### 可用的 Protections

* [`StoplossGuard`](#stoploss-guard) 若在指定时间窗口内触发一定次数止损，则停止交易。
* [`MaxDrawdown`](#maxdrawdown) 达到最大回撤时停止交易。
* [`LowProfitPairs`](#low-profit-pairs) 锁定低盈利交易对
* [`CooldownPeriod`](#cooldown-period) 卖出交易后短期内不再入场该交易对。

### 所有 Protection 的通用设置

| Parameter | Description |
| --------- | ---------- |
| `method` | 要使用的 Protection 名称。 <br> **数据类型：** 字符串，从[可用 Protections](#available-protections) 中选择 |
| `stop_duration_candles` | 锁定持续多少根 K 线？ <br> **数据类型：** 正整数（K 线根数） |
| `stop_duration` | 保护锁定多少分钟。 <br>不可与 `stop_duration_candles` 同时使用。 <br> **数据类型：** 浮点数（分钟） |
| `lookback_period_candles` | 仅考虑最近 `lookback_period_candles` 根 K 线内完成的交易。部分 Protection 可能忽略此项。 <br> **数据类型：** 正整数（K 线根数）。 |
| `lookback_period` | 仅考虑 `current_time - lookback_period` 之后完成的交易。 <br>不可与 `lookback_period_candles` 同时使用。 <br>部分 Protection 可能忽略此项。 <br> **数据类型：** 浮点数（分钟） |
| `trade_limit` | 至少需要的交易笔数（并非所有 Protection 都使用）。 <br> **数据类型：** 正整数 |
| `unlock_at` | 定期解除交易锁定的时间（并非所有 Protection 都使用）。 <br> **数据类型：** 字符串 <br>**输入格式：** "HH:MM"（24 小时制） |

!!! Note "时长"
    时长（`stop_duration*` 与 `lookback_period*`）可用分钟或 K 线定义。
    为便于在不同时间周期下测试，下文示例均使用“K 线”定义。

#### Stoploss Guard

`StoplossGuard` 选取 `lookback_period` 分钟（或使用 `lookback_period_candles` 时的 K 线数）内的所有交易。
若达到 `trade_limit` 笔或以上交易以止损结束，则在 `stop_duration` 分钟（或 `stop_duration_candles` K 线，或使用 `unlock_at` 时直至设定时刻）内停止交易。

默认作用于所有交易对；若 `only_per_pair` 为 true，则每次只针对单个交易对统计。

默认统计多空全部交易。期货机器人若设置 `only_per_side`，仅考虑单侧，并只锁定该侧，例如在一连串多头止损后仍可继续做空头。

`required_profit` 决定计入止损所需的相对盈亏（或亏损）。通常无需设置，默认 0.0，即所有亏损的止损都会触发封锁。

下列示例：若在过去 24 根 K 线内止损 4 次，自最后一笔交易起对所有交易对停止交易 4 根 K 线。

``` python
@property
def protections(self):
    return [
        {
            "method": "StoplossGuard",
            "lookback_period_candles": 24,
            "trade_limit": 4,
            "stop_duration_candles": 4,
            "required_profit": 0.0,
            "only_per_pair": False,
            "only_per_side": False
        }
    ]
```

!!! Note
    `StoplossGuard` 将结果 profit 为负且结果为 `"stop_loss"`、`"stoploss_on_exchange"` 或 `"trailing_stop_loss"` 的交易计入统计。
    `trade_limit` 与 `lookback_period` 需针对策略调优。

#### MaxDrawdown

`MaxDrawdown` 评估当前 `lookback_period`（或 `lookback_period_candles`）内已平仓交易。  
支持两种计算模式：

- `calculation_mode: "ratios"`（默认）：基于累计盈利比率的历史近似。
- `calculation_mode: "equity"`：账户权益曲线上的标准峰谷回撤，使用初始余额与累计绝对盈利。

`calculation_mode: "ratios"` 时，回撤来自累计交易盈利比率，而非账户权益曲线；为向后兼容保留，在仓位规模随时间变化时可能与账户级回撤不同。

新部署建议使用 `calculation_mode: "equity"`。仅在有意依赖旧行为时使用 `calculation_mode: "ratios"`，尤其固定投入金额配置下比率行为更易理解。

若观测回撤超过 `max_allowed_drawdown`，自最后一笔交易起停止交易 `stop_duration`，假定市场需要一段时间恢复。

下列示例：考虑所有交易对、至少 `trade_limit` 笔交易、过去 48 根 K 线内，若最大回撤 > 20% 则停止交易 12 根 K 线。可按需使用 `lookback_period` 和/或 `stop_duration`。

``` python
@property
def protections(self):
    return  [
        {
            "method": "MaxDrawdown",
            "calculation_mode": "equity",
            "lookback_period_candles": 48,
            "trade_limit": 20,
            "stop_duration_candles": 12,
            "max_allowed_drawdown": 0.2
        },
    ]
```

#### Low Profit Pairs

`LowProfitPairs` 使用 `lookback_period` 分钟（或 `lookback_period_candles` K 线）内该交易对的所有交易计算整体盈利比率。
若低于 `required_profit`，该交易对将锁定 `stop_duration` 分钟（或 K 线数，或 `unlock_at` 指定时刻）。

期货机器人设置 `only_per_side` 时仅考虑单侧并只锁定该侧。

下列示例：过去 6 根 K 线内至少 2 笔交易且未达到 2% 所需盈利时，对该交易对停止交易 60 分钟。

``` python
@property
def protections(self):
    return [
        {
            "method": "LowProfitPairs",
            "lookback_period_candles": 6,
            "trade_limit": 2,
            "stop_duration": 60,
            "required_profit": 0.02,
            "only_per_pair": False,
        }
    ]
```

#### Cooldown Period

`CooldownPeriod` 在平仓后对交易对锁定 `stop_duration` 分钟（或 K 线，或 `unlock_at`），在 `stop_duration` 分钟内避免再次入场。

下列示例：平仓后对该交易对停止交易 2 根 K 线，使其“冷却”。

``` python
@property
def protections(self):
    return  [
        {
            "method": "CooldownPeriod",
            "stop_duration_candles": 2
        }
    ]
```

!!! Note
    此 Protection 仅作用于交易对级别，不会全局锁定所有交易对。
    不考虑 `lookback_period`，仅关注最近一笔交易。

### Protections 完整示例

所有 Protection 可按需组合、使用不同参数，为表现不佳的交易对筑起层层防护。
按定义顺序依次评估。

下列示例假设时间周期为 1 小时：

* 卖出后对每个交易对额外锁定 5 根 K 线（`CooldownPeriod`），让其他交易对有机会成交。
* 若过去 2 天（`48 * 1h` 根 K 线）内 20 笔交易导致最大回撤超过 20%，停止交易 4 小时（`4 * 1h` 根 K 线）（`MaxDrawdown`）。
* 若 1 天（`24 * 1h` 根 K 线）内所有交易对止损超过 4 次则停止交易（`StoplossGuard`）。
* 锁定过去 6 小时（`6 * 1h` 根 K 线）内 2 笔交易、合计盈利比率低于 0.02（<2%）的交易对（`LowProfitPairs`）。
* 锁定过去 24 小时（`24 * 1h` 根 K 线）内至少 4 笔交易、盈利低于 0.01（<1%）的交易对 2 根 K 线。

``` python
from freqtrade.strategy import IStrategy

class AwesomeStrategy(IStrategy)
    timeframe = '1h'
    
    @property
    def protections(self):
        return [
            {
                "method": "CooldownPeriod",
                "stop_duration_candles": 5
            },
            {
                "method": "MaxDrawdown",
                "calculation_mode": "equity",
                "lookback_period_candles": 48,
                "trade_limit": 20,
                "stop_duration_candles": 4,
                "max_allowed_drawdown": 0.2
            },
            {
                "method": "StoplossGuard",
                "lookback_period_candles": 24,
                "trade_limit": 4,
                "stop_duration_candles": 2,
                "only_per_pair": False
            },
            {
                "method": "LowProfitPairs",
                "lookback_period_candles": 6,
                "trade_limit": 2,
                "stop_duration_candles": 60,
                "required_profit": 0.02
            },
            {
                "method": "LowProfitPairs",
                "lookback_period_candles": 24,
                "trade_limit": 4,
                "stop_duration_candles": 2,
                "required_profit": 0.01
            }
        ]
    # ...
```

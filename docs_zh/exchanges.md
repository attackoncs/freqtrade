# 交易所专项说明

本页汇总常见注意事项与各交易所特有信息，通常不适用于其他交易所。

!!! note "美股 / 长桥不在支持范围内"
    Freqtrade 仅对接加密货币交易所（如币安），**不支持**长桥等证券券商。  
    若需要美股或长桥方向的开源自动交易项目，见补充说明：[美股 / 长桥相关开源项目](stock-broker-opensource.md)。

## 支持的交易功能概览

--8<-- "includes/exchange-features.md"

## 交易所配置

Freqtrade 基于支持百余个加密货币交易所市场与交易 API 的 [CCXT 库](https://github.com/ccxt/ccxt)。完整最新列表见 [CCXT 仓库首页](https://github.com/ccxt/ccxt/tree/master/python)。
开发团队仅对少数交易所做过测试；当前列表见本文档「首页」部分。

欢迎在其他交易所上测试，并通过反馈或 PR 改进机器人，或确认可稳定运行的交易所。

部分交易所需要特殊配置，见下文。

### 交易所配置示例

`binance` 的交易所配置示例如下：

```json
"exchange": {
    "name": "binance",
    "api_key": "your_exchange_api_key",
    "secret": "your_exchange_secret",
    "ccxt_config": {},
    "ccxt_async_config": {},
    // ... 
```

### 设置速率限制

!!! Warning "请勿随意修改 rate limits"
    建议不要显式设置 `rateLimit`，交由 ccxt 处理。  
    手动改动速率限制会改变 ccxt 的限速行为，通常会对机器人性能与可靠性产生负面影响。

通常 CCXT 自带的速率限制可靠且表现良好。
若出现与限速相关的问题（日志中常见 DDOS 异常），可调整 `rateLimit` 等配置。

```json
"exchange": {
    "name": "kraken",
    "api_key": "your_exchange_api_key",
    "secret": "your_exchange_secret",
    "ccxt_config": {"enableRateLimit": true},
    "ccxt_async_config": {
        "enableRateLimit": true,
        "rateLimit": 3100
    },
```

该配置启用 Kraken，并开启限速以避免遭交易所封禁。
`"rateLimit": 3100` 表示每次调用间隔 3.1 秒。也可将 `"enableRateLimit"` 设为 `false` 以完全关闭限速。

## Binance

!!! Warning "服务器位置与地理 IP 限制"
    Binance 会按服务器所在国家限制 API 访问。当前（非完整）受限国家包括加拿大、马来西亚、荷兰与美国。最新列表见 [Binance 条款 > b. Eligibility](https://www.binance.com/en/terms)。

Binance 支持 [time_in_force](configuration.md#understand-order_time_in_force)。

!!! Tip "交易所上止损"
    Binance 支持 `stoploss_on_exchange`，使用 `stop-loss-limit` 订单，优势明显，建议启用交易所止损。
    合约方面，Binance 同时支持 `stop-limit` 与 `stop-market`；可在 `order_types.stoploss` 中用 `"limit"` 或 `"market"` 选择类型。

### Binance 黑名单建议

建议在 Binance 上将 `"BNB/<STAKE>"` 加入黑名单，除非你愿意在账户中常备额外 `BNB`，或关闭用 `BNB` 抵扣手续费。
Binance 账户可能用 `BNB` 支付手续费；若某笔交易标的为 `BNB`，后续交易可能消耗该仓位，导致原先 BNB 头寸因数量不足而无法卖出。

若 `BNB` 不足以支付手续费，则不会用 `BNB` 抵扣，也就无法享受费率优惠。Freqtrade 不会自动买入 BNB 来支付手续费，需自行购买并监控。

### Binance 站点

Binance 已拆分为两个站点，须使用与站点对应的 ccxt 交易所 ID，否则 API 密钥将无法识别。

* [binance.com](https://www.binance.com/) — 国际用户，交易所 ID：`binance`。
* [binance.us](https://www.binance.us/) — 美国用户，交易所 ID：`binanceus`。

### Binance RSA 密钥

Freqtrade 支持 Binance RSA API 密钥。

建议通过环境变量配置。

``` bash
export FREQTRADE__EXCHANGE__SECRET="$(cat ./rsa_binance.private)"
```

也可写在配置文件中。JSON 不支持多行字符串，须将换行替换为 `\n` 才能得到合法 JSON。

``` json
// ...
 "api_key": "<someapikey>",
 "secret": "-----BEGIN PRIVATE KEY-----\nMIIEvQIBABACAFQA<...>s8KX8=\n-----END PRIVATE KEY-----"
// ...
```

### Binance 合约

Binance 有专门（且较复杂）的[合约交易量化规则](https://www.binance.com/en/support/faq/4f462ebe6ff445d4a170be7d9e897272)，须遵守；其中（但不限于）禁止过多订单使用过低的投入金额。
违反规则会导致交易受限。

在 Binance 合约市场交易时须使用订单簿，因合约没有可用的 ticker 价格数据。

``` jsonc
  "entry_pricing": {
      "use_order_book": true,
      "order_book_top": 1,
      "check_depth_of_market": {
          "enabled": false,
          "bids_to_ask_delta": 1
      }
  },
  "exit_pricing": {
      "use_order_book": true,
      "order_book_top": 1
  },
```

#### Binance 逐仓合约设置

须将合约设置中的「持仓模式」设为「单向持仓」，「资产模式」设为「单币种保证金」。
启动时会检查；设置不正确时 freqtrade 会报错。

![Binance futures settings](assets/binance_futures_settings.png)

Freqtrade 不会尝试修改这些设置。

#### Binance BNFCR 合约

BNFCR 模式是 Binance 为应对欧洲监管而提供的特殊合约模式。  
使用 BNFCR 合约须采用如下配置组合：

``` jsonc
{
    // ...
    "trading_mode": "futures",
    "margin_mode": "cross",
    "proxy_coin": "BNFCR",
    "stake_currency": "USDT" // or "USDC"
    // ...
}
```

`stake_currency` 决定机器人交易的市场，选择本身较随意。

在交易所端须使用「联合保证金模式」，且「持仓模式」为「单向持仓」。  
Freqtrade 会在启动时检查，但不会尝试修改。

## Bingx

BingX 支持 [time_in_force](configuration.md#understand-order_time_in_force)，可选 `GTC`（一直有效直至取消）、`IOC`（立即成交或取消）与 `PO`（仅做市）。

!!! Tip "交易所上止损"
    Bingx 支持 `stoploss_on_exchange`，可使用 stop-limit 与 stop-market 订单，优势明显，建议启用交易所止损。

## Kraken

Kraken 支持 [time_in_force](configuration.md#understand-order_time_in_force)，可选 `GTC`、`IOC` 与 `PO`。

!!! Tip "交易所上止损"
    Kraken 支持 `stoploss_on_exchange`，可使用 stop-loss-market 与 stop-loss-limit 订单，优势明显，建议启用。
    可在 `order_types.stoploss` 中用 `"limit"` 或 `"market"` 选择类型。

### Kraken 历史数据

Kraken API 仅提供 720 根历史 K 线，对模拟交易与实盘足够，但不足以回测。
下载 Kraken 数据时必须使用 `--dl-trades`，否则机器人会反复下载相同 720 根 K 线，回测数据不足。

为加快下载，可下载 Kraken 提供的[成交 ZIP 文件](https://support.kraken.com/hc/en-us/articles/360047543791-Downloadable-historical-market-data-time-and-sales-)，通常每季度更新。Freqtrade 期望放在 `user_data/data/kraken/trades_csv`。

若使用增量文件，可采用如下结构：完整历史在一个目录，增量在各自目录。
假定下载解压后保持原文件名；重复内容（按时间戳）会忽略——且假定数据无缺口。

例如「完整」历史止于 2022 年 Q4，则须同时有 Q1、Q2 2023 增量；否则数据不完整，回测结果无效。

```
└── trades_csv
    ├── Kraken_full_history
    │   ├── BCHEUR.csv
    │   └── XBTEUR.csv
    ├── Kraken_Trading_History_Q1_2023
    │   ├── BCHEUR.csv
    │   └── XBTEUR.csv
    └── Kraken_Trading_History_Q2_2023
        ├── BCHEUR.csv
        └── XBTEUR.csv
```

可将这些文件转换为 freqtrade 格式：

``` bash
freqtrade convert-trade-data --exchange kraken --format-from kraken_csv --format-to feather
# Convert trade data to different ohlcv timeframes
freqtrade trades-to-ohlcv -p BTC/EUR BCH/EUR --exchange kraken -t 1m 5m 15m 1h
```

转换后的数据也支持继续下载，并从已加载的最后一笔成交之后开始拉取。

``` bash
freqtrade download-data --exchange kraken --dl-trades -p BTC/EUR BCH/EUR 
```

!!! Warning "从 Kraken 下载数据"
    下载 Kraken 数据所需的内存（RAM）明显高于其他交易所，因为须在本地将成交数据转换为 K 线。
    耗时也较长：freqtrade 需下载该交易对/时间范围内交易所上的每一笔成交，请耐心等待。

!!! Warning "rateLimit 调优"
    请注意：`rateLimit` 配置项表示请求之间的延迟（毫秒），**不是**每秒请求数。
    为缓解 Kraken API「Rate limit exceeded」异常，应**增大**该值，而非减小。

## Kraken Futures

Kraken Futures 的交易所 ID 为 `krakenfutures`，支持逐仓合约模式。

```jsonc
"exchange": {
    "name": "krakenfutures",
    "api_key": "your_exchange_api_key",
    "secret": "your_exchange_secret"
},
"trading_mode": "futures",
"margin_mode": "isolated",
"stake_currency": "USD"
```

!!! Tip "交易所上止损"
    Kraken Futures 支持 `stoploss_on_exchange`，可使用 `limit` 与 `market` 止损单。
    通过 `order_types.stoploss_price_type` 选择触发价来源（`mark`、`last` 或 `index`）。

!!! Note "抵押品"
    Kraken Futures 以 USD 结算，请将 `stake_currency` 设为 `USD`。

!!! Note "Flex（多币种抵押）账户"
    Kraken Futures 的 flex 账户允许多币种抵押，交易仍以 USD 结算。
    Freqtrade 从 Kraken 保证金字段推导 `USD` 余额，请保持 `stake_currency` 为 `USD`。

## Kucoin

每个 API 密钥须配置 passphrase，请在配置中增加该字段，使 `exchange` 段如下所示：

```json
"exchange": {
    "name": "kucoin",
    "api_key": "your_exchange_api_key",
    "secret": "your_exchange_secret",
    "password": "your_exchange_api_key_password",
    // ...
}
```

Kucoin 支持 [time_in_force](configuration.md#understand-order_time_in_force)，可选 `GTC`（一直有效直至取消）、`FOK`（全部成交或取消）与 `IOC`（立即成交或取消）。

!!! Tip "交易所上止损"
    Kucoin 支持 `stoploss_on_exchange`，可使用 stop-loss-market 与 stop-loss-limit 订单，优势明显，建议启用。
    可在 `order_types.stoploss` 中用 `"limit"` 或 `"market"` 选择止损类型。

### Kucoin 黑名单

建议在 Kucoin 上将 `"KCS/<STAKE>"` 加入黑名单，除非你愿意在账户中常备额外 `KCS`，或关闭用 `KCS` 抵扣手续费。
Kucoin 账户可能用 `KCS` 支付手续费；若某笔交易标的为 `KCS`，后续交易可能消耗该仓位，导致原先 `KCS` 头寸因数量不足而无法卖出。

## HTX

!!! Tip "交易所上止损"
    HTX 支持 `stoploss_on_exchange`，使用 stop-limit 订单，优势明显，建议启用交易所止损。

## OKX

!!! Tip "交易所上止损"
    OKX 在现货与合约市场均支持 `stoploss_on_exchange`，可使用 stop-limit 与 stop-market 订单；在 `order_types.stoploss` 中用 `"limit"` 或 `"market"` 选择止损订单类型。

每个 API 密钥须配置 passphrase，请在配置中增加该字段，使 `exchange` 段如下所示：

```json
"exchange": {
    "name": "okx",
    "api_key": "your_exchange_api_key",
    "secret": "your_exchange_secret",
    "password": "your_exchange_api_key_password",
    // ...
}
```

若在 my.okx.com（OKX EAA）注册，须将交易所名称设为 `"myokx"`。
二者为独立实体，选错交易所会报错「OKX Error 50119: API key doesn't exist」。

!!! Warning
    OKX 每次 API 调用仅提供 100 根 K 线，回测模式下策略可用数据量较少。

!!! Warning "合约"
    OKX 合约有「持仓模式」概念，可为「买卖」或 long/short（对冲模式）。
    Freqtrade 两种均支持（建议使用买卖模式），但**不支持**交易过程中切换模式，否则会异常且无法下单。
    OKX 仅提供约近 3 个月的 MARK K 线；更早的合约回测会有偏差，因缺少数据无法正确计算资金费率。

### MyOKX（OKX EEA）合约

在 EEA，OKX 合约仅以「X-Perps」提供——带 5 年到期日的线性合约（如 `BTC/USD:USD-310404`），资金费率机制类似永续。
X-Perps 以 USD 结算，账户以「USD-M 结算币种」持有（如 USDC）。

``` jsonc
{
    // ...
    "trading_mode": "futures",
    "margin_mode": "isolated",
    "stake_currency": "USD",
    // ...
}
```

Freqtrade 从账户读取 USD-M 结算币种，并以其作为余额币种。
模拟交易默认为 `USDC`，可用 `"proxy_coin": "USDG"` 修改。

!!! Note "模拟交易钱包"
    模拟钱包以 proxy 币种持有，而非 `USD`。
    数值型 `dry_run_wallet`（如 `1000`）会自动记到 proxy 币种。
    若使用字典形式的 `dry_run_wallet`，键须为 proxy 币种（如 `{"USDC": 1000}`）——`USD` 键不计入可用于交易的余额，机器人将无法开仓。

账户须处于「合约模式」（单币种保证金），并完成 OKX 适当性评估以开通 X-Perps。
Freqtrade 启动时会检查账户模式，但不会尝试修改。

API 密钥还须启用交易与到期相关权限，方可交易 X-Perps。

!!! Tip "交易对列表配置"
    X-Perp 交易对名称含到期日，OKX 上市新合约系列后会变化。
    请在 pairlist 中使用正则表达式以始终选中当前可用合约，勿写死完整交易对名。

    ``` json
    "pair_whitelist": [
        "BTC/USD:.*",
        "ETH/USD:.*"
    ]
    ```

    MyOKX 上仅 X-Perps 视为合约市场——`BTC/USD:.*` 不会匹配 OKX 常规（季度）合约。

!!! Warning "X-Perp 到期"
    到期时 OKX 对 X-Perps 进行现金交割，平仓发生在 freqtrade 之外。
    距到期不足 14 天时，Freqtrade 将到期时间作为下市时间上报，[`DelistFilter`](plugins.md#delistfilter) 可将该交易对从白名单移除。
    Freqtrade **不会**自动平仓——策略须在到期前自行出场，可借助 [`check_delisting()`](strategy-customization.md#check_delistingpair)。

    ``` python
    def custom_exit(self, pair: str, trade: Trade, current_time: datetime, current_rate: float, current_profit: float, **kwargs):
        if self.dp.runmode.value in ('live', 'dry_run'):
            if self.dp.check_delisting(pair) is not None:
                return "expiry"
    ```

## Gate.io

!!! Tip "交易所上止损"
    Gate.io 支持 `stoploss_on_exchange`，使用 stop-loss-limit 订单，优势明显，建议启用交易所止损。

Gate.io 支持 [time_in_force](configuration.md#understand-order_time_in_force)，可选 `GTC` 与 `IOC`（立即成交或取消）。

Gate.io 允许用 `POINT` 支付手续费。因其非可交易币种（无常规市场），自动手续费计算会失败（默认为 0）。
可用配置项 `exchange.unknown_fee_rate` 指定 Point 与 `stake_currency` 的兑换率；更换 `stake_currency` 时须同步修改该值。

除所要交易市场类型外，Gate API 密钥还须具备下列权限：

* 「现货交易」**或**「永续合约」（读写）（可二者都选，或只选与目标市场匹配的一项）
* 「钱包」（只读）
* 「账户」（只读）

缺少权限时机器人无法正常启动，并可能出现「permission missing」等错误。

## Bybit

!!! Tip "交易所上止损"
    Bybit（仅合约）支持 `stoploss_on_exchange`，使用 stop-loss-limit 订单，优势明显，建议启用交易所止损。
    合约上同时支持 `stop-limit` 与 `stop-market`；在 `order_types.stoploss` 中用 `"limit"` 或 `"market"` 选择类型。

Bybit 支持 [time_in_force](configuration.md#understand-order_time_in_force)，可选 `GTC`、`FOK`、`IOC` 与 `PO`（仅做市）。

!!! Warning "统一账户"
    Freqtrade 假定账户专用于机器人。
    因此建议每个机器人使用一个子账户，使用统一账户时尤为重要。  
    其他用法（同一账户多机器人、在机器人账户上手动非机器人交易）不受支持，可能导致异常行为。

### Bybit 合约

Bybit 支持逐仓合约模式。

启动时 freqtrade 会将整个（子）账户的持仓模式设为「单向持仓」，避免反复调用（拖慢运行），但手动修改该设置可能导致异常与错误。

Bybit 不提供资金费率历史，实盘也会采用与模拟交易相同的计算方式。

实盘合约 API 密钥须具备：

* 读写
* Contract - Orders
* Contract - Positions

强烈建议将所有 API 密钥限制为实际使用来源 IP。

### Bybit 演示模式

Bybit 提供[演示模式](https://learn.bybit.com/en/bybit-guide/how-to-use-bybit-demo-trading)，在配置中将 `exchange.demo_trading` 设为 `true` 即可启用。
Bybit 用实盘行情模拟成交（无市场冲击），行为与 freqtrade 模拟交易类似。  

演示交易须使用独立 API 密钥，可在 Bybit 演示页面创建。

演示模式与 dry-run 不兼容。

## Bitget

每个 API 密钥须配置 passphrase，请在配置中增加该字段，使 `exchange` 段如下所示：

```json
"exchange": {
    "name": "bitget",
    "api_key": "your_exchange_api_key",
    "secret": "your_exchange_secret",
    "password": "your_exchange_api_key_password",
    // ...
}
```

Bitget 支持 [time_in_force](configuration.md#understand-order_time_in_force)，可选 `GTC`、`FOK`、`IOC` 与 `PO`。

!!! Tip "交易所上止损"
    Bitget 支持 `stoploss_on_exchange`，可使用 stop-loss-market 与 stop-loss-limit 订单，优势明显，建议启用。
    可在 `order_types.stoploss` 中用 `"limit"` 或 `"market"` 选择止损类型。

### Bitget 合约

Bitget 支持逐仓合约模式。

启动时 freqtrade 会将整个（子）账户的持仓模式设为「单向持仓」，避免反复调用（拖慢运行），但手动修改该设置可能导致异常与错误。

## Hyperliquid

!!! Tip "交易所上止损"
    Hyperliquid 支持 `stoploss_on_exchange`，使用 stop-loss-limit 订单，优势明显，建议启用。

!!! Warning "统一账户"
    支持 Hyperliquid 统一账户——但依赖 freqtrade「独占」账户、且为唯一交易者的假设（此处延伸至现货与合约）。
    建议在可能时使用子账户，机器人运行期间避免在同一账户手动交易。
    Freqtrade 启动时会尝试检测账户类型；**不支持**交易过程中切换账户类型，否则可能异常。

Hyperliquid 为去中心化交易所（DEX）。与中心化交易所不同：私有 API 调用不用 API 密钥认证，而须用钱包私钥签名（建议使用 API 钱包，可在 Hyperliquid 或自选钱包中生成）。
须按如下方式配置：

```json
"exchange": {
    "name": "hyperliquid",
    "walletAddress": "your_eth_wallet_address",  // This should NOT be your API Wallet Address!
    "privateKey": "your_api_private_key",
    // ...
}
```

* `walletAddress` 为十六进制：`0x<40 位十六进制字符>`，可从钱包复制，须为**主钱包**地址，而非 API 钱包地址。
* `privateKey` 为十六进制：`0x<64 位十六进制字符>`，使用创建 API 钱包时显示的密钥。

Hyperliquid 在 Ethereum 上的 Layer 2 Arbitrum One 上处理充提，以 USDC 作为报价/抵押。充值流程分多步，详见[如何开始交易](https://hyperliquid.gitbook.io/hyperliquid-docs/onboarding/how-to-start-trading)。

!!! Note "Hyperliquid 使用须知"
    Hyperliquid 不支持市价单，但 ccxt 会以最高 5% 滑点的限价单模拟市价单。  
    Hyperliquid 仅提供 5000 根历史 K 线，回测要么随时间增量下载自行积累，要么只能使用最近 5000 根。

!!! Info "一般安全实践（非穷尽）"
    * 警惕供应链攻击（如 pip 投毒等）。使用私钥时确保环境安全。
    * 勿用主钱包私钥交易。通过 Hyperliquid [API 生成器](https://app.hyperliquid.xyz/API) 创建独立 API 钱包。
    * 勿在运行 freqtrade 的服务器上存放主钱包私钥，改用 API 钱包私钥——该密钥仅可交易，不可提现。
    * 妥善保管助记词与私钥，勿泄露。
    * 勿使用与硬件钱包初始化备份相同的助记词，否则会破坏硬件钱包的安全性。
    * 另建软件钱包，仅转入拟用于交易的资金，用该钱包在 Hyperliquid 交易。
    * 盈利后若不继续用于交易，可将资金转回硬件钱包。


!!! Warning "金库与子账户"
    金库与子账户只能二选一，不能同时使用。

### Hyperliquid 子账户

在具备足够历史交易量时，Hyperliquid 允许创建子账户。  
在 Freqtrade 中使用子账户须采用如下配置：

``` json
"exchange": {
    "name": "hyperliquid",
    "walletAddress": "your_master_wallet_address", // Your master wallet address (not the API wallet or vault address - but not subaccount address).
    "privateKey": "your_api_private_key", // API wallet private key (see https://app.hyperliquid.xyz/API). You'll only need the private key.
    "ccxt_config": {
        "options": {
            "subAccountAddress": "your_subaccount_address" // Required if you want to use a subaccount.
        }
    },
    // ...
}
```

余额与成交将来自子账户，而不再使用主账户。

### Hyperliquid 金库

Hyperliquid 支持创建金库。在 Freqtrade 中使用金库须采用如下配置：

``` json
"exchange": {
    "name": "hyperliquid",
    "walletAddress": "your_vault_address", // Your vault wallet address (Must also be added below in the ccxt_config.options.vaultAddress field)
    "privateKey": "your_api_private_key", // API wallet private key (see https://app.hyperliquid.xyz/API). You'll only need the private key.
    "ccxt_config": {
        "options": {
            "vaultAddress": "your_vault_address", // Optional, only if you want to use a vault ... (vault address must also be added to walletAddress)
        }
    },
    // ...
}
```

余额与成交将来自金库，而不再使用主账户。

### Hyperliquid 历史数据

Hyperliquid API 除拉取当前数据的一次调用外不提供历史数据，因此无法下载真正意义上的历史数据。

### HIP-3 DEX

Hyperliquid 支持建立在 Hyperliquid 基础设施之上的 HIP-3 去中心化交易所（DEX），由社区创建与运营，运作方式与主站类似。

在 Freqtrade 中交易 HIP-3 DEX 时，须在配置中通过 `hip3_dexes` 参数添加：

```json
"exchange": {
    "name": "hyperliquid",
    "walletAddress": "your_master_wallet_address",
    "privateKey": "your_api_private_key",
    "hip3_dexes": ["dex_name_1", "dex_name_2"]
}
```

将 `"dex_name_1"`、`"dex_name_2"` 替换为实际 HIP-3 DEX 名称（如 `vntl`、`xyz`）。

!!! Warning "性能与限速影响"
    每增加一个 HIP-3 DEX 都会显著影响机器人性能与限速。

    * **额外 API 调用**：每配置一个 HIP-3 DEX，Freqtrade 都需额外调用 API。
    * **限速压力**：额外调用会占用 Hyperliquid 严格限速额度；多个 DEX 时更快触限，或因强制等待拖慢运行。

    请仅添加你实际交易的 HIP-3 DEX。关注日志中的限速警告或变慢迹象并调整配置。  
    不同 HIP-3 DEX 的报价币种可能不同——只添加与 `stake_currency` 兼容的 DEX，以免无谓延迟。

!!! Note
    HIP-3 DEX 与主 Hyperliquid 账户共享同一钱包与可用抵押。不同 DEX 上的交易会影响账户总余额与保证金。

    HIP-3 交易对命名与非 HIP-3 略有不同。请用 `list-pairs` 子命令获取指定 DEX 的正确交易对名称。

## Bitvavo

若账户要求使用 `operatorId`，可在配置文件中设置：

``` json
"exchange": {
        "name": "bitvavo",
        "api_key": "",
        "secret": "",
        "ccxt_config": {
            "options": {
                "operatorId": "123567"
            }
        },
   }
```

Bitvavo 要求 `operatorId` 为整数。

## 所有交易所

若持续出现 Nonce 相关错误（如 `InvalidNonce`），最好重新生成 API 密钥。重置 Nonce 较难，通常重新生成密钥更简单。

## 其他交易所杂项

* The Ocean（交易所 ID：`theocean`）使用 Web3 功能，须安装 `web3` Python 包：

```shell
pip3 install web3
```

### 获取最新价 / 未完成 K 线

多数交易所通过 OHLCV/klines API 返回当前未完成的 K 线。
默认 Freqtrade 假定从交易所拉取到的是未完成 K 线，并会丢弃最后一根。

交易所是否返回未完成 K 线，可用贡献者文档中的[辅助脚本](developer.md#incomplete-candles)检查。

为防止重绘（repainting），Freqtrade 不允许在策略中使用该未完成 K 线。

若策略仅需最新价格，可在策略内通过 [data provider](strategy-customization.md#possible-options-for-dataprovider) 获取。

### 高级 Freqtrade 交易所配置

高级选项可通过 `_ft_has_params` 配置，将覆盖默认值与交易所特定行为。

可用选项列在交易所类的 `_ft_has_default` 中。

例如：在 Kraken 上测试 `FOK` 订单类型，并将单次 API 调用的 K 线上限改为 200：

```json
"exchange": {
    "name": "kraken",
    "_ft_has_params": {
        "order_time_in_force": ["GTC", "FOK"],
        "ohlcv_candle_limit": 200
        }
    //...
}
```

!!! Warning
    修改前请充分理解这些设置的影响。
    使用 `_ft_has_params` 覆盖可能导致意外行为，甚至使机器人无法工作。
    因 `_ft_has_params` 自定义设置导致的问题，我们无法提供支持。

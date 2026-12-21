``` output
可用命令：

available_pairs
	根据时间周期 / stake_currency 选择返回可用交易对（回测数据）

:param timeframe: 仅返回具有该时间周期的交易对。
:param stake_currency: 仅返回包含该计价货币的交易对。

balance
	获取账户余额。

blacklist
	显示当前黑名单。

:param add: 要添加的币种列表（示例："BNB/BTC"）

cancel_open_order
	取消交易的未成交订单。

:param trade_id: 取消该交易的未成交订单。

count
	返回未平仓交易数量。

daily
	返回每日盈亏与交易笔数。

delete_lock
	从数据库删除（禁用）锁定。

:param lock_id: 要删除的锁定 ID

delete_trade
	从数据库删除交易。
会尝试关闭未成交订单。需在交易所手动处理该资产。

:param trade_id: 从数据库删除该 ID 的交易。

entries
	返回基于买入 tag 表现的所有 Trade 字典列表
可对所有交易对取平均，或指定单个交易对

exits
	返回基于出场原因表现的所有 Trade 字典列表
可对所有交易对取平均，或指定单个交易对

forcebuy
	买入资产。

:param pair: 要买入的交易对（ETH/BTC）
:param price: 可选 — 买入价格

forceenter
	强制入场

:param pair: 要买入的交易对（ETH/BTC）
:param side: 'long' 或 'short'
:param price: 可选 — 买入价格
:param order_type: 可选关键字参数 — 'limit' 或 'market'
:param stake_amount: 可选关键字参数 — 投入金额（浮点）
:param leverage: 可选关键字参数 — 杠杆（浮点）
:param enter_tag: 可选关键字参数 — 入场 tag（字符串，默认：'force_enter'）

forceexit
	强制平仓。

:param tradeid: 交易 Id（可通过 status 命令获取）
:param ordertype: 订单类型（必须为 market 或 limit）
:param amount: 卖出数量。未指定则全部卖出

health
	对运行中的机器人进行快速健康检查。

list_custom_data
	列出运行中机器人某笔交易的自定义数据。

:param trade_id: 交易 ID
:param key: str，可选 — 自定义数据键

list_open_trades_custom_data
	列出运行中机器人未平仓交易的自定义数据。

:param key: str，可选 — 自定义数据键
:param limit: 交易数量限制
:param offset: 分页偏移

lock_add
	锁定交易对

:param pair: 要锁定的交易对
:param until: 锁定截止时间（格式 "2024-03-30 16:00:00Z"）
:param side: 锁定方向（long、short、*）
:param reason: 锁定原因

locks
	返回当前锁定

logs
	显示最新日志。

:param limit: 将日志限制为最近 <limit> 条。不限制则返回全部日志。

mix_tags
	返回基于 entry_tag + exit_reason 表现的所有 Trade 字典列表
可对所有交易对取平均，或指定单个交易对

monthly
	返回每月盈亏与交易笔数。

pair_candles
	返回 <pair><timeframe> 的实时 DataFrame。

:param pair: 要获取数据的交易对
:param timeframe: 仅具有该时间周期的交易对。
:param limit: 将结果限制为最近 n 根 K 线。
:param columns: 要返回的 DataFrame 列列表。空列表返回 OHLCV。

pair_history
	返回历史、已分析的 DataFrame

:param pair: 要获取数据的交易对
:param timeframe: 仅具有该时间周期的交易对。
:param strategy: 用于分析并获取数值的策略
:param freqaimodel: 用于分析的 FreqAI 模型
:param timerange: 数据时间范围（格式同 --timerange 端点）

pairlists_available
	列出可用的 pairlist 提供方

performance
	返回各币种的业绩表现。

ping
	简单 ping

plot_config
	若策略定义了绘图配置则返回。

profit
	返回盈亏摘要。

reload_config
	重新加载配置。

show_config
	返回与交易操作相关的部分配置。

start
	若机器人处于停止状态则启动。

stats
	返回统计报告（持仓时长、卖出原因等）。

status
	获取未平仓交易状态。

stop
	停止机器人。使用 `start` 重新启动。

stopbuy
	停止买入（仍正常处理卖出）。使用 `reload_config` 重置。

strategies
	列出可用策略

strategy
	获取策略详情

:param strategy: 策略类名

sysinfo
	提供系统信息（CPU、内存使用）

trade
	返回指定交易

:param trade_id: 要获取的交易 ID。

trades
	返回交易历史，按 id 排序（order_by_id=False 时按最新时间戳）

:param limit: 限制为最近 X 笔交易。最多 500 笔。
:param offset: 按该数量偏移交易。
:param order_by_id: 按 id 排序（默认：True）。False 则按最新时间戳。

version
	返回机器人版本。

weekly
	返回每周盈亏与交易笔数。

whitelist
	显示当前白名单。


```

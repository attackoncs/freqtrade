# REST API

## FreqUI

FreqUI 已有独立[文档章节](freq-ui.md)，请参阅该节了解 FreqUI。

## 配置

在配置中加入 `api_server` 段并将 `api_server.enabled` 设为 `true` 以启用 REST API。

示例配置：

``` json
    "api_server": {
        "enabled": true,
        "listen_ip_address": "127.0.0.1",
        "listen_port": 8080,
        "verbosity": "error",
        "enable_openapi": false,
        "jwt_secret_key": "somethingRandomSomethingRandom123",
        "CORS_origins": [],
        "username": "Freqtrader",
        "password": "SuperSecret1!",
        "ws_token": "sercet_Ws_t0ken"
    },
```

!!! Danger "安全警告"
    默认仅监听 localhost（外网不可达）。强烈建议不要将 API 暴露到公网，并设置强且唯一的密码，否则他人可能控制您的机器人。

??? Note "远程服务器上的 API/UI 访问"
    若在 VPS 上运行，建议使用 SSH 隧道或 VPN（OpenVPN、WireGuard）。  
    避免将 FreqUI 直接暴露于公网（不推荐；FreqUI 默认不支持 https）。  
    工具配置不在本教程范围内，网上有大量教程。

可在浏览器访问 `http://127.0.0.1:8080/api/v1/ping` 检查 API 是否正常，应返回：

``` output
{"status":"pong"}
```

其余端点含敏感信息，需鉴权，浏览器直接访问不可用。

### 安全

生成强密码建议使用密码管理器或下列代码。

``` python
import secrets
secrets.token_hex()
```

!!! Hint "JWT token"
    同样方法可生成 JWT 密钥（`jwt_secret_key`）。

!!! Danger "密码选择"
    请选择非常强且唯一的密码。  
    `jwt_secret_key` 也应改为随机值（无需记住，用于加密会话，最好唯一且不少于 32 字符）。

### Docker 配置

Docker 运行时需让进程监听外部连接，安全由 Docker 端口映射负责。

``` json
    "api_server": {
        "enabled": true,
        "listen_ip_address": "0.0.0.0",
        "listen_port": 8080,
        "username": "Freqtrader",
        "password": "SuperSecret1!",
        //...
    },
```

docker-compose 中须包含：

```yml
    ports:
      - "127.0.0.1:8080:8080"
```

!!! Danger "安全警告"
    使用 `"8080:8080"`（或 `"0.0.0.0:8080:8080"`）时，能连上该端口的访问者可能控制机器人。  
    在家庭网络等相对安全环境**可能**可接受，不建议将 API 暴露到公网。

## REST API

### 消费 API

建议通过官方 `freqtrade-client`（亦可用 `scripts/rest_client.py`）。

可独立安装：`pip install freqtrade-client`，无需运行中的 freqtrade 进程。

该包轻量，仅依赖 `requests` 与 `python-rapidjson`，不拉取 freqtrade 全部重型依赖。

``` bash
freqtrade-client <command> [optional parameters]
```

默认假设 `127.0.0.1:8080`，可用配置文件覆盖。

#### 最简客户端配置

``` json
{
    "api_server": {
        "enabled": true,
        "listen_ip_address": "0.0.0.0",
        "listen_port": 8080,
        "username": "Freqtrader",
        "password": "SuperSecret1!",
        //...
    }
}
```

``` bash
freqtrade-client --config rest_config.json <command> [optional parameters]
```

参数较多的命令可用关键字参数，例如：

``` bash
freqtrade-client --config rest_config.json forceenter BTC/USDT long enter_tag=GutFeeling
```

所有参数均支持此方式；`help` 命令可查看可用参数。

??? Note "编程调用"
    `freqtrade-client` 可在自有脚本中调用 API：

    ``` python
    from freqtrade_client import FtRestClient
    

    client = FtRestClient(server_url, username, password)

    # Get the status of the bot
    ping = client.ping()
    print(ping)

    # Add pairs to blacklist
    client.blacklist("BTC/USDT", "ETH/USDT")
    # Add pairs to blacklist by supplying a list
    client.blacklist(*listPairs)
    # ... 
    ```

    完整命令列表见下文。

#### freqtrade-client 可用命令

``` bash
freqtrade-client help
```

--8<-- "commands/freqtrade-client.md"


### 可用端点

若要通过 `curl` 等手动调用，下表列出 URL 端点与参数。  
所有端点须加 API 基址前缀，如 `http://127.0.0.1:8080/api/v1/`，即 `http://127.0.0.1:8080/api/v1/<command>`。

|  Endpoint | Method | Description / Parameters |
|-----------|--------|--------------------------|
| `/ping` | GET | 测试 API 是否就绪，无需鉴权。
| `/start` | POST | 启动交易。
| `/pause` | POST | 暂停交易；按规则处理持仓，不开新仓。
| `/stop` | POST | 停止交易。
| `/stopbuy` | POST | 禁止开新仓；按规则平仓。
| `/reload_config` | POST | 重载配置文件。
| `/trades` | GET | 列出最近交易，每次最多 500 笔。
| `/trade/<tradeid>` | GET | 获取指定交易。<br/>*参数：*<br/>- `tradeid` (`int`)
| `/trades/<tradeid>` | DELETE | 从数据库删除交易；尝试取消未成交单；交易所持仓需手动处理。<br/>*参数：*<br/>- `tradeid` (`int`)
| `/trades/<tradeid>/open-order` | DELETE | 取消该交易的未成交单。<br/>*参数：*<br/>- `tradeid` (`int`)
| `/trades/<tradeid>/reload` | POST | 从交易所重新加载交易；仅实盘，可恢复在交易所手动卖出的交易。<br/>*参数：*<br/>- `tradeid` (`int`)
| `/show_config` | GET | 显示与运行相关的部分当前配置。
| `/logs` | GET | 显示最近日志。
| `/status` | GET | 列出所有未平仓交易。
| `/count` | GET | 显示已用与可用交易槽数量。
| `/entries` | GET | 按入场标签统计盈亏；可选 `pair`。<br/>*参数：*<br/>- `pair` (`str`)
| `/exits` | GET | 按出场原因统计盈亏；可选 `pair`。<br/>*参数：*<br/>- `pair` (`str`)
| `/mix_tags` | GET | 入场标签 + 出场原因组合统计；可选 `pair`。<br/>*参数：*<br/>- `pair` (`str`)
| `/locks` | GET | 显示当前锁定的交易对。
| `/locks` | POST | 锁定交易对至 `until`（向上对齐到最近时间周期）。`side` 可选 `long`/`short`（默认 `long`）；`reason` 可选。<br/>*参数：*<br/>- `<pair>` (`str`)<br/>- `<until>` (`datetime`)<br/>- `[side]` (`str`)<br/>- `[reason]` (`str`)
| `/locks/<lockid>` | DELETE | 按 id 删除（禁用）锁。<br/>*参数：*<br/>- `lockid` (`int`)
| `/profit` | GET | 已平仓盈亏摘要及部分绩效统计。
| `/forceexit` | POST | 立即平仓（忽略 `minimum_roi`）；可选订单类型（market/limit，默认取配置）与数量（默认全平）。`tradeid` 为 `all` 时平掉所有持仓。<br/>*参数：*<br/>- `<tradeid>` (`int` or `str`)<br/>- `<ordertype>` (`str`)<br/>- `[amount]` (`float`)
| `/forceenter` | POST | 立即入场指定交易对。`side` 可选 `long`/`short`（默认 `long`）；`short` 需非现货且策略可空头。价格、投入金额、entry_tag、杠杆可选；订单类型可选（需 `force_entry_enable: true`）。<br/>*参数：*<br/>- `<pair>` (`str`)<br/>- `<side>` (`str`)<br/>- `[price]` (`float`)<br/>- `[ordertype]` (`str`)<br/>- `[stakeamount]` (`float`)<br/>- `[entry_tag]` (`str`)<br/>- `[leverage]` (`float`)
| `/performance` | GET | 按交易对分组显示已结束交易表现。
| `/balance` | GET | 按币种显示账户余额。
| `/daily` | GET | 最近 n 天（默认 7）每日盈亏。<br/>*参数：*<br/>- `timescale` (`int`)
| `/weekly` | GET | 最近 n 周（默认 4）每周盈亏。<br/>*参数：*<br/>- `timescale` (`int`)
| `/monthly` | GET | 最近 n 月（默认 3）每月盈亏。<br/>*参数：*<br/>- `timescale` (`int`)
| `/stats` | GET | 盈亏原因摘要及平均持仓时间。
| `/whitelist` | GET | 当前白名单。
| `/blacklist` | GET | 当前黑名单。
| `/blacklist` | POST | 将交易对加入黑名单。<br/>*参数：*<br/>- `blacklist` (`str`)
| `/blacklist` | DELETE | 从黑名单删除指定交易对列表。<br/>*参数：*<br/>- `[pair,pair]` (`list[str]`)
| `/pair_candles` | GET | 运行中返回交易对/时间周期的 DataFrame。
| `/pair_candles` | POST | 同上，并按列列表过滤。<br/>*参数：*<br/>- `<column_list>` (`list[str]`)
| `/pair_history` | GET | 返回指定时间范围、指定策略分析后的 DataFrame。
| `/pair_history` | POST | 同上并按列过滤。<br/>*参数：*<br/>- `<column_list>` (`list[str]`)
| `/plot_config` | GET | 从策略获取 plot_config（未配置则空）。
| `/strategies` | GET | 列出策略目录中的策略。
| `/strategy/<strategy>` | GET | 按策略类名获取策略内容。<br/>*参数：*<br/>- `<strategy>` (`str`)
| `/available_pairs` | GET | 列出可用回测数据。
| `/version` | GET | 版本信息。
| `/sysinfo` | GET | 系统负载信息。
| `/health` | GET | 机器人健康状态（末次循环时间）。

!!! Warning "Alpha status"
    标注 *Alpha status* 或 *Beta status* 的端点可能随时变更且不另行通知。

### Message WebSocket

API 服务器提供 WebSocket 端点，订阅来自机器人的 RPC 消息，可实时接收入场/出场成交、白名单变更、指标等。  
也用于配置 [Producer/Consumer 模式](producer-consumer.md)。

REST API 为 `127.0.0.1:8080` 时，端点为 `http://localhost:8080/api/v1/message/ws`。  
须在 URL 查询参数中提供 `ws_token`。

生成安全 `ws_token`：

``` python
>>> import secrets
>>> secrets.token_urlsafe(25)
'hZ-y58LXyX_HZ8O1cJzVyN6ePWrLpNQv4Q'
```

写入 `api_server` 配置的 `ws_token`：

``` json
"api_server": {
    "enabled": true,
    "listen_ip_address": "127.0.0.1",
    "listen_port": 8080,
    "verbosity": "error",
    "enable_openapi": false,
    "jwt_secret_key": "somethingRandomSomethingRandom123",
    "CORS_origins": [],
    "username": "Freqtrader",
    "password": "SuperSecret1!",
    "ws_token": "hZ-y58LXyX_HZ8O1cJzVyN6ePWrLpNQv4Q" // <-----
},
```

连接：`http://localhost:8080/api/v1/message/ws?token=hZ-y58LXyX_HZ8O1cJzVyN6ePWrLpNQv4Q`。

!!! Danger "Reuse of example tokens"
    请勿使用上文示例 token，请自行生成新 token。

#### 使用 WebSocket

连接后，机器人向订阅者广播 RPC 消息。订阅须通过 WebSocket 发送 JSON，`data` 为消息类型字符串列表：

``` json
{
  "type": "subscribe",
  "data": ["whitelist", "analyzed_df"] // A list of string message types
}
```

消息类型见 `freqtrade/enums/rpcmessagetype.py` 中的 RPCMessageType 枚举。

订阅后，连接有效期间会收到对应类型消息，格式通常与请求类似：

``` json
{
  "type": "analyzed_df",
  "data": {
      "key": ["NEO/BTC", "5m", "spot"],
      "df": {}, // The dataframe
      "la": "2022-09-08 22:14:41.457786+00:00"
  }
}
```

#### 反向代理

使用 [Nginx](https://nginx.org/en/docs/) 时需下列配置 WebSocket 才能工作（不完整，不可直接使用）：

将 `<freqtrade_listen_ip>`（及端口）替换为您的配置。

```
http {
    map $http_upgrade $connection_upgrade {
        default upgrade;
        '' close;
    }

    #...

    server {
        #...

        location / {
            proxy_http_version 1.1;
            proxy_pass http://<freqtrade_listen_ip>:8080;
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection $connection_upgrade;
            proxy_set_header Host $host;
        }
    }
}
```

安全配置反向代理请参阅各自文档。

- **Traefik**：原生支持 WebSocket，见[文档](https://doc.traefik.io/traefik/)
- **Caddy**：Caddy v2 原生支持，见[文档](https://caddyserver.com/docs/v2-upgrade#proxy)

!!! Tip "SSL certificates"
    可用 certbot 等为反向代理配置 SSL，通过加密连接访问 UI。  
    仍不建议在私有网络（VPN、SSH 隧道）之外运行 freqtrade API。

### OpenAPI 界面

在 `api_server` 中设 `"enable_openapi": true` 可启用内置 Swagger UI，默认在 `/docs`（如 <http://localhost:8080/docs>，取决于配置）。

### 使用 JWT 的高级 API

!!! Note
    以下应在应用程序（REST 客户端）中完成，不宜日常使用。

Freqtrade REST API 支持 JWT。登录获取 `access_token`：

``` bash
> curl -X POST --user Freqtrader http://localhost:8080/api/v1/token/login
{"access_token":"eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpYXQiOjE1ODkxMTk2ODEsIm5iZiI6MTU4OTExOTY4MSwianRpIjoiMmEwYmY0NWUtMjhmOS00YTUzLTlmNzItMmM5ZWVlYThkNzc2IiwiZXhwIjoxNTg5MTIwNTgxLCJpZGVudGl0eSI6eyJ1IjoiRnJlcXRyYWRlciJ9LCJmcmVzaCI6ZmFsc2UsInR5cGUiOiJhY2Nlc3MifQ.qt6MAXYIa-l556OM7arBvYJ0SDI9J8bIk3_glDujF5g","refresh_token":"eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpYXQiOjE1ODkxMTk2ODEsIm5iZiI6MTU4OTExOTY4MSwianRpIjoiZWQ1ZWI3YjAtYjMwMy00YzAyLTg2N2MtNWViMjIxNWQ2YTMxIiwiZXhwIjoxNTkxNzExNjgxLCJpZGVudGl0eSI6eyJ1IjoiRnJlcXRyYWRlciJ9LCJ0eXBlIjoicmVmcmVzaCJ9.d1AT_jYICyTAjD0fiQAr52rkRqtxCjUGEMwlNuuzgNQ"}

> access_token="eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpYXQiOjE1ODkxMTk2ODEsIm5iZiI6MTU4OTExOTY4MSwianRpIjoiMmEwYmY0NWUtMjhmOS00YTUzLTlmNzItMmM5ZWVlYThkNzc2IiwiZXhwIjoxNTg5MTIwNTgxLCJpZGVudGl0eSI6eyJ1IjoiRnJlcXRyYWRlciJ9LCJmcmVzaCI6ZmFsc2UsInR5cGUiOiJhY2Nlc3MifQ.qt6MAXYIa-l556OM7arBvYJ0SDI9J8bIk3_glDujF5g"
# Use access_token for authentication
> curl -X GET --header "Authorization: Bearer ${access_token}" http://localhost:8080/api/v1/count

```

access_token 有效期短（15 分钟），应定期 `token/refresh`：

``` bash
> curl -X POST --header "Authorization: Bearer ${refresh_token}"http://localhost:8080/api/v1/token/refresh
{"access_token":"eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpYXQiOjE1ODkxMTk5NzQsIm5iZiI6MTU4OTExOTk3NCwianRpIjoiMDBjNTlhMWUtMjBmYS00ZTk0LTliZjAtNWQwNTg2MTdiZDIyIiwiZXhwIjoxNTg5MTIwODc0LCJpZGVudGl0eSI6eyJ1IjoiRnJlcXRyYWRlciJ9LCJmcmVzaCI6ZmFsc2UsInR5cGUiOiJhY2Nlc3MifQ.1seHlII3WprjjclY6DpRhen0rqdF4j6jbvxIhUFaSbs"}
```

--8<-- "includes/cors.md"

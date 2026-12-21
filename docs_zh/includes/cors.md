## CORS

整节内容仅在跨源场景下才需要（例如在 `localhost:8081`、`localhost:8082` 等地址上运行多个机器人 API，并希望合并到同一个 FreqUI 实例）。

??? info "技术说明"
    所有基于 Web 的前端都受 [CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS)（跨源资源共享）约束。
    由于大多数对 Freqtrade API 的请求必须经过身份验证，因此合理的 CORS 策略对避免安全问题至关重要。
    此外，标准不允许对带凭据的请求使用 `*` CORS 策略，因此必须正确配置此项。

用户可通过 `CORS_origins` 配置项，允许来自不同源 URL 的客户端访问机器人 API。
该配置为允许 URL 的列表，这些 URL 可以消费机器人 API 的资源。

假设应用部署在 `https://frequi.freqtrade.io/home/` —— 则需要如下配置：

```jsonc
{
    //...
    "jwt_secret_key": "somethingRandomSomethingRandom123",
    "CORS_origins": ["https://frequi.freqtrade.io"],
    //...
}
```

在下列（较常见）场景中，FreqUI 可通过 `http://localhost:8080/trade` 访问（导航到 freqUI 时导航栏中显示的地址）。
![freqUI url](assets/frequi_url.png)

此场景下正确配置为 `http://localhost:8080` —— 包含端口的 URL 主段。

```jsonc
{
    //...
    "jwt_secret_key": "somethingRandomSomethingRandom123",
    "CORS_origins": ["http://localhost:8080"],
    //...
}
```

!!! Tip "末尾斜杠"
    `CORS_origins` 配置中不允许末尾斜杠（例如 `"http://localhots:8080/"`）。
    此类配置不会生效，CORS 错误仍会存在。

!!! Note
    我们强烈建议同时将 `jwt_secret_key` 设为仅你自己知道的随机值，以避免未授权访问机器人。

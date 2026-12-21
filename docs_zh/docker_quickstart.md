# 使用 Docker 运行 Freqtrade

本文说明如何通过 Docker 运行机器人。并非开箱即用，您仍需阅读文档并正确完成配置。

## 安装 Docker

请先为您的平台下载并安装 Docker / Docker Desktop：

* [Mac](https://docs.docker.com/docker-for-mac/install/)
* [Windows](https://docs.docker.com/docker-for-windows/install/)
* [Linux](https://docs.docker.com/install/)

!!! Info "Docker Compose 安装"
    Freqtrade 文档假定使用 Docker Desktop（或 docker compose 插件）。  
    独立的 docker-compose 仍可使用，但需将所有 `docker compose` 命令改为 `docker-compose`（例如 `docker compose up -d` 改为 `docker-compose up -d`）。

??? Warning "Windows 上的 Docker"
    若刚在 Windows 上安装 Docker，请重启系统，否则可能出现与 Docker 容器网络连接相关的难以解释的问题。

## Freqtrade 与 Docker

Freqtrade 在 [Dockerhub](https://hub.docker.com/r/freqtradeorg/freqtrade/) 提供官方镜像，并提供可直接使用的 [docker compose 文件](https://github.com/freqtrade/freqtrade/blob/stable/docker-compose.yml)。

!!! Note
    - 以下假定已安装 `docker` 且当前用户可使用。
    - 下列命令使用相对路径，须在包含 `docker-compose.yml` 的目录中执行。

### Docker 快速入门

新建目录，并将 [docker-compose 文件](https://raw.githubusercontent.com/freqtrade/freqtrade/stable/docker-compose.yml) 放入该目录。

``` bash
mkdir ft_userdata
cd ft_userdata/
# 从仓库下载 docker-compose 文件
curl https://raw.githubusercontent.com/freqtrade/freqtrade/stable/docker-compose.yml -o docker-compose.yml

# 拉取 freqtrade 镜像
docker compose pull

# 创建用户目录结构
docker compose run --rm freqtrade create-userdir --userdir user_data

# 创建配置 - 需回答交互式问题
docker compose run --rm freqtrade new-config --config user_data/config.json
```

上述步骤会创建 `ft_userdata` 目录、下载最新 compose 文件并拉取 freqtrade 镜像。  
最后两步会创建含 `user_data` 的目录，并根据您的选择（交互式）生成默认配置。

!!! Question "如何编辑机器人配置？"
    可随时编辑配置；使用上述布局时，配置文件为 `ft_userdata` 目录下的 `user_data/config.json`。

    也可通过编辑 `docker-compose.yml` 中的 command 部分来更改策略与命令。

#### 添加自定义策略

1. 配置位于 `user_data/config.json`
2. 将自定义策略复制到 `user_data/strategies/`
3. 在 `docker-compose.yml` 中写入策略的类名

默认运行 `SampleStrategy`。

!!! Danger "`SampleStrategy` 仅为演示！"
    `SampleStrategy` 供参考以启发您编写自己的策略。  
    请务必先回测策略，并在投入真实资金前使用 dry-run 运行一段时间！  
    策略开发详见[策略文档](strategy-customization.md)。

完成后，即可按交易模式启动机器人（Dry-run 或 Live，取决于您在上文 `new-config` 中的选择）。

``` bash
docker compose up -d
```

!!! Warning "默认配置"
    生成的配置大多可用，但在启动前仍须核对各项是否符合预期（如定价、pairlist 等）。

#### 访问 UI

若在 `new-config` 步骤中启用了 FreqUI，可在 `localhost:8080` 访问 FreqUI。

在浏览器地址栏输入 localhost:8080 即可打开 UI。

??? Note "远程服务器上的 UI 访问"
    若在 VPS 上运行，建议使用 SSH 隧道或配置 VPN（OpenVPN、WireGuard）连接机器人。  
    这样可避免将 freqUI 直接暴露于公网（出于安全考虑不推荐；freqUI 默认不支持 https）。  
    这些工具的配置不在本教程范围内，网上有大量教程可供参考。  
    另请阅读 [Docker 下的 API 配置](rest-api.md#configuration-with-docker)以了解更多。

#### 监控机器人

用 `docker compose ps` 查看运行中的实例。  
应列出 `freqtrade` 服务且状态为 `running`；否则请查看日志（见下一节）。

#### Docker compose 日志

日志写入：`user_data/logs/freqtrade.log`。  
也可用 `docker compose logs -f` 查看最新日志。

#### 数据库

数据库位于：`user_data/tradesv3.sqlite`

#### 使用 Docker 更新 freqtrade

使用 `docker` 时，更新仅需两条命令：

``` bash
# 下载最新镜像
docker compose pull
# 重启容器
docker compose up -d
```

会先拉取最新镜像，再以新版本重启容器。

!!! Warning "查看更新日志"
    更新前应查看 changelog，留意破坏性变更及需手动处理的事项，并确认更新后机器人能正常启动。

### 编辑 docker-compose 文件

进阶用户可进一步编辑 docker-compose，加入全部选项或参数。

运行 `docker compose run --rm freqtrade <command> <optional arguments>` 即可使用全部 freqtrade 参数。

!!! Warning "交易命令勿用 `docker compose run`"
    交易命令（`freqtrade trade <...>`）不应通过 `docker compose run` 执行，应使用 `docker compose up -d`。  
    这样可正确启动容器（含端口转发），并在系统重启后自动重启。  
    若使用 freqUI，请按[相应说明](rest-api.md#configuration-with-docker)调整配置，否则 UI 不可用。

!!! Note "`docker compose run --rm`"
    加上 `--rm` 会在任务结束后删除容器，除交易模式（`freqtrade trade`）外均强烈建议使用。

??? Note "不用 docker compose 运行 Docker"
    "`docker compose run --rm`" 需要 compose 文件。  
    部分无需鉴权的命令（如 `list-pairs`）可改用 "`docker run --rm`"。  
    例如：`docker run --rm freqtradeorg/freqtrade:stable list-pairs --exchange binance --quote BTC --print-json`。  
    可用于获取交易所信息以写入 `config.json`，且不影响正在运行的容器。

#### 示例：用 Docker 下载数据

从 Binance 下载交易对 ETH/BTC、1h 时间周期、5 天的回测数据。数据保存在主机的 `user_data/data/` 目录。

``` bash
docker compose run --rm freqtrade download-data --pairs ETH/BTC --exchange binance --days 5 -t 1h
```

更多下载细节见[数据下载文档](data-download.md)。

#### 示例：用 Docker 回测

在 Docker 容器中对 SampleStrategy 及指定历史数据时间范围、5m 时间周期进行回测：

``` bash
docker compose run --rm freqtrade backtesting --config user_data/config.json --strategy SampleStrategy --timerange 20190801-20191001 -i 5m
```

详见[回测文档](backtesting.md)。

### Docker 中的额外依赖

若策略需要默认镜像未包含的依赖，须在主机上自行构建镜像。  
请编写 Dockerfile 安装额外依赖（示例见 [docker/Dockerfile.custom](https://github.com/freqtrade/freqtrade/blob/develop/docker/Dockerfile.custom)）。

还需修改 `docker-compose.yml`：取消注释 build 步骤，并更改镜像名以避免冲突。

``` yaml
    image: freqtrade_custom
    build:
      context: .
      dockerfile: "./Dockerfile.<yourextension>"
```

然后执行 `docker compose build --pull` 构建镜像，再按上文命令运行。

### 用 Docker 绘图

在 `docker-compose.yml` 中将镜像改为 `*_plot`，即可使用 `freqtrade plot-profit` 与 `freqtrade plot-dataframe`（[文档](plotting.md)）。示例：

``` bash
docker compose run --rm freqtrade plot-dataframe --strategy AwesomeStrategy -p BTC/ETH --timerange=20180801-20180805
```

输出保存在 `user_data/plot` 目录，可用现代浏览器打开。

### 使用 docker compose 做数据分析

Freqtrade 提供启动 Jupyter Lab 的 docker-compose 文件。运行：

``` bash
docker compose -f docker/docker-compose-jupyter.yml up
```

将创建运行 Jupyter Lab 的容器，通过 `https://127.0.0.1:8888/lab` 访问。  
启动后请使用控制台打印的链接以简化登录。

镜像部分在本地构建，建议定期重建以保持 freqtrade 及依赖为最新。

``` bash
docker compose -f docker/docker-compose-jupyter.yml build --no-cache
```

## 故障排除

### Windows 上的 Docker

* 错误：`"Timestamp for this request is outside of the recvWindow."`  
  行情 API 要求时钟同步，但容器内时间会逐渐偏慢。  
  临时修复可运行 `wsl --shutdown` 并重启 Docker（Windows 10 常会弹出提示）。  
  永久方案是在 Linux 主机上运行容器，或用计划任务定期重启 WSL。

  ``` bash
  taskkill /IM "Docker Desktop.exe" /F
  wsl --shutdown
  start "" "C:\Program Files\Docker\Docker\Docker Desktop.exe"
  ```

* 无法连接 API（Windows）  
  若在 Windows 上刚安装 Docker Desktop，请重启系统；未重启时 Docker 可能出现网络问题。  
  同时请确保[相关设置](#accessing-the-ui)正确。

!!! Warning
    基于以上原因，不建议在 Windows 上用 Docker 做生产部署，仅适合试验、数据下载与回测。  
    稳定运行 freqtrade 建议使用 Linux VPS。

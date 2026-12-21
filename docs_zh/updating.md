# 如何更新

请根据您的安装方式，选用下列对应方法更新 freqtrade。

!!! Note "跟踪变更"
    每次发布会在 changelog 中说明破坏性变更或行为变化。  
    使用 develop 分支请关注 PR，以免对变更措手不及。

## 为何要更新？

保持更新不仅可获得新功能与改进，也是机器人稳定运行的要求。  
Freqtrade 高度依赖各交易所 API，跨交易所看变更较频繁。  
请定期更新以维持兼容性。

## Docker

!!! Note "仍使用 `master` 镜像的旧安装"
    发布镜像已从 master 改为 stable，请调整 Dockerfile，将 `freqtradeorg/freqtrade:master` 替换为 `freqtradeorg/freqtrade:stable`

``` bash
docker compose pull
docker compose up -d
```

## 通过 setup 脚本安装

``` bash
./setup.sh --update
```

!!! Note
    请在未激活虚拟环境的情况下运行该命令！

## 原生安装

请同时更新依赖，否则可能在不知情的情况下出现问题。

``` bash
git pull
pip install -U -r requirements.txt
pip install -e .

# Ensure freqUI is at the latest version
freqtrade install-ui 
```

## 更新遇到问题

常见问题为缺少依赖（未按上文更新）或依赖安装失败。  
我们尽量为重型依赖提供主流平台的 wheel，但有时无法做到。

请参考对应安装章节的常见问题：

[常见安装问题](installation.md#troubleshooting)  
[Windows 常见安装问题](installation.md#windows-installation-error)

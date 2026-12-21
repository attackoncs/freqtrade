# 安装

本文说明如何准备运行机器人的环境。

freqtrade 文档描述了多种安装方式：

* [Docker 镜像](docker_quickstart.md)（独立页面）
* [脚本安装](#script-installation)
* [手动安装](#manual-installation)
* [使用 Conda 安装](#installation-with-conda)

快速上手建议使用预构建的 [Docker 镜像](docker_quickstart.md)。

!!! Note "更新"
    保持 freqtrade 为最新版本对[持续兼容](updating.md#why-update)各交易所 API 很重要。  
    更新方法见[更新指南](updating.md)。

!!! Note "Windows 用户"
    我们**强烈建议** Windows 用户使用 [Docker](docker_quickstart.md)，更简单、顺畅且更安全。

    若不可行，可尝试 Windows Linux 子系统（WSL），按 Ubuntu/Linux 说明操作即可。  
    若必须在 Windows 原生安装，建议使用 [`./setup.ps1` 安装脚本](#use-setupps1-windows)。

    请使用 64 位 Python；32 位版本内存限制严重，会影响回测/Hyperopt 体验。

------

## 说明

最简单的方式是克隆 Github 仓库并运行 `./setup.sh`（Windows 为 `./setup.ps1`），若您的平台提供该脚本。

!!! Note "版本说明"
    克隆仓库时默认分支为 `develop`，包含最新功能（借助自动化测试可视为相对稳定）。  
    `stable` 分支为最近一次发布的代码（通常每月从约一周前的 `develop` 快照发布，以降低打包问题风险，可能更稳）。

!!! Note
    假定已安装 [uv](https://docs.astral.sh/uv/)，或 Python 3.12 及以上及对应 `pip`；否则安装脚本会警告并退出。克隆仓库还需要 `git`。  
    安装成功还需系统提供 Python 头文件（`python<yourversion>-dev` / `python<yourversion>-devel`）。

!!! Warning "时钟须准确"
    运行机器人的系统时钟必须准确，并经常与 NTP 同步，以免与交易所通信出问题。

------

## 环境要求

以下要求适用于[脚本安装](#script-installation)与[手动安装](#manual-installation)。

!!! Note "ARM64 系统"
    若使用 ARM64（如 macOS M1 或 Oracle VM），请用 [Docker](docker_quickstart.md) 运行 freqtrade。  
    原生安装虽可手动完成，但目前不受官方支持。

### 安装指南

* [Python >= 3.12](http://docs.python-guide.org/en/latest/starting/installation/)
* [pip](https://pip.pypa.io/en/stable/installing/)
* [git](https://git-scm.com/book/en/v2/Getting-Started-Installing-Git)
* [virtualenv](https://virtualenv.pypa.io/en/stable/how-to/install.html)（推荐）

### 安装步骤

我们汇总了 Ubuntu、macOS、Windows 的安装说明，仅供参考，其他发行版结果可能不同。  
先列各系统特有步骤，以下为所有系统共用部分。

!!! Note
    假定已安装 Python 3.12 及以上及对应 pip。

=== "Debian/Ubuntu"
    #### 安装必要依赖

    ```bash
    # update repository
    sudo apt-get update

    # install packages
    sudo apt install -y python3-pip python3-venv python3-dev python3-pandas git curl
    ```

=== "MacOS"
    #### 安装必要依赖

    若尚未安装 [Homebrew](https://brew.sh/)，请先安装。

    ```bash
    # install packages
    brew install gettext libomp
    ```
    !!! Note
        已安装 brew 时，`setup.sh` 会为您安装这些依赖。

=== "RaspberryPi/Raspbian"
    !!! Warning "树莓派 ARM 架构"
        建议使用 arm64 以获得更好性能。

    以下假定使用最新 [Raspberry Pi OS Lite (trixie)](https://www.raspberrypi.com/software/)。  
    该镜像预装 python3.13，便于快速运行 freqtrade。

    在 Raspberry Pi 3、Raspberry Pi OS Lite (trixie) 及全部更新下测试通过。


    ```bash
    sudo apt-get install python3-venv libatlas-base-dev cmake curl libffi-dev
    # Use piwheels.org to speed up installation
    sudo printf "[global]\nextra-index-url=https://www.piwheels.org/simple" | sudo tee /etc/pip.conf

    git clone https://github.com/freqtrade/freqtrade.git
    cd freqtrade

    bash setup.sh -i
    ```

    !!! Note "安装耗时"
        视网速与树莓派型号，安装可能需数小时。  
        因此推荐树莓派用户按 [Docker 快速入门](docker_quickstart.md) 使用预构建镜像。  
        预构建 Docker 镜像仅适用于 64 位（arm64）系统，不再提供 32 位（armhf）镜像。

    !!! Note
        上述步骤不安装 Hyperopt 依赖。需安装请执行 `python3 -m pip install -e .[hyperopt]`。  
        不建议在树莓派上运行 Hyperopt，该操作资源消耗大，应在性能更强的机器上执行。

------

## Freqtrade 仓库

Freqtrade 是开源加密货币交易机器人，代码托管于 `github.com`。

```bash
# Download `develop` branch of freqtrade repository
git clone https://github.com/freqtrade/freqtrade.git

# Enter downloaded directory
cd freqtrade

# your choice (1): novice user
git checkout stable

# your choice (2): advanced user
git checkout develop
```

(1) 该命令将克隆仓库切换到 `stable` 分支；若希望留在 (2) `develop` 分支则无需执行。

之后可随时用 `git checkout stable` / `git checkout develop` 切换分支。

??? Note "从 PyPI 安装"
    也可从 [pypi](https://pypi.org/project/freqtrade/) 安装。缺点是需要事先正确安装 ta-lib，因此目前不是推荐方式。

    ``` bash
    pip install freqtrade
    ```

------

## 脚本安装

安装 Freqtrade 的第一种方式是使用 Linux/macOS 的 `./setup.sh`，它会安装依赖并协助配置。

请确认满足[环境要求](#requirements)并已下载 [Freqtrade 仓库](#freqtrade-repository)。

### 使用 /setup.sh -install（Linux/macOS）

在 Debian、Ubuntu 或 macOS 上，freqtrade 提供安装脚本。

```bash
# --install, Install freqtrade from scratch
./setup.sh -i
```

#### /setup.sh 的其他选项

还可用 `./setup.sh` 更新、配置或重置代码库：

```bash
# --update, Command git pull to update.
./setup.sh -u
# --reset, Hard reset your develop/stable branch.
./setup.sh -r
```

```
** --install **

With this option, the script will install the bot and most dependencies:
You will need to have git and python3.12+ installed beforehand for this to work.

* Mandatory software as: `ta-lib`
* Setup your virtualenv under `.venv/`

This option is a combination of installation tasks and `--reset`

** --update **

This option will pull the last version of your current branch and update your virtualenv. Run the script with this option periodically to update your bot.

** --reset **

This option will hard reset your branch (only if you are on either `stable` or `develop`) and recreate your virtualenv.
```

#### 激活虚拟环境

每次打开新终端需执行 `source .venv/bin/activate` 激活虚拟环境。

```bash
# activate virtual environment
source ./.venv/bin/activate
```

### 使用 ./setup.ps1（Windows）

脚本会询问若干问题以确定安装哪些组件。

```powershell
Set-ExecutionPolicy -ExecutionPolicy Bypass
cd freqtrade
. .\setup.ps1
```

#### 激活虚拟环境（Windows）

```powershell
# activate virtual environment
. .\.venv\Scripts\Activate.ps1
```

[您已可](#you-are-ready)运行机器人。

-----

## 手动安装

请确认满足[环境要求](#requirements)并已下载 [Freqtrade 仓库](#freqtrade-repository)。

### 创建 Python 虚拟环境（virtualenv）

将在独立的 `virtual environment` 中运行 freqtrade。

```bash
# create virtualenv in directory /freqtrade/.venv
python3 -m venv .venv

# run virtualenv
source .venv/bin/activate
```

### 安装 Python 依赖

```bash
python3 -m pip install --upgrade pip
python3 -m pip install -r requirements.txt
# install freqtrade
python3 -m pip install -e .
```

[您已可](#you-are-ready)运行机器人。

### （可选）安装后任务

!!! Note 
    若在服务器上运行，建议使用 [Docker](docker_quickstart.md) 或 `screen`、[`tmux`](https://en.wikipedia.org/wiki/Tmux) 等多路复用终端，避免登出时机器人停止。

在带 `systemd` 的 Linux 上，可选将机器人配置为 `systemd service`，或将日志发送到 `syslog`/`rsyslog` 或 `journald`。详见[高级日志](advanced-setup.md#advanced-logging)。

------

## 使用 Conda 安装

也可用 Miniconda 或 Anaconda 安装。推荐 Miniconda，占用更小。Conda 会自动管理 Freqtrade 的大量库依赖。

### 什么是 Conda？

Conda 是面向多种语言的包、依赖与环境管理器：[conda 文档](https://docs.conda.io/projects/conda/en/latest/index.html)

### 使用 conda 安装

#### 安装 Conda

[Linux 安装](https://conda.io/projects/conda/en/latest/user-guide/install/linux.html#install-linux-silent)

[Windows 安装](https://conda.io/projects/conda/en/latest/user-guide/install/windows.html)

完成全部问题后，必须关闭并重新打开终端。

#### 下载 Freqtrade

```bash
# download freqtrade
git clone https://github.com/freqtrade/freqtrade.git

# enter downloaded directory 'freqtrade'
cd freqtrade      
```

#### Freqtrade 安装：Conda 环境

```bash
conda create --name freqtrade python=3.12
```

!!! Note "创建 Conda 环境"
    `conda create -n` 会自动安装所选库的嵌套依赖，命令结构一般为：

    ```bash
    # choose your own packages
    conda env create -n [name of the environment] [python version] [packages]
    ```

#### 进入/退出 freqtrade 环境

查看可用环境：

```bash
conda env list
```

进入已安装的环境：

```bash
# enter conda environment
conda activate freqtrade

# exit conda environment - don't do it now
conda deactivate
```

用 pip 安装最新 Python 依赖：

```bash
python3 -m pip install --upgrade pip
python3 -m pip install -r requirements.txt
python3 -m pip install -e .
```

[您已可](#you-are-ready)运行机器人。

### 常用快捷命令

```bash
# list installed conda environments
conda env list

# activate base environment
conda activate

# activate freqtrade environment
conda activate freqtrade

#deactivate any conda environments
conda deactivate                              
```

### 关于 Anaconda 的补充说明

!!! Info "新建重型包"
    创建时即包含所选包的新 Conda 环境，有时比事后在已有环境中安装大型库更快。

!!! Warning "在 conda 内使用 pip"
    Conda 文档称不应在 conda 内使用 pip，以免内部问题。  
    但此类问题少见。[Anaconda 博文](https://www.anaconda.com/blog/using-pip-in-a-conda-environment)

    因此我们更推荐 `conda-forge` 频道：

    * 可用库更多（更少依赖 pip）
    * `conda-forge` 与 `pip` 配合更好
    * 库版本更新

祝交易顺利！

------

## 您已就绪

至此您已成功安装 freqtrade。

### 初始化配置

```bash
# Step 1 - Initialize user folder
freqtrade create-userdir --userdir user_data

# Step 2 - Create a new configuration file
freqtrade new-config --config user_data/config.json
```

可以开始运行；请阅读[机器人配置](configuration.md)，记得将 `dry_run: True` 作为起点并确认一切正常。

配置设置详见[机器人配置](configuration.md)。

### 启动机器人

```bash
freqtrade trade --config user_data/config.json --strategy SampleStrategy
```

!!! Warning
    请先通读其余文档、回测拟用策略，并在启用真实资金交易前使用 dry-run。

-----

## 故障排除

### 常见问题："command not found"

若使用 (1) 脚本或 (2) 手动安装，须在虚拟环境中运行。若出现下列错误，请确认 venv 已激活。

```bash
# if:
bash: freqtrade: command not found

# then activate your virtual environment
source ./.venv/bin/activate
```

### macOS 安装错误

较新 macOS 可能安装失败，错误类似 `error: command 'g++' failed with exit status 1`。

需显式安装 SDK 头文件（该版本 macOS 默认未装）。  
macOS 10.14 可用：

```bash
open /Library/Developer/CommandLineTools/Packages/macOS_SDK_headers_for_macOS_10.14.pkg
```

若文件不存在，可能系统版本不同，请查阅对应解决办法。

### Windows 安装错误

```bash
error: Microsoft Visual C++ 14.0 is required. Get it with "Microsoft Visual C++ Build Tools": http://landinghub.visualstudio.com/visual-cpp-build-tools
```

许多需编译的包没有预构建 wheel，Python 环境必须有可用的 C/C++ 编译器。

可从 [Visual Studio 网站](https://visualstudio.microsoft.com/visual-cpp-build-tools/) 下载 Visual C++ 生成工具，安装默认的「使用 C++ 的桌面开发」。下载体积较大；也可优先考虑 WSL2 或 [docker compose](docker_quickstart.md)。

![Windows installation](assets/windows_install.png)

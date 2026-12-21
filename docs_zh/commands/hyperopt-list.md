``` output
usage: freqtrade hyperopt-list [-h] [-v] [--no-color] [--logfile FILE] [-V]
                               [-c PATH] [-d PATH] [--userdir PATH] [--best]
                               [--profitable] [--min-trades INT]
                               [--max-trades INT] [--min-avg-time FLOAT]
                               [--max-avg-time FLOAT] [--min-avg-profit FLOAT]
                               [--max-avg-profit FLOAT]
                               [--min-total-profit FLOAT]
                               [--max-total-profit FLOAT]
                               [--min-objective FLOAT] [--max-objective FLOAT]
                               [--print-json] [--no-details]
                               [--hyperopt-filename FILENAME]
                               [--export-csv FILE]

选项：
  -h, --help            显示此帮助信息并退出
  --best                仅选择最优 epoch。
  --profitable          仅选择盈利 epoch。
  --min-trades INT      选择交易笔数大于 INT 的 epoch。
  --max-trades INT      选择交易笔数小于 INT 的 epoch。
  --min-avg-time FLOAT  选择平均耗时高于均值的 epoch。
  --max-avg-time FLOAT  选择平均耗时低于均值的 epoch。
  --min-avg-profit FLOAT
                        选择平均盈利高于均值的 epoch。
  --max-avg-profit FLOAT
                        选择平均盈利低于均值的 epoch。
  --min-total-profit FLOAT
                        选择总盈利高于阈值的 epoch。
  --max-total-profit FLOAT
                        选择总盈利低于阈值的 epoch。
  --min-objective FLOAT
                        选择目标函数值高于阈值的 epoch。
  --max-objective FLOAT
                        选择目标函数值低于阈值的 epoch。
  --print-json          以 JSON 格式输出。
  --no-details          不打印最优 epoch 详情。
  --hyperopt-filename FILENAME
                        Hyperopt 结果文件名。示例：`--hyperopt-filename=hyperopt_results_2020-09-27_16-20-48.pickle`
  --export-csv FILE     导出为 CSV 文件，将禁用表格输出。示例：--export-csv hyperopt.csv

通用参数：
  -v, --verbose         详细模式（-vv 更详细，-vvv 显示全部消息）。
  --no-color            禁用超参数优化结果着色。将输出重定向到文件时可能有用。
  --logfile, --log-file FILE
                        记录到指定文件。特殊值：'syslog'、'journald'。详见文档。
  -V, --version         显示程序版本号并退出
  -c, --config PATH     指定配置文件（默认：存在则使用 `userdir/config.json` 或 `config.json`）。可使用多个 --config 选项。可设为 `-` 从 stdin 读取配置。
  -d, --datadir, --data-dir PATH
                        存放交易所历史回测数据的根目录路径。要查看期货数据，需额外指定 trading-mode。
  --userdir, --user-data-dir PATH
                        userdata 目录路径。

```

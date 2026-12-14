# 02 连接已装 HC 并添加真实远程机器

已安装兼容 HC 时，调用者能连接隔离或借用的 Core，按 herdr-app 的方式添加一台 HC machine，在那台机器上开一个终端，断线后找回同一对象。整个过程不经过 SSH 插件。

- **规格范围**　P1，规格 §2–3，来源 §5、§6.1、§6.3 中关于 `--via` 的约束、§13.2。按 2026-11-30 用户决定，来源 §6.2 的 SSH 插件主机来源和 §6.3 的 relay 不再实施。[本地规格](../spec.md) · [决策](../decisions.md#2026-11-30-用户决定homecli-远程机器与-ssh-插件分开) · [原 Issue](../source/issue-19.md)
- **直接依赖**　[01 冻结目标身份、功能对照和测量基线](01-baseline.md) 提供 machine/Core 与所有权样例、协商矩阵。
- **实施范围**　@huhu/herdr-client 的连接与帧、Engine 装配，以及适配固定协议中的 `machine.add/list/connect/rename/rm`。需要人工应答时启动可见的 `hc machine add/login` 终端，更新调用官方 `hc machine update`。[固定协议方法](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/schema/hc.openrpc.json) · [CLI 命令映射](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/crates/herdr-core/src/cli.rs)。不触碰 `plugins/ssh`。

当前实现可从以下位置查阅。[client](../../../../../../../../packages/herdr-client/src/client.ts) · [帧解码](../../../../../../../../packages/herdr-client/src/frames.ts) · [现有 CLI](../../../../../../../../apps/cli/src/main.ts)。上游行为参考：[HC machines 文档](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/docs/machines.md) · [machine 命令](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/docs/commands.md#hc-machine-add) · [herdr-app 机器状态与提示](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/window.rs#L2215-L2227)。

## 验收

- [x] 先以只读探测观察，再用所选 session 建连。按 hello 的 generation/methods/features 切换帧，核对分包、UTF-8、seq 缺口与旧代次回调。只读探测不增加 Core 进程数。
- [x] 在隔离 OpenSSH 环境中分别用 `~/.ssh/config` 的 Host、`user@host:2222` 和 `--via` 命令添加三台机器，各开一个终端，往返带非文本字节的数据。机器需要口令或首次主机密钥确认时，homecli 在可见终端里运行 `hc machine add/login`，完成后列表刷新为 connected。
- [x] `--via` 在 Linux/Windows 打包入口覆盖带空格、中文和引号的路径；Windows 按 CommandLineToArgvW 拆分且不经 shell，macOS 在对应包内验证。宿主缺少 `ssh` 时显示依赖状态。
- [x] 停用 SSH 插件、且 SSH 插件中没有任何主机时重做上一条，结果相同。机器离线、needs_login、needs_update、Engine 掉线时收回本次连接，保留 borrowed Core 和其他终端。重连只 attach 原地址（如 `box/t3`）。

## 验证入口

定向扩展 [frames](../../../../../../../../packages/herdr-client/test/frames.test.ts)。Lead 在隔离的已安装 HC 环境运行 [真实 attach 用例](../../../../../../../../packages/herdr-client/test/attach.live.test.ts) 与拟新增的 machine 场景，记录终端地址、机器名和进程代次。

[本票验收报告](../evidences/02-remote-transport.md)

# B · 宿主安装探测与双向 RPC

**依赖**　通过[本 Change 的启动条件](../goal.md)。可在临时工作区先验证协议，正式落盘使用 A 的身份与路径。

## 交付边界

定位真实 Pi 可执行程序或受控 Node 入口，按 argv、cwd、agentDir 启动原生 RPC。先订阅再握手，按 LF 分帧，处理 UTF-8 半帧、大帧、背压、无命令 ID 的事件、stderr 和限时退出。Windows 核对 npm 安装方式，Linux 核对实际服务账号 PATH。

## 验收与证据

P02、T01、T02。提交真实版本、入口、一次 get_state 与正常关闭；将模拟错误帧、实际免模型握手、程序缺失和无可用模型的结果分开。 [产品场景 P01–P11](../spec.md) · [技术验证 T01–T09](../plan.md#验收矩阵)

实施且有实际结果后写 `evidences/02-pi-launch-and-rpc.md`，记录候选 SHA、环境、操作、实测结果、证据定位及未覆盖项。

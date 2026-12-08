# 02 · Harness 宿主契约与 Pi 注册

**依赖**　启动条件；依据 01 的身份、账号和执行机器契约。

## 实施

1. 按 HarnessDefinition、HarnessRegistry、SessionRouter、HarnessAdapter 建立注册、能力校验、所有权与订阅。生产只装配 Pi；测试专用内存实现可不用文件路径和子进程。未来 SDK 使用同一宿主端口。
2. Pi 用已解析的实际程序和 argv、cwd、环境启动普通子进程。严格 LF 分帧、跨块 UTF-8、限制帧与请求占用，分别处理 stdout、stderr 和背压。Windows 核实 npm shim/Node JS 入口，Linux 核实真实服务账号；保存原生 get_state、程序版本和关闭结果。

## 签收

同一套业务夹具对两种测试装配执行；重复 ID、未知 ID、能力假报、旧版接口、安装缺失、错误 cwd、畸形帧、超时与 EOF 均有明确信息。验证产物中没有测试适配器或第二种生产依赖。

P02、P09、P19；T01、T02、T10。保存生产清单、两套契约结果与两平台真实 Pi 的握手证据。

[工程计划](../plan.md) · [产品场景](../spec.md) · [验证步骤](../validation.md) · [上游逐项对照](../orca-parity.md) · [模块所有权](../coordination.md)

实施后将实际结果写入 `evidences/02-pi-launch-and-rpc.md`（相对本 Change 根目录），标明候选版本、环境、复现步骤、证据位置及剩余缺口。

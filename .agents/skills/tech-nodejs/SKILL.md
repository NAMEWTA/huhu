---
name: tech-nodejs
description: 排查 Node.js 服务、CLI、后台子进程、V8 内存泄漏与 OOM、流式背压、undici 代理与 TLS 网络、跨平台文件系统/Unicode 路径以及本机 API 安全边界。用于长任务 OOM、高分配速率堆崩溃、fetch 代理或 IPv4 失效、子进程孤儿泄漏、macOS NFD/symlink 路径失配、命令注入或本机服务被网页跨域调用。窗口和 preload 生命周期另按 Electron 核对。
---

# Node.js 运行时、网络、进程与本机安全

先确定进程角色、启动方式、工作目录与实际运行环境：`node -p "process.versions"` 只代表当前 shell 选中的运行时，自带运行时或打包服务须在其真实进程内核对 `process.execPath`、`process.arch`、`process.platform`、`process.versions.modules` 与 `v8.getHeapStatistics().heap_size_limit`。

## 按症状读取专项参考

| 遇到的现象 | 读取参考 | 优先取得的证据 |
| --- | --- | --- |
| 长会话 V8 堆 OOM、流式复制风暴、重载后恢复正常而实时内存暴涨、并发请求上下文串线、大导出/文件监听卡死、32 位定时器空转 100% CPU | [内存、流式与并发](references/memory-streaming-and-concurrency.md) | `process.memoryUsage()`、V8 `HeapProfiler` 采样栈与分配速率 |
| `fetch` 忽略 `dns`/`timeout`/代理、`CONNECT` 自定义 CA 失败、长轮询频繁超时、SSE HTTP 200 永久挂死、子进程杀不掉留孤儿、macOS 中文文件名/symlink 不匹配、分页跳行 | [网络、子进程与跨平台文件](references/networking-processes-and-fs.md) | `err.cause` 链、实际 `dispatcher`、进程树与字节级路径对照 |
| 任意浏览器网页调用 `127.0.0.1` 本地接口、命令行参数遭 `$(...)` 注入、凭据文件 `0644` 泄漏、错误日志露出 `?key=`、纯函数脱敏返回值被丢弃 | [本机 API 安全与命令边界](references/security-and-local-api.md) | 真实请求头（`Origin`/`Host`/`Sec-Fetch-Site`）、文件权限位与调用方回读 |

## 排查与改动原则

1. **先分清「真泄漏」还是「高分配速率压垮 V8 GC」**：短命对象在高频流式深拷贝下以数百 MB/s 分配时，即便没有长寿引用也会触发 `young object promotion failed` OOM；生产诊断用 `HeapProfiler` 采样而非 stop-the-world `writeHeapSnapshot()`。
2. **「仅监听 `127.0.0.1`」不是安全边界**：本机浏览器里任意打开的网页都能通过无预检 POST、WebSocket 或 DNS 重绑定打到本机端口；安全防线必须落在协议入口、参数数组与统一写秘钥函数上。
3. **跨平台行为不凭单机臆断**：ESM `fileURLToPath`、macOS NFD/NFC 与 `/tmp -> /private/tmp`、Windows CRLF 与 `cmd.exe`/PowerShell 引用、`path.join` 与 `path.resolve` 语义均需用隔离单测锁死。

## 验收与交接

在隔离临时数据与可控本地代理/假服务端上复现失败路径与合法对照（含大流、断连、并发竞争、跨平台路径与安全拒绝用例）。交回实际运行时信息、分配/内存曲线、复现序列及未覆盖的宿主机平台或原生绑定。本技能不新建独立技术资料目录。

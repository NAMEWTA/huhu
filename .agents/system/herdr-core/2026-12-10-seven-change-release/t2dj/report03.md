# Task03 · 公开 Host 与 Linux 前台服务旅程

从 #21 03 交接提交 06364d1eaca13619ca397637b63fec61179734da 实施。分支 batch/seven-host-journeys，最终 HEAD 为 ca137f920a05498eb4af6bc612e381c42509f43b，工作树干净。变更涉及六个文件，已检查本票范围内的 Git 差异。

## 提交及产品入口

- 72b7c66ebdb93429bcef1829be13fbfb822fc612 新增 headless-control.spec.ts，从 Linux CLI 产品入口 bin.ts 启动独立前台 serve 子进程。用临时 Vault、HOME 与凭据目录核对 ready PID、桌面 attach、同写者并发签发两种 Key、撤销、关闭桌面后的 resident 状态、双写者和资源缺失时的失败。另一旅程用公开 Tool Key 创建人工任务并查同一持久回执，检查错误用途和双回环端点间的重定向。修正 CLI 对未携带结构化能力回执的 HTTP 401/403 的分类，输出 PERMISSION_DENIED。显式 --engine 的六个消费者已经共用凭据选择与禁止重定向的请求层。
- 5a3d8f13cd592daf62cedf47008d71c4749b1ad2 新增 public-host-routing.spec.ts，桌面配置实际监听，浏览器经同端口获取工作台、建立会话及事件 WS。两份 MCP SDK 连接分别调用同一 Vault 的已开放工具。测试跨工具关闭、任务插件停启、公开代次关闭、私有主体继续提交任务扫描及公开会话恢复；扫描使用临时 Vault 的空标签匹配，预期产生 no-change 发生。另一旅程从设置页实际制造端口占用，再经本地 TLS 反代重配、登录和核对 Secure cookie，测试客户端信任限定的本地测试证书。Host 设置沿用 CLI 和共享契约的 HTTP(S) 根 Origin，并显示只读原因、禁用只读写入口。表单采用 Modern Web Guidance 的表单校验和可访问反馈指导。
- ca137f920a05498eb4af6bc612e381c42509f43b 完善只读设置转为可写后提交的异步组件测试。

## 已验证

各文件均通过 /tmp/huhu-seven-run 12 pnpm exec vitest run 单独串行运行。五个文件合计 33 项通过。

| 文件 | 通过 | 日志 |
| --- | --- | --- |
| apps/cli/test/public-engine.test.ts | 6/6 | /tmp/t2dj03-cli.log |
| apps/cli/test/host-control.test.ts | 1/1 | /tmp/t2dj03-control.log |
| apps/engine/test/public-host.test.ts | 1/1 | /tmp/t2dj03-host.log |
| packages/kernel/test/public-host-config.test.ts | 13/13 | /tmp/t2dj03-hostcfg.log |
| packages/workbench/test/system-motion.test.tsx | 12/12 | /tmp/t2dj03-ui-final.log |

组件文件其他 DataTable 用例仍有 React act 警告；新增 Host 设置用例最终运行未发出该警告。Git 差异空白检查通过。

## boot 交接项和实际调用者

1. apps/engine/src/serve.ts 从 ServerCredentialProtection.open 获取 stateRoot/protection，再经 run-engine.ts 调 boot；onReady 读取 engine.publicHost.status()。apps/engine/src/main.ts 的服务运行模式同样传 moduleCredentialRoot/moduleCredentialProtection。boot.ts:177 现仅用 desktopUserData 建立模块凭据宿主。接入显式 Server 凭据根，保留桌面输入和缺凭据时的失败。boot.ts:191 创建本机运行目录应显式 mode 0700；PublicHostConfigService 校验已有目录和物理绑定。
2. boot.ts:797 的旧 WebShareService/registerWebShareCapabilities 须切换到 apps/engine/src/public-host.ts 的 createEnginePublicHost。共用现有 Vault、Dispatcher、TokenTable、GatewayTokens、KnowledgeAccessGate、插件状态和能力目录；接入真实生命周期、构建资源目录、Host/Web 版本。它提供 host.status/configure、access.keys.*、公开会话、WS、预览、传输及回调入口。桌面按 optional 启动；serve 按 required，在实际成功前不发 ready。生产启动依 program.md 的 #25/#24 顺序，私有 control 和插件协调就绪后才开启公开入口；异常启动与退出需回收本代监听、会话、控制口、写锁。
3. boot.ts:805 的 startEngineServer 与公开工厂共用一份 McpSessionResources、恢复存储/配额、Vault 实例、mcpSignal、真实 MCP 插件/监听状态和工具开放策略。将私有 server.mcpRegistry 登入 McpRegistries；公开工厂管理各公开代次的注册/注销。boot.ts:659 的 taskScanPrincipalCurrent 实际供 Automations 发生执行前复核，应查询双入口的活跃主体，保持非 MCP 主体原有检查。Tasks 领取的专用任务凭据仍由现行私有入口提供。避免因关闭公开代次而中断私有会话或重复 attach 装配。
4. boot.ts:909 的 startLocalControl 调用目前未传第五参。传入公开组合的 { host, keys }，以便 apps/cli/src/connect.ts 的 connectHostControl 和 commands/host.ts 真正通过同用户 Unix socket 查看/改配置和管理 Key。#21 08 的 Mail OAuth、附件、SSH 与 HomeCLI 公开会话/传输也应沿公开组合的 principal、callbackOrigin、handles、previews 与对应插件服务接入，归后续 boot 写者。

## 未运行，交 Lead

按 task03 约定未改 boot.ts、shell.spec.ts、workbench.tsx 或 Server 发行包工作流，未启动 E2E 或替代服务。须在 #24 07 交接、上述真实 boot 接线和 Web/桌面构建产物就绪后，在同一集成候选串行运行：

- tests/e2e/workflows/public-host-routing.spec.ts：「同端口与双 registry」「配置冲突与反代来源」。
- tests/e2e/workflows/headless-control.spec.ts：「同一 writer 和两种 Key」「远程 CLI 的回执与重定向」。

新旅程目前只有源码，真实产品启动、跨代任务主体、反代及桌面 attach 的整合结果待验。未运行全仓检查、全量套件、打包、安装包、截图或跨设备实测。请 Lead 验收后按项目约定回收或复用此检出。

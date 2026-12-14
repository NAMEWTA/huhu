# 01 受控启动与环境合并的局部验证

分支提交 `ed143ab3c021faac31ca648154d3ecc49ec2a38f` 已入集成历史。受控 Codex 先校验传入环境，再回读既有回执。Windows 与 POSIX 合并环境的大小写行为均有单测；Windows 分支在 Linux 上以平台参数执行。会话和启动请求 JSON 的断言覆盖普通环境样例值。

`pnpm exec vitest run plugins/homecli/test/sessions.test.ts` 为 64 项通过、1 项跳过。统一 HC 服务、移除双层 PTY、终端输出及下游调用仍待交付，本票尚未通过。详见[实施回执](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2df/report01.md)。

## 普通终端的真实 HC 重连

`cbd81862` 已向内部消费者提供普通本机 Shell 的 `homecliTerminal.launch`，工作台调用复用同一入口。两份定向测试共 81/81 通过。Linux 上经私有 HC 实例创建真实 Shell，按会话绑定读取普通输出、断开并重新建立 SessionsService 后仍能读回，重放同一请求取得原会话；该实例已停止。另验了错误归属、代次变化及参数拒绝。[入口与证据](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2df/report03.md)

该实现覆盖普通本机终端。使用加密变量的终端、向外部工具返回受保护凭据、无人值守终端迁移及旧 helper 清理仍未通过原规格验收。

## 桌面普通环境配置

`8445fb04` 让桌面启动和分栏启动接受普通环境配置的 ID 与修订，系统将普通值直接传给 HC。私有 HC 夹具读回测试主题字符串，定向能力测试 16/16。Lead 在集成提交 `6caca673` 上另跑 sessions.test.ts，67/67 通过。桌面菜单接线另列在 03。[实现及命令](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dx/report01.md) · [会话回归](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ordinary-env-sessions.log)

## 12 月 10 日按用户定案复验

`170ca7ae3` 删除专用凭据启动与嵌套 PTY。普通启动环境按修订读写，真实 Core 恢复和会话输出见 [工具与真实 HC 16/16](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ordinary-only-tools-live.log)、[会话 43 通过、1 跳过](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ordinary-only-sessions.log)。

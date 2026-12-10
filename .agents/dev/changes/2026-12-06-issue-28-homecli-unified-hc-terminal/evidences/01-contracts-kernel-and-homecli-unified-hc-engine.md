# 01 受控启动与环境合并的局部验证

分支提交 `ed143ab3c021faac31ca648154d3ecc49ec2a38f` 已入集成历史。受控 Codex 先校验传入环境，再回读既有回执。Windows 与 POSIX 合并环境的大小写行为均有单测；Windows 分支在 Linux 上以平台参数执行。会话和启动请求 JSON 的断言覆盖普通环境样例值。

`pnpm exec vitest run plugins/homecli/test/sessions.test.ts` 为 64 项通过、1 项跳过。统一 HC 服务、移除双层 PTY、终端输出及下游调用仍待交付，本票尚未通过。详见[实施回执](../../../../system/herdr-core/2026-12-10-seven-change-release/t2df/report01.md)。

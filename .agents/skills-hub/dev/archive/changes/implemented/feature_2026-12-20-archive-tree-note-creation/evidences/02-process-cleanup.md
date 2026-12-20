# MCP 关闭路径

[macOS 分支检查](https://github.com/NAMEWTA/huhu/actions/runs/50613896855/job/156176322509) 的 4496 项断言通过、83 项跳过。命令面板 18 项已通过，Vitest 仍捕获一处未处理的拒绝。调用栈位于 MCP 初始化失败后由 SDK 发起的异步关闭，系统在进程组状态探测时返回 EPERM。此时管道与解码缓冲区的清理被中断。

只调整非 Windows 的本地 stdio 传输。保留进程组及辅助进程回收。组已不存在就停止发信号，权限不足时只报告固定文案和错误码，不输出进程参数。读写管道与解码状态均须清理。仍在运行的组保留 200 毫秒退出期限。远端来源、Windows 传输、工具授权与凭据策略不变。

Windows 本机依次验证以下范围。

- `pnpm exec vitest run plugins/mcp/test/stdio.test.ts` 使用模拟进程组，不向真实进程发信号。修正前 1 项通过、2 项失败，复现 EPERM 导致关闭拒绝以及报告组不存在后仍触发 SIGKILL。修正后 3 项全部通过。
- `pnpm exec vitest run plugins/mcp/test/mcp-sources.test.ts` 先按用例名选中挂起来源和版本不兼容场景，2 项均通过。运行整个文件时两项回环 OAuth 用例首次失败，分别报告 bad port 和未提供客户端注册。同一工作区未改代码复测 27 项均通过。未把该次重试视为 OAuth 问题已修复。
- `pnpm --filter @huhu/plugin-mcp typecheck` 及定向 oxlint 通过。真实 macOS 结果与模拟测试分开记录。

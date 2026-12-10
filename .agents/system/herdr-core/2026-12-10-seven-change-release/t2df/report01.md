# #28 01 执行回执

状态为部分交付，整票阻塞。Lead t2dd，worker t2df，派发单 task01.md。

## 交付

工作分支 `batch/seven-homecli`，提交 `ed143ab3c021faac31ca648154d3ecc49ec2a38f`。工作树为 `/home/wta/projects/huhu/.agents/dev/worktree/four-issue-linux`。

- 受控 Codex 在查询已有启动回执前拒绝 env 和 environment。覆盖首次启动与重启后的重试，并验证合法重试保留原会话、Core 仅收到 ELECTRON_RUN_AS_NODE。
- 普通启动环境按平台规则合并。Windows 逐层按 ASCII 大小写覆盖并保留最后设置的拼写，POSIX 保留不同大小写键，空字符串可显式覆盖。环境选择类型归入 launch-environment.ts。
- 补测普通环境的示例值不会出现在 sessions JSON 或 launch-requests JSON。

## 验证

最终版本运行 `/tmp/huhu-seven-run 12 pnpm exec vitest run plugins/homecli/test/sessions.test.ts`，资源检查报告可用内存 26.8 GiB。64 项通过，1 项跳过，退出码 0。Windows 合并规则使用单元测试的平台参数验证，运行宿主为 Linux。`git diff --check` 通过。

## 阻塞与未运行项

票据要求撤除受保护输出的遮蔽与读取限制，允许外部 CLI/MCP 读取终端回显的解密凭据，包括 Engine 重启后重读。该凭据披露路径无法交付。统一 HC 后端、旧 PTY/helper 与旧能力移除、homecliTerminal 服务和外部网关的整票验收仍待完成。依赖票不能将本提交作为完整前置。

未运行 tool-exposure.test.ts、E2E、全仓类型检查、构建、打包和形式化检查。本票单测进程已退出，名额交还 Lead。

Lead 已核对 ed143ab3 的实现、测试和检出。接受上述局部交付，#28 01 仍缺统一后端服务、调用方交接及完整验收。

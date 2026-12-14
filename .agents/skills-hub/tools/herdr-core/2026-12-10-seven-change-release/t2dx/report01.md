# 派发回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release`
- terminal_address — `t2dx`
- task — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dx/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dx/report01.md`
- 业务验收报告 — [#28 01 分票证据](../../../../dev/archive/changes/implemented/refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/evidences/01-contracts-kernel-and-homecli-unified-hc-engine.md)
- 执行结果 — done，本回执涵盖普通环境引擎切片，#28 01 整票由 Lead 验收。

## 成果与运行指针

- 工作树 `/home/wta/projects/huhu/.agents/dev/worktree/seven-homecli-environment`，分支 `batch/seven-homecli-environment`。基线 `f6c41e2213d5184ffde6c3c3710c52e98e49eabc`，交付提交 `8445fb04eea66992cd311a611469ff5b9e29f013`，工作树干净。
- `homecli.sessions.launch` 与 `homecli.sessions.launchInWorkspace` 的桌面常规入口接收 `environment: { id, revision }`，按请求的 provider 校验配置。普通环境无需预览或审批令牌，复用现有平台合并规则并将值交给 HC `terminal.run`。提交前复核配置版本。常规启动的会话与请求回执只绑定选择身份和变量名，配置值不进入静态回执或会话视图。
- 同请求重放核对原会话。同一 `requestId` 换 profile 或 revision 返回 `IDEMPOTENCY_MISMATCH`。Web、CLI、MCP 通过两条常规能力指定环境时返回 `PERMISSION_DENIED`。受控 Codex 继续拒绝环境注入，含 `protectedNames` 的配置仍由既有受保护启动路径处理。
- 经 Lead 的串行资源入口执行 `/tmp/huhu-seven-run 12 env HUHU_HOMECLI_HC_BIN=/home/wta/.local/bin/hc pnpm exec vitest run plugins/homecli/test/tool-exposure.test.ts`。启动时可用内存 26.4 GiB，退出码 0，16/16 通过。覆盖桌面默认 Shell、通过既有 resolver 启动的工作区 Claude、重放和配置冲突、外部调用拒绝、静态回执。真实私有 HC 0.1.22 的桌面 Shell 用例只传入合成界面主题，按标签查到原生 `sh`，读到主题值，重放返回同一终端。测试关闭了私有 Core，Herdr 测试终端 `t2dy` 已回收。`git diff --cached --check` 通过。

## 阻碍与接续

- 本切片无阻碍。#28 03 负责把桌面启动菜单的普通配置选择接到上述入口。工作区 Agent 已验证桌面能力及 HC RPC 载荷，真实私有 HC 用例覆盖 Shell。
- 未运行 `sessions.test.ts`、桌面 UI / E2E、全仓类型检查与 lint、全量测试、构建或打包。受控 Codex 的专用回归由 Lead 随后核验。

## Lead 验收

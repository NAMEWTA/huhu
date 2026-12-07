# 05 文档、`huhu-guide` 与 MCP 接入指南对齐

规格：[spec.md](../spec.md)（[S08](../spec.md#s08-界面climcp-与产品文档收拢d03-d09-d11)；承担 Issue #28 实施范围 #2 的产品文档与 `huhu-guide` 交付） · 决策：[D02, D03, D04, D09, D11](../decisions.md)
父项：`【HomeCLI 架构重构】统一由 Herdr Core 托管终端，移除嵌套 PTY 与终端输出遮蔽`（[NAMEWTA/huhu#28](https://github.com/NAMEWTA/huhu/issues/28) · 本地快照 [source/github-com-NAMEWTA-huhu-28.md](../source/github-com-NAMEWTA-huhu-28.md)）
共享上下文：[plan.md](../plan.md) · [spec.md §S02–S08](../spec.md) · [research.md §4.2](../research.md#42-climcp-与产品文档)
交付：更新 `README.md`、`docs/mcp.md` 与 `skills/huhu-guide/`（随 `huhu --skill` 与 Vault 同步分发），清除 Go 1.26 / `native/agent-pty` / `"使用启动环境…"` 过时指引，并清晰、准确地说明 HomeCLI 统一由 Herdr Core 托管后的**交互输入、启动环境、无人值守**三种使用方式、明文终端语义以及 MCP 网关权限边界。
直接依赖：
- Wave 5 完成并锁定 D07 词表，按最终 Host/插件状态与自动化计划术语编写，对应 UI08 负责插件作者文档。
- [01 合约、内核与 HomeCLI 统一 HC 引擎](01-contracts-kernel-and-homecli-unified-hc-engine.md)：必需产物为最终保留与移除的 `homecli.*` / `automations.*` 能力名称及行为。
- [03 HomeCLI 工作台 UI 收拢](03-homecli-workbench-ui-convergence.md)：必需产物为最终 `LaunchMenu.tsx` 与 `AgentEnvironmentSettings.tsx` 的实际界面文案，确保文档操作步骤与真实工作台逐词一致。
边界：
- **唯一写入责任**：`README.md`、`docs/mcp.md`、`skills/huhu-guide/{SKILL.md, references/cli.md, references/mcp.md}`。
- **不得修改**：`docs/upstream/ledger.md` 与 `THIRD_PARTY_NOTICES.md`（归 `04`）；`.agents/dev/notes/**` 与 `.agents/dev/context/environment.md`（归 `08` 收尾期，避免验收完成前提前改写长期背景）。
- **必须保留的边界**：`docs/mcp.md:33-40` 受控 Task 使用任务授权章节、`skills/huhu-guide/` 的 `huhu --skill` 打包约定与其余插件指南段落。
当前代码指针（观察于 `main@b2b1352bc76212720dec2f827bd1ed6a25b6e602`，实施前复核最新代码）：
- `README.md:53,60,80`
- `docs/mcp.md:19-40`
- `skills/huhu-guide/SKILL.md:1-31`
- `skills/huhu-guide/references/cli.md:40-43`
- `skills/huhu-guide/references/mcp.md:1-39`
- 离线消费入口验证点：`packages/vault/src/bundled-skills.ts:132-142`（`guideManual`）与 `apps/cli/src/main.ts:17-29`（`huhu --skill`）

## 实施要点

1. **`README.md`**：
   - 删除 L53 的 Go 1.26+ 构建前提、L60 的 `native/agent-pty/build.sh` 说明与 L80 的 `native/` 目录表项，核对全文无 `agent-pty` / Go 残留。
2. **`docs/mcp.md`**：
   - 重写 `### Codex 交互会话`（L20-32）：移除 `"使用启动环境…"` 独立弹窗指引，改为与 `03` 落地一致的「启动菜单 → 启动选项 → 启动环境」操作步骤；
   - 明确分节或分条说明三种方式：
     1. **交互输入**：手工键入或粘贴内容（含密钥）直接交付原生 CLI，遵循程序自身回显/关回显行为；
     2. **启动环境**：在桌面「智能体设置 → 启动环境」配置普通变量与本机加密变量，桌面启动菜单选中后按原值作为目标进程环境变量直传 HC（说明程序主动回显会出现在 HC 屏幕/历史，传入的环境变量亦可能随 HC 重启状态保存；外部工具不能绕过桌面直接指定启动环境）；
     3. **无人值守**：自动化终端规则在执行时解析本机配置变量并直接由 HC 非交互执行；外部 CLI/MCP 通过桌面批准的 `automations.terminal.external.*` 执行与轮换变量；
   - 明确 MCP 网关权限边界：`homecli.sessions.output` 仅在网关显式开放且会话绑定核对通过时返回 HC 屏幕与历史明文，未开放时返回 `CAPABILITY_NOT_EXPOSED`；保持 L33-40 受控 Task 任务授权章节不变。
3. **`skills/huhu-guide/`**：
   - 扩展 `references/cli.md` 的 `## homecli 工作台`（L40-43）与 `references/mcp.md`，覆盖上述三种方式、统一能力名（`homecli.sessions.launch` / `launchInWorkspace` / `output`，不再提 `launchProtected` / `environments.preview`）、外部 `hc` worker 可被工作台发现、以及明文输出与重启可重读语义；
   - 在 `SKILL.md` 补充简短导航指针，确保与 L28 的通用安全提示（不在命令参数、日志或 Markdown 中手写明文密钥）无语义冲突。

## 验收

- [ ] `README.md` 不含 Go 1.26、`native/agent-pty` 或 `native/` 目录条目 → 全文核对确认。
- [ ] `docs/mcp.md` 与 `skills/huhu-guide/{SKILL.md, references/cli.md, references/mcp.md}` 均准确覆盖**交互输入、启动环境、无人值守**三种方式、明文终端语义、已统一的能力名称与 MCP 网关边界，且不含 `"使用启动环境…"`、`launchProtected`、`environments.preview` 或 `***` 遮蔽过时描述 → 逐文件核对确认。
- [ ] 核对 `packages/vault/test/` 中针对内置技能包读取的现有单测通过（确保 `skills/huhu-guide/` 格式与引用无误）。

## 验证入口

运行位置：本票 worktree 仓库根（启动前核对 `MemAvailable ≥ 12 GiB`）：
- `rg -n "agent-pty|launchProtected|environments\.preview|使用启动环境" README.md docs/mcp.md skills/huhu-guide/`（期望 0 命中）
- 核对 bundled-skills 相关定向单测（如 `pnpm exec vitest run packages/vault/test/bundled-skills.test.ts`，实施前先确认测试文件名）。

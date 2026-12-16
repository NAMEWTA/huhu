# Topic: 2026-12-16-v008-ci-fixes

- **主题**：修复 v0.0.8 发行工作流（`49776432636`）与普通 CI（`49776420520`）的全部失败项（11 份单测 / 68 条 Linux 失败、Windows/macOS 打包后 E2E 第 5 项、Ubuntu Knip 3 份助手入口）
- **共享根绝对路径**：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-v008-ci-fixes`
- **Lead 侧 Core 连接上下文**：本机默认 Herdr Core（Windows，`D:\Document\code\huhu`）
- **Lead 身份与收件方式**：外部 Lead（Antigravity CLI 会话 `e7edee48-9baa-4254-acd9-8052f6f1498f`），通过 `hc get`/`hc read` 与共享根下各终端目录的 `reportNN.md` 验收。
- **团队配置**：`.agents/skills-hub/dev/context/team/huhu-development-gpt.md`（全 GPT，实施者 `Codex gpt-6.3-astra` `high`，独立审查员 `Codex gpt-6.3-astra` `medium`）
- **基线提交**：`ae4487b8f66fe8e6bdb9b00fe936742b9646987a`（产品实现 `0ab3f4b0561c5dcb68160c08942d1e4143b787f5`）
- **相关参考**：
  - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/evidence.md`
  - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/retrospective.md`
  - `.agents/skills-hub/dev/notes/errors/release-and-acceptance-pitfalls.md#dispatch-checks`
  - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/spec.md`

## 分片与写入边界（严格互不重叠）

| 终端 | 名称 | 归属写入范围 |
|---|---|---|
| `t1g7` | `codex-fix-homecli-drivers` | `knip.json`、`plugins/homecli/src/engine/{claude,pi,agy}-dispatch.{ts,cjs}` 及 `plugins/homecli/test/{claude,pi,agy}-dispatch.test.ts` |
| `t1g8` | `codex-fix-dispatch-targets` | `plugins/tasks/src/engine/agent-dispatch-executor.ts`、`plugins/tasks/test/agent-dispatch-executor.test.ts`、`plugins/tasks/src/ui/TaskEditor.tsx`、`plugins/tasks/test/tasks-module.test.tsx`、`plugins/homecli/src/engine/{dispatch,sessions}.ts`、`plugins/homecli/src/shared/catalog.ts`、`apps/engine/test/task-dispatch.live.test.ts`、`tests/e2e/packaged/packaged.spec.ts` |
| `t1g9` | `codex-fix-automations-ssh` | `plugins/automations/test/{cron-presets.test.ts,runs-panel.test.tsx}`、`plugins/ssh/test/{host-sidebar.test.tsx,public-resources.engine.test.ts}`（以及确有回归时的对应实现） |
| `t1gb` | `codex-fix-engine-mail` | `apps/engine/test/engine.test.ts`、`plugins/notes/src/engine/{service,vault-path}.ts`（若确需修改）、`plugins/mail/test/tool-exposure.test.ts` |

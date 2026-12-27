# 02 新建 `packages/agent-surface` 共享门面

规格：[spec.md](../spec.md#场景-1双注册表隔离与预设包授权) · [design.md](../design.md#用法-3内置插件开发者注册接口编译期隔离防错)
共享上下文：[plan.md](../plan.md) · 本包为 `/mcp` 与 `apps/cli` 共同复用的唯一粗粒度 AI 门面层，C3 与 C4 落地后直接将各自领域工具切入本包对应文件。
交付：新建 `@huhu/agent-surface` 工作区包，实现 4 个场景预设定义、统一输出字符预算截断与脱敏守卫 `budget.ts`、核心粗粒度工具集，并在 `apps/engine/src/boot.ts` 完成装配。
直接依赖：[01](01-dual-registry-separation-and-agent-access-policy.md) 的 `AgentToolRegistry` 与 `AgentToolContract`。
边界：独占写入 `packages/agent-surface/*`、更新 `pnpm-workspace.yaml` / `tsconfig.json` 与 `apps/engine/src/boot-agent-gateway.ts`。
当前代码指针：
- 已有：`apps/engine/src/boot.ts`、`apps/engine/src/boot-gateway.ts`、`pnpm-workspace.yaml`（观察于 `ea1aabcba`，2026-12-27）
- 拟新增：`packages/agent-surface/package.json`、`packages/agent-surface/src/{index,budget,presets}.ts`、`packages/agent-surface/src/tools/{vault,notes,memory,tasks,automations,sessions}.ts`、`apps/engine/src/boot-agent-gateway.ts`

## 实施要点
- `budget.ts`：统一将所有文本/列表输出裁剪在工具声明的 `maxOutputChars`（默认 16,000 字符）内，超限时附 `truncated: true` 与精确续读提示（如 `nextLine` / `nextOffset`），并过滤敏感凭据回显。
- `presets.ts`：精确映射三个预设与工具闭包（含 `companions` 校验）：
  - `readonly-knowledge`（≤4）：`vault_info`、`notes_search`、`notes_read`、`memory_search`；
  - `personal-assistant`（≤8）：追加 `notes_write`、`memory_add`、`tasks_list`、`tasks_upsert`；
  - `dev-workbench`（≤14）：追加 `memory_grep`、`memory_context`、`tasks_dispatch`、`automations_list`、`automations_run`、`sessions_list`、`sessions_interact`（按实际启用插件动态过滤）。
- 每个门面工具在 Engine 进程内 1 次编排完成多步底层服务调用（如 `notes_write` 整合 create/replace/append/patch_frontmatter + 修订冲突可读 Diff；`tasks_upsert` 整合建改完 + 预警披露），彻底消除外部调用多轮 RTT 与手工传多 epoch 仪式。
- 明确不包含任何 SSH 256KiB 分块上传或外部 MCP 管理工具。

## 验收
- [ ] `readonly-knowledge`、`personal-assistant`、`dev-workbench` 三个预设的工具数与总 JSON Schema Token 预算（`personal-assistant < 3,500 tokens`）通过自动化门禁单测。
- [ ] `notes_write` 支持 `create / replace / append / patch_frontmatter`，并发修订冲突返回可读差异且带相同 `intentKey` 重试只写入一次。
- [ ] `budget.ts` 对 64 KB 长笔记自动截断在上限内并给出精确行区间续读参数，不打爆上下文。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run packages/agent-surface/test/agent-surface.test.ts`、`pnpm exec vitest run packages/agent-surface/test/schema-budget.test.ts`。

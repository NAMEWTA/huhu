# task01.md Issue #24 接续完成架构方案、正式规格与垂直切片实施计划（全 GPT 额度兜底接任）

Lead 发布前填完整，确认各绝对路径在相应执行环境中可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs`
- topic — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md`
- manifest — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/manifest.tsv`
- terminal_address — `t2cm`
- 身份核对 — 主机 `wta-ubuntu`，本机默认 Herdr Core（`hc 0.1.22`），worker 进程 `HC_TERMINAL_ID=t2cm`
- 当前任务 — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cm/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cm/report01.md`
- 业务票据和验收 — 无（当前为文档准备阶段，不预建 `evidences/` 报告）
- Lead 回告方式 — `hc send t2c8 "<回执路径与简短结果>"`
- 工作目录 — `/home/wta/projects/huhu`
- 接续依据 — 接替因 Claude Pro 周额度耗尽而阻塞回收的 `t2ch`（参见 `t2ch/task01.md` 与 `topic.md` 交接记录）。`t2ch` 已完整落盘 `decisions.md`（34.8 KB，含 D01–D14），**严禁丢弃或推翻重做，请完整通读并严格沿用其中的 D01–D14 决定与任务文件名**。

## 目标与输入

作为全 GPT 团队兜底架构角色（`gpt-6.2-astra` max，按 `.agents/dev/context/team/huhu-development-gpt.md`），无缝接续完成 Change `.agents/dev/changes/2026-12-05-issue-24-automations-refactor/` 的剩余文档：`design.md`、`spec.md`、`tasks/01-*.md` … `tasks/09-*.md`、`plan.md`，并更新 `brief.md` 链接。**本任务仅写文档，严禁修改任何源码、测试、配置或依赖，严禁创建 `evidences/` 占位报告或 `evidence.md`，严禁派发子 Agent，严禁运行构建或测试。**

必读输入：
1. `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md`（含八项跨 Change 契约与交接说明）
2. `/home/wta/projects/huhu/AGENTS.md`
3. `/home/wta/projects/huhu/.agents/skills/dev-huhu-mode/SKILL.md`
4. `/home/wta/projects/huhu/.agents/skills/dev-architecture/SKILL.md` 及 `references/rationale-template.md`
5. `/home/wta/projects/huhu/.agents/skills/dev-spec/SKILL.md` 及 `references/spec-template.md`
6. `/home/wta/projects/huhu/.agents/skills/dev-plan/SKILL.md`、`references/plan-template.md`、`references/plan-review.md`
7. 本 Change 已有材料（必须全部通读）：
   - `.agents/dev/changes/2026-12-05-issue-24-automations-refactor/source/issue-24.md`
   - `.agents/dev/changes/2026-12-05-issue-24-automations-refactor/brief.md`
   - `.agents/dev/changes/2026-12-05-issue-24-automations-refactor/research.md`
   - `.agents/dev/changes/2026-12-05-issue-24-automations-refactor/reuse.md`
   - `.agents/dev/changes/2026-12-05-issue-24-automations-refactor/decisions.md`（**Opus 已定案 D01–D14**）

必须严格沿用的既有票据文件名（已被 `decisions.md` 链接）：
1. `tasks/01-contracts-policy-engine.md`
2. `tasks/02-registry-builtin-plan-store.md`
3. `tasks/03-clock-journal-recovery.md`
4. `tasks/04-tasks-chain.md`
5. `tasks/05-mail-chain.md`
6. `tasks/06-remaining-consumers.md`
7. `tasks/07-legacy-removal-and-lint-gate.md`
8. `tasks/08-workbench-ui-and-source-views.md`（须明确标明 `dev-prototype` 交互原型确认前置与 `zh-modern-web-guidance`）
9. `tasks/09-registration-scale-e2e.md`

交付要求：
1. **`design.md`**（按 `dev-architecture/references/rationale-template.md`）：
   - 问题与约束 → 调用者视角真实用法（① 业务插件注册 `registerAction` + `ensureBuiltin`；② 工作台/CLI/MCP 调用 `preview`/`createUser`/`update`/`runNow`/`history`；③ Personal Bot #23 未来每对象确保内置计划的最小对接示例）→ 推荐形态（核心 TypeScript 契约、声明式参数 schema、内置默认值与用户覆盖分存模型、SQLite 计划索引与发生/效果表结构（满足 1,000 计划 × 100,000 发生分页性能）、三断点崩溃恢复状态机、#25 `plugin-disabled` 与 #21 `stablePrincipal` 契约衔接）→ 候选方案比较（至少 2 组结构不同的方案比较与深模块评价）→ 接受的权衡 → 开放问题与风险 → 下一步实现（指向 `tasks/01-contracts-policy-engine.md`）。
2. **`spec.md`**（按 `dev-spec/references/spec-template.md`）：
   - 完整对齐 `decisions.md`（D01–D14）与 `source/issue-24.md`，完整覆盖两类管理类型与来源正交、内置定义升级/恢复默认、字段级锁定与混合补丁整体拒绝、注册即接入零中心修改、统一工作台列表/详情/编辑/预览/立即运行、三条业务链（To Do 提醒、Tasks→homecli 模板每次一单、Mail 指定版本草稿一次性定时发信）、全部现役消费者迁移、时间/时区/DST/错过窗口/三断点恢复、1,000×100,000 规模基线、零兼容切换与 11 处旧读取器删除（含 `plugins/notes/src/engine/wiki/capabilities.ts`）、`lint-scheduling` 箭头函数门禁补强、UI 节（引用 T3 与 `dev-prototype` 前置）、现状证据（基线 `b391f0a6`）。
3. **`tasks/01-*.md` … `tasks/09-*.md`** 与 **`plan.md`**：
   - 先逐张写齐 9 张票（严格遵守 `decisions.md` D14 的整合分支与中间不可运行点说明，以及 `AGENTS.md` 测试分工），再通读组装 `plan.md`（含 DAG、写者边界、**原 Issue 8 大验收条款与全量消费者 100% 规格覆盖反查表**、整合与验证安排）。
4. **`brief.md`**：仅补入指向 `spec.md`、`decisions.md`、`design.md`、`plan.md` 的相对链接。
5. **检查 `decisions.md` 语法与链接**：如发现转义反引号等 Markdown 语法瑕疵顺手修复，确保全部链接与锚点有效。

## 读写范围与产物

- 可读范围 — `/home/wta/projects/huhu` 全仓只读、本协作目录
- 可写业务范围 — 仅允许写入 `.agents/dev/changes/2026-12-05-issue-24-automations-refactor/` 下的：
  - `design.md`
  - `spec.md`
  - `plan.md`
  - `tasks/01-contracts-policy-engine.md` … `tasks/09-registration-scale-e2e.md`
  - `brief.md`（补链接）
  - `decisions.md`（仅修语法或锚点链接错误，不改实质决定）
- 禁止改动 — 任何源码、测试、配置、依赖、其他 Change 目录、`source/`、`research.md`、`reuse.md`、`topic.md`、`manifest.tsv`、`task01.md`；禁止创建 `evidences/` 或 `evidence.md`
- 预期产物 — 完整齐备的 Change #24 全部文档集。

## 验收与验证

1. 交付前自行核对：全部 Markdown 相对链接与标题锚点可解析；9 张票在 `plan.md` 恰各出现一次且 DAG 拓扑无环；未创建 `evidences/` 或 `evidence.md`；`git diff` 为空（零源码改动）。
2. 发布回执并回告 Lead。

- 运行附件 — 无

## worker 执行约定

1. 读 topic 和 manifest，核对共享根、自身 `HC_TERMINAL_ID=t2cm` 与 manifest 当前行 `active`。
2. 在给定范围内写产物并完成链接与 DAG 自检。
3. 先写完整临时稿（`report01.md.tmp`），核对身份后用不覆盖目标的方式（`ln` + `rm`）发布终稿 `report01.md`。
4. 发布后执行 `hc send t2c8 "已完成 t2cm/task01.md，回执路径：/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cm/report01.md"`，然后等待 Lead 下一步指令。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs
- terminal_address — t2cm
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cm/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cm/report01.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<列出全部交付文件绝对路径、票据数、沿用的 Opus 决定、链接与 DAG 自检结论。>

## 阻碍与接续

<无阻碍写无；否则列出阻塞项与需用户确认项。>

## Lead 验收

<worker 留空。>
```

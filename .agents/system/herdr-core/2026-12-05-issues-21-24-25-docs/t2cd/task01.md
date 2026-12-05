# task01.md Issue #24 现状源码审计、上游复用核对与需求简报

Lead 发布前填完整，确认各绝对路径在相应执行环境中可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs`
- topic — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md`
- manifest — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/manifest.tsv`
- terminal_address — `t2cd`
- 身份核对 — 主机 `wta-ubuntu`，本机默认 Herdr Core（`hc 0.1.22`），worker 进程 `HC_TERMINAL_ID=t2cd`
- 当前任务 — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cd/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cd/report01.md`
- 业务票据和验收 — 无（当前为文档准备与调查阶段，不预建 `evidences/` 报告）
- Lead 回告方式 — `hc send t2c8 "<回执路径与简短结果>"`
- 工作目录 — `/home/wta/projects/huhu`
- 接续依据 — 无（首次派发）

## 目标与输入

为新建 Change `.agents/dev/changes/2026-12-05-issue-24-automations-refactor/` 完成全面、可核验的源码现状调查、上游复用台账与需求简报。**本任务仅写文档，严禁修改任何代码、测试、配置或依赖，严禁派发子 Agent，严禁运行构建或测试。**

必读输入：
1. `/home/wta/projects/huhu/AGENTS.md`（重点关注「未发布阶段：不做任何兼容」「强制执行复用优先原则」）
2. `/home/wta/projects/huhu/.agents/skills/dev-intake/SKILL.md` 及 `assets/brief.md`
3. `/home/wta/projects/huhu/.agents/skills/dev-huhu-mode/SKILL.md`
4. `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-24-automations-refactor/source/issue-24.md`
5. `/home/wta/projects/huhu/.agents/dev/notes/context/tasks-and-automations.md` 及 `notes/index.md` 中相关 context 笔记

必须实际读取并核实的源码与上游（当前 `main` HEAD 为 `b391f0a6993dc616db1ba985c9532411cac8a6f2`）：
- `packages/contracts/src/automation-plan.ts`、`packages/contracts/src/kinds/automation.ts` 及相关导出
- `plugins/automations/src/engine/` 全部核心文件（`index.ts`、`plans.ts`、`periodic-plans.ts`、`periodic-occurrences.ts`、`default-task-scan.ts`、`task-reminder-plans.ts`、`task-scan-occurrences.ts`、`task-scan-tools.ts` 及存储/SQLite/调度循环相关文件）
- `plugins/automations/src/ui/` 全部核心文件（`AutomationsModule.tsx`、`PlanDirectory.tsx`、`OccurrenceDetail.tsx`、规则/计划编辑器、过滤、模板等）
- 三条必跑真实业务链的现有对接代码：
  1. Tasks 提醒与任务页视图：`plugins/tasks/src/ui/TaskReminderPlans.tsx`、`plugins/automations/src/engine/task-reminder-plans.ts`、通知递送
  2. Tasks 扫描/模板派遣 → homecli：`plugins/automations/src/engine/task-scan-occurrences.ts`、`plugins/homecli/src/engine/dispatch-capabilities.ts`、`plugins/tasks/src/engine/result-delivery.ts`
  3. Mail 同步与 Outbox 定时发草稿：`plugins/mail/src/engine/sync-schedule.ts`、`drafts.ts`、`outbox.ts` 及草稿 UI 入口
- **全仓现役定时/周期消费者完整普查**：逐一核查 `mail`、`versioning`、`ssh`、`ledger`、`notes`、`tasks`、`homecli`、`inbox`、`safe`、`workbench`（含专注倒计时或后台维护），以及 `scripts/check-lint-rules.mjs`、`scripts/lint-scheduling.mjs` 中的调度门禁规则，给出每项消费路径的真实文件、现有触发方式、新版归类建议（`builtin` vs `user`）、固定/开放字段、恢复策略和领域回执。
- 跨 Change 耦合点核查：
  1. 与 #25（插件默认启停）：插件未启用/停用/恢复时，动作注册表与内置计划的状态流转与 `blocked / plugin-disabled` 语义。
  2. 与 #21（Web/H5 统一 Host）：`task-scan-occurrences.ts`、`task-scan-tools.ts` 中的 caller/subject 身份归属（需适配稳定 `[vaultInstance, "web", webKeyId]`），以及无浏览器在线时常驻 Engine 调度语义。
- 上游参考仓库：`temp/sources/orca` / `temp/sources/orca-latest`、`temp/sources/t3code-latest` / `temp/sources/t3code-pin-5c9b36d`（核对本地提交与 Issue #24 引用的固定提交差异；Cronicle 与 Kestra 如本地无克隆则诚实记录为仅依据 Issue #24 固定 URL 引用、未在本地源码复读）。
- 现有测试与 E2E：`tests/e2e/workflows/automation-center.spec.ts` 及 `plugins/automations` 下单测分布。

## 读写范围与产物

- 可读范围 — `/home/wta/projects/huhu` 全仓只读、`/home/wta/projects/huhu/temp/sources/`、`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/`
- 可写业务范围 — 仅允许写入以下三个文件：
  1. `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-24-automations-refactor/research.md`
  2. `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-24-automations-refactor/reuse.md`
  3. `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-24-automations-refactor/brief.md`
- 禁止改动 — 任何源代码、测试、配置文件、其他 Change 目录、`source/` 原始快照、`topic.md`、`manifest.tsv`、`task01.md`
- 预期产物 —
  1. `research.md`：Automations 引擎/存储/UI 现状审计、三条主链接口核查、全仓现役定时消费者全量普查表、跨 #25/#21 耦合清单、现有调度 lint 与测试盘点。
  2. `reuse.md`：复用优先台账（Huhu 现有模块 → `temp/sources` 本地已核实 Orca/T3Code 源码 → Issue #24 所列 Cronicle/Kestra 固定 URL 及本地核验状态）。
  3. `brief.md`：按 `dev-intake/assets/brief.md` 撰写的需求简报。

## 验收与验证

1. 三个文件均已落盘且使用简洁准确的中文，所有路径与符号按 `b391f0a6` 实际读取核实。
2. 现役消费者普查覆盖所有相关插件，明确区分现状与拟议分类，不虚构未读取的上游文件。
3. 文档内全部相对链接指向真实存在的文件（不对尚未创建的 `spec.md`/`plan.md` 写死链）。
4. `git status` 仅显示允许写入的文件变化，无任何源码改动。

- 运行附件 — 无

## worker 执行约定

1. 读 topic 和 manifest，核对实际 Core、Lead 侧共享根、完整地址与任务文件名。以目标机器及连接上下文核对自身 `HC_TERMINAL_ID`。
2. 先查准确的报告路径。已有身份匹配的终稿则仅回告路径；无终稿时，只有 manifest 当前行匹配且为 `active` 才开始。
3. 一个终端同时执行一项任务。
4. 在给定范围内写产物并核对链接与 `git status`。不改 topic、manifest、task 或其他目录。
5. 先写完整临时稿（如 `report01.md.tmp`）并核对身份，再用不覆盖目标的方式（`ln` + `rm`）发布终稿 `report01.md`。
6. 终稿发布后执行 `hc send t2c8 "已完成 t2cd/task01.md，回执路径：/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cd/report01.md"`，然后等待 Lead 下一步指令。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs
- terminal_address — t2cd
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cd/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cd/report01.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<列出交付文件绝对路径、观察基线 SHA、关键发现摘要（不超过 15 行）。>

## 阻碍与接续

<无阻碍写无；否则给出阻碍与恢复条件。>

## Lead 验收

<worker 留空。>
```

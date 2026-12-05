# task01.md Issue #25 接续完成正式规格与垂直切片实施计划（全 GPT 额度兜底接任）

Lead 发布前填完整，确认各绝对路径在相应执行环境中可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs`
- topic — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md`
- manifest — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/manifest.tsv`
- terminal_address — `t2ck`
- 身份核对 — 主机 `wta-ubuntu`，本机默认 Herdr Core（`hc 0.1.22`），worker 进程 `HC_TERMINAL_ID=t2ck`
- 当前任务 — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2ck/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2ck/report01.md`
- 业务票据和验收 — 无（当前为文档准备阶段，不预建 `evidences/` 报告）
- Lead 回告方式 — `hc send t2c8 "<回执路径与简短结果>"`
- 工作目录 — `/home/wta/projects/huhu`
- 接续依据 — 接替因 Claude Pro 周额度耗尽而阻塞回收的 `t2cg`（参见 `t2cg/task01.md` 与 `topic.md` 交接记录）。`t2cg` 已完整落盘 `decisions.md`（23.9 KB）与 `design.md`（17.7 KB），**严禁丢弃或推翻重做，请完整通读并严格沿用其中的编号、接口形状与任务文件名**。

## 目标与输入

作为全 GPT 团队兜底架构角色（`gpt-6.2-astra` max，按 `.agents/dev/context/team/huhu-development-gpt.md`），无缝接续完成 Change `.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/` 的剩余文档：`spec.md`、`tasks/01-*.md` … `tasks/07-*.md`、`plan.md`，并更新 `brief.md` 中的权威链接（如发现 `decisions.md`/`design.md` 有因工具转义残留的 `\` 反引号语法错误，顺手修复该转义符号，不改变架构实质）。**本任务仅写文档，严禁修改任何源码、测试、配置或依赖，严禁创建 `evidences/` 占位报告或 `evidence.md`，严禁派发子 Agent，严禁运行构建或测试。**

必读输入：
1. `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md`（含八项跨 Change 契约与交接说明）
2. `/home/wta/projects/huhu/AGENTS.md`
3. `/home/wta/projects/huhu/.agents/skills/dev-huhu-mode/SKILL.md`
4. `/home/wta/projects/huhu/.agents/skills/dev-spec/SKILL.md` 及 `references/spec-template.md`
5. `/home/wta/projects/huhu/.agents/skills/dev-plan/SKILL.md`、`references/plan-template.md`、`references/plan-review.md`
6. 本 Change 已有材料（必须全部通读）：
   - `.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/source/issue-25.md`
   - `.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/brief.md`
   - `.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/research.md`
   - `.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/reuse.md`
   - `.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/decisions.md`（**Opus 已定案**）
   - `.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/design.md`（**Opus 已定案**）

必须严格沿用的既有票据文件名（已被 `decisions.md` 与 `design.md` 链接）：
1. `tasks/01-manifest-default-contract.md`
2. `tasks/02-preferences-and-startup-reconcile.md`
3. `tasks/03-management-projection-and-dependencies.md`
4. `tasks/04-external-install-and-trust.md`
5. `tasks/05-plugin-center-prototype.md`（交付 `dev-prototype` 交互原型并获用户针对固定指纹确认的门禁票）
6. `tasks/06-plugin-center-ui.md`（依赖 05 确认原型 + `zh-modern-web-guidance`）
7. `tasks/07-fixtures-and-e2e-regression.md`

交付要求：
1. **`spec.md`**：按 `dev-spec` 模板与 `decisions.md`、`design.md` 完整编写，逐条对应 `decisions.md` 中的 D 编号与 K1/K2 确认开关；细化可勾选验收编号（如 `P01`…`P42`，与 `decisions.md` 引用的编号如 `P42` 严格一致！）；覆盖九格规则、非法清单诊断、发现/启动分离、按 Vault 覆盖与恢复默认、外部扩展安装保持关闭/信任/哈希/只读/回滚、硬依赖不绕过与手动启用确认、关闭后跨工作台/Engine/CLI/MCP/进程定时/Automations 可观察结果、全关可用性及现状证据（基线 `b391f0a6`）。
2. **`tasks/01-*.md` … `tasks/07-*.md`**：先逐张写齐 7 张独立票，严格遵循 `dev-plan/references/plan-template.md#单个切片`，含规格范围、共享上下文、交付、直接依赖（链接真实前置产物，无环）、边界（唯一写入范围）、当前代码指针、实施要点、可观察验收与验证入口（严守 `AGENTS.md` 测试分工：实施者单文件定向单测、E2E 只写不跑，Lead 串行跑 E2E/全量/视觉）。
3. **`plan.md`**：通读全部 7 张票后组装，包含目标、共享上下文、票据与依赖 DAG、接口约定与文件归属、**规格覆盖反查表（原 Issue 全部行为与验收 100% 映射，无遗漏）**、整合与验证边界。
4. **`brief.md`**：仅补入指向 `spec.md` 与 `decisions.md`（及 `design.md`、`plan.md`）的相对链接，不重写原简报事实。
5. **检查 `decisions.md` 与 `design.md` 的 Markdown 语法与链接**：确认无残余的错误转义反引号（如 `\` `），且其中全部相对链接（含 `#锚点` 与 `tasks/*.md`）均可解析。

## 读写范围与产物

- 可读范围 — `/home/wta/projects/huhu` 全仓只读、本协作目录
- 可写业务范围 — 仅允许写入 `.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/` 下的：
  - `spec.md`
  - `plan.md`
  - `tasks/01-manifest-default-contract.md` … `tasks/07-fixtures-and-e2e-regression.md`
  - `brief.md`（补链接）
  - `decisions.md`、`design.md`（仅修转义语法或锚点链接错误，不改实质决定）
- 禁止改动 — 任何源码、测试、配置、依赖、其他 Change 目录、`source/`、`research.md`、`reuse.md`、`topic.md`、`manifest.tsv`、`task01.md`；禁止创建 `evidences/` 或 `evidence.md`
- 预期产物 — 完整齐备的 Change #25 全部文档集。

## 验收与验证

1. 用只读脚本或逐项核对：全部 Markdown 相对链接和标题锚点可解析；7 张票在 `plan.md` 恰各出现一次且 DAG 拓扑无环；未创建 `evidences/` 或 `evidence.md`；`git diff` 为空（零源码改动）。
2. 发布回执并回告 Lead。

- 运行附件 — 无

## worker 执行约定

1. 读 topic 和 manifest，核对共享根、自身 `HC_TERMINAL_ID=t2ck` 与 manifest 当前行 `active`。
2. 在给定范围内写产物并完成链接与 DAG 自检。
3. 先写完整临时稿（`report01.md.tmp`），核对身份后用不覆盖目标的方式（`ln` + `rm`）发布终稿 `report01.md`。
4. 发布后执行 `hc send t2c8 "已完成 t2ck/task01.md，回执路径：/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2ck/report01.md"`，然后等待 Lead 下一步指令。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs
- terminal_address — t2ck
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2ck/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2ck/report01.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<列出全部交付文件绝对路径、票据数、沿用的 Opus 决定、链接与 DAG 自检结论。>

## 阻碍与接续

<无阻碍写无；否则列出阻塞项与需用户确认项。>

## Lead 验收

<worker 留空。>
```

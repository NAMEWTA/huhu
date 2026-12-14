# task01.md 全部 4 个 Change 实施前独立双轴审查（dev-review + plan-review）

Lead 发布前填完整，确认各绝对路径在相应执行环境中可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs`
- topic — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md`
- manifest — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/manifest.tsv`
- terminal_address — `t2cp`
- 身份核对 — 主机 `wta-ubuntu`，本机默认 Herdr Core（`hc 0.1.22`），worker 进程 `HC_TERMINAL_ID=t2cp`
- 当前任务 — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cp/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cp/report01.md`
- 业务票据和验收 — 无（实施前文档独立审查）
- Lead 回告方式 — `hc send t2c8 "<回执路径与简短结果>"`
- 工作目录 — `/home/wta/projects/huhu`
- 接续依据 — 承接 Wave 1（`t2cc`/`t2cd`/`t2cf`）、Wave 2（`t2cg`/`t2ch`/`t2cj` Opus 决策与 `t2ck`/`t2cm`/`t2cn` Astra 接续规格计划）以及 Lead 撰写的批次计划 `program.md`

## 目标与输入

作为独立审查者（Codex `gpt-6.2-sol` high，按 `.agents/dev/context/team/huhu-development.md`「Diff 审查」与 `.agents/skills/dev-review/SKILL.md` + `.agents/skills/dev-plan/references/plan-review.md`），对以下四个新建活跃 Change 执行全面、严格、只读的实施前双轴审查，并将审查报告写入 `.agents/dev/changes/2026-12-05-program-issues-21-24-25/review.md`。

被审对象（基线 `main@b391f0a6993dc616db1ba985c9532411cac8a6f2`，零源码改动）：
1. `.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/`（7 张票）
2. `.agents/dev/changes/2026-12-05-issue-24-automations-refactor/`（9 张票）
3. `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/`（10 张票）
4. `.agents/dev/changes/2026-12-05-program-issues-21-24-25/program.md`

必读技能与约束：
1. `/home/wta/projects/huhu/AGENTS.md`
2. `/home/wta/projects/huhu/.agents/skills/dev-review/SKILL.md`
3. `/home/wta/projects/huhu/.agents/skills/dev-plan/references/plan-review.md`
4. `/home/wta/projects/huhu/.agents/skills/dev-huhu-mode/SKILL.md`
5. `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md`
6. 参考既有审查报告风格：`.agents/dev/archive/changes/implemented/feature_2026-11-30-program-workbench-wave/review.md`

必须执行的审查维度：
1. **轴一：规格忠实度与跨 Change 一致性**：
   - 对照三份 `source/issue-{21,24,25}.md` 原文，核查是否遗漏行为要求、验收项或擅自引入范围外功能。
   - 核查四个 Change 之间的跨 Change 接口是否 100% 自洽，尤其：
     - `apps/engine/src/boot.ts` 启动顺序与唯一写者交接（#25 → #24 → #21）
     - `stablePrincipal(caller, subject)` 签名、文件归属与 #21 `01` vs #24 `04` 的先后安排
     - 统一原因词表（`plugin-disabled` 与 `plugins.list` 8+2 个 `reasonCode`）在 #25、#24、#21 中是否完全一致
     - 11 个内置插件默认启停矩阵（#25 K2）在 #24、#21、`program.md` 中的表述是否一致
     - `contributions.ts` / `PluginFilter` / `packages/workbench-app` 迁移与 `web-share.spec.ts` → `web-host.spec.ts` 归属是否冲突
     - `AGENTS.md`「未发布阶段不做兼容」在 #25 K1/D01、#24 D02/D13、#21 D02 中的冲突标注与处理是否一致
2. **轴二：项目规范、代码真实性与文档结构校验**：
   - 程序化扫描四个 Change 全部 Markdown 文件（以及 `topic.md`）中的**每一处本地相对链接与 `#锚点`**，报告任何断链或无效锚点。
   - 程序化校验三个成员 Change 各自的 `tasks/*.md` ↔ `plan.md` 1:1 映射与 DAG 拓扑无环，以及 `program.md` 跨 Change 依赖无环。
   - 运行 `node .agents/skills/dev-verify/scripts/check-evidence.mjs` 分别检查三个成员 Change，并核对无 `evidences/` 占位报告、无 `evidence.md`、`git diff` 为空（零源码改动）。
   - 抽查关键仓内路径与符号在 `main@b391f0a6` 的真实存在性（区分「现状证据」与「拟新增文件」），检查是否存在把上游路径误当仓内路径或把未核验提交（Magpie `a8371c0b`、Orca `272f5641`、T3Code `6a00740f`、Cronicle、Kestra）写成“已本地核验”的失实表述。
   - 核查 UI 原型门禁（`dev-prototype`）、`zh-modern-web-guidance`、T3 设计系统复用、以及 `AGENTS.md` 资源与测试分工是否准确落入对应票据与计划。
   - 诚实注明审查独立性局限：Wave 2 接续文档由 Codex `gpt-6.2-astra` 撰写（因 Claude Pro 周额度耗尽而触发 `huhu-development-gpt.md` 兜底），本次审查由同家族 Codex `gpt-6.2-sol` 执行（对 Wave 1 Haiku 与 Opus 决策/设计部分为跨家族，对 Wave 2 接续部分为同家族独立会话）。

报告结构要求（`.agents/dev/changes/2026-12-05-program-issues-21-24-25/review.md`）：
- 审查范围、基线与独立性说明
- 程序化核验汇总表（链接/锚点数、票据数、DAG、`check-evidence.mjs`、`git diff`、代码路径抽查）
- **发现清单**（严格分为：`阻塞缺陷 Blocking`、`建议修订 Non-blocking`、`待用户确认项`、`未运行与未验证项`；每条必须含准确文件路径、行号/章节、问题描述与具体修复建议；若某类为 0 条明确写“无”）
- 结论（`通过` / `修订阻塞缺陷后通过`）

## 读写范围与产物

- 可读范围 — `/home/wta/projects/huhu` 全仓只读、本协作目录
- 可写业务范围 — **仅允许写入以下两个文件**：
  1. `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-program-issues-21-24-25/review.md`
  2. `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cp/report01.md`
- 禁止改动 — 严禁修改任何被审文档、源码、测试、配置、依赖、`topic.md`、`manifest.tsv`、`task01.md`；严禁派发子 Agent；严禁运行构建、单测、E2E 或全仓类型检查
- 预期产物 — 客观、有据可查、按严重度分级的 `review.md` 与规范回执 `report01.md`。

## 验收与验证

1. 所有发现均有精确文件路径和实查依据，不凭印象断言。
2. `git status` 仅新增 `review.md` 与 `t2cp/report01.md`，未改动任何被审文件或源码。
3. 发布回执并回告 Lead。

- 运行附件 — 无

## worker 执行约定

1. 读 topic 和 manifest，核对共享根、自身 `HC_TERMINAL_ID=t2cp` 与 manifest 当前行 `active`。
2. 在给定范围内只读核验并写 `review.md`。
3. 先写完整临时稿（`report01.md.tmp`），核对身份后用不覆盖目标的方式（`ln` + `rm`）发布终稿 `report01.md`。
4. 发布后执行 `hc send t2c8 "已完成 t2cp/task01.md，回执路径：/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cp/report01.md"`，然后等待 Lead 下一步指令。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs
- terminal_address — t2cp
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cp/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cp/report01.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<列出 review.md 绝对路径、程序化校验计数、阻塞与非阻塞发现数、总体结论。>

## 阻碍与接续

<无阻碍写无；否则列出阻塞项。>

## Lead 验收

<worker 留空。>
```

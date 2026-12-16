# 2026-12-16 工作台 UX 全面优化、去冗余与缺陷修复（设计/方案/原型阶段）

## 目标与验收

- 目标 — 基于用户 2026-12-16 提交的 19 张实机批注截图（留存于 `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/source/`），由 `Codex-gpt-6.3-astra-max` 在不修改任何业务生产代码的前提下，完成整套 Change 文档（`brief.md`、`audit.md`、`decisions.md`、`design.md`、`spec.md`、`plan.md`、`tasks/*.md`、`prototype-review.md`）以及高保真可交互本地 HTML 原型（`prototype/`），随后由 Lead 进行最终审美 UI/UX 与方案终审、浏览器实测调整并交付用户。
- 验收 —
  1. 19 张截图（S00–S18）全部逐条覆盖、无遗漏，且延伸完成全仓同类系统性设计缺陷巡检。
  2. Orca（`temp/sources/orca` @ `f4cacbba06cf64c1c922c9570756f008156562b0`）的字号、层级与右侧工具抽屉设计经源码核对并给明固定提交引用。
  3. Agent CLI 派发失败（`target_unsupported` / 无法到达 Home CLI）与 Pi 会话条无法关闭（S08/S11）有真实源码根因与完整技术修复方案。
  4. 收件箱（Inbox）彻底删除遵循「未发布阶段零兼容」原则，影响面盘点完整。
  5. `prototype/index.html` 可离线直接打开，视觉审美克制精致、高信息密度、主题与 Huhu 一致、全部核心交互真实可操作，通过无头浏览器实测与指纹计算。
  6. 仓库业务代码零改动（`git status` 仅新增本次 Change 与 Herdr Core 协作记录）。
- 约束 — **先不开发**：严格禁止修改 `packages/`、`plugins/`、`apps/`、`scripts/`、`tests/`、`skills/` 等任何生产代码或测试文件；仅可写入 `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/` 与本协作回执路径。

## 共享位置与负责人

- Lead — Antigravity（外部 Lead，无 `HC_TERMINAL_ID`；通过 `hc wait t1g0`、`hc read t1g0` 与读取回执文件验收）
- Core 连接 — 本机 Windows 全局 `herdr-core`（`hc 0.1.23`，默认本地上下文）
- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-workbench-ux-overhaul`
- 目录规则 — `encodeURIComponent(terminal_address)`（`t1g0` → `t1g0`）
- 协调项目根 — `D:\Document\code\huhu`；所属 Change：`.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul`
- 路径及身份核对 — 本机 Windows 同根布局，Lead 与 worker 共用 `D:\Document\code\huhu`；worker 终端地址 `t1g0`（name: `codex-ux-overhaul`，模型 `gpt-6.3-astra`，推理强度 `max`）。

## 决定与交接

- 2026-12-16 13:28：Lead 已将用户 19 张源截图复制到 Change 的 `source/screenshots/` 并建立逐字台账 `source/feedback-index.md`；已将 Orca 参考源码浅克隆到 `temp/sources/orca`（`f4cacbba06cf64c1c922c9570756f008156562b0`）；已执行 `zh-modern-web-guidance` 检索并汇总现代 Web 约束至 `task01.md`。
- 2026-12-16 13:29：启动空闲 Codex worker `t1g0`，派发 `task01.md` 撰写完整 Change 文档与交互原型。
- 2026-12-16 14:35：验收通过 `t1g0/report01.md`，Lead 完成逐屏审美与交互微调并复算最终原型指纹 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`，同步 `plan.md` / `prototype-review.md` / `tasks/*.md`，更新 `manifest.tsv` 为 `done` 并回收临时 worker `t1g0`。

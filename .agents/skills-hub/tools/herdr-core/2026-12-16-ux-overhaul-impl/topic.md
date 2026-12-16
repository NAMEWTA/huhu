# 2026-12-16 工作台 UX 优化与缺陷修复实施（全 GPT 团队）

## 目标与验收

- 目标 — 按已获用户确认的 Change `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/`（原型指纹 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`、决策 `Q1–Q6` 全部按推荐定案，已推基线 `93ad02760`），使用 `.agents/skills-hub/dev/context/team/huhu-development-gpt.md`（Codex `gpt-6.3-astra` `high` 实施、`medium` 独立审查）完成全部 19 张切片票据，之后由 Lead 做静态检查（lint/typecheck/build）、定向单测、版本递增至 `v0.0.8`、打标推送并回收全部临时 worker。
- 验收 — 严格满足 `spec.md`、`design.md`、确认原型与项目静态守护（oxlint、stylelint、CSS layer/class/color/ownership/duplicate、UI author policy、homecli boundary、typecheck、build）。按用户明确指示**不执行全量测试与全量 E2E**，定向单测由 Lead 按串行验证名额执行并在 `evidence.md` 单列未运行项。
- 约束 — 未发布阶段零兼容直接替换，不留过渡代码或别名；同一波次并行 worker 写范围严格互不重叠，不并行跑 vitest/build/typecheck，不自行 `git commit`；同一 Bug 修复两次仍失败须停手提交顾问分析。

## 共享位置与负责人

- Lead — Antigravity（外部 Lead，无 `HC_TERMINAL_ID`；通过 `hc wait` 与回执文件验收）
- Core 连接 — 本机 Windows 全局 `herdr-core`（`hc 0.1.23`）
- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- 目录规则 — `encodeURIComponent(terminal_address)`
- 协调项目根 — `D:\Document\code\huhu`；所属 Change：`.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul`
- 路径及身份核对 — 本机 Windows 同根布局，均使用 `D:\Document\code\huhu`。

## 决定与交接

- 2026-12-16 14:46：Wave 1A 启动 `t1g1`（`codex-impl-a`，负责票 01 `01-surface`）与 `t1g2`（`codex-impl-b`，负责票 13 `13-machines`），写范围完全隔离。

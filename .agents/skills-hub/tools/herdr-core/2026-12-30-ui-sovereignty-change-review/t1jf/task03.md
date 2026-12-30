# 任务派发单 · R3 终审对抗性关闭核验（目标确认 GO）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-30-ui-sovereignty-change-review`
- terminal_address — `t1jf`
- task — `task03.md`
- 协调项目根 — `D:\Document\code\huhu`
- 所属 Change — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-30-unified-ui-sovereignty-and-design-iron-laws`
- 前序任务与报告 — `t1jf/task01.md`、`t1jf/report01.md`、`adversarial-review-codex-r1.md`、`t1jf/task02.md`、`t1jf/report02.md`、`adversarial-review-codex-r2.md`
- 期望回执 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-30-ui-sovereignty-change-review\t1jf\report03.md`
- 期望业务产物 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-30-unified-ui-sovereignty-and-design-iron-laws\adversarial-review-codex-r3.md`

## 任务目标

针对 Lead 依据你 R2 审查（`adversarial-review-codex-r2.md`）修订后的 **23 份 Change 正文**（8 份根文档 + `tasks/01`–`15`），执行严格的 **R3 终审关闭核验**：

1. **R2 全部 15 项逐条关闭核验**：逐一核查 `RB01`–`RB06`、`RM01`–`RM06`、`RN01`–`RN03`（连带确认 R1 此前 17 项 `Partial` 已全部闭环无回退），逐项给出 **Closed / Partial / Open** 状态与精确文件/行号证据。
2. **新增修订专项复查（绝不放水）**：
   - 核验阶段子图校验（01–11，零提前跨包依赖、零虚设空入口）vs 票 12 终态全仓无环闭合、票 13 原子门禁切换（`oxlint.config.ts`、删除 `oxlint.json` 与全部旧脚本、23 次独立撤回反证、不可自我屏蔽审计）与 `13 → 14` 收口（`doc-examples.test.mjs`、PR 模板、最终根 `test` 清单）之间无任何遗漏写权或自相矛盾；
   - 核验 21 条显式 DAG 边（`plan.md` 与 15 份票据逐条对齐）、158 插件受影响测试（148+10）与 12 混合测试拆分、11 桌面测试/夹具、30 既有 + 3 新增生产脚本与 13 根 Node 测试清单、13 直接目录与 8 表面引擎独占表、`vendor.ok-properties` 与共享多跳 `scripts/lib/css-layer-graph.mjs`、`VaultScope`/`SessionScope`/`WritableGenerationScope` 三寿命与桌面独注 `SshStartup`、同版前置视觉采样器与票 15 独立随包打包核验；
   - 核验全部 23 份文件内部链接、编号与口径一致。
3. **给出明确终审裁决**：**GO**（0 Blocker 且 0 Major 未关闭，具备按 15 票直接进入实施的充分条件）或 **NO-GO**（如仍存在真实阻塞或重大缺陷，精确列出反例与修订方案）。

## 执行边界与约束（严格只读审查）

- **允许写入**：仅限 `adversarial-review-codex-r3.md` 与 `t1jf/report03.md`（先写同目录临时稿再原子发布终稿，不覆盖已有文件）。
- **严禁写入**：不得修改任何产品源码、测试、配置、SKILL、文档、Change 原稿（含 R1/R2 历史审查原件）、`topic.md` 或 `manifest.tsv`。
- **严禁重操作**：不得启动子 Agent，不得运行 `pnpm install`/`build`/`typecheck`/`vitest`/`playwright` 等重负载命令，仅做静态只读核查。
- **回执要求**：在 `t1jf/report03.md` 按 `tools-herdr-core` 约定填写完整身份、产物路径、正文 SHA-256、总体裁决（GO / NO-GO）、R2 15 项关闭统计与任何新发现汇总，结尾保留空白 `## Lead 验收` 节。完成后在终端回告 `report03.md` 绝对路径并等待 Lead 下一步指令。

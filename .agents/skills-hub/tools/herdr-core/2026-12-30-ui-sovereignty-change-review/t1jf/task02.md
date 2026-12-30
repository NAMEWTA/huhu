# 任务派发单 · R2 对抗性核对与关闭复审

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-30-ui-sovereignty-change-review`
- terminal_address — `t1jf`
- task — `task02.md`
- 协调项目根 — `D:\Document\code\huhu`
- 所属 Change — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-30-unified-ui-sovereignty-and-design-iron-laws`
- 前序任务与报告 — `t1jf/task01.md`、`t1jf/report01.md`、`adversarial-review-codex-r1.md`
- 期望回执 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-30-ui-sovereignty-change-review\t1jf\report02.md`
- 期望业务产物 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-30-unified-ui-sovereignty-and-design-iron-laws\adversarial-review-codex-r2.md`

## 任务目标

针对 Lead 依据你 R1 审查（`adversarial-review-codex-r1.md`）以及用户补充要求（**参考 T3 Code 建立标准化 Oxlint 工作区插件包与配置**）全面修订后的 **23 份 Change 正文**（7 份根文档：`README.md`、`brief.md`、`decisions.md`、`architecture.md`、`design-and-product-iron-laws.md`、`lint-and-governance-blueprint.md`、`spec.md`、`plan.md` 共 8 份根文档 + `tasks/01`–`15` 共 15 份票据；注：不含历史原件 `adversarial-review-codex-r1.md`），执行严格的 **R2 对抗性核对复审**：

1. **R1 全部 27 项逐条关闭核验**：逐一核查 `B01`–`B10`、`M01`–`M12`、`N01`–`N03`、`S01`–`S02`，核对修订后的正文与 Huhu 源码/`temp/sources/t3code` 是否真实闭环，逐项给出 **Closed / Partial / Open** 状态与精确文件/行号证据。
2. **新增改动专项对抗审查**（绝不放水，专门找新引入的漏洞、环、未验证前提或写权冲突）：
   - **标准化 Oxlint 架构**：核验 `packages/oxlint-plugin-huhu/`（`@huhu/oxlint-plugin-huhu`、23 条 `huhu/*` 规则、1 规则 1 `.ts` + 共置 `oxlint/plugins-dev` `RuleTester` 单测、`tsconfig.json` `erasableSyntaxOnly: true`、`src/config.ts`）与 `oxlint.config.ts`（`defineConfig`、`categories: { correctness, suspicious, perf }`、`jsPlugins` 直指 `.ts`）在 Huhu 当前实际安装的 `oxlint 1.93.0` + `Node v24` + `pnpm-workspace.yaml` + `vitest.workspace.ts` + `knip.json` + `typecheck` 环境下是否真实可行、有无遗漏的打包/测试/配置消费者或 Windows 路径坑；
   - **15 票无环 DAG 与共享文件写权**：核验 `01`–`15` 每一条依赖边、`foundation/` + `bindings/` + `05-editor-decycle-and-shared-pierre-surfaces.md` 是否真正消除全部循环与横向前置缺口，以及 59 个超限文件（`5+4+8+9+21+10+2=59`）、15 处暗色/Apple 选择器、85 条 engine 类型边、14 处引擎抑制、24 处类型负测、11 插件非 UI 出口、≥ 25 个脚本、S1–S10 / AC01–AC18 覆盖矩阵是否全部自洽无遗漏；
   - **9 层 CSS（新增 `surfaces` 层）与 OK-CSS 碰撞**：核验 `@layer theme, tokens, base, vendor, primitives, layout, surfaces, shell, features;` 在 `check-ok-class-collisions.mjs`、`check-css-governance.mjs`、HTML `<head>` 与 `layers.css` 间是否一致且无新漏报；
   - **零兼容原则与不破坏既有行为**：核验不存在过渡壳、兼容别名或隐蔽的行为退化。
3. **给出明确终审裁决**：**GO**（0 Blocker 且 0 Major 未关闭，可按此 15 票直接进入实施）或 **NO-GO**（列出任何残余或新引入的 Blocker / Major / Minor 及其精确修订方案）。

## 执行边界与约束（严格只读审查）

- **允许写入**：仅限 `adversarial-review-codex-r2.md` 与 `t1jf/report02.md`（先写同目录临时稿再原子发布终稿，不覆盖已有文件）。
- **严禁写入**：不得修改任何产品源码、测试、配置、SKILL、文档、Change 原稿（包括 `adversarial-review-codex-r1.md`）、`topic.md` 或 `manifest.tsv`。
- **严禁重操作**：不得启动子 Agent，不得运行 `pnpm install`、`pnpm build`、`pnpm typecheck`、`vitest`、`playwright` 等重负载命令；仅做静态只读核查（读文件、AST/脚本只读扫描、查 `node_modules/oxlint` 导出与 Schema 等轻量静态核验）。
- **回执要求**：在 `t1jf/report02.md` 按 `tools-herdr-core` 约定填写完整身份、产物路径、总体裁决（GO / NO-GO）、27 项关闭统计与任何新发现汇总，并在结尾保留空白 `## Lead 验收` 节。完成后在终端回告 `report02.md` 绝对路径并等待 Lead 下一步指令。

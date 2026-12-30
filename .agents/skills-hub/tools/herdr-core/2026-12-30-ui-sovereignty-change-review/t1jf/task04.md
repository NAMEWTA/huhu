# 派发单 task04.md — R4 最终关闭核验（确认 0 Blocker / 0 Major 与实施准入 GO）

## 任务身份

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-30-ui-sovereignty-change-review`
- terminal_address — `t1jf`
- task — `task04.md`
- 代码工作目录 — `D:\Document\code\huhu`
- 关联前序任务与回执 — `task01.md` / `report01.md`（R1）、`task02.md` / `report02.md`（R2）、`task03.md` / `report03.md`（R3，`adversarial-review-codex-r3.md` SHA-256 `9F23F9457DC7EF1D673443B53CD2C893BC69C8ED98A8449C0E2C0119C14E5727`）
- 期望产出：
  1. 审查报告正文：`D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-30-unified-ui-sovereignty-and-design-iron-laws\adversarial-review-codex-r4.md`
  2. 同号执行回执：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-30-ui-sovereignty-change-review\t1jf\report04.md`
- Lead 收取方式 — 外部 Lead 通过 `hc wait` / `hc read` 与回执文件收取结果（同目录写完整临时稿并以不覆盖已有文件方式原子发布终稿）。

## 审查对象与本轮修订摘要

Lead 已采纳你 R3 报告中的**全部 5 项 Blocker（B1–B5）、4 项 Major（M1–M4）与 1 项 Minor（N1）**，修订后的全部 **23 份 Change 正文**（8 根文档 + 15 票据）原始字节清单指纹为 **`B13D71936A56458AFE2050C63D78BCB5CCB951937FA868DEC3F69C12A986A8BC`**（161 处内部 Markdown 链接，21 条 DAG 边）。主要修订如下（请务必以你的独立代码库核验与静态推演为准，不轻信摘要）：

1. **B1（`query-core` 版本与 ESM 原生装载）**：`decisions.md` D02、`architecture.md`、`spec.md`、`plan.md`、`tasks/01` 明确采用**目标子图策略**——票 01 对齐 `@tanstack/query-core@5.101.2`（与保留的 `packages/editor` 一致，不改旧 `workbench` 的 `^5.107.1`），票 12 删除 `packages/workbench` 后验证全锁单一版本 `5.101.2` 与冻结安装；票 01 单列显式临时 `tsc --noEmit false` 编译输出步骤与无浏览器原生 `node import()` 验收（与 tsx/Vitest 分别记录）。
2. **B2（按消费票串行锁第三方依赖与阶段插件共享解析）**：`decisions.md` D17、`plan.md`、`tasks/01,03–12` 将共享清单与锁文件明确为 Lead 按消费票串行写入：03 仅锁 03 真实消费（含 `react-dom`，不提前锁 04/06）；04 接 `@tanstack/react-query@5.101.2`；05 撤 editor 反边并增 `ui → editor` 及 `client-runtime` 的 `diff@9.0.0`；06 接 `react-grid-layout@2.3.0`；07 接 `pdfjs-dist@6.3.289` + `node-diff3@^3.2.1`；08 接 `@xyflow/react@12.12.0` + `elkjs@0.12.1` + `date-fns`/`@date-fns/tz`；09 接 `@noble/hashes@2.4.0`；10 接 `echarts@5.6.0` + `echarts-for-react@3.0.6` + `@tiptap/*` + `parse5@8.1.1`（保留后端仍用依赖）；07–11 消费插件 `./shared`/`./manifest` 采用独立阶段目标依赖清单与真实源码解析环境，绝不造 `ui → 旧插件` 环；12 同批删旧 UI 并接齐 `ui` 与 `client-runtime` 终态依赖签发全仓无环。另票 01 明确 `tasks/test/ui-shared.test.ts` 候选断言拆入 runtime、`tools/src/shared.ts` `URL` 环境边界与 `deepseek.test.ts` 等全部 9 处调用方写权。
3. **B3（票 05 编辑器 3 份测试去环）**：`decisions.md` D04、`spec.md`、`plan.md`、`tasks/05` 授予票 05 对 `document-modal-focus.test.tsx`、`ok-blob-motion.dom.test.tsx`、`page-list-indexes.test.tsx`、`comments-panel-ownership.test.ts` 及 `packages/editor/tsconfig{,.host}.json`、`build/typecheck-projects.test.mjs` 的完整写权，拆清 editor 自有槽测试与 `ui/test/surfaces/editor-chrome/` 真实控件测试及 05/07/12 接线边界。
4. **B4（票 12 撞上旧负测/旧检查与 13 原子切换对齐）**：票 12 伴随删旧出口同批删除旧 `packages/ui/test/author-button.type-tests.tsx`（票 13 复核）；票 12 定性为未发布中间整合点，定向跑包图/导出/投影/OK 碰撞/清单验证（不强跑读旧路径的 `check-css-duplicates.mjs` 或未切换前的全仓无参注释审计），`.github/workflows/ci.yml` PR 作业移交票 13 随 `check-surface-parity.mjs` 同批启用（票 12 仅改第 254 行 Orca 路径）；票 13 原子切换 `oxlint.config.ts`、删旧脚本与旧 3 测试后执行全仓无参 `check-import-graph.mjs` 与终态 `pnpm lint`。
5. **B5（源码校验 vs 构建产物 HTML 9 层序分离）**：`decisions.md` D13、`architecture.md` §5.3、`lint-and-governance-blueprint.md` §2.5、`spec.md`、`tasks/12,13,15` 将 `check-surface-parity.mjs` 严格限定为**源码 HTML**（`desktop.html`/`web.html`）+ `layers.css` + 注册表 + `handlerId` + PR 事件正文（空 `out/` 目录可正常通过 lint）；将产出 HTML 9 层序与加载图校验放入票 12 `renderer-projection.mjs` 构建终点（接入根 `pnpm build` 与独立 `pnpm --filter @huhu/web run build`），并新增三类反证。
6. **M1（158+2 插件测试、13 后端值混合 + 3 仅引类型、`tests/integration/` 写权、12 桌面测试/夹具）**：票 01 前置登记 `tests/integration/` 至 `vitest.workspace.ts` 与类型根；票 07–11 获本域 `tests/integration/<domain>/` 与旧测试拆分/清理写权；补齐 `notes/explorer-pagination-identity.test.ts`（07）、`tasks/dispatch-panel.test.tsx`（08）、`ssh/web-journey.engine.test.ts`（09）、`mail/account-dialog.test.tsx`（10）；票 12 增列第 12 件桌面测试 `apps/desktop/test/renderer-first-paint.test.ts`，区分 `packages/ui/test/` 4 件辅助文件不计用例与 `theme.test.ts` 03/04/05 归属，并补齐 `plan.md` 票 11 表格漏列路径。
7. **M2（旧 3 脚本测试原子退役与终态 14 项根 Node 清单 + 1 项 CI 工作流单测）**：票 13 同批核销并删除 `check-css-layers`/`ui-author-fixtures`/`ui-author-vendor` 三份旧测试及 `fixtures/ui-author.mjs`，落地最小可运行 `scripts/doc-examples.test.mjs`，一次切死根 `package.json` 的终态 `lint` 与 **14 项**显式 Node `test` 清单（`scripts/ok-css-build.test.mjs:14` 于票 12 确认清旧导入）；票 14 用终态文档扩充复核 `doc-examples.test.mjs`（不再改根 `package.json`）；票 15 跑 `pnpm test` 并按 `.github/workflows/ci.yml:61` 显式单跑 `node --test scripts/check-ordinary-e2e-workflow.test.mjs` 单列 CI 证据。
8. **M3（精确白名单与 `styles/`/`vendor/` 出边）**：`architecture.md` §3.1 补齐 `styles/` 与 `vendor/` 显式出边行；§3.2 与 `lint-and-governance-blueprint.md` 精确登记 `echarts-for-react/esm/core.js`、`@xyflow/react/dist/base.css`、`@xterm/xterm/css/xterm.css`、`pdfjs-dist/web/pdf_viewer.{mjs,css}`、`packages/ui/src/vendor/orca/pdf/*`（相对路径 `../../vendor/orca/pdf/*`）与 `surfaces/agent-brands/` 仅限 4 SVG + 2 LICENSE；票 08 验收明确零直引仅限 `features/` 与纯域。
9. **M4（文件级冻结采样器与票 15 独立 Web 构建）**：`decisions.md` D16、`plan.md`、`spec.md`、`tasks/12,15` 将 `scripts/visual.mjs`、三份 visual spec、共享采样代码、性能脚本及预登记 `old`/`candidate` 扫描根配置冻结至文件路径与 SHA-256，票 12 仅选预登记 `candidate` 配置（严禁改动 `tests/visual/widths.spec.ts` 采样逻辑）；票 15 在根 `pnpm build` 后按 CI 顺序串行补跑 `pnpm --filter @huhu/web run build`，校验 Desktop / 嵌入 Web / 独立 Web 三份投影同一候选 SHA 与产出 HTML 9 层序后再跑 E2E。
10. **N1（脚本总账与交叉引用回连）**：`sync-version.mjs` 明确仅只读 `--check` 移出“30 项既有脚本”清单；修正 `brief.md` `§2.6` 引用、`lint-and-governance-blueprint.md` `R1:192–209` 与 R2 链接；补齐 `plan.md` AC 覆盖矩阵与各票头（含票 05 `RichMarkdownEditor.tsx <= 774` 区分、票 12 `AC16`、票 02/03/04/05–13 双向回连）。

## 审查要求与边界

1. **逐项关闭核验**：
   - 核验全部 23 份修订稿原始字节指纹、161 处内部 Markdown 链接与锚点、21 条 DAG 边三方一致性及全部关键数值计数；
   - 对 **R3 全部 10 项（B1–B5、M1–M4、N1）** 逐项给出 `Closed / Partial / Open` 判定与精确文件/行号证据；
   - 复核 **R2 遗留的 8 项 Partial（RB01–RB04、RM03、RM05、RM06、RN01）** 与 **R1 遗留的 11 项 Partial** 在本轮是否全部闭环，并对已关闭项做回归抽查，确保未因修订引入新的写权冲突、依赖断链、测试遗漏或构建/门禁时序矛盾。
2. **明确裁决**：
   - 若确认 0 Blocker、0 Major 未闭环，明确给出 **`GO`** 裁决与实施准入说明；若仍发现真实可证伪的 Blocker 或 Major，如实给出 **`NO-GO`** 并附最小可执行反例与修订方案，严禁放水。
3. **只读审查硬边界**：
   - 仅可写入本派发单指定的 `adversarial-review-codex-r4.md` 与 `t1jf/report04.md`（均用不覆盖已有文件的原子发布方式，完成后回读校验 SHA-256）；
   - **严禁**修改任何产品源码、测试、配置、SKILL、23 份 Change 正文、R1/R2/R3 历史审查原件、`topic.md` 或 `manifest.tsv`；
   - **严禁**启动子 Agent、另开 Git worktree 或运行安装/构建/Lint/类型检查/测试/E2E/视觉采样/打包等重负载命令。

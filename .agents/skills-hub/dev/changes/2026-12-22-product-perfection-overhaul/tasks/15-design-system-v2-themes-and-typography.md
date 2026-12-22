# 15 Design System v2 七级字阶、Q3-A 四主题材质色温与 Q3-Mono-A 等宽字体

规格：[spec.md](../spec.md) 第一、三节、[decisions.md](../decisions.md) Q3-A 与 Q3-Mono-A（2026-12-22 用户已选定推荐项）、[design-system-v2.md](../design-system-v2.md) 第一、二、三节（M10/N01）。
共享上下文：[plan.md](../plan.md) 共享上下文；实施前须遵守 `AGENTS.md` 执行 `zh-modern-web-guidance` 检索与回退核对（Backdrop Filter / Forced Colors / Font Loading）。
影响关系：建立全站统一视觉真源（7 UI 字阶 + 独立 Mono + 4 主题 8 态独立色温阶梯 + 0 死变量），直接解锁 `16`（CSS 架构清理）、`17`（壳层重构）与 Wave 4 全量插件视觉对齐。
交付：升级 `packages/ui/scripts/gen-themes.ts` 并拆解 `packages/ui/src/themes/surfaces.ts` 单一暖橄榄阶梯，为 Claude / Apple / Notion / Vercel 派生独立色温亮暗阶梯（严格满足暗色 `bg < panel < hover < elevated < pressed` 单调递进）；落地 **Q3-A** 材质分化（差异化圆角与 `squircle` 渐进增强、Apple 真实 `--chrome-backdrop` 毛玻璃+不透明度底衬、四主题专属 `--launch-backdrop` 含 Vercel 极光、暗色顶部微高光、Vercel 独立高对比蓝链接色）及强制色（`forced-colors: active`）/不支持模糊/失焦态高对比不透明回退；清零 7 个死变量（用尽或从 `schema.ts`/`generate.ts` 删除）；落地 7 UI 字阶（11/12/13/14/16/20/24px `tabular-nums`）与 **Q3-Mono-A** 按需懒加载 `JetBrains Mono Variable`（代码块、JSON/TXT、SSH 输出、`mono` 列）；增强 `packages/ui/test/theme.test.ts` 锁死全部既有对比度断言（正文 ≥ 7:1、次要/按钮/链接/危险 ≥ 4.5:1、焦点 ≥ 3:1）并新增透明叠底、选中态、禁用态与强制色校验。
直接依赖：[03](03-shared-ui-primitives-and-css-baseline.md) 的共享 UI 底座与清理后样式基线。**体验放行前提**：须待用户最终确认本 Change 及固定原型版本后再开始代码实施（见 [prototype-review.md](../prototype-review.md)）。
边界：唯一写入者覆盖 `packages/ui/src/themes/**`、`packages/ui/scripts/gen-themes.ts`、字体与字阶 token 样式、`packages/ui/test/theme.test.ts` 与清零 `packages/workbench/src/shell/shell.css` 中 71 处硬编码字号（仅替换字阶 token，结构拆分归 `16`）。
体验依据：离线确认原型 SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`——页面与状态覆盖 4 主题 × 亮暗（8 态）、`Q3-A` 材质与 `Q3-Mono-A` 等宽、12/14/18px 三字号与 3 密度；源码定位 `prototype/styles.css` `@layer tokens` & `@layer themes`（Claude/Apple/Notion/Vercel Light/Dark 及 `forced-colors` 回退）、走查截图 `01/02/03/10`（见 [prototype-review.md](../prototype-review.md)）。
当前代码指针：`packages/ui/scripts/gen-themes.ts`、`packages/ui/package.json:15`（`pnpm gen:themes`）、`packages/ui/src/themes/{schema,generate,surfaces,claude,apple,notion,vercel}.ts`、`packages/ui/test/theme.test.ts:43-75`、`packages/workbench/src/shell/shell.css`；实施前复核行号。

## 实施要点
- 先通过 `pnpm gen:themes` 重新生成 `themes.generated.css`，再实跑增强版 `theme.test.ts` 验证全部 8 态候选色真正过关（绝不降低任何一条既有对比度阈值）。
- Apple `--chrome-backdrop` 半透明叠底必须叠加最小不透明度底衬确保叠字对比度 ≥ 4.5:1，窗口失焦自动降透；Web 端不支持 `squircle` 或 `backdrop-filter` 时遵循指南平滑退回标准圆角与不透明高对比边框。
- `JetBrains Mono Variable` 按需子集/懒加载，不拖慢无代码页的首屏加载体积（对照 `14` 入口预算）。

## 验收
- [ ] 运行 `pnpm gen:themes` 与 `pnpm exec vitest run packages/ui/test/theme.test.ts` 全绿：8 态下正文 ≥ 7:1、次要/主次悬停按下危险按钮与 Vercel 蓝链接 ≥ 4.5:1、焦点 ≥ 3:1、暗色 5 级表面亮度严格单调递增、透明叠底/强制色/禁用态全过。
- [ ] 全仓检查确认原 7 个未消费主题变量已实现 **0 死变量**，`shell.css` 71 处硬编码 `font-size: <N>px` 清零并接入七级语义字阶变量。
- [ ] 代码块、JSON/TXT 纯文本、SSH 输出与 `mono` 列真实生效 `JetBrains Mono` 且 12/14/18px 三字号缩放无错位；`pnpm build` 与 `pnpm check:ok-css` 全绿（Lead 核验）。

## 验证入口
- 实施者运行 `pnpm gen:themes`、`pnpm exec vitest run packages/ui/test/theme.test.ts` 及字阶回归单测。
- Lead 串行执行 `pnpm build` + `pnpm check:ok-css` 与 8 态主题视觉核对（对照原型 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`）。

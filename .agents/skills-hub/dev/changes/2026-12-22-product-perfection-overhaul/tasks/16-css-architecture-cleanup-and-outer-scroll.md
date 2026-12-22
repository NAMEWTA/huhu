# 16 CSS 零债务拆解、活重复/死类核实收敛与 1920px 外缘滚动修复

规格：[spec.md](../spec.md) 第二节、[design-system-v2.md](../design-system-v2.md) 第五节第 4 条（M11）、[architecture-and-code-audit.md](../architecture-and-code-audit.md) 第四节（M14）、[roadmap-and-prototype-plan.md](../roadmap-and-prototype-plan.md) W3-B。
共享上下文：[plan.md](../plan.md) 共享上下文与 `zh-modern-web-guidance`（严格保留七层 `@layer` 首行内联声明、`vendor-overrides.css` Sonner 无层白名单与 OK `.ok-root` 作用域）。
影响关系：拆解全仓 28 个超大文件之一的 `packages/workbench/src/shell/shell.css`（2,785 LF）及 7 个 `*-etc.css`（1,059 LF），收敛剩余 27 条活重复 CSS 与静态死类候选，修复设置与健康页 1920px 宽屏滚动条悬浮于页面中缝问题；为 `17`（壳层改造）提供清晰模块化样式层。
交付：按功能域拆解 `shell.css`（2,785 LF）与 7 个 `*-etc.css`（1,059 LF），确保每个子文件归属明确且满足维护阈值；对 `css-duplicates-baseline.json` 剩余 27 条活重复及死类候选执行 **AST + 实际渲染核实**（保留动态拼接类名防误删），清零可安全收敛的重复规则与历史豁免；将设置与健康等宽屏页面滚动容器扩展至 100% 视口宽度（内容居中、滚动条贴紧视口最右外缘）；核对 `workbench-tools.css`、`ssh/workbench.css` 等遗漏文件的首行 `@layer` 声明。
直接依赖：[11](11-builtin-plugin-registry-and-format-baseline.md) 的 120 列格式化基线与自动同步前缀校验；[15](15-design-system-v2-themes-and-typography.md) 的 Design System v2 token。**体验放行前提**：须待用户最终确认本 Change 与固定原型版本。
边界：唯一写入者覆盖 `packages/workbench/src/shell/*.css`、7 个 `*-etc.css`、`packages/ui/src/styles/**`（非主题生成部分）、设置/健康页滚动容器样式及 `css-duplicates-baseline.json`；**严禁**删除 `vendor-overrides.css`、破坏 `.ok-root` / `vendor.ok-*` 层序或未经渲染核实批量删除动态类。
体验依据：离线确认原型 SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`——1920px 设置页外缘滚动（`prototype/views-ops.js` `renderSettingsView` + `prototype/styles.css` `.wide-outer-scroll`，已实测 `1866px` 贴紧外缘，见 [prototype-review.md](../prototype-review.md)）。
当前代码指针：`packages/workbench/src/shell/shell.css`（2,785 LF）、全仓 7 个 `*-etc.css`（实施前 `git ls-files -- '*-etc.css'` 核实）、`scripts/check-css-classes.mjs`、`packages/ui/src/vendor-overrides.css`、`packages/workbench/src/settings/`；实施前复核路径。

## 实施要点
- 任何从 `css-duplicates-baseline.json` 移除的活重复或死类候选，必须先核对 TSX 模板字面量、动态类拼接及实际 DOM 渲染，防止样式静默丢失（解决 M11）。
- 所有拆分后的 CSS 文件首行必须保持项目约定的七层 `@layer` 内联声明，且 `pnpm build` 中的 `check-ok-class-collisions` 必须零冲突。

## 验收
- [ ] `shell.css`（2,785 LF）与 7 个 `*-etc.css` 拆解完成，所有新子文件首行具备完整 `@layer` 声明且无 400+ LF 巨型混杂文件；`vendor-overrides.css`（Sonner 样式）与 OK 编辑器样式零回退。
- [ ] 剩余 27 条活重复与静态死类候选逐条完成 AST + 渲染复核，过期豁免清零；运行 `node scripts/check-css-classes.mjs` 与 `pnpm check:ok-css` 全绿。
- [ ] 在 `1920×1080` 视口实测设置与健康页，滚动条紧贴视口最右外缘（滚动容器宽度覆盖主内容区全宽而非居中悬浮中缝）；由拟新增 Playwright spec 验证并交 Lead 运行。

## 验证入口
- 实施者运行 `node scripts/check-css-classes.mjs` 与受影响 UI 单测。
- Lead 串行执行 `pnpm build`、`pnpm check:ok-css` 与 1920px 设置页滚动检查（RAM ≥ 20 GiB）。

# 03 建设 `packages/ui/src/{foundation,primitives,themes,static,fonts,styles}/` 原语主权与主题字体底座

- **规格**：[spec.md](../spec.md) S2、S3、S4、S6、S8、S9（AC03、AC04、AC05、AC07、AC09、AC11、AC12、AC14、AC15）；[decisions.md](../decisions.md) D03、D06、D07、D09、D10、D11、D14、D17；[architecture.md](../architecture.md) §3、§5
- **交付**：
  1. 建成底层 **`packages/ui/src/foundation/`**（`PrimitiveProps`、`OwnerWindowContext`/`usePortalContainer`、完整 T3 语义 `observeResize`、`PaneContext` 只读钩子、`useStableCallback`、`lazy-chunk-loader`、受控 `react-dom` 出口 `flushSync`/`createPortal`）；
  2. 建成 **`packages/ui/src/primitives/`** 全套原语（Slot 组合、可组合 `ref`/`aria-*`/`data-*`/事件契约、按窗口与弹层域共享的 Radix `Tooltip`/`SharedTooltip`、通用受控虚拟化原语 `VirtualRowGroups`/虚拟列表供 `surfaces/pierre/` 消费、BiDi `<PathText>`/`<BidiText>`/`<IsolatedText>`/`<MiddleTruncate>`/`<EmptyDash>`、支持半选与原生 label 的 `SelectionCheckbox`；**`FileTree`/`FileTreeSurface` 不归本票，交票 05 `surfaces/pierre/`**）；拆解 **5 个**超限原语；
  3. 建成纯数据 **`packages/ui/src/themes/`**（导出供首绘阻塞脚本消费的单一纯求值函数 `themes/appearance-rules.ts`，零 DOM 副作用）、无 React 静态资产 **`packages/ui/src/static/window-error-page.ts`**、以及显式接管的 **`packages/ui/src/fonts/`**（`workbench-fonts.ts`、`noto-manifest`、`noto-fallback.css` 清旧层头、明确 JetBrains Mono 归属）；将全部 **9 处 `[data-mode="dark"]`** 与 **6 处 `[data-theme="apple"]`**（保 `@supports`/`forced-colors`/减少透明度/焦点/展开与非 Apple 回退）吸收进 `scripts/gen-themes.ts` 并重生成 `styles/themes.generated.css`；
  4. 交付 `styles/{layers,core,tokens,base,vendor-overrides}.css` 与 **`packages/ui/test/primitives/primitive-props.type-tests.tsx`**（完整迁移原 24 处断言含 `variant`/`aria`/根与专用入口并全补 `-- ` 理由，附可证明放宽的签名负测）；Lead **仅锁定 03 本票真实消费的直接依赖（如 `react-dom`）与本票新子路径 exports**（**绝不提前锁定 04 的 `@tanstack/react-query`、06 的 `react-grid-layout`、05 的 `@huhu/editor` 或 12 的 `plugins/*`**，解决 R3 B2！）。
- **直接依赖**：
  - [01](01-client-runtime-foundation.md)：`@huhu/client-runtime/{text/direction,ports}`、`@huhu/contracts/vault-time`
  - [02](02-lint-and-static-gates-engine.md)：`packages/oxlint-plugin-huhu/`、`scripts/check-{import-graph,css-governance}.mjs`
- **边界**：
  - 唯一写入范围：`packages/ui/src/{foundation,primitives,themes,static,fonts}/**`、`packages/ui/src/styles/{layers,core,tokens,base,vendor-overrides,themes.generated}.css`、`packages/ui/scripts/gen-themes.ts`、`packages/ui/test/{primitives/**,helpers/{render-ui,fake-animate}.ts,theme.test.ts,workbench-noto-fonts.test.ts}`（注：`theme.test.ts` 本票保留主题/对比度断言，原 controller 断言交票 04、树样式断言交票 05；旧 `packages/ui/test/author-button.type-tests.tsx` 随旧出口在票 12 一并删除，票 13 复核）、Lead 锁定 03 本票真实依赖与导出及 `pnpm-lock.yaml`。
  - `foundation/` 与 `primitives/` 严禁导入 `layout/`、`bindings/`、`surfaces/`、`shell/`、`features/`、`@pierre/*` 或任何插件包。
  - 所有自有新文件满足 `.tsx <= 450 LF`、`.ts <= 500 LF`、`.css <= 400 LF`。
- **当前代码指针**（观察于 `baee3560`，含本票拆解的 **5** 个超限原语文件）：
  - 超限 5 件：`packages/ui/src/components/{DataTable.tsx (561), DateFields.tsx (734), SortableList.tsx (627), TabStrip.tsx (651), ui.tsx (460)}`（`TerminalView.tsx` 721 LF 归票 09）
  - 原工具与字体：`packages/ui/src/components/{host-ui.ts, drawer-bounds.ts, VirtualRowGroups.tsx}`、`packages/ui/src/{appearance-rules.ts, theme.ts, fonts/workbench-fonts.ts, fonts/noto-fallback.css}`、`apps/desktop/src/main/window-error-page.ts`
  - 15 处暗色/Apple 选择器：`styles/components/review.css:189–206`（8 暗色）、`W/shell/window-title-bar.css:153,19`（1 暗色+1 Apple）、`styles/components/{button-base.css:151,panel-card.css:14,titlebar-search.css:45,50}`、`W/shell/module-rail.css:51`（5 Apple，含 `titlebar-search:45` 否定选择器）
  - 原 24 处类型负测：`packages/ui/test/author-button.type-tests.tsx:6–88`
  - 上游参考：`temp/sources/t3code/apps/web/src/{lib/observeResize.ts,hooks/useStableCallback.ts,components/chat/ComposerBanner.tsx,components/ui/shared-tooltip.tsx}`（`a0f0224f`）

## 实施要点

1. **底层 `foundation/`（完整 T3 语义 + 受控 `react-dom` 出口）**：
   - `observeResize.ts`（按 Window 池化、按订阅批处理、新订阅仅向等待者重放同尺寸、批内退订立即失效、异常隔离、最后释放、`flushSync` 同帧提交 + 终端/画布防回环）、`OwnerWindowContext.tsx`、`PaneContext.tsx` 只读钩子、`useStableCallback.ts`、`lazy-chunk-loader.ts`（对照 `view-styles.ts:24–43,72–101` 与 `codemirror-view.ts:1–14` 覆盖并发共享请求失败、取消后迟到与切页重试）、`primitive-props.ts`（`className?: never; style?: never;` + 可组合 `ref`/`aria-*`/`data-*`/事件契约）；并向 `primitives/` 导出受控 `createPortal`/`flushSync` 辅助（避免 `primitives/` 直引 `react-dom`）。
2. **原语主权、Slot 组合、虚拟化原语与 Tooltip/BiDi（`primitives/`）**：
   - `Banner.*`（含 `Scroll`）、`Card.*`、`Dialog.*`、`SettingsGroup.*`（兼容 `ReactNode` 描述并验 160 权重口径）、`Inspector.*`、`Row.*`、`EmptyState.*`、`SelectionCheckbox`（支持 `indeterminate` 半选与原生 `<label>`）、通用虚拟化原语（封装 `@tanstack/react-virtual` 与 `VirtualRowGroups` 选中行/滚动/可见范围/测量能力供票 05 `CommitGraphTable` 消费）；拆解全部 5 件超限原语；
   - 基于 `@radix-ui/react-tooltip` 实现按窗口与弹层域共享的 `SharedTooltip`（移除 `IconButton`/`Badge`/`ActionMenu` 原生 `title=`，不抢焦点、不覆写 `aria-describedby`）；实现 `PathText`/`BidiText`/`IsolatedText`/`MiddleTruncate`/`EmptyDash` 与物理 `padding-left`/`padding-right` 输入图标留白。
3. **纯数据主题、无 React 错误页、字体源与 9 层样式底座**：
   - `themes/appearance-rules.ts` 仅导出无 DOM 纯求值函数；`static/window-error-page.ts` 导出转义文本/重试 URL/CSP 静态错误页；
   - `fonts/` 明确承接 Noto FontFace 注册数据、`noto-fallback.css`（改 `@layer base` 清旧层头）与 `@fontsource-variable/jetbrains-mono` 归属，保留并更新 `packages/ui/test/workbench-noto-fonts.test.ts`；
   - `gen-themes.ts` 吸收全部 15 处暗色/Apple 变量（完整保留 `@supports`/`forced-colors`/减少透明度/焦点/展开与非 Apple 回退），重生成 `themes.generated.css` 并同步 `packages/ui/test/theme.test.ts`；
   - 建成 `styles/{layers,core,tokens,base,vendor-overrides}.css` 与各原语共置 `@layer primitives` CSS（根类名互不相交、0 重复选择器、单文件 `<= 400 LF`）。
4. **完整类型负测（24+ 处断言与签名放宽反证）与本票真实依赖锁定**：
   - 在 `packages/ui/test/primitives/primitive-props.type-tests.tsx` 完整迁移原 `author-button.type-tests.tsx:6–88` 的 24 处断言（覆盖 `className`/`style`/`variant`/`aria`/根出口/专用入口，全部使用 `-- <原因>` 格式），并用可证明放宽的签名变体加有效其余 props 验证只撤 `className?: never` 必触发预期未使用的 `@ts-expect-error`；
   - Lead 仅在 `packages/ui/package.json` 锁定 03 本票真实消费的依赖（如 `react-dom`）与本票新子路径 exports（**不提前添加 04 的 `@tanstack/react-query`、05 的 `@huhu/editor`、06 的 `react-grid-layout` 或任何 `plugins/*`**）。

## 验收

- [ ] `packages/ui/src/{foundation,primitives,themes,static,fonts,styles}/**` 单独可解析全部导入，通过阶段 `oxlint`、`check-import-graph.mjs <本票目标路径>`（故意让原语引 `layout/` 或 `@pierre/*` 必败）与 `check-css-governance.mjs <本票目标路径>`（0 重复选择器、原语根互斥、0 暗色/Apple 散落）。
- [ ] `tsc --noEmit` 验证 `packages/ui/test/primitives/primitive-props.type-tests.tsx` 全部 24+ 断言与签名放宽反证通过。
- [ ] `packages/ui/test/{primitives/**,theme.test.ts,workbench-noto-fonts.test.ts}` 定向 Vitest 全绿，覆盖：`observeResize`、`SharedTooltip`、`Banner.*`、`PathText`/`BidiText`、`SelectionCheckbox`、虚拟化原语、四主题对比度与 Apple/非 Apple 回退、Noto 三级字体回退与并发 CSS 失败重试单测。
- [ ] 5 个超限原语均已拆解，本票全部自有文件满足 `<= 450/500/400 LF`。

# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c2
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c2/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c2/report01.md
- 业务票据 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/01-shared-controls.md
- 执行结果 — done

## 成果与运行指针

分支 `t3/ui` 以 `28868215` 为基线。交回截止提交为 `4bbf2994ea355d87f2acf50d592318680781ad9b`，工作区干净。

- `ed6a08393ec1c475d60eb85c29d3f379720e96c8` · feat(ui): 统一共享控件尺寸与交互反馈
- `4bbf2994ea355d87f2acf50d592318680781ad9b` · fix(ui): 对齐浮层行高与对话框圆角

改动文件

- `packages/ui/src/components/{ui,controls,TabStrip,Dialog,feedback}.tsx`
- `packages/ui/src/styles/{tokens,base}.css`、`packages/ui/src/styles/components/{btn,core,feedback,icon-etc,overlays,tabs}.css`
- `packages/ui/test/{control-feedback,dialog-motion,shared-layout}.test.tsx`、`tests/e2e/workflows/t3-ui-01-controls.spec.ts`

票据验收条件与实现位置

1. **尺寸、间距和命中（D2、D6、A01、A02、A04、A06）** · `tokens.css` 提供普通及紧凑、微型的尺寸和图标值，`btn.css` 在 `data-control-toolbar` 容器的 819／820px 两侧使用 36／18、32／16，触摸档普通控件为 44／18，独立数据行 token 为 36／32／44。共享四控件可用 `controlSize` 明确角色，保留现有搜索外盒扣两边框与原生 Select。粗指针工具按钮在保留视觉高度时为 44px 命中预留空间，分段和紧邻标签动作使用独立盒。
2. **视觉状态与单缝（A02、A04）** · `btn.css` 和 `icon-etc.css` 统一按钮状态，普通按下 .97，菜单触发器保持稳定，减少动态时立即呈现。2px 内圈保留给键盘控件，程序化 `tabindex="-1"` 标题保留焦点位置。分段使用一个组外框、单条内缝和扣掉实际 1px 内缩的圆角。按 Lead 单独授权，`core.css` 仅删除末尾跨全局的 `button:not(:disabled):active, [role="tab"]:active` 规则。
3. **标签（A05、A06、A07）** · `TabStrip.tsx` 与 `tabs.css` 将 12px 关闭图保在固定槽内，悬停、键盘与触摸改变图形可见性。溢出时完整揭示活跃标签，只淡出前缘被截部分。关闭确认取消还给实际触发按钮，成功关闭优先找相邻可用标签，迟到的激活结果不会把焦点拉回。保留草稿和业务关闭边界。
4. **结果、空态和浮层（D7、A02、A05、A07、A08）** · `CopyFeedbackButton` 由调用者执行实际复制，成功原槽显示 12px Check 共 1000ms，错误有近场文案并可重试，卸载清理待回执和计时。 `EmptyState` 支持 `compact` 和 `page`。`Hint` 仍用 Radix 锚定和避边，在原生模态中挂入其顶层范围。共享菜单保留原 Portal；原生 `Dialog` 复用 MotionProvider，进出 200ms、透明度 0↔1、缩放 .98↔1。减少动态、Esc、取消、嵌套浮层和焦点恢复有定向测试。

确认原型指纹为 `8654faf4da7942cb7e9cb9002a81129a46814f442af84968c0ac545563280877`。[原型确认记录](/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/prototype-review.md#用户确认结论)

复刻参考固定在 T3 Code `5c9b36d97d1b41777f054ab7707557b455fa5771`。采用共享按压与尺寸、组边、同槽关闭、回执、空态和对话时序，适配 Huhu 的现有组件与宿主接口。[固定提交](https://github.com/pingdotgg/t3code/commit/5c9b36d97d1b41777f054ab7707557b455fa5771) · [Button](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/button.tsx#L8-L62) · [Group](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/group.tsx#L7-L19) · [关闭槽](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/panel-tab-close-button.tsx#L18-L31) · [复制回执](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/DiffFilePathCopyButton.tsx#L18-L44) · [Tooltip](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/tooltip.tsx#L162-L175) · [空态](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/empty.tsx#L5-L52) · [对话框](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/dialog-styles.ts#L1-L14)

Modern Web Guidance 用于核对尺寸容器查询、触摸留白、键盘焦点、Modal 和锚定浮层。主检出已安装的 Electron 44.9.1 二进制包含 Chromium 152.0.7977.167。在共享 Web 保留既有原生 Select 和 Radix 定位路径，新增查询采用 Baseline Widely available 的尺寸容器查询。

实际验证

- `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/ui/test/dialog-motion.test.tsx` · 16 项通过。
- `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/ui/test/shared-layout.test.tsx` · 5 项通过。
- `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/ui/test/control-feedback.test.tsx` · 3 项通过。
- `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm --filter @huhu/ui typecheck` · 通过。
- 改动文件 `pnpm exec oxfmt`、改动 TS/TSX 的 `pnpm exec oxlint -c oxlint.json` 和 `git diff --check 28868215..HEAD` 均通过。单测及类型检查逐项持同一个锁，启动前检查了内存、cgroup 与磁盘。

## 未运行的验证

- Lead 跑 `tests/e2e/workflows/t3-ui-01-controls.spec.ts` 的「T3 共享控件容器断点、焦点与粗指针命中」和「T3 标签关闭槽、390px 滚入与取消归焦」。
- Lead 回归 `tests/e2e/knowledge/layout-tab-menu.spec.ts` 的「U01 工作台 12 个标签单行溢出、多行稳定与重开保留」。与 05、06 联验真实宿主剪贴板。
- 共享 Web 浏览器实际验收、四主题与字号矩阵、视觉取证、A08 性能测量、构建、打包、全仓检查和完整套件归整合验收。

## 阻碍与接续

- 票 01 无实施阻碍。主检出的视觉基线日志记录了 6 个原有断点缺少一侧的宽度样本，分别为 300、330、350、420、440、450px。这是 Lead 的宽度矩阵验收项。[基线日志](/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/visual-baseline.log)
- 下游用 `data-control-toolbar` 标记有实际可用宽度的工具组，02 在根写 `data-density`。05、06 使用 `CopyFeedbackButton` 时在实际写入完成后才 resolve，返回 false 或拒绝会显示重试提示。若同一槽换了复制对象，用对象键重新挂载，以清除前一对象的状态。

## Lead 验收

- 2026-12-05 Lead 审阅提交 `ed6a0839`、`4bbf2994` 通过，manifest 记 `done`。业务验收见 [evidences/01-shared-controls.md](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/evidences/01-shared-controls.md)。E2E 与视觉在集成分支由 Lead 运行。
- 后续：同终端接 task02 = 票 03，沿 `t3/ui` 继续。

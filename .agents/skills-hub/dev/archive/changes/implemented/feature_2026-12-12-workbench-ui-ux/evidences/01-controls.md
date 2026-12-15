# U01 · 公共控件、外观和提交图

[原票](../tasks/01-controls.md) · [确认稿](../prototype-review.md) · [图谱交回](../../../../../../tools/herdr-core/2026-12-13-alignment/t2rq/report01.md)

## 2026-12-13 提交图接口

源码检出 `alignment/ui` 从 `429675fd3` 分出。已回读图谱与文件读取的更改。按父引用画线，显式选中才展开，窄栏回退保存选中，组件以连接和仓库身份隔离。根提交使用空树，合并提交相对第一父提交，改名的前后路径均走可读检查，路径未获授权时不计入变更行数。HomeCLI 测试桩已同步行数和受限状态。

[U09](../tasks/09-terminal.md) 和 [U14](../plan.md) 各自接入真实调用方，复用 `packages/ui/test/commit-graph-fixture.ts`。仍需核对同名跨机器、撤权、窄栏焦点、展开后的实际宽度以及二进制和改名样本。单测、E2E 和产品视觉均未签收。

## 2026-12-13 外观与操作

[控件交回](../../../../../../tools/herdr-core/2026-12-13-alignment/t2rn/report01.md)覆盖四张主题预览、跟随系统、弹层归焦与控件命中区域。颜色来自 `packages/ui/src/themes/`。Apple 取蓝，Claude 取陶土色，Notion 取紫，Vercel 取中性色，各分明暗。[U02](../tasks/02-shell.md) 接入真实功能栏，明暗和主题切换后须比对侧栏、按钮、选中和未读状态。生成前的暂存差异留在批次开工目录 `U01-before-theme.patch`。

`pnpm gen:themes` 通过。U01 首次代码提交 `c0a57c74f6df9d0e6725184eaa427a0740717b3a`，UI 检出含 U02、09 并行修改。以 `pnpm exec vitest run` 单文件执行，原件在 `temp/dev/2026-12-12-workbench-ui-ux/tasks/01-controls/` 的 `ui-<文件名主干>/`。theme 52、commit-graph 4、commit-graph-selection 3、commit-graph-resize 1、anchored-popover 8、dialog-motion 22、appearance-density 9、system-delete-dialog 12，均通过。

[独立审查](../../../../../../tools/herdr-core/2026-12-13-alignment/t2s9/report03.md)要求跟进越过当前页的父提交定位、默认预览显式选文件后刷新、未转移焦点的子层 Esc 以及拒读状态区分。两端实际容器和 P7 色样仍需核对。

`a6b635a64` 修复上述四项。修前 `ui-*-red` 的读取、选择、弹层分别失败 1、2、1 项，修后 `ui-*-fix` 依次通过 4/4、5/5、9/9。父节点在已取范围外会补读到既有上限，过界保留提示。

[独立复核](../../../../../../tools/herdr-core/2026-12-13-alignment/t2s9/report05.md)确认四个反例有对应修正。另需核对跨页读取失败重试时的焦点。

### 表格触控尺寸

七项验证 tasks/01-web/win-table-r2-fcc486a8f 上，Windows 混合指针的普通密度行高实测 60px，旧用例固定期望 36px。44px 内容按钮叠加两侧共 16px 内边距，虚拟估算与实际高度不符。0adf9d232 把行高统一为桌面 36、紧凑 32，触摸密度或任一粗指针 44。移除内容按钮的重复垂直内边距，虚拟表订阅指针变化。用例按实际粗指针核对行、变量和操作区按钮，保留 199/200/201、End、滚底、调列、详情与返回焦点，win-table-0adf9d232 1/1。

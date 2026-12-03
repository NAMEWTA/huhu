# Task 05 ｜ Tasks 布局与分类回归

已更新共享工作树 `/home/wta/projects/huhu-program-work` 的 `tests/e2e/workflows/tasks-layout.spec.ts`，仅触及 task05 指定的 U04 和分类操作用例。HEAD 为 `aa9213e17ac4f6629bf5721994c836a6027495de`，留给 Lead 提交。

## U04 100% 和 125% 单栏键盘创建

- Pass 7 的两份 `error-context.md` 均显示 `narrow: true`、`fitsInline: true`、`stacked: false`。两份 `trace.zip` 中的 `test.trace` 在第 90／80 行记录同一失败。Trace 只有测试动作和诊断附档，结论结合依赖源码与已确认的画面。
- 这是过时的几何取样。原断言对 `.hu-form-primary` 的所有直接子元素取矩形。日期控件随 Task 04 放到表单主列后，React Aria `DatePicker.mjs` 在每个日期字段外额外渲染一个同级 `HiddenDateInput`。本机 `react-aria-components@1.22.1` 的 `dist/private/HiddenDateInput.mjs:29–38,59–68` 将它固定定位在 `top:0; left:0` 并标 `aria-hidden=true`。它参与 DOM 枚举却不占字段行，导致左对齐或上下顺序比较失败。Tasks v2 的 `prototype/actions.js:130–150` 和第三轮 `temp/dev/stage1-visual/reviews-r3/b1.md:16` 均确认通用字段按单列排列。
- 在 `tests/e2e/workflows/tasks-layout.spec.ts:377–389` 从矩形取样中排除同时满足 `aria-hidden=true` 和 `position: fixed` 的辅助节点。真实字段仍按原 2 CSS px 左对齐和 1 CSS px 相邻边界误差比较。原宽度、横向不溢出、Agent 选值和滚动、固定保存栏、键盘提交及 API 落盘断言继续执行。

## 多级分类与任务移动

- Pass 7 的 `error-context.md` 包含已渲染的「文件夹操作 网站」。`trace.zip` 的 `test.trace:78` 记录在点击保存改名后直接调用 `locator.focus()`，第 86 行记录行操作透明度依然为 0。该输入顺序没有进入键盘 Tab 模式。Task 04 的 `plugins/tasks/src/ui/tasks.css:653–660` 在桌面通过 `:hover`、后代 `:focus-visible` 和排序拾起显示操作，在无 hover 设备默认可见。这与已验收的 `reviews-r3/b1.md:9` 和 `reviews-r3/b2.md:8` 的静止选中态相符。
- 在 `tests/e2e/workflows/tasks-layout.spec.ts:588–625` 保留原鼠标离开隐藏、悬停显示及改名外观断言。改名弹窗关闭后，从「网站」分类键入 Tab，确认焦点进入排序手柄且操作组打开，再 Tab 到菜单并用 Enter 激活。「移动到」后仍核对分类树和任务的 ID、原物理路径、新分类路径。
- 在 `tests/e2e/workflows/tasks-layout.spec.ts:626–642` 增加触屏分支。移动弹窗关闭后启用 Chromium 触摸模拟，要求 `(hover: none)` 匹配，确认「团队」操作直接可见，并发送触屏按下／抬起打开菜单。复用仓库在 `tests/e2e/workflows/acceptance.spec.ts:899–929` 的 CDP 模拟方式。Chromium 将模拟设备切到无悬停的实现见 [DevToolsEmulator::SetTouchEventEmulationEnabled](https://chromium.googlesource.com/chromium/src/%2B/220a655c9807c6c27e1e593707975cd6e8ab9048/third_party/blink/renderer/core/inspector/dev_tools_emulator.cc)。

## 验证与 Lead 重跑

- 定向 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/tasks/test/tasks-module.test.tsx` 通过，**50/50**。其中包含详细新建按原型字段顺序、Agent 目标在正文后，以及分类复制、移动、删除预览与恢复用例。日志 `temp/dev/stage1-e2e-pass7/t27v-task05/tasks-module.log`。`git diff --check -- tests/e2e/workflows/tasks-layout.spec.ts` 通过。
- 未运行 E2E、构建、lint 或 knip。真实 Electron 单列几何、Tab 顺序和触屏轻触由 Lead 重跑下面三个用例验证。Pass 7 日志 `temp/dev/stage1-e2e-pass7/tl-graph.log` 中的关系图窄宽失败另有修改，不计入本票。

```bash
pnpm e2e tests/e2e/workflows/tasks-layout.spec.ts -g 'U04 .*单栏键盘创建|多级分类与任务移动'
```

用例为「U04 1280×800 100% 个人待办和 Agent 单栏键盘创建」「U04 1280×800 125% 个人待办和 Agent 单栏键盘创建」「多级分类与任务移动」。

# 单图标主题切换验收

基于 main 的 c3c96f249 和本次工作区差异。Windows，Electron 44.9.1 / Chromium 152，临时资料库和隔离桌面。Web 使用单工作进程无头 Chromium。界面图和本机日志保存在忽略目录 `temp/skills-hub/dev/2026-12-20-theme-icon/`，不含用户资料库。未修改本机安装版本。

## 视觉和交互

- 1430 × 930 桌面，同一位置的 58 × 28 双图标滑块替换为 32 × 32 按钮。18 × 18 图标，悬停出现圆底，键盘聚焦可见焦点环。改前见 before-start.png、before-end.png，改后见 motionFinal-start.png、motionFinal-end.png、motionFinal-key.png。
- 在真实桌面工作台暂停并采样动效，80、210、320、420 ms 的角度分别约 27°、180°、318°、360°。反向变形至太阳时角度继续增长至 720°。检查正常播放、连按后持久化、重载、打开搜索后点按、系统减少动效以及强制颜色仿真。原型也在无头浏览器双向点击，角度和图形同步。
- 触屏仿真宽度 320、390、768、820，每次命中区 44 × 44，四角内缩 2 像素均命中。左上角点按后逐次读回深、浅、深、浅。完整角点检测见 compareNew-node.log。

## 验证范围

- 分别执行 `pnpm exec vitest run <文件>`，control-feedback 13、theme 54、motion-tokens 2、appearance-density 12，共 81 项通过，无跳过。
- 在独立桌面以 Playwright 单 worker 运行 workflows/u02-shell.spec.ts 中明暗按钮与跨断点两项、workflows/ux-shell-workbench.spec.ts 中 U16 触屏全局新建、workflows/notification-island.spec.ts 中顶部通知灵动岛，共 4 项通过。覆盖系统明暗、键盘、动效中断、触控、刷新及设置回读。
- `pnpm --filter @huhu/ui typecheck`、`pnpm --filter @huhu/workbench typecheck`、`pnpm lint`、对变更源码的 `pnpm exec oxfmt --check` 和 `git diff --check` 通过。
- `pnpm build` 通过，桌面渲染产物和编辑器样式冲突检查为零。未运行全量单测、全量 E2E、其他操作系统或其他浏览器内核。

## 复验与边界

1. 工作台第一次类型检查报告待写入快照推断为隐式 any，声明 Appearance 类型后复验通过。
2. 首轮桌面探测发现公共按钮样式将旋转时长压到 120 ms。改用图标类选择器后实测 420 ms。中途开启减少动效时，最初仍有四个形变过渡。显式终止后复测剩余动画数为零。
3. 首次触控用例在通知胶囊的圆角失败。安装版也可复现。为通知胶囊复用同一矩形点击规则后，通知与触控两项均通过。
4. 另跑 tests/e2e/shell.spec.ts 的「08 展开搜索」一项失败。原测试在点击主题按钮前要求搜索按钮宽度不变。安装版 v0.0.17 与本次构建实测均由 107.61 缩至 28 像素，右缘不动。保留原搜索样式和断言，未改写这项测试。独立桌面复测搜索展开、输入、点击主题按钮后面板收起且主题已保存，见 motionFinal-node.log。

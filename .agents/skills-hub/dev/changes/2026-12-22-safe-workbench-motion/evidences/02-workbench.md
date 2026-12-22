# 工作台与共享控件

- Windows 上逐个执行 `pnpm exec vitest run <文件>`。UI 控件 `packages/ui/test/control-feedback.test.tsx` 13 项、滑动 `packages/ui/test/swipe-action-row.test.tsx` 23 项、工作台 `packages/workbench/test/app-shell-motion.test.tsx` 23 项、SSH `plugins/ssh/test/workbench-motion.test.tsx` 19 项、HomeCLI `plugins/homecli/test/workbench-motion.test.tsx` 72 项均通过。SSH 测试有 React act 警告，HomeCLI 有 jsdom 标签警告。
- `tests/e2e/workflows/u02-shell.spec.ts` 初验 4 项通过。公开 Web 工作台在无头 Chromium 下用键盘切换主题，模式读回、系统模式、减少动效、刷新持久化和位置均符合。核对图标栏、菜单、焦点、断点和抽屉。
- Gemini Neon（XHigh）仅评审三张模拟数据截图，意见处理见决策记录，临时终端已回收。第二轮 Windows 渲染复核三字名称留白、完整选中框、单账号表单和暗色窄屏。根构建输出 0.0.23，桌面样式冲突两份均 A/B/C 为零。
- 最终桌面栏宽 45px，触屏仍为 53px。Playwright 以一个 worker 运行 `tests/e2e/workflows/` 下 U02 的 4 项、P7 空资料库和触摸密度、T3 断点与四套主题、UX04 公开 Web 300、320 和 390px 的布局，共 9 项通过。另跑 `tests/e2e/ssh/settings.spec.ts` 的 H10.1，高亮规则排序、保存、删除、工具栏均通过。Linux 专属 HomeCLI 环境测试只更新了按钮定位，未在 Windows 运行。
- 全仓 `pnpm typecheck`、`pnpm knip` 通过。行尾按钮滑开后改用具名收起操作，另跑 `pnpm --filter @huhu/ui typecheck`、滑动行 23 项、`pnpm build`、`pnpm lint`、`pnpm format:check` 及 `node scripts/ok-patches.mjs --check-vendor-directories` 通过。实际产品发布版本以后续标签指向的提交为准。

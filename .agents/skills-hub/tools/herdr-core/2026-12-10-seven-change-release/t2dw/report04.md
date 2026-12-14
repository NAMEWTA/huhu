# UX06 长任务列表功能回归回执

候选提交 `c08fbdb39945c92706a4f80ffef07effa0e42c3b`，父提交 `b8ecef30`，分支 `batch/seven-task-list-motion`，提交时工作树干净。

## 交付

- 新增 `tests/e2e/workflows/tasks-long-list.spec.ts`，复用 UX12 临时 Vault 和服务计数，验证 1,000 条开放任务。使用持久化设置与重载应用 Apple 浅色、减少动效，以及 compact、default、touch 三种密度。原 UX12 性能采样用例、夹具和统计代码保持原样。
- 从首屏边界的标题开始通过 Tab 和 Shift+Tab 到达相邻行，向下送真实滚轮输入至末尾。按真实 ID 用 Enter 打开末项，核对详情与 `aria-current`，关闭后核对返焦并继续双向 Tab。根分类批选以空格切换末项复选框，核对已选项计数，并对照开关详情和批选时的可见行高及相对位置。
- 每种密度将末项按钮和选中复选框的 Chromium CDP AX 节点录入附件，核对角色、名称、可暴露状态与 checked 值。附件记录浏览器可访问性树中已进入视口的目标。系统读屏器的浏览顺序、语音输出和离屏虚拟光标仍需具体读屏器实测。Modern Web Guidance 用于核对顺序键盘与离屏边界。

## 验证状态

- 定向格式化及 `git diff --cached --check` 通过。
- 在 Lead 环境运行 `pnpm e2e tests/e2e/workflows/tasks-long-list.spec.ts`，用例名为「UX06 千条任务在三种密度下可滚动、顺序键盘导航和批选」。复用既有制品时用 `HUHU_UX12_DESKTOP_APP` 指向同一应用根目录。worker 未运行 E2E、新单测、构建或全仓检查。CDP 附件及实际功能结果仍待 Lead 跑出。

## 性能原件补查

只读解读 Lead 的 `a113f68f` trace。按每主题打开、关闭各 60 个 input→settled 窗口聚合。与旧 `f6c41e22` 相比，浅／深色打开的 `UpdateLayoutTree` 中位为 220.2／230.9 → 43.6／43.9 ms，关闭的 Layout 中位为 228.8／234.9 → 33.9／34.0 ms。候选主线程窗口内最大 `RunTask` 中位仍为打开 142.6／147.9 ms、关闭 108.1／103.0 ms。

240 个候选 click 均匹配到构建文件 `index-D3wET2C1.js:92039` 的 React 同步调度微任务。click 内该位置的最长回调中位为打开 73.72／73.88 ms、关闭 63.48／59.51 ms。Trace 没有逐组件 CPU profile。源码可确认详情选中切换重建 RowContext 并重渲染所有任务行。后续按 task05 隔离行呈现与动作引用，再由 Lead 用同口径量实际呈现、慢帧与长任务。

[候选原件](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/task-list-a113-metrics/electron-baseline-1796899921485-488673) · [旧基线](../../../../dev/archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/12-integrated-verification-gpt-review-and-release.md)

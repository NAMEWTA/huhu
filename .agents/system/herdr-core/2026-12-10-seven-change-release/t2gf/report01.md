# HomeCLI 窄屏终端与分栏回执

执行者 t2gf，交回 Lead t2dd。工作树 seven-pty-geometry，分支 batch/seven-pty-geometry，提交 `a6c6daa48aec1a02829fc262461fcb2a5442a29e`。提交后工作树干净。

## 原始证据

冻结版 d4d2 的 UX08 Web 初始采样中，800×576 下终端外框高 48px，xterm 和真实 stty 均为 1 行 94 列。U0 的 Web 上下分隔条可调范围为 0。画布从固定标题、标签、目录及工具条分配剩余高度，两栏最小尺寸加分隔条需要 306px。repaired/results 另记录了窄屏拖入文件回车后只能看到新提示符，以及两个窗格的变更审查菜单项同时被测试定位器命中。

## 本次修改

在 HomeCLI 容器宽度不超过 62rem 时，工作区为画布预留随视口高度变化的空间，标题和辅助区域随工作区滚动。聚焦终端时同时校正画布和 HomeCLI 主区滚动位置，移动端输入按键横向滚动。远端工作区分栏沿用与本地相同的画布规则，预览保留独立高度。补入聚焦下栏时两层滚动的定向单测。

UX08 保留 800×576 初始视口及分栏拖动，移除拖动前拉高至 760px 的步骤，并要求初始 PTY 大于一行。U0 保留其 800×700 Web 视口。拖放和图片粘贴只读真实 xterm 行，核对插入路径、回车前后的 shell 回显。跨检出审查在打开的分栏菜单内定位操作，保留请求及文件内容断言。UX09 和 UX10 沿用已有更改，UX10 当前已按「快速模式」定位。

## 已测与缺口

本次无运行验证。以上数值来自旧候选，实际修复效果待 Lead 在含本提交的版本验收。已完成 Modern Web Guidance 的布局与响应式指南检索，以及改动和提交范围核对。

Lead 的定向单测为 `plugins/homecli/test/workspace-canvas.test.tsx`。E2E 为 `tests/e2e/workflows/workbench-baseline.spec.ts` 中 U0 真实 PTY、UX08 实际 PTY、UX09 Space 树、UX10 按需启动器，以及 `tests/e2e/agents/homecli-workbench-tools.spec.ts` 中「狭窄终端拖入文件和粘贴图片」及「同标签跨检出切换」。两端须核对真实 stty、末行和光标命中、拖动前后比例与网格变化。未安装依赖，未运行单测、E2E、类型检查、构建或打包。

# 08 在可恢复的分栏中操作同一真实终端

从任意活动 pane 创建、调整、移动或还原终端后，绑定进程、输入顺序、焦点和尺寸正确。观察者与控制者可区分。

- **规格范围**　P4，规格 §2、§4，来源 §7–8、§13.3。[本地规格](../spec.md) · [原 Issue](../source/issue-19.md)
- **直接依赖**　[04 在选定机器管理工作区、文件和 Git](04-target-workspaces.md) 提供分区布局与目标终端身份。[07 确认首次准备、远端工作区与关闭交互](07-workbench-prototype.md) 提供对应布局、动作后果及状态的确认原型。生产标签栏取自 [U01](../../bug-fix_2026-11-30-workbench-ux-repair/tasks/U01-shared-layout.md)。
- **实施范围**　工作区画布、受控布局 document、终端适配与必要的共享 TerminalView 改动。本票是 TerminalView 公共改动的唯一写入者，使用 [U01](../../bug-fix_2026-11-30-workbench-ux-repair/tasks/U01-shared-layout.md) 的标签栏。#20 05 提交适配需求，Lead 在两个插件串行复验。

当前实现可从以下位置查阅。[布局树](../../../../../../../../plugins/agent-cli/src/shared/workspace-layout.ts) · [画布](../../../../../../../../plugins/agent-cli/src/ui/WorkspaceCanvas.tsx) · [终端组件](../../../../../../../../packages/ui/src/components/TerminalView.tsx) · [终端桥](../../../../../../../../plugins/agent-cli/src/engine/terminal-bridge.ts)。

[复刻源码与绝对路径](../../feature_2026-11-30-program-workbench-wave/sources.md#homecli)

## 验收

- [x] 四边、中心和跨 Tab 移动显示真实目标。一次手势一次版本提交。拖动中 Escape、失焦或丢 capture 还原。过期写入无法覆盖较新布局。
- [x] Tab 栏使用界面修复 U01 的共享标签栏原语（[规格 §2.6](../../bug-fix_2026-11-30-workbench-ux-repair/spec.md)）：右键菜单为关闭、关闭其他、关闭左侧、关闭右侧、全部关闭，批量关闭时把仍在运行的终端列进同一个确认框（与旅程 6 的关闭后果一致）；单行收起与多行换行两种排列都可用。
- [x] 在本地和远端操作中文 IME、长粘贴、备用屏幕、Ctrl-C、终端搜索、链接、缩放与 DPR。隐藏页不抢键，恢复后收到最新尺寸，慢输出和缓存淘汰后仍能附着原进程。
- [x] 切换、settle、park/keep、关闭/隐藏、借用观察及聚合确认均和原型一致。记录操作前后地址、代次和进程数，检查没有重复输入。

## 验证入口

[布局测试](../../../../../../../../plugins/agent-cli/test/split-layout.test.ts) 核对树与版本。Lead 在 [Web 终端入口](../../../../../../../../tests/e2e/workflows/web-terminal-widgets.spec.ts) 与真实 Electron 上实测输入、焦点、关闭及不同容器尺寸，另做 SSH 共享终端回归。

[本票验收报告](../evidences/08-terminal-canvas.md)

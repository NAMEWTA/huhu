# 07 确认首次准备、远端工作区与关闭交互

可操作原型让用户试走首次进入、远端故障、分栏、历史和关闭会话，并确认每个按钮会影响哪些进程。

本票的[原型版本与用户确认](../prototype-review.md)已落实，继续核对 01 的领域合同及同状态参考画面。验收进度见文末原报告。

- **规格范围**　P4 体验前置，规格 §1、§3–4，来源 §7–8。[本地规格](../spec.md) · [原 Issue](../source/issue-19.md)
- **直接依赖**　[01 冻结目标身份、功能对照和测量基线](01-baseline.md) 提供上游动作清单、用户旅程和对象/关闭契约。
- **实施范围**　已有产物见本 Change 的 prototype/ 与 prototype-review.md。原型使用 Huhu 设计系统和模拟状态。此票负责体验证据。

当前实现可从以下位置查阅。[当前主界面](../../../../../../../../plugins/agent-cli/src/ui/AgentCliModule.tsx) · [布局画布](../../../../../../../../plugins/agent-cli/src/ui/WorkspaceCanvas.tsx) · [项目视觉规范](../../../../../notes/context/design-system.md)。

## 验收

- [ ] 侧栏、主区、辅助栏、状态栏按[规格 §4 对照表](../spec.md#4-herdr-app-交互对照与验收)逐区照搬 herdr-app：机器分组的 Spaces 与“New space there”、Agents 区与历史入口、底部 Settings/Add machine、主区居中空态、顶栏 Files/Changes、单行状态栏。与[用户截图 13](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/source-screenshots/13-herdr-app-reference.png) 同尺寸并排截图，偏差逐条记理由。
- [x] 去掉[截图 12](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/source-screenshots/12-homecli-workspace.png) 中的自创件：空分栏卡片里的移动箭头组、常驻会话历史栏、Spaces 标题旁三个图标、虚线“新建 Space”。分栏移动改用拖动与快捷键，与上游一致。
- [x] 桌面与窄容器从机器/工作区进入，试走首次安装中、失败重试、在终端里完成登录、未知远端状态、历史抽屉和新分栏落点。日期、对话框与表单使用[界面修复 Change](../../bug-fix_2026-11-30-workbench-ux-repair/spec.md) 的共享原语。
- [x] 实际操作 observer、settle、park、keep、关闭 pane/Tab/工作区，标出受影响集合、安全初始焦点与取消后焦点。按版本记录用户确认的页面、状态以及待改部分。

## 验证入口

以固定版 herdr-app 的实际渲染同屏对照，记录 Huhu 原型的版本、宽度、主题及操作序列。新的确认仅约束涉及这些画面的实现。[主要上游命令](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/docs/commands.md)

[本票验收报告](../evidences/07-workbench-prototype.md)

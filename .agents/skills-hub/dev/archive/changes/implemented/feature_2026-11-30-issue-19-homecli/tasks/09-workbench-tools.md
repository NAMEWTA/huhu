# 09 接通 Agents、历史、文件、变更与设置入口

用户能从当前工作区看到谁在等待，peek 或固定会话，恢复历史、查看代码和提交差异，并用命令面板到达同样的动作。

- **规格范围**　P4，规格 §3–4，来源 §7、§13.3。[本地规格](../spec.md) · [原 Issue](../source/issue-19.md)
- **直接依赖**　[05 按主机读取可追溯的原生历史](05-native-history.md) 提供经目标身份核验的原生来源服务。[08 在可恢复的分栏中操作同一真实终端](08-terminal-canvas.md) 提供可定位指定运行对象的真实布局与视图动作。
- **实施范围**　辅助面板、机器/工作区树、新建菜单、命令贡献、设置/通知与 parity 表。复用 04 的 Git、文件和 worktree 操作。

当前实现可从以下位置查阅。[历史面板](../../../../../../../../plugins/agent-cli/src/ui/history/HistoryPanel.tsx) · [变更视图](../../../../../../../../plugins/agent-cli/src/ui/ReviewPanel.tsx) · [文件视图](../../../../../../../../plugins/agent-cli/src/ui/WorkspaceFilesDialog.tsx) · [新建菜单](../../../../../../../../plugins/agent-cli/src/ui/LaunchMenu.tsx)。

[复刻源码与绝对路径](../../feature_2026-11-30-program-workbench-wave/sources.md#homecli)

## 验收

- [x] 验证 Agent 父子树、pin/已读与 unknown，临时 Peek/正式 pane/park 往返。在有同名历史的两台机器中，从树、搜索与历史入口均定位同一选中对象。
- [x] 在 Files/Changes/worktrees 实际操作预览、限定文件的提交、打开和安全删除。新建菜单、模板、状态栏、最近命令、布局预设/区域开关/字体主题可达。
- [x] 用文件拖放、图片粘贴、右键和链接定位覆盖平台/目标差异。只插入成功抵达目标的路径，无隐式回车。800×600 和高缩放下终端输入可达，缺能力显示具体限制。

## 验证入口

用确认版本与真实 herdr-app 同场景逐行回填 Issue §7 动作矩阵。复核 [终端粘贴](../../../../../../../../packages/ui/test/terminal-paste.test.ts) 与 [终端内容](../../../../../../../../packages/ui/test/terminal-content.test.ts) 的受影响用例。

[本票验收报告](../evidences/09-workbench-tools.md)

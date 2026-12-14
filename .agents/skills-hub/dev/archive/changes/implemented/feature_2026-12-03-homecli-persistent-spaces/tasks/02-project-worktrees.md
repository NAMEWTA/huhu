# 02 把同一 Git 项目的工作树收进一个 Space

已交付，Linux 最终候选验收通过（[验收报告](../evidences/02-project-worktrees.md)）。

用户在机器下展开项目即可看到主工作树与仓库目录之外的关联检出。Huhu 和 Atlas 各自都能有 `feat/review`。本票负责在本机与远端识别项目、列举工作树，以及从侧栏和文件工具打开、创建、移除检出。[规格 §1–2](../spec.md#1-机器space会话和视图) · [Q2、Q4 原答复](../decisions.md)

**直接依赖**　[01 机器上的持久 Space](01-machine-spaces.md) 提供从机器行添加目录、重复添加时定位原 Space 的入口和选择结果。本票将该入口的识别范围扩展到同一仓库的其他检出。

**实施边界**　用目标机 Git 公共目录识别项目，用目标机清单中的规范检出根区分工作树。向启动、会话归属和面板提供同一套机器、Space、检出定位。当前本机和远端的 open/create 会给子检出绑定 Space，需要同批切换能力描述、实际调用者和原断言。原型 v5 的「同名工作树 · Huhu 和 Atlas」可核对层级和空工作树入口。项目归属与侧栏版式均以已确认的原型 v5 为准。[侧栏 `spaceChildren`](../prototype/workbench.js) · [定位规则与现有入口](../design.md#一个项目有多份-worktree-时如何定位) · [确认范围](../prototype-review.md#用户确认)

## 验收条件

- [ ] 在同机两个独立 clone 中建同名分支，将一份检出放在仓库目录之外。分别从主目录和关联检出添加、打开，侧栏每个项目只有一个 Space，各检出路径与该机 `git worktree list --porcelain -z` 一致。其他机器的同名仓库独立显示。
- [ ] 从项目创建一份 worktree，返回原 Space 并定位新检出。选择空检出能看到该路径与启动入口。仅打开或选中检出时，磁盘 worktree 数和 HC 进程数保持原值。
- [ ] 分支切换后更新名称，detached HEAD 能以短提交辨认。普通目录直接列会话。检出移动、移除或无法核实时显示原因。显式移除仍有原有影响预览，取消后文件和检出存在。在隔离仓库确认移除一份干净检出，Git 清单和侧栏只消失该项，主树及其他检出仍可使用。
- [ ] A13 从 main、feat/review 两栏分别打开「文件」，滚动长目录后使用标题栏分支图标。悬停、Tab 聚焦及 Esc 可读／关闭提示。打开与取消可回到同一检出和文件，Git 清单及 HC 数量与操作前一致。用既有工具完成列举、打开、新建和移除预览，并核对离线、普通目录和只读目标的可用入口。[文件面板原型](../prototype/index.html?view=files) · [批注四](../source/04-worktree-header-action.png)
- [ ] 从 A16 的 Git 项目菜单和 A13 的文件标题栏分别进入工作树工具。对照实际机器和项目，取消后检出清单保持原值，普通目录没有 Git 专属命令。[菜单原型](../prototype/index.html?view=remote-menu)

对应 A8 的 worktree 工具、A9 的项目识别及 A13 的标题栏入口。后续在隔离测试仓库分别用 Git 清单和 Space 列表核对。[本机 worktree 能力](../../../../../../../../plugins/homecli/src/engine/workspace-worktrees.ts) · [目标机 openWorktree/createWorktree](../../../../../../../../plugins/homecli/src/engine/target-workspaces.ts) · [双机 Git 定向用例](../../../../../../../../plugins/homecli/test/target-workspaces.test.ts)

[本票验收报告](../evidences/02-project-worktrees.md)

# U01 共享页面骨架、卡片、表单对话框、数据表与标签栏

在 `packages/ui` 补齐页面骨架、卡片、表单对话框、紧凑数据表和标签栏，修正宽对话框进不了两栏的问题，并用 lint 防止模块再用裸容器拼页面。

- **规格范围**　规格 §2.1–§2.4、§2.6，审计 S1、W1、F1（共享部分）、X1（卡片部分）。[规格](../spec.md) · [审计](../audit.md) · [决定](../decisions.md)
- **直接依赖**　U00 的共享骨架、表单、数据表与标签栏版本已确认，可直接开始。Windows 原版测量另在 U00 留证。
- **实施范围**　`packages/ui` 组件与样式、`packages/workbench/src/shell/shell.css` 中的对话框宽度、工作台顶部标签栏（`AppShell.tsx`、`ui-store.ts` 持久化排列偏好）、Notes 文档标签栏（删除 `TabContextMenu`）、`scripts/` 下的样式/组件 lint。SSH、homecli 的接入与原私有菜单删除分别由 #20 05、#19 08 在各自替换提交中完成。

当前实现与参考：[工作台标签栏](../../../../../../../../packages/workbench/src/shell/AppShell.tsx#L251) · [Notes 标签栏](../../../../../../../../plugins/notes/src/ui/tabs/TabStrip.tsx) · [Dialog](../../../../../../../../packages/ui/src/components/Dialog.tsx) · [表单两栏](../../../../../../../../packages/ui/src/styles/components/tw.css#L223) · [宽对话框](../../../../../../../../packages/workbench/src/shell/shell.css#L1122) · [卡片](../../../../../../../../packages/ui/src/styles/components/small-etc.css#L20) · [DataTable](../../../../../../../../packages/ui/src/components/DataTable.tsx)。

## 验收

- [x] 宽对话框在 1280×800、125% 缩放下进入两栏，用共享示例表单验证必填项和操作区一屏可见。真实任务与自动化表单分别由 U04、U07 联验。
- [x] `.hu-card-alt` 的所有调用方逐一归类：作为卡片的补齐内边距与结构，作为纯边框的改用新类；代表性页面截图与原型一致。
- [x] 工作台与 Notes 的标签栏采用相同菜单，SSH 与 homecli 在相应接入票联验。共享菜单项目一致（关闭、关闭其他、关闭左侧、关闭右侧、全部关闭），边界项禁用；批量关闭含未保存文档或运行中终端时只确认一次。打开 12 个模块，在 1280×800 下分别验证“单行”（∨ n 列表可切换、当前标签可见）与“多行”（无隐藏、切换不跳行），重启后排列方式保留。
- [x] 数据表两档密度、跨整行分组行、悬停操作槽位、多选与批量工具栏在单测和视觉基线中覆盖。窄容器及键盘模式检查表头与单元格语义、滚动区域名称与焦点可达性。lint 规则对违规夹具报错。

## 验证入口

实施者逐文件运行受影响的定向单测，现有入口为[工作台偏好](../../../../../../../../packages/workbench/test/ui-store.test.ts)。Lead 串行运行[B01 标签菜单](../../../../../../../../tests/e2e/knowledge/layout-tab-menu.spec.ts)。扩展菜单与批量关闭断言，补工作台标签溢出和窄表格的键盘操作。

[本票验收报告](../evidences/U01-shared-layout.md)

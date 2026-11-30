# U01 共享页面骨架、卡片、表单对话框、数据表与标签栏

在 `packages/ui` 补齐页面骨架、卡片、表单对话框、紧凑数据表和标签栏，修正宽对话框进不了两栏的问题，并用 lint 防止模块再用裸容器拼页面。

- **规格范围**　规格 §2.1–§2.4、§2.6，审计 S1、W1、F1（共享部分）、X1（卡片部分）。[规格](../spec.md) · [审计](../audit.md) · [决定](../decisions.md)
- **直接依赖**　U00 确认的原型版本。
- **实施范围**　`packages/ui` 组件与样式、`packages/workbench/src/shell/shell.css` 中的对话框宽度、工作台顶部标签栏（`AppShell.tsx`、`ui-store.ts` 持久化排列偏好）、Notes 文档标签栏（删除 `TabContextMenu`）、SSH 工作区标签栏的菜单、`scripts/` 下的样式/组件 lint。homecli 的 Tab 由 #19 08 改用同一原语。

当前实现与参考：[工作台标签栏](../../../../../packages/workbench/src/shell/AppShell.tsx#L251) · [Notes 标签栏](../../../../../plugins/notes/src/ui/tabs/TabStrip.tsx) · [Dialog](../../../../../packages/ui/src/components/Dialog.tsx) · [表单两栏](../../../../../packages/ui/src/styles/components/tw.css#L223) · [宽对话框](../../../../../packages/workbench/src/shell/shell.css#L1122) · [卡片](../../../../../packages/ui/src/styles/components/small-etc.css#L20) · [DataTable](../../../../../packages/ui/src/components/DataTable.tsx)。

## 验收

- [ ] 宽对话框在 1280×800、125% 缩放下进入两栏，任务与自动化的必填项和底部操作一屏可见（与 U04、U07 联验）。
- [ ] `.hu-card-alt` 的所有调用方逐一归类：作为卡片的补齐内边距与结构，作为纯边框的改用新类；代表性页面截图与原型一致。
- [ ] 工作台、Notes、SSH 的标签栏右键菜单项目一致（关闭、关闭其他、关闭左侧、关闭右侧、全部关闭），边界项禁用；批量关闭含未保存文档或运行中终端时只确认一次。打开 12 个模块，在 1280×800 下分别验证“单行”（∨ n 列表可切换、当前标签可见）与“多行”（无隐藏、切换不跳行），重启后排列方式保留。
- [ ] 数据表两档密度、跨整行分组行、悬停操作槽位、多选与批量工具栏在单测和视觉基线中覆盖。lint 规则对故意写的违规用例报错。

## 验证入口

定向单测每次一个文件；视觉对照由 Lead 运行。不做兼容：被替换的旧实现、样式与测试在同一提交删除。

[本票验收报告](../evidences/U01-shared-layout.md)

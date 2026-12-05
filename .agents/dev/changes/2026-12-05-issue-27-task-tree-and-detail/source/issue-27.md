## 背景与复现

来自桌面版 [HUHU v0.0.3](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.3) 的实测反馈。已对照发布提交 `01a96b2` 与 [当前 main](https://github.com/NAMEWTA/huhu/commit/b391f0a6993dc616db1ba985c9532411cac8a6f2)，两者的 `plugins/tasks/` 目录 Git tree 完全相同。优先修复「点父分类看不到子分类任务」。

1. 新建分类 `A`，在它下面建 `a1`，分别放入一条未完成任务。侧栏 A 计数为 **2**，点 A 后中央「未完成」里却只有直属 A 的 **1** 条，另一条必须再点进 a1 才能看到。
2. 给 a1 的任务加普通标签 `待审`。回到分类列表，任务行上看不到它的分类标签和普通标签，难以识别任务归属。
3. 点击任务。右侧标题已支持点击改名，但修改正文还要点铅笔「编辑」，修改日期也会打开独立表单。
4. 详细新建任务与筛选都用了滑杆图标。新建分类表单提供手选颜色和自定义颜色，保留「默认」会写入 `null`，连续新建不能自动得到不同的分类色。

## 一、让分类树成为任务的浏览入口（最高优先级）

- 沿用 `id / parentId` 构建任意深度。节点左侧箭头只管展开、折叠；点击名称或按 Enter 选中分类、刷新中央结果。选中态与键盘焦点清晰可见。折叠 A 时，已经选中的 A 仍展示整个子树。
- 选择 A，取 **A 本身及所有深度后代** 的任务，按任务 ID 去重；选择叶子只显示该叶子的任务。根节点展示所有分类和直接放在根下的任务。保留「未完成」「已完成」分组，等待前置的未完成任务也可找到。树上的数字与对应子树的未完成条数一致。中央列表直接给出结果，不再要求用户逐层钻进子文件夹。
- 列表、分类关系图与批量选择共用同一组分类 ID。关系图中，后代任务属于当前范围；跨到 B 的直接依赖仍可作为外部节点显示，不进入 A 的列表、计数或批量选择。批量操作只处理用户勾选的任务。聚合浏览不能改写任务的直属分类。
- 在 A 视图中新建任务，默认直属 A。分类改名、改变父级、任务改归属后，路径、列表和计数一起刷新。树行缩进、展开箭头、选中底色和行尾计数可参照[工作台资源树](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/packages/ui/src/components/FileTree.tsx#L38-L80)。分类身份使用 ID，允许 `A/a1` 与 `B/a1` 分别存在。
- 分类行、右键/更多菜单及分类内列表均不提供「置顶」「上移」「下移」等手工排序入口，移除分类编辑器的「排序位置」和分类页的「手工排序」入口。保留新建子分类、重命名、**移到另一父分类**等实际组织操作。沿用稳定的同级展示顺序；不要把子树中的任务 ID 当作同一分类的排序请求提交。当前已定位到上移/下移的共享控件；「置顶」按验收项检查，现有分类菜单未发现独立置顶动作。

## 二、卡片展示归属与标签，创建时自动配色

- 复用现有两个字段：任务的 `folderId` 表示一个直属分类，`tags[]` 存储普通标签。一条任务属于 `A/a1` 且带 `待审` 时，在 A 的聚合结果中直接显示 **a1** 分类徽标与 **#待审**。祖先由树推导，不向普通标签写入 A、a1。不同分支出现同名分类时应能辨认完整路径，例如在同屏冲突时显示 `A/a1` 和 `B/a1`。根下任务用中性「未分类」标识。
- 分类列表、「接下来」、搜索、已完成及日历中复用任务行的地方统一展示。任务多标签在窄屏可折行或显示可展开的 `+N`，保留可读名称，不能挤掉标题和完成按钮。点击分类徽标可定位该分类，点击任务标题打开详情，两者互不误触。
- **只填分类名即可创建。** 在当前 Vault 的任务分类创建写入流程中分配稳定色号，树节点、卡片和详情用同一色号随主题渲染。前八个优先用主题已有的八组标签色；再建分类时，参考已有扩展色算法，分配下一个色号。连续新建的分类各自取得不同色号，不能在第九个又直接循环回第一个。刷新、改名、移动或切换明暗主题保持颜色身份；并发创建和重试服从现有写入队列及版本检查。普通标签按规范化名称取稳定样式，相同名称跨卡片一致。
- 新建表单去掉手选色和自定义色。主题色板统一管理文字、底色与色点；卡片始终显示名称。使用现有主题配置与共享组件，不为任务插件重复建设主题设置页面。

## 三、新建图标与详情直接编辑

- 把快速录入栏中打开「详细新建任务」的滑杆改为 Lucide `Plus`，悬停提示与无障碍名称明确为「新建任务」。点击加号保留已输入标题、当前分类等新建上下文。右侧提交按钮和 Enter 仍可快速创建；筛选继续使用原有筛选图标。加号单次激活只打开一份新建表单。
- 选中可写任务后，在现有右侧面板直接修改标题、正文、直属分类、普通标签、开始与截止时间；字段可直接聚焦、输入、选择日期。普通编辑流程不再打开第二层「编辑任务」弹窗。沿用任务类型允许的字段和只读条件，评论、依赖、提醒及 Agent 执行记录仍可查看。
- **建议保存交互**：面板内改动后出现「保存／取消」。复用现有草稿、校验、富文本 flush 与版本冲突处理。保存成功即刷新卡片，右侧仍停在本任务；改动尚未保存时切换任务、关闭详情或窄屏返回，提供保存、放弃或继续编辑的选择。保存失败保留输入，提示原因并可重试；遇到并发编辑提示重新核对，不静默覆盖。只读 Vault 或只读任务继续展示详情。

## 四、验收样例

建立分类 `A/{a1/deep,a2,a3}`、`B/a1`、`C`。除特别说明，以下均为未完成任务。

| 任务 | 直属分类 | 特征 |
| --- | --- | --- |
| T1 | A | 直属父类 |
| T2 | A/a1 | 带普通标签「待审」 |
| T3 | A/a1/deep | 已完成 |
| T4 | A/a2 | 等待前置 |
| T5 | B/a1 | 与 A 下的分类同名 |
| T6 | 根下 | 无分类 |

- [ ] 点 A，看到未完成 T1、T2、T4，展开已完成看到 T3；每条出现一次，树计数为 3。点 a1，仅见 T2 和 T3；点 a3 或 C 显示空状态。点根可找到 T1–T6，未完成计数为 5。折叠 A 不改变结果。
- [ ] 将 a1 连同 deep 从 A 移至 C，T2、T3 从 A 消失并在 C 出现；T2 的色号不变，路径随父级更新。改任务归属后的树计数、卡片徽标同步刷新。
- [ ] T2 的卡片直接可见分类与「待审」。在根视图能分辨两个同名 a1。连续新建 9 个分类均无需选色，第 9 个得到扩展色号；切换明暗主题并重开，树与卡片仍对应，文字可读。
- [ ] 新建入口显示加号；快捷提交和详细新建均可完成，不产生重复任务。文件夹树及分类内操作无置顶/上移/下移控件，仍能创建和移动子分类。
- [ ] 在桌面宽屏与窄屏分别从列表点开 T2，直接改正文、标签和日期，保存后重新打开能看到改动。覆盖取消、未保存时切换、版本冲突和只读查看。回归分类关系图的内外节点、批量选择及跨分类排序保护。

## 源码定位与交付

| 项目 | 现状与可复用入口 |
| --- | --- |
| 树与后代范围 | [侧栏递归节点与排序控件](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/plugins/tasks/src/ui/TasksNav.tsx#L113-L145) · [引擎累计子树计数](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/plugins/tasks/src/engine/folders.ts#L65-L85) · [已有子树范围函数](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/plugins/tasks/src/shared/folders.ts#L7-L16) · [列表目前只筛直属](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/plugins/tasks/src/ui/task-lists.ts#L84-L90) · [关系图目前只传单个分类](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/plugins/tasks/src/ui/graph-scene.ts#L14-L17) |
| 任务归属与操作 | [任务行元信息](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/plugins/tasks/src/ui/TaskRows.tsx#L82-L101) · [分类视图隐藏路径](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/plugins/tasks/src/ui/TaskFolderViews.tsx#L38-L73) · [分类页手工排序入口](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/plugins/tasks/src/ui/TasksModule.tsx#L784-L797) · [排序写入按单一分类提交](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/plugins/tasks/src/ui/useTaskOrdering.ts#L48-L54) |
| 配色 | [手动选色表单](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/plugins/tasks/src/ui/TaskFolderEditor.tsx#L95-L115) · [引擎创建分类](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/plugins/tasks/src/engine/folders.ts#L124-L141) · [现有主题标签色生成](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/packages/ui/src/themes/generate.ts#L39-L64) · [已有扩展色算法](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/packages/ui/src/themes/identity-palette.ts#L13-L18) |
| 创建与编辑 | [新建与快捷提交为两个入口](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/plugins/tasks/src/ui/TaskQuickAdd.tsx#L149-L159) · [日期与正文的编辑入口](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/plugins/tasks/src/ui/TaskDetail.tsx#L267-L309) · [现有保存与冲突写入](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/plugins/tasks/src/ui/TaskEditor.tsx#L224-L254) |
| 实施与回归 | 先统一分类范围，再接入卡片和颜色，最后调整新建与详情。补充现有 [筛选单测](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/plugins/tasks/test/task-lists.test.ts)、[任务行测试](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/plugins/tasks/test/task-rows.test.tsx)、[模块交互测试](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/plugins/tasks/test/tasks-module.test.tsx) 和 [布局端测](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/tests/e2e/workflows/tasks-layout.spec.ts)；截图附上父分类聚合列表及直接编辑面板。 |

关联设计基线：[#22 工作台 UI 细节](https://github.com/NAMEWTA/huhu/issues/22)。

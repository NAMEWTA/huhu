# 工作台现状与参考案例

观察基线为 Huhu 的 `df59a4262ebfc7c8edba386fc43aaeb1f005f4d6`（2026-12-02）。下表的“已有”来自代码阅读。浏览器走查的对象和版本另记在[原型记录](prototype-review.md)。

| 场景 | Huhu 已有的路径与复用点 | 本 Change 增量 |
| --- | --- | --- |
| 窗口、模块、页签 | `AppShell` 已基于模块贡献渲染功能栏及 `TabStrip`。部分 Notes 编辑器在首页/设置旁保留。原生菜单经 `host().appMenu` 调用，Web 入口另有邀请生命周期。[外壳](../../../../../../../packages/workbench/src/shell/AppShell.tsx) · [菜单](../../../../../../../packages/workbench/src/shell/AppMenuButton.tsx) · [浏览器](../../../../../../../apps/desktop/src/web/main.tsx) | 在导航已获准后从实际触发器选择转场。区分工作台导航、原生菜单及标题栏拖动区。 |
| 动效与聚焦 | `MotionProvider` 的系统偏好优先，`MotionSurface` 离场设 inert，`MotionDialog` 已处理重开、忙碌和归还焦点。另有原生 `Dialog` 供表单与系统删除使用。[动效组件](../../../../../../../packages/ui/src/components/motion.tsx) · [原生对话框](../../../../../../../packages/ui/src/components/Dialog.tsx) · [样式](../../../../../../../packages/ui/src/styles/components/overlays.css) · [尺寸与时长](../../../../../../../packages/ui/src/styles/tokens.css) | 在现有两类调用者上补呈现与手势，复用焦点所有者。平级切换新增 200ms 语义。 |
| 搜索、选择、分类 | `CommandPalette` 已有 Mod+K、最近、分组、方向键、Enter、异步 `LatestOnly` 以及编辑器快捷键保护。分段控件已经有滑动提示，模块页签另有溢出和关闭影响检查。[搜索](../../../../../../../packages/workbench/src/command-palette/CommandPalette.tsx) · [分段控件](../../../../../../../packages/ui/src/components/Segmented.tsx) · [页签](../../../../../../../packages/ui/src/components/TabStrip.tsx) | 重排搜索的呈现位置。分类指示线与内容共享同一进度。 |
| 收件箱 | `InboxModule` 维护三种状态、来源筛选、按到达时间倒序的记录、独立选中对象与整理结果。删除走 `inbox.delete`，回收站拒收可返回永久确认 token 与 revision。[列表及详情](../../../../../../../plugins/inbox/src/ui/InboxModule.tsx) · [系统删除](../../../../../../../packages/workbench/src/resources/SystemDeleteDialog.tsx) | 窄屏导航、保留列表阅读位置、底部表单、行操作显露及回执后收行。 |
| 图片文件 | `chooseViewer` 限制文件种类/大小。`ImageView` 通过 `vault.readBinary` 读图，异步过期结果被丢弃。[分派](../../../../../../../plugins/notes/src/ui/viewers/dispatch.ts) · [图片查看器](../../../../../../../plugins/notes/src/ui/viewers/ImageAndUnknown.tsx) | 在有可见缩略图的入口上关联同一张图，增加紧凑标题。目录中的卡片呈现属于拟新增体验。 |
| 首页 | `DashboardGrid` 用 React Grid Layout 处理拖动，`Dashboard` 已有编辑、取消、保存、窄布局方向键，`DashboardCatalog` 有来源、推荐尺寸和操作能力。[网格](../../../../../../../packages/workbench/src/home/DashboardGrid.tsx) · [编辑](../../../../../../../packages/workbench/src/home/Dashboard.tsx) · [目录](../../../../../../../packages/workbench/src/home/DashboardCatalog.tsx) | 一列布局手柄长按拾起、邻项让位。在目录卡片背面显示已有参数。 |
| 初次使用和接入 | 桌面启动页已有打开目录、新建、示例、导入和只读恢复。邮件账户已有测试、取消 setup、保存与 OAuth 分支。[启动](../../../../../../../packages/workbench/src/launch/LaunchPage.tsx) · [账户](../../../../../../../plugins/mail/src/ui/MailAccountDialog.tsx) · [OAuth](../../../../../../../plugins/mail/src/ui/MailOAuthControls.tsx) | 可重看的横向导览。将邮箱原有输入和状态分布到三步。 |

### 实际案例如何进入方案

| 可核对的公开案例 | 本次采用的具体行为 |
| --- | --- |
| GitHub Primer 以 Codespaces secret 的层级返回、NavList 的父子分栏、UnderlinePanels 的同页切换解释不同导航语义。[Navigation](https://primer.style/product/ui-patterns/navigation/) | 收件箱选择行只替换右侧正文。窄屏详情有明确返回入口。分类切换与功能图标导航各有自己的动效。 |
| ChatGPT 的搜索可从侧栏或 Mod+K 打开，选中结果可回到具体对象。[OpenAI 帮助](https://help.openai.com/en/articles/10056348-finding-your-chats-projects-and-files-in-chatgpt) | 顶栏图标和快捷键进入同一个搜索状态。Enter 打开具体记录。向左展开和时长由本 Change 定义。 |
| INFINI Labs Coco AI 的桌面搜索可按 Enter 打开结果，并可按来源过滤。[操作说明](https://docs.infinilabs.com/coco-app/main/docs/getting-started/The-Basics/) | 搜索后保留键盘完成路径。过滤有明确来源和结果。Huhu 使用已有快捷键。 |
| Adobe React Spectrum 的 `useTabList` 支持方向和激活方式。本机已检出到 `temp/sources/react-spectrum-latest`。React Grid Layout 本机检出到 `temp/sources/react-grid-layout`，也是首页现有技术栈。[页签源码](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/tabs/useTabList.ts) · [网格源码](https://github.com/react-grid-layout/react-grid-layout/blob/ec4ab79c97448947b04601c2237b2861d94a0fcb/src/react/components/GridLayout.tsx) | 沿用 Huhu 已有的 keyboard/selection/placement 所有者。增加表现时保持输入、DOM 顺序和草稿一致。 |
| MDN 的单文档相册在选图时更新大图，不支持 View Transitions 时直接更新。按本机固定提交读取 `temp/sources/mdn-dom-examples/view-transitions/spa/`。[示例源码](https://github.com/mdn/dom-examples/blob/a2c57197c219bd1c87d48aa901f4c2a24b249658/view-transitions/spa/script.js) · [原始图片](https://github.com/mdn/dom-examples/tree/a2c57197c219bd1c87d48aa901f4c2a24b249658/view-transitions/spa/images) | 原型使用其中三张 JPG，前后状态显式绑定同一图名并恢复焦点。示例手记、文件名及业务数据为本地演示内容。 |

外壳品牌、四套主题和公共尺寸从 Huhu 基线直接取用。原型的图标来自项目已安装的 Lucide React 1.70.0，导出为静态线形图标，便于离线打开。产品接入仍由原组件和主题生成器管理。[设计系统](../../../../notes/context/design-system.md)

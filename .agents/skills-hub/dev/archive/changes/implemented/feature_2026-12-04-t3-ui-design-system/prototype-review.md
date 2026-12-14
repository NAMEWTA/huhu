# 原型走查与用户确认

## 入口与依据

- 双击 [prototype/index.html](prototype/index.html)，或在浏览器打开其本地文件路径。全部资源在 `prototype/` 内，移动目录时一起移动。初始为 Vercel 浅色、14px、默认密度和并排对照。1100px 以下改为上下排列。并排使用相同的栏宽上限，单页使用完整视口预设。
- 依据 [Issue #22 快照](source/issue-22.md)、[研究](research.md)、[规格](spec.md)、[设计](design.md)、[设计决定](decisions.md)。复用了 huhu 主题、字阶、品牌、共享控件 CSS、主题字体，以及既有工作台和 Space 结构。[复用台账](reuse.md)
- task01 候选资源 SHA-256 为 `926edfbc5f7a4213d958459b4d7408337f4b92a5711e8a44195f0ec090fee352`（38 文件）。Lead 观察到前后差异难辨认并要求返工。
- task02 候选资源 SHA-256 为 `1a8af7a9069b825143b18f4d16d0f0e2f9e74c672995a7d9a9dcbee73a361443`（39 文件）。
- task03 候选资源 SHA-256 为 `fb681de3db8a1119dcf6f56dd84c60250bd877cc2e543481a5def9f772b14dd9`（39 文件）。
- task04 候选资源 SHA-256 为 `18ec623248be77065e6df5f50974e5e55638e7627ac9bbefd846b80a521fef6e`（39 文件）。
- task05 候选资源 SHA-256 为 `8654faf4da7942cb7e9cb9002a81129a46814f442af84968c0ac545563280877`（40 文件）。

```sh
node /home/wta/projects/huhu/.agents/skills/dev-prototype/scripts/fingerprint.mjs /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/prototype
```

## 需求与场景覆盖

| 规格 | 场景与控件 | 结果与恢复 | 原型定位或生产验证 |
| --- | --- | --- | --- |
| R1 并排与本页变化 | 对照选并排、当前或目标，展开「本页变化」。 | 同一场景、主题、密度、字号和模拟状态在两侧联动。点击变化项显示两侧描边和标签，可自动展开相关面板。描边和标签静态显示。 | [`review.js`](prototype/review.js) · [`#preview-gallery`](prototype/index.html) · [高亮与预览布局](prototype/workbench.css)。 |
| R4 场景控制 | 复制/保存故障，宽度滑杆，表格行数与状态从「场景控制」切换。 | 控制区独立于两侧业务视图，两个预览接收同一演示值。设置业务表单只展示产品设置及真实目的的状态反馈。 | [`sceneControls`](prototype/review.js) · [`#scene-controls`](prototype/index.html)。 |
| A01 五项对照 | 演示控制条的「测量标注」和「对照」。SSH、设置、表格上显示所在元素的局部标记。 | 同一栏并排五种小图以及 huhu 当前／目标值，文字给 T3 参考。业务视图继续可操作。按同条件对读当前首列和目标单元格。 | [`#measure-sheet`](prototype/index.html) · [`compareMeasurements`](prototype/app.js) · [`.measure-grid/.ruler-pair`](prototype/workbench.css)。18px 双表当前值使用自动化局部组距参照，产品无此双表页。 |
| A01、A02、A04 SSH 工具与输入 | 选 SSH，打开 SFTP、选择另一主机、搜索。 | 同排 select/search/button 共用尺寸。窄屏可折行。搜索可见过滤，主机/连接草稿只模拟。 | [`sshView/sshResults`](prototype/views.js) · [`.ssh-tools/.ssh-result`](prototype/scenes.css)。生产复验主机、连接、SFTP 和终端。 |
| A01、A04 设置 | 侧栏选外观、快捷键或 SSH 设置，拖动「设置可用宽度」。 | 右侧示例随页改变，字号、主题和明暗真实改样式，低于 32rem 时设置行上下排列。取消切换或重置可回原场景，模拟密度保存失败会复原。 | [`settingsView/settingsExamples/densitySelector`](prototype/views.js) · [`measureSettings/saveDensity`](prototype/app.js) · [`.setting-group/@container setting`](prototype/scenes.css)。 |
| A01、A04、A07 双表 | 运行记录／账本的状态下拉、行数 199/200/201、筛选、列宽拖柄和行查看。 | 表头 40、单元 8、数字右齐、外边 24。空/加载/失败/筛选无结果／正常。失败重试或清除筛选，确认窗关闭回行按钮。 | [`tablePage/tableBody`](prototype/views.js) · [`paintTable/setColWidth`](prototype/app.js) · [`.data-pair/.table-scroll`](prototype/scenes.css)。原型窗口化为定长行和占位。产品复验 TanStack、组行、拖宽与焦点。 |
| A01、A04 Notes 文档表 | 知识库「东港水位与设备交接」，展开交接信息。 | 中文、数字与路径保持段落阅读对齐。默认文档表前后、首末列和换行可读。 | [`notesView`](prototype/views.js) · [`.reading-table`](prototype/scenes.css)。产品编辑器选区、列操作、IME 与隔离待测。 |
| A02 组件矩阵与触摸 | 尺寸矩阵、普通按压、菜单、已选、保存、模拟失败、组合、圆角放大及空态。 | 各状态可并排比较，真实按钮接受输入。组合接缝和 8→7 内角可放大。双轴触摸命中以 44×44 CSS px 为走查起点。加载样例保文字提示。 | [`componentView`](prototype/views.js) · [`handleAction/saveSample`](prototype/app.js) · [`.demo-matrix/.round-example/.empty-pair`](prototype/scenes.css)。从触摸宽度点边界，禁用例用原生禁用。 |
| A03 图标 | 图标图谱分组筛选、命中框可见控制、当前与目标设计。 | 141 项按模块／用途登记，图形、中文动作或装饰类型、尺寸、状态和理由有索引。Agent／文件的未知类别示例可见。 | [`registry`](prototype/registry.js) · [`iconRows/iconView`](prototype/views.js) · [`.hit-demo/.icon-box`](prototype/scenes.css)。生产截取辅助技术树和触摸边界。 |
| A04 四主题、密度和字号 | 演示控制条可切 Claude／Apple／Notion／Vercel × 浅／深，默认、紧凑、触摸与 12/14/18。 | 主题文件提供轮廓、字族、状态与表面。主题、密度、字号改变时继续在当前场景。重置回初始值。 | [`applyPreferences`](prototype/app.js) · [`assets/themes.generated.css`](prototype/assets/themes.generated.css) · [`assets/tokens.css`](prototype/assets/tokens.css)。真实应用对比度和字形逐平台测。 |
| A05 外壳和命令 | 功能栏、功能标签、搜索与命令、窄屏导航。 | 搜索匹配模块，方向键选项，Enter 打开，Esc 关闭并回触发点，初始输入法有防误提交处理。关功能标签焦点回可继续项目。 | [`#workbench/#work-tabs`](prototype/index.html) · [`openPalette/openNav/stepTabs`](prototype/app.js)。桌面窗控位置占位，实际拖动/最小化/覆盖验真实包。 |
| A05、A07 homecli 工作区 | 展开 Space、切长会话、固定/取消固定、底/右面板、专注、复制路径，关会话标签。 | 选中、可见尾部按钮和图形同槽反馈。检查复制失败与重试。成功约 1 秒恢复。关闭后聚焦下一标签，切换回来保留当前会话输入样例。 | [`homecliView/tab`](prototype/views.js) · [`copyPath`](prototype/app.js) · [`reduce`](prototype/model.js)。真实剪贴板、PTY、悬浮在编辑器/终端上的层次待测。 |
| A05 浮层 | 组件菜单、Tooltip、Dialog 和抽屉。 | 键盘导航选择，Esc 关闭，Tab 限定模态，焦点回触发器。浮层锚点避边。原型减少动态取消位移缩放，动作与反馈保留。 | [`showFloating/openSampleDialog/dismissDialog`](prototype/app.js) · [`#floating/#overlay`](prototype/scenes.css)。非 Popover 回退做过模拟。 |
| D1、D2、D6 设置与尺寸 | 设置外观选择任一主题与密度。SSH 在工具容器宽窄间切换。 | 四套主题的目标设置组固定 12px。工具 ≥820px 为 32px，否则 36px。设置和演示条同状态。触摸控件／行 44px、普通图标 18px。 | [`densitySelector`](prototype/views.js) · [`@container toolbar`](prototype/workbench.css) · [D1、D2、D6](decisions.md) |
| D3 手机左抽屉 | 从工作台或三个模块头打开导航。 | 面板和遮罩限于对应设备框，框内背景惰性。焦点进入选中项，关闭回触发按钮。另一预览和演示条保持可操作。减少动态直接显隐。 | [`openNavigationDrawer`](prototype/app.js) · [`#navigation-layer`](prototype/scenes.css) |
| D4 静态欢迎 | 查看工作台欢迎区。 | 直接显示静态 mark。 | [`homeView`](prototype/views.js) |
| D5、D7 图谱与空态 | 图谱选择设置分组。样板查看两类空态，双表切换空、无结果、失败。 | 图形替换和功能栏保留显示「已定」。空数据给已有入口，无结果清筛选，失败给原因和重试。 | [`iconRows/tableBody/componentView`](prototype/views.js) |
| A06 手机和临界视口 | 场景加视口预设 320/390/819/820/1280/1440。 | 两档手机使用左侧模态抽屉和表格局部滚动。点按有扩大命中。819→820 切工作台壳结构，设置另按容器宽度。 | [`syncSidebarTriggers`](prototype/app.js) · [`@container workbench`](prototype/workbench.css)。10 档真实产品窗口另按 A06 验。 |
| A07 邻近模块、A08 性能、A09 视觉回归 | 其余八个模块由工作台入口呈现代表性列表、详情和返回。真实矩阵按规格。 | 产品仍需实际数据、权限、窗口、终端与测试。这里的模拟操作从未发往外部服务。 | [`simpleModuleView/moduleSamples`](prototype/views.js)。[后续验收 A07–A09](spec.md#issue-完成条件逐项验收) |

## 建议走查顺序

1. 保持并排，点「本页变化」的条目，同时查看两侧高亮和规格编号。可切单页观察完整预设宽度。从工作台查看静态欢迎品牌标记。打开命令面板，输入「SSH」，操作方向键和 Enter。再开一次用 Esc 观察焦点。
2. 在 homecli 点「Space 和会话行」定位，先看长中文会话和尾部位置，再切右／底面板、按专注、固定、关闭标签。在场景控制勾「模拟复制失败」后复制，再取消复试，观察 Check 停留与回位。SSH 对比工具的上下边并打开 SFTP。
3. 在设置的场景控制拖可用宽度越过 32rem，改字号至 18。切换外观界面密度，观察顶部演示条与目标侧单选，以及当前侧「紧凑显示」能呈现的两档。把「对照」切回当前 huhu 和目标设计，比较主题半径、标题/说明、行与按钮对齐。
4. 在自动化／账本场景打开测量标注，对照双表外边和表头。切五种状态以及 199/200/201，滚动到末行、调整名称列。去 Notes 比较表格和段落边线。
5. 在组件页检查按下、菜单、圆角放大、抽屉与对话。图谱筛模块并核对「已定」。最后设为 390px，分别试模块左侧抽屉的选择、Esc 与遮罩关闭。用触摸档查看控件尺寸和表格横滚。

## 实际走查

2026-12-04 在 Chromium 158.0.8127.18 打开 `file://`。以 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 串行运行 [verify-task02.mjs](../../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/verify-task02.mjs)，启动前可用内存约 26 GiB，相关卷约 119 GiB 空闲。八个主场景 × 六个预设、四套主题浅/深、粗指针模拟、Tab 与 Esc、复制/保存回滚、DataTable 五状态和 199/200/201 均重新走查。页面与控制台错误 0，资源加载失败 0，场景级横溢出 0。

| Lead 复核项 | 实际检查及结果 |
| --- | --- |
| R1 并排与变化清单 | 验证 1450px 同行与 1000px 上下，场景、主题、密度和字号同步。从左侧关闭右面板后右侧相同，点条目后双方展开并高亮。八个场景均有变化清单，任务模块显示无页面专属变化。 |
| R2 homecli 三种对齐 | 项目和会话的图槽、标题起点、尾列差异不超过 1 CSS px。终端正文与输入左右相同。右面板三组的标题起点及计数/快捷键右缘一致，底部面板高度至少 126px，同用面板头。两侧同步示例输入。 |
| R3 标签 | 悬停前后标签横坐标和宽度相同。关闭按钮位于目标标签底色范围内，触摸一直可见，390px 切标签后测得活跃项完整在滚动视口内。前缘部分离开视口的标签在边缘淡出。 |
| R4 演示与产品分开 | 设置、表格、组件、homecli 的演示开关都从场景控制访问。设置业务区无「保存反馈」虚构设置行。 |
| R5 390px | 路径同一行，末段完整且复制同行。实滚自动化表格至末端后「状态」「操作」完整落在表容器内，列与列头保留。 |
| R6 SSH | 1280px 目标工具同排高度 32px，当前对照出现两档尺寸。目标摘要逐项检查 Server、Globe、Clock，图谱也登记这三项。 |

[运行结果](../../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/verify-task02-result.json) · [homecli 并排](../../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/screens/task02-compare-homecli.png) · [SSH 并排](../../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/screens/task02-compare-ssh.png) · [homecli 390px](../../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/screens/task02-homecli-390.png) · [表格 390px 滚动后](../../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/screens/task02-tables-390-scrolled.png)

task03 复跑原型走查并验证场景与详情标题仍获得焦点且不画框，Tab 和方向键可达控件仍显示 2px 焦点环。页面、控制台及资源加载均无错误。[实际结果](../../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/verify-task03-result.json) · [SSH 焦点截图](../../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/screens/task03-ssh-tab-focus.png)

task04 在 Chromium 158.0.8127.18 以共享锁复跑，页面错误、控制台错误、资源失败和场景级横溢出均为 0。走查覆盖 320/390/819px 抽屉初始焦点、模态及归焦，820px 桌面侧栏，四主题明暗的 12px，实际工具容器 819/820px，三档密度双向同步、触摸尺寸与粗指针独立命中，静态欢迎、定案图标和空态动作。[自检脚本](../../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/verify-task04.mjs) · [自检结果](../../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/verify-task04-result.json) · [左抽屉截图](../../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/screens/task04-homecli-left-drawer.png) · [390px 设置抽屉](../../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/screens/task04-settings-drawer-mobile-390.png)

task05 按 Lead 走查修正设备框遮罩范围与当前侧外观。Chromium 验证 320/390/819px 和并排窄宽的抽屉边界、独立交互、现有开关，以及焦点、Esc、遮罩和选择关闭。页面、控制台和资源错误为 0。[脚本](../../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/verify-task05.mjs) · [结果](../../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/verify-task05-result.json) · [390px 设备框抽屉](../../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/screens/task05-settings-390-drawer-in-frame.png) · [界面密度对照](../../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/screens/task05-settings-compare-density.png)

## 模拟与尚未执行的验证

当前 huhu 模式使用相同模拟数据重建源码布局。当前侧外观保留「紧凑显示」，触摸演示按当前的默认密度呈现。窄屏保留已有工作台导航与 SSH 主机目录抽屉。设置使用现有分类侧栏，在 ≤700px 的模拟框初始收起，可从标签栏展开。homecli 使用行内侧栏。抽屉限定在模拟设备框内。并排栏宽小于 530px 时两侧输入框可重合。当前输入上限与目标无独立上限的差异可切 1280px 单页查看，演示页含模拟的 Vault、系统窗控、账户、终端、会话、权限、数据写入和剪贴板结果。其它模块只演示入口与列表主从。Notes 阅读表与 DataTable 的定长窗口化是原型实现。实际包窗口、产品 CSS 完整级联、真实触屏设备、跨浏览器回归、读屏、真实剪贴板/SSH/PTY、Vault 持久化、产品单测／E2E／构建／视觉基线及性能测量为后续验收。确认阶段未运行这些项目验证。

桌面本机安装的 Electron 44.9.1 二进制报告 Chromium **152.0.7977.167**，这里对它只核对版本与适用能力。Modern Web Guidance 支持尺寸容器查询、原生对话和焦点约束、降低动态、语义表格、触摸命中及 Popover 回退的选择。[技术取舍](reuse.md#web-能力取舍) · [Electron 发行记录](https://releases.electronjs.org/release/v44.9.1)

## 2026-12-04 用户反馈

来源为 Lead 会话，派发单保留用户原话。Lead 已核实「火狐动画」指虎虎动画。

> 设定固定的外角不跟随主题 普通按钮按切换，你自己看一下，怎么合适你自己定吧。手机上的侧边栏左边收起，做成抽屉那样的收起。火狐动画先不要做了。几个图标的替换，你自己决定如何替换。触摸密度做成设置项，空状态用于什么，这个你也自己决定。

D1 固定设置组 12px，D2 按实际工具容器 820px 分档，D3 手机左侧抽屉，D4 暂缓动物动画并保留静态 mark，D5 按动作语义定图标，D6 外观的三档密度，D7 空态依使用位置和状态定动作。其中 D2、D5、D7 细则由用户授权 Lead 决定。[定案](decisions.md)

本次反馈确认上述设计选择，修订后的 task05 候选仍待用户复看。

## 用户确认结论

- **2026-12-05，Lead 会话（Claude Code 主会话），用户原话：**「确认同意这些文档和原型，随后请你 /system-herdr-core 派遣 … 完成 … 这个change的开发」。
- **确认版本：** 原型目录 `prototype/` 指纹 `8654faf4da7942cb7e9cb9002a81129a46814f442af84968c0ac545563280877`（40 文件，task05 修订），以及同一提交中的 `brief.md`、`research.md`、`design.md`、`decisions.md`（D1–D7 已定）、`spec.md`、`reuse.md`。
- **确认范围：** 文档与原型覆盖的全部场景（工作台外壳与静态欢迎、homecli、SSH、设置与界面密度、运行记录/账本双表、Notes 阅读表、组件样板、图标图谱、手机左侧抽屉、四主题与三档密度）。虎虎动效按 D4 不在范围内。
- **之后：** 实施以此版本为可见效果与交互依据；原型若再改，须保留本版本并重新对齐受影响部分。

# 设计系统（现行规范）

> 取代归档的 `design-system.md` 中与主题相关的部分；来源与取舍见 `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-11-13-brand-and-windows-installer`。

## 用真实操作复核界面

复核用户批注时，在同主题、密度、宽度和数据状态下对照参考画面。分别量可点击区域、图标、文字基线与间距。文件树按路径比较筛选结果并核对空目录。列表中分别走行选择与开关，切换、收起再提交表单并回读实际值。窄屏打开抽屉后检查靠下的动作能否滚动到达。降动效模式也要能完成同一操作。

[工作台图解](../../../../../docs/workbench.md)是示例资料库的操作路径。复刻验收仍需目标宿主与参考画面的对照，运行结果以对应提交和平台为准。组件、样式顺序和重复渲染的排查见[界面验收经验](../errors/electron-e2e-and-ui-pitfalls.md)。

## 列表、属性和浮层

- 一行对应一个对象。机器名称、连接状态、版本和更新操作共用一行。路径或描述可放在展开区。列表保留名称的阅读空间和操作的点击区域，低频项在窄处收进带名称的菜单。
- 使用 `@huhu/ui` 的 `RowActions` 共用图标、标签、禁用条件和处理函数。三个以内的图标能放下时直接操作，更多或放不下时由 `ActionMenu` 处理。切换布局后核对焦点、方向键、Esc 和危险项禁用状态。菜单贴近视口边缘时要能翻转或滚动。
- 重复对象优先展示可区分的值，展开后保留编辑、增删和排序。可见摘要不能取代原值。日期面板打开时定位今天所在月，有值时能返回已选日期。测试跨年、闰日、无效输入和打开后直接退出。
- 编辑器的浮层挂在对应主题根。把它覆盖在密集正文上，核对亮暗两色下实际计算的背景色、选区与输入焦点。删除批注后正文不变，失败时能恢复编辑。

## 主题 = 数据
- 四套主题（Claude、Apple、Notion、Vercel），每套有浅色与深色：`packages/ui/src/themes/<id>.ts`，字段由 `schema.ts`（zod）约束；`extends` 可以只改动部分字段。
- 生成器 `scripts/gen-themes.ts`（OKLab，culori）把核心色生成完整 token（含 accent-text、状态与标签底色 / 文字色、`term-*`、`syntax-*`、`diff-*`、`danger-fg`）→ `styles/themes.generated.css`（提交进仓库，由漂移测试守护）。运行 `pnpm gen:themes`。
- 新增 / 自定义配色：加一个主题文件并登记到 `themes/index.ts` 与 `contracts/settings.ts` 的 `THEME_IDS`，`pnpm gen:themes`，对比度测试（`packages/ui/test/theme.test.ts`）会检查：正文 ≥ 7、次要文字与 faint ≥ 4.5（在 bg / panel / sidebar / muted-bg 上）、按钮与链接文字 ≥ 4.5、危险按钮文字 ≥ 4.5。
- 外观由 `AppearanceController`（`packages/ui/src/theme.ts`）统一管理：`<html data-theme data-mode>`，跟随系统实时生效，首帧用 localStorage 缓存避免闪烁。

## 样式

### 层与文件
- 层序：`@layer theme, tokens, base, vendor, components, shell, modules;`。桌面与 Web 入口 `index.html` 的 `<head>` 先内联这条声明，每个分层文件第一行也重复它，因此层序与样式表和按需分块的加载顺序无关（[错误经验 15](../errors/css-layering-and-refactor-pitfalls.md)）。
  - `theme`、`tokens`、`base`：生成的主题、共享 token、重置与全局基础。
  - `vendor`：**静态**第三方 CSS（xterm、katex，由使用它的包以 `@import … layer(vendor)` 引入）。
  - `components` 是共享组件层，由样式入口按依赖顺序导入。分层调整前核对现有覆盖关系。 [样式入口](../../../../../packages/ui/src/styles/index.css)
  - `shell`：工作台（`packages/workbench/src/shell/shell.css`）；`modules`：插件 `plugins/<id>/src/ui/<id>.css` 与编辑器 `packages/editor/src/editor.css`。
  - **`vendor.ok-*` 子层（知识库编辑器重构，2026-11-18）**：OK 编辑器的 Tailwind v4 样式分为 `packages/editor/src/ok/ok-globals.css` 和同目录的 `ok-codemirror.css`（由 `scripts/ok-css-build.mjs` 从上游 `globals.css` 生成，**不要手改**），放在 `vendor` 的子层 `vendor.ok-theme / ok-base / ok-utilities / ok-rules`，因此排在 Huhu 的 `components` / `shell` / `modules` 之前、不会压过它们。Tailwind 的 `@theme` 变量、shadcn 变量与 OK 的元素选择器 base 规则**全部限定在 `.ok-root` 内**（不输出到 `:root`，不引入全局 preflight）；OK 渲染的根与所有 Radix portal 都挂在 `.ok-root`（`#ok-portal-root`）。`packages/editor/src/rich/token-map.css` 把 OK 变量映射到 Huhu token（按语义，不按名字：`--muted` 在 Huhu 是文字色、在 shadcn 是背景色）。
  - 源码模式、原始 MDX 增强编辑、代码属性面板和预览源码对话框在首次使用时共同加载 `ok-codemirror.css` 和 `rich/codemirror-tokens.css`。宿主令牌仍在 `vendor.ok-host` 层。正文留白、技能链接、文件树诊断颜色以及键帽与代码共用的令牌仍随普通笔记加载。
- **不分层白名单**（现仅一个）：`packages/ui/src/styles/vendor-overrides.css`（覆盖 sonner）。原因：sonner 在**运行时**注入无层样式，不分层的普通声明永远压过分层声明，覆盖规则放进层里会失效，只能写第三方选择器。（原第二个白名单 `packages/editor/src/editor-cm.css` 随旧 CodeMirror 编辑器在知识库编辑器重构中删除；`PlainTextEditor` 的 CodeMirror 样式用 `EditorView.theme` 写在组件里。）
- `!important` 只允许两种：减少动效、覆盖元素的内联样式 / 第三方样式；必须用 `/* stylelint-disable declaration-no-important -- 原因 */` 说明（`reportDescriptionlessDisables` 开启）。

### 类名
- 共享组件用 `hu-`，工作台用 `shell-`，编辑器自有类用 `editor-`。[类名检查](../../../../../scripts/check-css-classes.mjs)接受的业务前缀有 `notes-`、`tasks-`、`automations-`、`ledger-`、`safe-`、`ssh-`、`version-`、`homecli-`。状态类、第三方类和逐项登记的历史例外另行核对。OK vendor 与 Tailwind 工具类只允许在 `.ok-root` 内使用。
- 历史类名中不能安全改名的登记在 `scripts/css-class-exceptions.json`（带原因）；跨包共用却定义在某个包里的类登记在 `scripts/css-ownership-exceptions.json`。新增的违规会让 `pnpm lint` 失败。
- 现有 `hu-` 类名多沿用历史名字（如 `hu-knowledge-resource-footer`），语义命名是后续工作。

### Orca 字阶

界面字体由 `--font-ui` 统一指定为 Noto Sans SC。各主题只改变配色与形状。工作台、编辑器、控件、数字、代码展示和插件继承同一字族。终端字符栅格单独读取 `--terminal-font`，保留用户选择的等宽字体和列宽。

[字号变量](../../../../../packages/ui/src/styles/tokens.css)随 `--font-size` 缩放。下表按默认 14px 计算。列表和字段标签最小 12px，辅助文字最小 11px。编辑器正文、阅读内容和终端沿用各自的字号规则。

| 文字角色 | 共享变量 | 默认字号 |
| --- | --- | --- |
| 页面主标题 | `--fs-page` | 15px |
| 面板标题 | `--fs-page-title` | 13px |
| 分组标题 | `--fs-section` | 12px |
| 正文 | `--fs-body` | 13px |
| 列表、[字段标签](../../../../../packages/ui/src/styles/components/icon-etc.css) | `--fs-list` | 12px |
| 辅助信息、[徽标](../../../../../packages/ui/src/styles/components/core.css) | `--fs-meta` | 11px |
| 代码与技术信息 | `--fs-mono` | 12px |

### 桌面窗控与原生 Select

- **透明 `titleBarOverlay`**：`apps/desktop/src/main/window-chrome.ts` 将桌面窗控背景设为 `#00000000`，仅按明暗主题与窗口聚焦态调整 `symbolColor`，确保全屏 `Dialog` 遮罩覆盖整个窗口且不出现不透明矩形补丁；浅色主题失焦下对比度与 Windows 原生 DWM 命中纳入用户实机核验，若触发异常按 R1 决策启用二号方案。
- 可定制 `<select>` 在支持 `appearance: base-select` 的环境使用共享样式及 picker。原生下拉与日期字段各有实际打开路径，在桌面捆绑的 Chromium 与独立 Web 都要核对。 [共享控件](../../../../../packages/ui/src/components/ui.tsx) · [控件样式](../../../../../packages/ui/src/styles/components/btn.css) · [日期字段](../../../../../packages/ui/src/components/DateFields.tsx)

- [SlideDrawer](../../../../../packages/ui/src/components/SlideDrawer.tsx) 在桌面测量标题栏下缘，未测得时读取 `--shell-window-height`，最终回退到 40px。标题栏或可视视口变化后重新计算，避免抽屉标题和关闭按钮落入窗控区。Web 按可视视口与安全区布局。

### 展开内容、快捷新建与时间

- 折叠一段仍需保留状态的内容时使用 [Disclosure](../../../../../packages/ui/src/components/Disclosure.tsx)。按钮以 `aria-expanded`、`aria-controls` 关联常驻面板，支持 `defaultOpen` 或受控的 `open`、`onOpenChange`。折叠字段首次校验失败时展开并移交焦点。菜单和筛选等临时操作使用锚定浮层。
- 外壳右上角的 [FloatingActionMenu](../../../../../packages/ui/src/components/FloatingActionMenu.tsx) 从触发按钮向下展开。检测到 `HTMLElement.prototype.showPopover` 时使用手动 Popover，否则按相同的开关状态显示或隐藏按钮组。方向键、Home、End 移动焦点，Esc 关闭并回焦。可用动作由[工作台](workbench.md#全局新建与派遣资源)提供。
- 纯 TypeScript 子路径 `@huhu/ui/vault-time` 导出 [formatVaultInstant](../../../../../packages/ui/src/vault-time.ts)。传入绝对时刻与资料库时区，按中文 24 小时制显示月、日、时、分。跨年自动带年，编辑与授权边界可传 `includeYear: true`，精确核对时可传 `seconds: true`。空值显示「未设置」，缺少有效时区或传入无偏移的时间字符串时显示「时间暂不可用」。纯日期和业务日保留日历语义。

### 控件、密度与焦点

- 插件的普通文字动作从 `@huhu/ui/controls` 导入 `Button`。整行、导航和内容卡片用 `ContentButton` 的具名变体，任务完成与圆形提交分别用 `CompletionButton` 和 `RoundSubmitButton`。这些入口由核心拥有控件外观。只有图标的动作使用 `@huhu/ui` 的 `IconButton` 并提供 `label`。 [受限控件入口](../../../../../packages/ui/src/controls.ts) · [插件表单示例](../../../../../skills/huhu-dev/references/builtin-plugins.md#用具名控件添加表单动作)
- 插件容器处理网格、间距、滚动、分栏尺寸和窄屏重排。优先使用 `PageLayout`、`SettingsGroup`、`SettingsRow` 和 `AdjustableSeparator` 表达已有结构，使用 `ActionMenu` 和 `useWorkbenchFeedback` 承接菜单及异步回执。核心样式用控件角色表达外观，按插件身份、插件类名或业务页标题选择共享控件会触发作者诊断。 [共享组件入口](../../../../../packages/ui/src/index.ts) · [作者诊断](../../../../../scripts/ui-author-policy.mjs)
- 在 14px 字号下，普通、紧凑、触摸三档的列表行高分别为 34、30、44px。普通密度下标准按钮高 30px、输入框高 32px。图标按钮的命中框和图形边长分别为 28 / 16px，紧凑角色为 26 / 14px，微型为 24 / 13px。字号变化时按共享公式派生。[尺寸与字阶](../../../../../packages/ui/src/styles/tokens.css)
- 工作台功能栏另有专用尺寸。桌面紧凑栏宽 45px，模块按钮宽 41px，图标区高 28px，图标 15px，按钮间隔 2px。仅当前按钮纵向展开名称，标记随实际高度变化，工作区宽度在切换模块时不变。状态栏高 28px。粗主指针或显式触摸密度下栏宽 53px，按钮命中至少 44px，图标 18px。混合设备可用触屏处理手势，不能仅因有辅助触屏就扩大桌面布局。[早期 P7 原型](../../archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/prototype/index.html) · [实测和容差](../../archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/evidences/17-integration.md)
- 给有可用宽度的工具区标记 `data-control-toolbar`。容器在 820px 起采用其宽布局档，粗指针下控件及分段选项保留 44px 命中区。使用控件的可访问名称和可见焦点，分段用共享 `Segmented` 的标签、方向键和选中指示。窄屏对话框及抽屉关合后把焦点交还给触发点或明确的返回行。 [控件样式](../../../../../packages/ui/src/styles/components/btn.css) · [分段选择](../../../../../packages/ui/src/components/Segmented.tsx) · [模态焦点](../../../../../packages/ui/src/components/Dialog.tsx)
- 用 Lucide 图槽标记操作，保持图标和可访问名称各自稳定。插件中心打开设置及账本设置区使用 `Settings2`。首页欢迎区复用静态 `BrandMark`，按当前注册入口提供 homecli 导航。 [插件中心](../../../../../packages/workbench/src/plugins/PluginCenterModule.tsx) · [账本注册](../../../../../plugins/ledger/src/ui/index.tsx) · [首页](../../../../../packages/workbench/src/home/HomeModule.tsx)

系统页和插件的滚动正文用 `hu-scroll hu-page-gutter`，统一按页面边距与 `--space-6` 排列。通知和调用记录这类有边框的内容卡片让容器提供一次 `--space-4`，标题和筛选不再重复缩进。独立滚动表格及编辑器保留各自布局。验收时量控件外沿、正文和标题的起点，包含空态与长文本。

导航展开后的文字用正文色，强调色保留给图标和位置标记。分别核对四主题的明暗两种模式下文字和图标的对比度。

### 设置、表格与阅读

- 设置按标题和说明分组，组块采用 12px 圆角及行间分隔，行内边距为 12px。行内容跟所在容器走，达到 32rem 后说明与控件并排。 [设置样式](../../../../../packages/ui/src/styles/components/settings.css)
- 数据表复用 `DataTable`。表头高 40px 并在表容器内吸顶，单元格采用共享 8px 横向内缩，列表行高由密度控制。超过 200 行默认虚拟化，分组标题和各组空内容由表组件插入。搜索/批量操作用表工具栏，空载和失败占据表内对应位置。窄屏横滚留给表容器。 [DataTable](../../../../../packages/ui/src/components/DataTable.tsx) · [表格样式](../../../../../packages/ui/src/styles/components/data.css)
- 知识库阅读表格的基准正文为 14px，数据格内边距 7.2px × 12px，列头纵向内边距 8.8px、字重 600。规则限定于预览中 `.ok-root` 内的只读 ProseMirror。 [知识库阅读样式](../../../../../plugins/notes/src/ui/notes.css)
- 用紧凑空态填局部列表或分栏，用页面空态处理整个首次使用页面。已经有明确主入口时沿用该入口。读取中用状态文本，失败保留真实原因或可执行的重试路径，筛选无结果提供清除条件。 [空态](../../../../../packages/ui/src/components/ui.tsx) · [健康事件日志](../../../../../packages/workbench/src/health/HealthModule.tsx)

### 动效与异步反馈

- 使用共享 motion token 和 reduced-motion 策略。按压保留在普通按钮，弹出菜单触发器和减少动效模式按各自规则呈现。焦点需在转场结束时可达，停留期间的结果由原操作更新。 [动效策略](../../../../../packages/ui/src/components/motion.tsx) · [按压和焦点样式](../../../../../packages/ui/src/styles/components/btn.css)
- 复制按钮在实际写入完成后于同一图槽显示 Check，默认保留 1000ms。错误与调用方指定的成功文案在触发点附近显示。业务视图持有剪贴板、授权和取消策略，秘密值按条目和会话生命周期清除。 [复制反馈](../../../../../packages/ui/src/components/feedback.tsx) · [保险箱](../../../../../plugins/safe/src/ui/PersonalWorkspace.tsx)

### 模块局部尺寸

- Home CLI 历史参考 [Orca 的会话筛选](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/right-sidebar/ai-vault/panel/AiVaultPanelHeader.tsx)，沿用 Huhu 的 SwipeCategoryBar 和 AnchoredPopover。提供方短名保留完整的可访问名称，多选、排序和分组在浮层内操作。
- 机器和文件目录树参考 [Orca 的文件行](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/right-sidebar/file-explorer/panel/FileExplorerRow.tsx)。默认行高 26px，展开只转动箭头和切换文件夹图标，目录与文件通过图标和主题色薄底区分。共享树和知识库树都用 `data-file-icon` 标示类型，选中、聚焦、拖放和右键状态优先。知识库沿用 Pierre 文件树，目录右侧显示含子目录的可见文件数，截断时用加号标明下限。详见[知识库计数规则](knowledge-editor.md)。
- 知识库的 Wiki、记忆和记住入口与文档标签同行，窄容器用「知识库视图」菜单。Wiki 和记忆只切换正文。保留文件导航和文档标签，窄屏保留笔记列表入口。记忆列表第一行放搜索和新建，第二行放筛选，按栏宽换行。

- 保险箱的 768px／480px 两级分栏断点分别处理条目和账号，保证窄栏返回到正确的选择层。邮件联系人栏保留用户可拖动的宽度，700px 断点保留目录与当前会话。 [保险箱分栏](../../../../../plugins/safe/src/ui/PersonalWorkspace.tsx) · [邮件分栏](../../../../../plugins/mail/src/ui/MailModule.tsx)
- 版本历史按差异阅读区可用宽度换行，保留对比基准和变更摘要。首页看板网格保留稳定滚动槽，进入编辑态时卡片宽度稳定。 [差异视图](../../../../../plugins/versioning/src/ui/versioning.css) · [看板](../../../../../packages/workbench/src/home/dashboard.css)

### 样式守护

`node scripts/check-ui-authors.mjs` 直接执行作者检查，从桌面渲染与 Web 入口追踪脚本和样式，并报告越界位置及共用入口。可单独运行该检查。根 `pnpm lint` 已包含它，CI 通过根 lint 执行。专业绘图只在登记的文件、绘图库、操作和绘图角色内使用语义绘图色和动效配置。适配层旁的工具栏仍由普通控件提供。 [检查入口](../../../../../scripts/check-ui-authors.mjs) · [专业表面登记](../../../../../scripts/ui-author-policy.mjs) · [正反夹具](../../../../../scripts/ui-author-fixtures.test.mjs)

2026-11-23 按 `fc43ceef` 核对 OK 样式守护。桌面构建扫描所有 CSS 资产中的 `vendor.ok-*` 与 `properties.huhu-ok`。A 检查与宿主层的类名交集，B 检查宿主使用但自身缺少 CSS 规则的类名，C 检查选择器是否限定在 `.ok-root`；任一违规均失败。映射文件现在位于 `vendor.ok-host`，纳入检查，取代早期放在 `modules.huhu-ok` 的做法和仅 C 阻断的说明。产物守护与真实浮层视觉验证各有验收证据。 [碰撞守护](../../../../../scripts/check-ok-class-collisions.mjs) · [主题映射](../../../../../packages/editor/src/rich/token-map.css)

`check-css-layers`、`check-css-classes`、`check-ui-colors` 跳过 `packages/editor/src/vendor/open-knowledge/` 与生成的 `ok-globals.css`、`ok-codemirror.css`。两份生成样式都须由作者检查从固定上游来源复现。Huhu 自有代码仍受层级、类名、颜色字面量规则约束。其余检查涵盖样式归属与 `shared.css`、重复选择器基线 `scripts/css-duplicates-baseline.json` 及 stylelint 的 `declaration-no-important`。

### A09 渲染验收

- `pnpm visual:baseline <name> [--themes a,b]` / `pnpm visual:compare <name>`：固定 Vault（`tests/visual/fixture.ts`），逐元素比较计算样式（含悬停 / 焦点 / 按下状态的整棵子树与祖先链）、10 个宽度、compact、reduced-motion，并做像素比对（`tests/visual/masks.ts` 里有容差与遮罩的原因）。基线保存在 `.visual/<name>/`（不进 git）。
- 样式整理以冻结基线核对意外差异。涉及设计变化时，运行 `pnpm visual:baseline t3-ui` 与 `pnpm visual:compare t3-ui`，按页面、状态和触发路径记录有意差异，再更新基线。候选覆盖四主题的浅深、三档密度、12／14／18 字号及窄屏、触摸和减少动效。真实操作另用 E2E 验证。 [固定数据](../../../../../tests/visual/fixture.ts) · [模块接入用例](../../../../../tests/e2e/workflows/t3-ui-06-modules.spec.ts)
- 嵌套在别的视图里的对话框会继承外层的后代选择器：写 `.x h2` 这类后代选择器要限定到直接子元素或专用容器。

### 拆文件与去重的方法（可复用）
- 同一层里规则顺序只对“同特异性、选择器可能重叠、设置同一属性族”的规则对有意义。把这些对连成图，**强连通分量必须在同一文件**，其余按拓扑序成文件；这是拆 `core.css` 的依据（603 条规则里最大的分量约 351 条，仍是 `core.css`）。
- 合并重复选择器时，冲突要按“属性根”判断（`overflow` 简写与 `overflow-y` 长写是同一个根），否则窄屏布局会变；合并后的同块重复属性要删掉被覆盖的那个。
- `pnpm css:purge`（PurgeCSS）与 `tests/visual/coverage.spec.ts`（Chromium 规则覆盖率，`stopRuleUsageTracking` 只返回“用过”的规则）只产出**线索**：模板片段拼出的类名会被误判，固定 Vault 没走到的界面（启动页、SSH、自动化、评审树等）覆盖率必然为 0。

## 历史债务记录
以下数字仅对应当时的归档。见 `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-11-14-design-system-completion/progress.md`“偏差与未做”：最大的一块顺序耦合规则仍在 `core.css`；小文件多为 `*-etc.css` 混合命名；`card` / `row` / `segmented` / `spin` 与已有 `hu-` 类并存；172 条历史重复选择器已登记；无用规则只有 5 个候选（`.board-card*` 与 `.hu-callout` 的 warning / success / info 变体），未删除；启动页没有进入视觉验证屏幕清单；`pnpm css:purge` 是报告工具，判定“无用”必须再过渲染比对。

## 真实命中与列表布局

粗指针的实际命中区按控件逐一测量。分隔条保留可见细线和独立的操作轨。月历在窄屏保留日期格的操作面积，局部滚动后等待画面提交，再用边缘和中心的实际目标核对命中。焦点、可访问名称、命中面积和颜色职责分别验证。[分隔条](../../../../../packages/ui/src/components/AdjustableSeparator.tsx) · [日历用例](../../../../../tests/e2e/workflows/ui09-calendar-targets.spec.ts)

长列表用稳定身份保留首尾、焦点、相邻行和在途操作。分组越大，宽度变化时重新布局的离屏行越多。调节分组后须重走三密度的实际滚动、键盘越界、返焦和批选，不能仅以首屏挂载数替代交互结论。[共享分组](../../../../../packages/ui/src/components/VirtualRowGroups.tsx) · [长表实测](../../../../../tests/e2e/workflows/tasks-long-list.spec.ts)

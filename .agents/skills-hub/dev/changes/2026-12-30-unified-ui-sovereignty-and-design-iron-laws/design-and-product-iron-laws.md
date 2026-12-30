# Huhu 前端架构与产品设计铁律

> 本规范参考 `pingdotgg/t3code@a0f0224f053bc1bab4e0479a58e897f01dbd134f`，并结合 Huhu 实际架构（四套 OKLab 数据主题、OK `.ok-root` 边界、Desktop/Web/规划中 Android/CLI/MCP 多表面、Safe 安全隔离与中文产品语义）制定。凡标注 **[Huhu 本地加严/适配]** 之处均明示与上游差异。实施完成后同步升格为 `.agents/skills-hub/dev/notes/context/design-system.md` 与 `.agents/skills/huhu-frontend-iron-laws/` 的唯一权威依据。

---

## 第一部分：多入口闭环与全端同 PR 对齐（Hit Every Surface & Client Parity）

### 铁律 0A · 动作级多触点闭环（Fixing One Surface Is Not Fixing the Feature）

仅在某个页面加按钮或只修一条路径**不算完成功能**。凡涉及用户可见操作或持久化状态变更的新功能/修复，必须按**业务动作**在动作入口表内逐项核对以下触点：

1. **主业务视图**（`packages/ui/src/features/<id>/`）：Desktop 与 Web 共享同一视图与交互。
2. **设置页**（`packages/ui/src/shell/system/settings/` 或模块 `settings/`）：若可配置，注册到统一设置页表并与 `huhu-plugin.json` 同步；折叠项或切换标签后，提交值与重开回读值一致。
3. **命令面板**（`@huhu/client-runtime/commands` + `CommandPalette`）：区分插件命名空间命令（与 11 份 `huhu-plugin.json` 的 10 项插件命令精准对账）、系统/模块/状态命令与动态外部命令，启停与授权变化时实时上下架。
4. **快捷键**（`@huhu/client-runtime/shortcuts`）：每条快捷键登记唯一 `id`、`keys`、`scope`、`when`、`priority` 与 **`handlerId`**（与实际处理器注册表一一绑定，不再仅存说明文案），设置页「快捷键」与实际按键监听同源，核心快捷键覆盖桌面、Web 与外接物理键盘。
5. **外部 Agent / CLI / MCP / 自动化表面**（`packages/contracts` + `apps/engine` + `apps/cli` + `plugins/mcp`）：凡属可开放持久化业务能力，须在共享服务层暴露并具备 Zod 契约；**严禁为形式对齐而给本就声明 `exposable: false` 的凭据配置、窗口或剪贴板动作伪造 CLI/MCP 能力**（如 `plugins/tools/src/engine/descriptors.ts`）。
6. **双向闭环与保留恢复**：有隐藏/延后/停用/静音/锁定/撤销入口，就必须有可发现的查看与恢复入口；停用插件时撤下可执行入口，但**保留用户已保存的首页卡片布局、不可用原因提示与一键恢复入口**（沿用 `Dashboard.tsx` 既有契约）。

### 铁律 0B · 跨端零欠账（Cross-Client Zero-Debt Parity）

- **现行交付双端**：Desktop（`apps/desktop`）与 Web（`apps/web`）必须在**同一 PR / Change** 内同步交付并分别验证；禁止“下个 PR 补 Web”或“先做桌面版”。
- **规划端（Android，C5）**：当前如实登记为“C5 规划中、尚未交付”；凡沉淀至 `@huhu/client-runtime/` 与 `@huhu/contracts/` 的纯逻辑与跨语言样本需保持宿主无关，待 C5 就绪后直接复用并纳入同 PR 对齐。
- **唯一合法豁免清单**（必须在 PR `## Surfaces` 段逐行写明具体原因，CI 从真实 PR 事件读取正文并经 `check-surface-parity.mjs --pr-body` 强验，正文为空、缺行或无理由豁免直接阻断）：
  - **仅桌面**：Electron 原生窗控、独立弹出窗口（SSH 独立窗）、本机资料库/目录选择器、原生系统菜单；
  - **仅移动端**：系统触觉反馈（haptics）、移动端原生导航手势；
  - **既有功能缺席**：仅限修改某端原就不存在的旧页面并指明入口，**新功能严禁使用**；
  - **后端/本地专属负测**：服务专属与本地专属操作须明确登记不适用原因并附负测。

---

## 第二部分：六条前端设计与架构铁律（Frontend Architecture Iron Laws）

### 铁律 1 · 原语主权（Primitive Sovereignty）

1. **单一来源与视觉垄断**：所有基础控件统一出自 `packages/ui/src/primitives/`，由原语独占自身视觉外观（色彩、圆角、边框、阴影、字阶、内边距、焦点环、各交互态、粗指针 44px 命中区）。
2. **[Huhu 本地加严] 严禁外部 `className`/`style` 魔改**：上游 T3 Code 允许向原语传 `layout` 类；Huhu 因不使用全局 Tailwind，改为 **TypeScript（`PrimitiveProps` 声明 `className?: never; style?: never;`）+ Oxlint（`huhu/no-primitive-restyle`）双重禁止**向原语传 `className`、`style`、`iconClassName`、`iconSize`（含别名、命名空间、相对导入、对象 Slot、条件展开与可解常量）。作为补偿，原语全面补齐可组合 `ref`、`aria-*`、`data-*` 与事件契约。
3. **布局归父容器**：宽、高、flex/grid 轨道、外边距、间距、定位与拖拽尺寸只挂在父级布局组件（`Stack`、`Inline`、`Grid`、`PageLayout`、`MasterDetailPane`、`AdjustableSeparator`）或 `@layer features` 结构容器上。
4. **严禁原生元素伪装原语**：`primitives/` 之外禁止手写 `<button>`、`<input>`（`type="hidden"` 除外）、`<select>`、`<textarea>`、`<dialog>`、`<menu>`、带交互点击/role 的 `<div>`/`<span>`/`<li>`、裸 `<details><summary>`（`huhu/no-raw-control`），禁止引用 `.hu-*` 原语内部类名（`huhu/no-primitive-class-leak`，按 CSS 生产者区分合法 `hu-layout-*`/`hu-pane-*` 与受控原语内部类）。仅语义数据行、受控文件输入/可编辑区/画布命中层、拖拽手柄与登记在 `surfaces/` 的专业画布允许使用受控低层实现。
5. **通用即下沉，特例留业务**：原语绝不感知插件 ID、业务模块名或页面标题；通用视觉诉求一律升格为原语具名 `variant`/`tone`/`density`。

### 铁律 2 · 插槽组合（Slot Composition）

1. **标准范式（借鉴 T3 Code `ComposerBanner` 并适配 Huhu）**：复合组件（`Banner`、`Card`、`Dialog`、`SettingsGroup`、`Inspector`、`Row`、`EmptyState`）导出具名 Slot 对象（如 `Banner.Root`、`Banner.Surface`、`Banner.Icon`、`Banner.Body`、`Banner.Title`、`Banner.Description`、`Banner.Actions`、`Banner.Scroll`、`Banner.Dismiss`），并验嵌套工具栏、长正文滚动与具名关闭。
2. **属性收敛在 `Root`**：`variant`、`tone`、`density`、`detached` 统一收口于 `Root`，通过 `data-*` 属性与作用域 CSS 变量向下传递；子 Slot 只管理 `data-slot` 与内部排版。
3. **皮肤与状态机彻底解耦**：`BannerStack`、`NotificationStack`、`InspectorHost` 等编排容器只管优先级、折叠、Escape 栈与离场过渡，不写视觉皮肤。
4. **二处复用必下沉（Rule of Two）**：任何视觉或组合结构在 2 个及以上模块重复出现，必须下沉为 `primitives/` 或 `layout/` 的具名变体或插槽，禁止跨 `features/` 复制 DOM 与类名。

### 铁律 3 · 样式边界（Scoped Styles & Strict Whitelist）

1. **9 层级联全局锁定**：`desktop.html`、`web.html` 首个有效 `<style>` 声明与 `layers.css` 一致声明 `@layer theme, tokens, base, vendor, primitives, layout, surfaces, shell, features;`（`charset`/`CSP` 在前，无表外第 10 顶层；OK 上游属性层归入 `vendor.ok-properties`）。
2. **特性层零视觉皮肤**：`packages/ui/src/features/<id>/*.layout.css` 位于 `@layer features`，仅允许结构布局属性白名单；严禁一切颜色、背景、边框、阴影、字体、透明度、滤镜、动画/过渡/`@keyframes`、私设颜色别名或覆写 `.hu-*` 原语。
3. **严禁静态内联样式**：`huhu/no-static-inline-style` 拦截 JSX `style={{ ... }}`（解开 `as`/`satisfies`/展开/别名）与命令式 `el.style.*` 中的一切静态值与视觉/动效属性；动态几何变量（虚拟列表 `translateY`、拖拽位移、分栏宽度、弹窗定位）及首绘/外观控制器对根元素字体大小、侧栏宽度的合法写入必须逐项绑定明确所有者、单位与运行时来源，分栏宽度一律收口至布局组件。
4. **全局与不分层白名单**：全仓不分层 CSS 唯一白名单为 `packages/ui/src/styles/vendor-overrides.css`；专业画布容器归 `@layer surfaces`（前缀 `surf-<engine>-`）；编辑器 `.ok-root` 严守 `vendor.ok-*` 与 `pnpm check:ok-css` A=0/B=0/C=0。
5. **亮暗与多主题集中生成**：四套主题明暗配色与平台形态差异（含原 9 处 `[data-mode="dark"]` 与 6 处 `[data-theme="apple"]`，完整保留 `@supports`/`forced-colors`/减少透明度/焦点/展开与非 Apple 回退）全部由 `packages/ui/src/themes/*.ts` → `themes.generated.css` 输出；自有非生成 CSS 零 `.dark`/`[data-mode="dark"]`/`[data-theme=...]`/`prefers-color-scheme` 分支。
6. **彻底禁用原生 `title` 提示框**：`huhu/no-native-title-tooltip` 全局拦截普通固有 HTML 元素的 `title`（仅豁免 `embed`/`frame`/`iframe`/`math`/`object`），统一走 `Tooltip` / `SharedTooltip`（按窗口与弹层域持有活动锚与计时器，不抢焦点、不覆盖已有 `aria-describedby`），同步核查组件透传与 `surfaces/pierre/FileTree` Shadow DOM `row.title`。
7. **焦点、滚动、`:has()` 与合成动画守护**：裁切/滚动容器内禁止外突正值 `outline-offset` 或非 `inset` 焦点阴影（禁止以删焦点环规避）；禁止全局 `:has()` 及 `:is/:where` 绕行；居中纵向滚动容器声明 `scrollbar-gutter: stable both-edges`；无限循环动画仅允许 `transform`/`opacity` 且受 `prefers-reduced-motion` 与 `data-motion="reduced"` 双重门控。

### 铁律 4 · 单层单责布局（Layered Layout & Multi-Window Safe）

> “每一层只做一个决定，绝不替其他层做决定；业务页面绝不询问自己处于什么平台或什么屏幕宽度。”

1. **逻辑状态归 Runtime，呈现档位归 Layout**：`@huhu/client-runtime/navigation` 是路由预设、选中项与检视器开闭的唯一所有者；`packages/ui/src/layout/` 是工作区可用宽度 → `Expanded (>=1080 CSS px)` / `Medium (720–1079)` / `Compact (<720)` 及检视器 Column↔Sheet 映射的唯一所有者。`huhu/no-ambiguous-detail-navigation` 禁止模糊的通用 `navigate` 跳转到详情/检视器路由。
2. **业务特性层零宽度/平台查询**：`packages/ui/src/features/**` 严禁调用 `matchMedia`、`innerWidth`、`outerWidth`、`clientWidth`、`useNarrowNavigation`、`navigator.userAgent` 或直接读取 `window.huhuHost`；平台能力统一经 `useHostCapabilities()` 获取，媒体偏好归 `bindings/` 与对应适配层。
3. **跨档复用同一内容节点**：窗口跨 720 / 1080 断点或缩放时，不得因条件分支卸载重建或切换 Portal 导致草稿、选区、滚动或焦点丢失。
4. **多窗安全与同帧测量**：全仓除 `foundation/observeResize.ts` 外零裸 `new ResizeObserver(...)`；除 `foundation/OwnerWindowContext.tsx` 外零裸 `createPortal(..., document.body | documentElement | ownerDocument.body)`；桌面独立 SSH 弹窗包裹在 `OwnerWindowContext` 下，弹层、测量、快捷键与焦点归属子窗。

### 铁律 5 · 愚钝 UI 与能力驱动（Dumb UI & Capability-Driven）

> “Orchestration stays pure, UI stays dumb.”

1. **非渲染逻辑绝对下沉**：引擎连接、订阅、缓存模型、乐观更新与 `intentKey` 回执、草稿隔离、列表投影、权限计算、BiDi 与快捷键/命令模型一律归无 React/DOM 的 `packages/client-runtime/`；React Query、DOM/外观/字体适配、三寿命会话桥（`VaultScope` 跨断线存活 / `SessionScope` / `WritableGenerationScope`）与跨域视图槽统一归 `packages/ui/src/bindings/`。
2. **能力位与四维状态驱动**：禁止按底层 Agent 名字、宿主名或插件名在共享层写死条件分支；统一读取 `@huhu/client-runtime/capabilities` 投影的 Capability Flags，并严守同类型多实例不串数据、请求已接受仍在执行与结算晚到的诚实展示。
3. **Effect 纪律与异步身份安全**：派生在 render、交互在 handler、外部源用 `useSyncExternalStore`；在规则覆盖的自有前端源码（`packages/ui/src/**`、`apps/{desktop/src/renderer,web/src}/**`、`packages/editor/src/{host,rich,reading}/**` 排除测试与上游 `vendor/`）中，所有保留的 `useEffect`/`useLayoutEffect`/`useInsertionEffect` 必须附 `-- <原因>` 并经人工复核（绝不为消诊断推迟 Safe 敏感遮蔽）；禁止无 Hook 调用的伪 `use*` 函数；`useStableCallback` 仅用于组件逃逸边界，异步操作须在发起时捕获目标库/任务 ID。

### 铁律 6 · 防御性排版（BiDi & Truncation）

1. **[Huhu 本地选择] 技术标识统一 LTR**：文件路径、文件名、Git 分支名、命令输入、主机地址、能力 ID、URL 统一使用 `<PathText dir="ltr">`，并以 RTL 文件名、扩展名、中阿英混排、纯数字/无字母与复制不含控制符样例专项验证；代码与终端块保持 `dir="ltr"`。
2. **人写/Agent 文本智能方向与复合行隔离**：截断的用户/Agent 文本使用 `<BidiText>`（采用 `dir="auto"` 或 `@huhu/client-runtime/text/direction` 完整算法）；复合行片段使用 `<IsolatedText>`（`<bdi>`）；窄栏长路径使用 `<MiddleTruncate>`。
3. **输入图标留白用物理方向**：带图标输入框强制使用物理 `padding-left` / `padding-right`，禁止逻辑 `padding-inline-start` / `padding-inline-end`。

---

## 第三部分：七条产品设计铁律（含冲突优先级与业务不变量）

### 产品铁律 1 · 内容优先、零 AI 味与安全优先

- **禁 Sparkles 图标**（`huhu/no-sparkles-icon`）：覆盖 `lucide-react` 及别名/命名空间/再导出；图标必须表达真实动作或对象。
- **零冗余但保关键语义**：去复述文案绝不得削弱可访问名称、错误原因、权限边界或删除损失范围。
- **中文精炼预算（与 `lint-and-governance-blueprint.md` 完全一致的唯一计量口径）**：`SettingsRow` / `SettingsGroup.Row` 静态描述编辑预算视觉权重 **`<= 160`**——计算规则为：**连续 ASCII 空白折叠为 1、CJK 汉字与全角标点计 2、Unicode 组合附标（Mn/Me）计 0、扩展字素簇 emoji 序列计 2、其余 ASCII 计 1**（显式验证 160 通过与 161 失败）；因 `SettingsGroup` 允许 `ReactNode` 描述，动态节点另以窄屏、长翻译、放大字号实测无遮挡且不超过两行。产品正文文案禁用英文破折号 `—`（`huhu/no-prose-em-dash`，仅限受控 UI 文案与翻译目录，不误改协议/日志/正则/用户输入），表格与指标空值统一 `<EmptyDash />`。
- **Safe 秘密零外泄红线**：字段名与按钮说明可配 Tooltip；**秘密明文、主密码、恢复值严禁进入 `Tooltip`、`SharedTooltip`、`title`、ARIA 描述、日志或截图**；失活/换项/开覆盖层/回退/锁库/晚到响应均验证主树与 portal 零残值；Web 剪贴板清理前先核验内容仍匹配才清。

### 产品铁律 2 · 控件选型决定论（带决策优先级）

选型先按 **① 立即执行动作 vs 持久配置值 vs 视图导航** 分流，再按 **② 多选 vs 需并列比较 vs 需检索 vs 选项规模** 决定，严禁把危险权限做成单一即时开关或混淆菜单动作与单选值：

| 性质与条件 | 唯一指定原语 | 严禁误用与必验行为 |
| --- | --- | --- |
| 即时二态配置（非高危权限） | `ChoiceSwitch` | 禁双单选/下拉；验只读、失败回滚、重开回读 |
| 危险权限 / 破坏性策略变更 | `RadioChoice` / `ActionMenu` + 确认 | 不可仅靠无确认开关立即生效 |
| 2–4 个短互斥视图导航或模式切换 | `Segmented`（或实际语义 `Tabs`） | 区分视图 Tabs 与持久配置值；验方向键切换 |
| 固定短集合（≤ 8 项）且带说明的持久值 | `Select` 或 `RadioChoice` | 禁自由文本输入；验原生标签关联与回读 |
| 需并列视觉对比或权限说明（主题、权限档位） | `RadioChoice`（卡片/带勾列表） | 禁折叠下拉 |
| 长列表、动态增长或需搜索 | `Combobox`（可检索 + 勾选） | 禁原生 `<select>` |
| 多选（标签、批量选择，含半选态） | `SelectionCheckbox`（含 `indeterminate`） | 禁点一次就关的单选菜单；验 `PlanDirectoryList` 原生 label 关联与半选 |
| 日期与时刻 | `DateFields` / `CalendarMonth` | 禁原生 `<input type="date\|time\|datetime-local\|month">` |

### 产品铁律 3 · 一行一对象、拖动区隔离与渐进收纳

- 同一对象的名称、状态与操作排在同一行（`Row.*`）；长名称截断配 `SharedTooltip`（非秘密值），绝不靠压缩点击区域挤进一行。
- `≤ 3` 个高频图标操作放 `RowActions`，其余或宽度不足时沿同一命令模型收入具名 `ActionMenu`；菜单关闭后焦点必有存活目标；行选择与行尾开关独立可聚焦，键盘操作开关不误触发行选中。
- **窗口标题栏拖动区硬约束**：`WindowTitleBar` 的拖动矩形（`-webkit-app-region: drag`）独立于 z-index；通知灵动岛保持唯一且居中；长库名、非对称窗控与未读数并存时，铃铛与行尾控件**绝不得沦为拖动区**。

### 产品铁律 4 · 关系邻近与按真实可逆性分级确认

- 操作紧邻作用对象；空间不足优雅换行。
- **按真实后端可逆性分级，绝不虚构撤销机制**：
  - **支持真实待提交窗口的撤销**（如 Tasks `HomeWidget` 现有 5s 撤销、版本回读与提前完成确认）：保持既有待提交窗口，窗内不发不可逆下游副作用；
  - **即时生效的低损操作**（如 Notes 批注删除，后端直接删除返回 `ok` 无撤销令牌）：保留单击行为，**绝不展示无法兑现的假撤销 Toast**；
  - **高损 / 不可逆操作**（删除文件、档案、账本账户、邮件账号、Safe 凭据、撤销授权、清空索引）：必须使用 `ConfirmDialog`，列明受影响对象与恢复边界，确认按钮 `variant="danger"`，验证取消零写入。

### 产品铁律 5 · 五态完备、诚实回执与多阶段离场守卫

- 每个视图区分：空库态、筛选无结果态（无筛选视图明确标 N/A）、加载态（骨架稳定零跳动）、失败态（真实原因 + 恢复入口）、写入态（在途 `loading`、未知态保留原 `intentKey` 查回执绝不换键重发、已接受仍在执行、成功回读、冲突或拒绝）。剪贴板失败绝不显示成功；首页 `DashboardGrid` 以相同输入验证键盘、指针、Esc 回滚、保存失败与刷新回读。
- 严格区分四维状态：**期望启用（Desired）**、**实际运行（Runtime）**、**工具开放（Exposure）**、**主体授权（Principal Grant）**。
- **多阶段离场守卫与跨断线草稿不变量（严禁简化为单一 `flush()`）**：
  - Mail：`MailModuleController` 维持 composer 检查前后两次排空 + 当前所有者与取消信号复核；`useMailPaneWidths` 保留晚到旧写处理与失败重试；
  - Tasks：`bindTaskQuickDraftVault` 挂于 `VaultScope` 跨断线存活（A 库待写 → 断线 → provider 卸载 → 切 B 仍须阻断或按协议结算）；`TasksModule`/`TaskEditor` 完成前刷最新草稿，IME 合成、冲突、权限不足或身份变化时禁止离场；
  - Notes：`useDocumentSession` 每会话只注册一次；
  - 必验复合场景：*拖动保存中切库 → 弹窗期间再编辑 → 先前请求失败 → 留在原页恢复 → 重试后回读*，覆盖 KeepAlive、只读、断线与窗口关闭，断言零重复注册、零跨库提交。

### 产品铁律 6 · 焦点、键盘优先级与中文输入法

- **IME 与快捷键优先级**：所有提交/关闭/全局快捷键检查 `event.isComposing || event.keyCode === 229 || event.defaultPrevented`；保留 `Mod+K` 富文本优先与 `Mod+T` 终端透传给远端程序，不吞终端组合输入。
- **分层焦点闭环**：内层弹窗优先；`Esc` 一层一退；`F6` / `Shift+F6` 正反向跳过 `inert` 与已卸载目标；Tooltip 保持触发源焦点，仅菜单与模态转移焦点；触发源被删时回焦至存活邻项，焦点永不跌落 `document.body`。
- **主指针与辅助触屏分离**：仅主指针 `@media (pointer: coarse)` 或用户显式 `touch` 密度启用 44px 触控区，带辅助触屏的桌面显示器保持桌面密度。

### 产品铁律 7 · 真实 Token 视觉节奏与实机多维对照

- 严格采用 `tokens.css` 真实 Token：**7 级普通字阶**（`--fs-display` / `--fs-page` / `--fs-heading` / `--fs-body` / `--fs-list` / `--fs-label` / `--fs-meta`）另加 `--fs-mono` 与 `--fs-editor`；真实间距（`--space-1`..`--space-6`, `--space-8`，无 `--space-7`）；字族 `--font-ui`、`--font-code` 并保留 `--terminal-font` 与独立 4.5 对比度。
- 任何可见样式或布局改动必须以同状态实机渲染对照：四主题明暗、三档密度、减少动效、粗指针、窄屏（含 719/720、1079/1080、900、390/320）、放大字号/缩放及错误恢复态。

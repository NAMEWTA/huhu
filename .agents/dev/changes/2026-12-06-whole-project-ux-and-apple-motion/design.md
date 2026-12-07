# 整体方案设计：用户体验架构、文案规范与 Apple 级动效语言

> 本设计文档以 [research.md](research.md) 全仓取证、[decisions.md](decisions.md) 决策台账与 [reuse.md](reuse.md) Modern Web Guidance 规范为依据，面向后续所有实施者、Gemini 顾问与独立 GPT 审查者提供唯一权威的设计蓝图。

---

## 第一部分：用户体验与交互架构（复杂留给系统）

### 一、八项原则的工程化落点规范

| 原则 | 系统要承担的复杂度 | 界面呈现的最终效果 |
| --- | --- | --- |
| **1. 系统能判断的，不留给用户** | 域名→邮箱服务商自动匹配；文件魔数/表头→账单格式与账本包自动识别；单币种自动带入；工作台全局时区自动继承；当前目录自动作为默认移动/新建目标；浏览器平台自动检测快捷键符号；`defaultAgent` 真实注入新建菜单；干净 Vault 切换免确认。 | 用户只回答真正改变结果的业务意图，零无意义前置选择题。 |
| **2. 此刻没用的，就不出现** | 公开 Host 关闭时折叠网络地址/端口；无侧栏模块隐藏侧栏开关；Web 端移除不可点的 Vault 下拉箭头；0 未读禁用/收敛「全部标为已读」；无筛选隐藏「清除筛选」；删除笔记常驻模式提示条与 `UTF-8`；Wiki/记忆视图自动释放左侧笔记树；删除 `core.css`/`shell.css` 一刀切 `display: none` 并从 JSX 源头裁去废话副标题与英文口号。 | 每一寸屏幕只为当前任务服务，视觉干净通透、无假交互与死按钮。 |
| **3. 能替人做的，就直接做** | 点「新建笔记」直接建页聚焦正文；点「导出数据包」直接唤起保存框即刻导出；邮箱验证步骤自动开始测连；邮件 AI 默认预选清洗正文；登录/解锁自动聚焦输入框且保留失败前输入；URL 自动补全 `https://`；新建空间目录优先自动命名；相关任务/笔记/档案/文件历史全部精准深链直达。 | 常见路径压缩至 1 步或自然流畅的一气呵成。 |
| **4. 同一件事，处处一样** | 唯一全壳层自适应深浅色 `WorkbenchToaster`；唯一原生 `Dialog` / `SlideDrawer` / `AnchoredPopover` / `ContextMenu`；全仓统一 `Button`、`IconButton`、`ChoiceSwitch`、`Segmented`、`Select`、`SearchBox`、`CopyFeedbackButton`、`CaptureBodyInput`；统一 Vault 全局时区格式化；统一人类可读字节与速率格式；统一任务完成 5 秒撤销路径；统一账本筛选立即生效。 | 学会一个模块的操作，就能零学习成本驾驭全部 10 个模块。 |
| **5. 按下去有回应，再按能收回** | 主题/外观/滑块乐观更新（失败回滚+提示）；全仓所有异步按钮统一 `loading` 与防重入；可逆动作立刻执行 + 5 秒带「撤销」按钮 Toast；安全解锁真实 1 秒冷却倒计时；密码复制 30 秒自动清除实时倒计时；`SwipeActionRow` 右滑越阈武装反馈；所有 `.catch()` 显式报错与重试入口。 | 每一次点击都有即时确定的反馈，绝大多数动作可安心收回。 |
| **6. 不打断人手上的事** | `QuickCapture` 关闭保留草稿；切 Vault 改为状态切换告别 `window.location.reload()`；Safe 保存条目保留搜索词与标签不闪白；`CommandPalette` stale-while-revalidate 不频闪并支持单字中文；`DataTable` 刷新保留旧数据；Tasks 改目录/日期改为就地锚定弹层不弹全屏框；`Combobox` 路过焦点不误开。 | 心流不被白屏、丢草稿、失焦或突发弹窗打断。 |
| **7. 常用的好做，会丢东西的难误碰** | 高频操作就近直达且键盘全可达；Ledger 表格收进「编辑 + 更多（含单条删除）」；Versioning 补全「全部暂存/取消暂存」与计数徽标；SSH 关分屏/断开接入活跃终端进程检查；可逆删除/重置配撤销，不可逆操作隔离放置并清晰列出目标名称与后果。 | 顺手动作极快，危险动作稳如磐石。 |
| **8. 界面自己说明自己** | 全面清除工程术语与内部 ID；校验失败行内明确原因不静默禁用；空态区分「尚未创建 / 筛选无结果 / 加载失败」；禁用态可说明原因；动态按钮如实表达当前状态（「全选」/「全不选」）。 | 不看说明书也能一眼看懂当前状态与下一步。 |

---

### 二、全仓文案与术语净化词典

> 原则：界面面向人，不面向代码库。确需排障的底层字段（路径、UUID、Message-ID、token 用量、文件编码、缓存代）一律收纳在折叠的「技术详情」内。*注：标有 `[顾问核定]` 的顶层概念将在 [01 原型与顾问评审](tasks/01-prototype-alignment-and-gemini-advisory.md) 中由 Gemini 顾问与用户最终锁定。*

| 现行工程黑话 / 生硬译词 | 建议用户中文表达 | 涉及模块 |
| --- | --- | --- |
| `Vault` `[顾问核定]` | 日常语境称「资料库」（或具体库名，如「田野手记」）；仅设置/数据迁移涉及磁盘目录时注明「本地资料库目录」 | Shell、Settings、Notes、Mail、Versioning、HomeCLI |
| `Engine` / `Engine 模式（常驻 / 临时）` | 「后台服务」；「退出桌面后继续在后台运行 / 随桌面一起停止」 | Shell、HostAccessPage、SSH |
| `公开 Host` / `公开 HTTPS Origin` / `Web Key` / `Tool Key` / `Bearer 凭据` | 「网页与远程访问」/「外部访问域名（HTTPS，可选）」/「网页访问密钥」/「外部工具密钥」/「访问凭据」 | HostAccessPage、`apps/web` |
| `HC` / `Space` / `worktree` / `Effort` / `Fast` / `受控 Task` `[顾问核定]` | 隐藏 `HC` 代号；「工作空间」/「独立分支目录」/「思考强度」/「快速模式」/「后台委派任务」 | HomeCLI、Health |
| `原发生` / `发生 ID` / `激活记录` / `规则` / `自动化` / `受理检查结束` / `子运行待处理` | 统一为「计划 / 触发记录 / 运行结果」；「查看本次触发」/「检查完成」/「有待处理项」 | Automations、ReminderToasts、Notes Wiki |
| `核心（L0）` / `compile` / `首页 _index` / `墓碑` / `删除代次` / `生效时点 / 获知时点` / `读取预算` | 「核心记忆」/「知识整理」/「总览」/「已遗忘记录」/（隐藏代次）/「当时有效 / 记录时间」/「默认加载上限」 | Notes（Wiki / 记忆） |
| `该邮件已不在当前缓存代` / `历史游标失效` / `仅有元数据` / `未携带字节` / `Mail 子集 ZIP` | 「邮件列表已更新，点击刷新」/「已重新同步最新邮件」/「仅显示文件名，暂未下载」/「邮件备份」 | Mail |
| `账本字典` / `受管凭证` / `旧报表排除标记` | 「分类与标签」/「票据附件」/「历史平账标记」 | Ledger |
| `期望开启` / `期望关闭` / `硬依赖` / `资源回收尚待确认，已停止接单` / `等待首次获授权的能力调用` | 「已开启」/「已停用」/「必需依赖」/「正在清理资源，暂不可用」/「按需启动（首次使用时激活）」 | PluginCenter |
| `VISIBLE AND RECOVERABLE` / `ONE CAPABILITY, EVERYWHERE` | 删除纯英文口号，或用简洁中文副标题替代（无信息量则不写） | Health、Gateway |
| `quick` / `note-excerpt` / `homecli`（原始来源键） | 「快速捕获」/「笔记摘录」/「Agent 终端」 | Inbox、HomeWidget、Notifications |
| `14,234,567 字节` / `123456 B/s` / `86432 秒` | 统一共享格式化：`13.6 MB`、`120.6 KB/s`、`1 天 0 小时` | Mail、SSH、Versioning |
| 原始 UUID（`operationId`、`instanceId`、`itemId`、`sessionId`） | 展示对应的对象标题/名称；ID 仅在折叠技术详情或复制排障信息中提供 | Tasks、Dashboard、Safe、Automations、SSH |

---

### 三、共享控件与反馈统一规范

1. **唯一 Toast 通道**：`WorkbenchToaster` 仅在顶层挂载 1 次；自动监听 `APPEARANCE_CHANGED` 同步 `theme={mode}`（`light`/`dark`）；桌面偏移避让底栏，手机 H5 自动叠加 `env(safe-area-inset-bottom)`；成功/常规 3.5s，带撤销操作 5s，错误 7s 且不自动遮挡表单焦点。
2. **统一控件映射**：禁止在业务页面手写裸 `<select>`、`<input type="checkbox" role="switch">`、`<input type="search">`、裸 `<button className="hu-btn">` 或居中 `<Dialog>` 充当 3–5 项上下文菜单。统一收敛为：
   - 开关 → `ChoiceSwitch`
   - 2–5 项互斥切换 → `Segmented`（`ChoiceSegmented`）
   - 下拉单选 → `Select`；超 12 项或需搜索 → `Combobox`
   - 搜索框 → `SearchBox`
   - 复制动作 → `CopyFeedbackButton`
   - 上下文菜单 / 快速小选择 → `AnchoredPopover` / `ContextMenu`
   - 表单或重要确认 → `Dialog`（始终挂载并以 `open` + `useRetainedValue` 控制退场）
   - 边缘导航或窄屏工具面板 → `SlideDrawer`（左导航 `side="left"`，右工具/通知/属性 `side="right"`）
3. **表单校验与错误恢复**：提交按钮不因未知原因静默禁用；必填/格式问题通过字段就近 `aria-invalid` + `aria-describedby` 行内报错并聚焦首个错误字段；网络/写入失败保留全部用户输入并提供一键重试。

---

### 四、操作可逆性与防误碰分级矩阵

| 风险等级 | 典型场景 | 交互策略 | 视觉与焦点约束 |
| --- | --- | --- | --- |
| **Tier 0：无损可逆** | 切换干净 Vault、收件箱「撤销处理」、展开/折叠、筛选、排序 | **零确认立即执行** | 即时反馈，无阻塞弹窗 |
| **Tier 1：业务可逆** | 完成任务（含评论并完成）、收件箱归档/批量归档、删除习惯、启停自动化计划、恢复默认外观/编辑器设置、复制账本流水、删除 HomeCLI 参数/环境变量 | **立即执行 + 5 秒撤销 Toast** | 执行后原位退场/更新；点「撤销」完整恢复对象、列表位置与计数 |
| **Tier 2：中断或草稿风险** | 关闭运行中 SSH 分屏/断开连接、停止公开访问、切换含未保存修改的 Vault、重置进行中的专注计时、放弃编辑器未保存更改 | **轻量化精准确认 Dialog** | 列出具体受影响对象与后果；主安全按钮为「取消」，危险操作远离常规确认位 |
| **Tier 3：永久不可逆** | 回收站拒收后永久删除、撤销访问 Key、卸载并擦除插件数据、强制清除上一会话草稿、丢弃未提交 Git 改动 | **强确认 Dialog** | 明确标注「无法恢复」与具体对象名；提交期间 `busy={true}` 锁定 Esc/遮罩防重入 |

---

## 第二部分：Apple 级状态变化动效设计语言

### 一、设计哲学（5 条铁律）
1. **动效是空间解释，不是视觉装饰**：每一次运动必须回答「从哪来、到哪去、与什么有关」。若静态变化或 80ms 淡变已足够清晰，绝不强行加位移或弹跳。
2. **克制而干脆（Fast, Light, Unobtrusive）**：高频操作（勾选、切换、开菜单）控制在 `110ms–180ms`；**退场永远比入场快 20%–25%**（例如入场 `180ms`，退场 `135ms–144ms`），让界面「招之即来、挥之即去」。
3. **物理质感（Apple Spring Physics）**：空间运动用临界阻尼或微阻尼弹簧（CSS `linear()` 近似，几乎无可见反弹）；颜色/透明度用有界平滑曲线（**绝不对 `opacity` 使用过冲弹簧**，防止超界闪烁）。
4. **永远跟手、永远可打断**：拖拽、调宽、左缘返回、抽屉滑出在指针按下期间 `transition: none`，1:1 跟随指针；释放时按当前位置与速度自然落位。所有播放中的动画被二次操作打断时，从当前计算状态平滑转向新目标，**零回弹、零闪跳**。
5. **只动合成层，不伤帧率**：长列表、拖动与连续滚动的中间帧只驱动 `transform`（或独立 `translate`/`scale`/`rotate`）、`opacity`、`clip-path`；严禁对 `width`、`height`、`top`、`left`、`font-size`、`margin`、`padding` 或整棵子树 `filter: brightness` 做逐帧动画。

---

### 二、统一 Motion Token 与物理曲线规范（`tokens.css` + `MOTION_TOKENS`）

> 所有模块与共享组件必须从这套 Token 取值，**禁止在业务 CSS 中手写裸 `ms`/`s` 与自定义 `cubic-bezier()`**。`linear()` 为 Baseline Widely available（Chrome 113 / Firefox 112 / Safari 17.2+），在 CSS 声明前仍提供 `cubic-bezier(...)` 安全回退。

| Token 名称 | 时长 / 曲线值 | 物理特征 | 适用状态变化角色 |
| --- | --- | --- | --- |
| `--motion-instant` | `0ms` | 即时无延迟 | 指针拖拽跟手帧、按钮按下瞬间缩放、高刷实时输入 |
| `--motion-fast` | `120ms` | 极速微反馈 | 悬停底色、按压松手回弹、复选框填充、图标旋转、行操作显露 |
| `--motion-exit` | `140ms` | 利落退场 | 弹窗/抽屉/浮层/提示关闭、行退场、次要元素消失 |
| `--motion-enter` | `180ms` | 轻快入场 | 弹窗/浮层/卡片出现、内容显露、状态标签切换 |
| `--motion-peer` | `200ms` | 稳态交叉 | 同级模块/子页交叉切换（`CrossfadeSwitch`）、分段滑块滑动 |
| `--motion-move` | `240ms` | 舒展空间位移 | 侧边抽屉推入、`MasterDetailPane` 栈推入/返回、侧栏展开、重排落位 |
| `--motion-settle` | `280ms` | 物理收束 | 拖拽释放落位、手势回弹、勾选/转换完成微脉冲 |
| `--motion-reduced-fade` | `80ms` | 减少动效轻柔淡变 | 减少动效模式下的纯透明度过渡（无位移、无缩放） |
| `--motion-stagger` | `25ms`（上限 5 项） | 极克制微错峰 | 首次加载空态/卡片入场（上限总延迟 ≤ 100ms，高频切换禁用 stagger） |
| `--ease-out` | `cubic-bezier(0.16, 1, 0.3, 1)` | 平滑减速（基础安全回退） | 颜色/透明度过渡、非弹簧常规入场及老浏览器回退 |
| `--ease-exit` | `cubic-bezier(0.32, 0, 0.67, 0)` | 加速离场 | 所有离场与收起过渡（干脆不拖泥带水） |
| `--ease-spring-snappy` | `linear(0, 0.009, 0.035 2.1%, 0.141, 0.281 6.7%, 0.723 12.9%, 0.938 16.7%, 1.017, 1.077, 1.121, 1.149 24.3%, 1.159, 1.163, 1.161, 1.154 29.9%, 1.129 32.8%, 1.051 39.6%, 1.017 43.1%, 0.991, 0.977 51%, 0.974 53.8%, 0.975 57.1%, 0.997 69.8%, 1.003 76.9%, 1)` 的收敛阻尼版（过冲 ≤ 1.02，经原型 01 实机微调定稿；回退 `--ease-out`） | Apple 轻快临界弹簧 | Popover 弹出、分段滑块、复选框/Switch 拨动、菜单与微交互回弹 |
| `--ease-spring-smooth` | 临界阻尼 0 过冲 `linear(...)`（回退 `--ease-out`） | Apple 平滑临界阻尼 | 抽屉推入、主从栈切换、侧栏展开、列表重排、大面板切换 |
| `--ease-spring-settle` | 轻微质感过冲 ≤ 1.03 `linear(...)`（回退 `--ease-out`） | Apple 触感落位 | 拖拽释放落位、勾选完成对勾弹现、Toast 弹入 |

> **关键约束（来自 Modern Web Guidance `physics-based-easing` & `individual-transform-properties`）**：
> 1. 任何对 `scale` / `translate` / `rotate` 做状态过渡的组件，**必须在默认态声明单位值**（如 `scale: 1; rotate: 0deg;`），防止悬停/按压时新建层叠上下文引起邻近元素 z-index 抖动。
> 2. 永远不要把带过冲的 `linear()` 曲线用于 `opacity`、`color` 或 `box-shadow`——`opacity` 与颜色严格使用 `--ease-out` / `--ease-exit`。

---

### 三、12 类「状态变化」完整设计规范矩阵

| # | 状态变化 | 空间语义与设计解法 | 允许动画属性与 Token | 打断 / 重入 / 焦点与无障碍 | 减少动效（Reduced Motion） |
| --- | --- | --- | --- | --- | --- |
| **1** | **模态对话框（Dialog）出现与消失** | 居中轻浮显现：`scale(0.965) translateY(6px)` + `opacity: 0 → 1`；退场更轻更快：`scale(0.98)` + `opacity: 1 → 0`，遮罩同步淡入淡出。 | `transform`, `opacity`；入场 `--motion-enter (180ms)` + `--ease-spring-snappy`，退场 `--motion-exit (140ms)` + `--ease-exit`。 | 始终挂载由 `open` 驱动 + `useRetainedValue`；中途开关读取当前计算 `opacity`/`transform` 接续；退场首帧设 `inert`；焦点只在关闭完归还触发点，绝不抢走用户已切去的新焦点。 | 跳过缩放与位移，保留 `--motion-reduced-fade (80ms)` 透明度淡变（或直达终态）。 |
| **2** | **锚定浮层 / 菜单 / 日期选择 / 搜索下拉** | **从触发器接触角长出**（`transform-origin` 随 `position-area` / 翻转边动态匹配，如 `top left` 或 `bottom left`）：`scale(0.94)` + `translateY(-4px)` + `opacity: 0 → 1`。 | `transform`, `opacity` + top-layer `overlay`/`display`（独立声明 `transition-behavior: allow-discrete` + `@starting-style`；不支持的浏览器走 `data-closing` 回退）；入 `--motion-fast/enter`，出 `--motion-exit`。 | 打开聚焦首项/搜索框，Esc / 外点立即关闭并归还触发点焦点；视口边缘自动 `flip-block / flip-inline` 且不超出屏幕。 | 仅 `80ms` 透明度淡变，无缩放。 |
| **3** | **侧边抽屉（SlideDrawer）与面板侧栏** | 沿所属边缘（左导航从左、右工具/通知从右）平移滑入，遮罩同步渐显；宽屏桌面侧栏折叠/展开优先平滑抽屉或带缓冲过渡，不突兀瞬移。 | `translateX` + 遮罩 `opacity`；入 `--motion-move (240ms)` + `--ease-spring-smooth`，出 `--motion-exit (140ms)` + `--ease-exit`。 | 中途开关读取当前计算位移平滑反向；触屏支持跟手滑动关闭（`touch-action: pan-y`，拖动中 0ms 跟手，松手按速度/距离判定关闭或弹回）；宽窄断点切换立即落位不留半开状态。 | 取消平移，改为 `80ms` 透明度淡入淡出。 |
| **4** | **主从视图推入与返回（MasterDetailPane）** | 宽屏分栏中切换详情用轻量 `120ms` 详情淡入不抖动主列；窄屏/手机 `stack` 模式新详情从右侧 `100% → 0%` 推入，主列向左侧让位 `-7%` 并由 `::after` 纯色遮罩层 `opacity: 0 → 0.14` 轻压暗（**废除 `filter: brightness`**）。 | `translateX` + `::after` `opacity`；`--motion-move (240ms)` + `--ease-spring-smooth`。 | 补齐手机 H5 **左边缘（24px）跟手右滑返回**：拖动时主从两层实时联动，松手按位移>35%或速度判定返回或弹回；返回后精确聚焦原触发行。 | 取消位移，改为 `80ms` 透明度交叉，焦点规则完全不变。 |
| **5** | **同级页面 / 模块 / 分段子页切换** | `CrossfadeSwitch`：`peer` 模式采用 `opacity` + 极轻 `translateY(4px → 0)` 交叉（`--motion-peer 200ms` `--ease-out`）；`zoom` 模式收敛为 `scale(0.96 → 1)` 从图标方向展开（**废除 `0.055`**）；`Segmented` 指示条改纯 `translateX() scaleX()` 物理滑行（首帧静默测量不误滑）。 | `transform`, `opacity`；`--motion-peer` / `--ease-spring-snappy`。 | 中途连切读取当前计算 `opacity` 接续，离场面板立即 `inert` + `aria-hidden`；保留活跃视图滚动与输入态（隐藏面板用 `content-visibility: hidden`）。 | 仅 `80ms` 纯透明度交叉，分段指示条直接落位。 |
| **6** | **展开 / 收起 / 变大小（树、分组、手风琴、表单条件段）** | ① 折角图标统一**单颗 Chevron 旋转**（`rotate: 0deg ↔ 90deg` / `180deg`，`--motion-fast` `--ease-spring-snappy`）；② 小型孤立面板经测量可采用 CSS `grid-template-rows: 0fr → 1fr`（子容器 `overflow: hidden`）或支持环境的 `interpolate-size: allow-keywords` + 轻度透明度显露；③ `StepFlow` 跨步高度平滑过渡避免弹窗底栏硬跳。 | `rotate`, `grid-template-rows`（局部受限子树）, `opacity`；`--motion-enter (180ms)` / `--motion-exit (140ms)`。 | 快速连点切换无缝反向；展开完成后保住阅读位置；表单条件段显现不抢用户当前输入框焦点。 | 图标与内容直接落至终态，折角立即转向。 |
| **7** | **列表增删、重排与拖拽（Tasks / Inbox / Notifications / Sortable / Dashboard）** | ① 项移除（删除/完成离场/清已读/取消暂存）先有业务回执再平滑收拢，不让下方行硬撞上来；② 在支持 `element.startViewTransition()` 的桌面端可对可控长度列表做局部作用域平滑重排（不支持时优雅降级）；③ `SortableList` 抬起时柔和放大 `scale(1.02)` + 阴影升起，拖动 1:1 跟手，松手以 `--ease-spring-settle` 落位；④ `SwipeActionRow` 滑过触发阈值时动作图标轻脉冲缩放 + 主色强调（`[data-armed]`）。 | `transform`, `opacity`, `box-shadow`；`--motion-fast` / `--motion-settle`。 | 拖动期间禁用 `transition` 并锁定 `touch-action: pan-y`（横滑不锁竖滚）；`pointercancel` / `Esc` 立即干净回位；读屏仅播报业务结果。 | 无抬起缩放与滑动落位，直接落位并保持焦点与计数准确。 |
| **8** | **换内容与换图标（复制、勾选、显隐、主题图标）** | ① `CopyFeedbackButton`：`Copy` 轻缩淡出 + `Check` 从 `scale(0.6) → 1` 弹现（`--ease-spring-settle`），1000ms 后轻柔复原；② 任务/习惯复选框：圆框即时着色 + 对勾弹现 + 标题淡化划线（`--motion-fast`）；③ 显隐密码与主题图标：`120ms` 交叉缩放/旋转，容器宽高锁定零抖动；④ 开关 `ChoiceSwitch` 滑块改 `scaleX(1.12)` 合成层挤压（废除 `width` 动画）。 | `transform (scale/rotate)`, `opacity`, `color`, `background-color`；`--motion-fast (120ms)`。 | 始终保持固定图槽宽高，可访问名称（WCAG 2.5.3 Label in Name）与视觉状态同步。 | 保留颜色切换，图标直接切换不缩放旋转。 |
| **9** | **数值跳动与实时计时（计数、金额、倒计时、仪表板、图表）** | ① **全仓所有动态数字、时间戳、金额、倒计时强制 `font-variant-numeric: tabular-nums`**；② 徽标/关键指标数值变化时给予极克制 `scale(1.06 → 1)` 或柔和高亮脉冲提示「刚变了」，不花哨翻牌；③ 监控柱条改 `scaleY()`（`transform-origin: bottom`）；④ 账本 ECharts 开启克制过渡（`animationDuration: 260`, `animationDurationUpdate: 200`, `animationEasing: 'cubicOut'`）。 | `transform (scale / scaleY)`, `opacity` + ECharts 内置动画；`--motion-base`。 | 读屏只播报业务终值，绝不将插值中间数念出；数字变宽（9→10→100）预留槽位不推挤邻项。 | 保留 `tabular-nums` 与终态更新，关闭数字缩放脉冲与 ECharts `animation: false`。 |
| **10** | **按下、悬停与聚焦** | ① 常规按钮按下 `scale(0.97)`（`transition-duration: 0ms` 即时压下），松手 `120ms` `--ease-spring-snappy` 弹回；弹出菜单触发器不缩放；② 桌面指针悬停显露行操作采用 `opacity` `--motion-fast` 过渡，**严禁改变宽度引发文本左移抖动**（如 `TasksNav`），且 `:focus-within` 与 `@media (hover: none)` 必须同样可见；③ `:focus-visible` 焦点环清晰高对比（≥ 3:1）且不被 `clip-path`/`overflow` 裁切。 | `scale`, `background-color`, `border-color`, `color`, `opacity`；基态声明 `scale: 1`。 | 区分 hover / active / focus-visible 组合态；粗指针保证 44×44px 不重叠点击区。 | 保留颜色/背景/焦点环过渡，禁用 `scale` 缩放。 |
| **11** | **加载、完成与出错** | ① 首次加载使用贴合结构的柔光骨架（`.hu-skeleton` 轻扫光）；② 二次刷新保留旧内容 + 顶缘轻进度指示，不白屏；③ 异步按钮原位旋转加载图标不改变按钮宽；④ 连接中/巡检中状态点柔和呼吸；⑤ 操作成功就地微反馈（对勾弹现 / 新建行短促柔亮）+ 必要 Toast；⑥ 错误提示（如解锁密码错误）伴极轻 `±4px` 水平微颤（`180ms`）+ 行内错误滑显 + 聚焦错误输入。 | `opacity`, `transform (translateX / rotate / scale)`；统一唯一 `@keyframes hu-spin`。 | 200ms 内完成极快请求尽量不闪骨架；加载中防重复提交（必要保焦处用 `aria-disabled` + 处理器拦截）；取消后晚到响应一律丢弃。 | **绝不冻死 Spinner**（改温和低频旋转或清晰进度条/文字）；骨架改静态柔底；错误取消水平抖动仅保留清晰红框与错误文案。 |
| **12** | **滚动头图、主题切换与视口/偏好翻转** | ① `CollapsibleHeader` 滚动驱动动画改 `transform: scale()` + `opacity`（**废除 `font-size` 动画**）；② 主题/明暗切换瞬间同步全令牌且无白闪；③ 桌面启动等 `ready-to-show` 再显窗避免冷启闪屏；④ 动画播放途中若用户切换系统「减少动态效果」或拉伸窗口跨断点，所有在途动画立刻收敛到合法终态。 | `transform`, `opacity`（Scroll-Driven `@supports` 渐进）。 | 窗口不可见（`document.hidden`）暂停全部装饰性循环动画以省电。 | 滚动头图平滑退化为静态吸顶紧凑条；偏好翻转即时终态收尾。 |

---

### 四、多视口、手机 H5 与深浅色成立标准

1. **四档视口全成立**：
   - **320px–390px（手机 H5 / 极端窄窗）**：`apps/web/index.html` 加 `viewport-fit=cover`，全壳层接入 `env(safe-area-inset-*)`；解除 `.hu-app { min-width: 360px }` 限制；`Safe`/`Versioning`/`Mail`/`Tasks`/`Inbox`/`Automations` 无整页横向溢出；宽表仅在表容器内横滚；触控目标 ≥ 44×44px（含 `WorkbenchTourDialog` 导航点）；支持 `MasterDetailPane` 左缘滑动返回与 `SlideDrawer` 滑动关闭。
   - **768px–820px（平板 / 窄桌面窗）**：统一桌面 `minWidth` 与窄屏抽屉断点，避免 800–819px 窗口误入手机导航抽屉；容器查询（`@container`）平滑过渡双列/单列。
   - **1280px+（标准宽屏与高刷屏）**：完整分栏、合理阅读行宽、无无意义大块留白（修复 `Safe`/`Automations` 写死的 `clamp(...100dvh - 17rem...)` 高度导致的死白或双滚动条）。
2. **四主题 × 深浅色 × 三密度**：
   - Claude / Apple / Notion / Vercel × Light / Dark × Default / Compact / Touch 全部通过对比度校验（正文 ≥ 7、次要文字 ≥ 4.5、焦点环与边界 ≥ 3）与 A09 视觉矩阵核验；`WorkbenchToaster` 与阴影/遮罩全面适配暗色模式。

---

### 五、性能预算与样式架构护栏

1. **硬性能预算（固定 1,000 条真实夹具实测）**：
   - **首次可见视觉反馈（Input → Next Paint）**：60Hz 下 **P95 ≤ 100ms**（高频本地交互按钮/勾选/菜单目标 ≤ 33ms）。
   - **帧稳定性**：60Hz（16.7ms/帧）过渡期间超过 `33.4ms` 的慢帧占比 **< 5%**；120Hz（8.3ms/帧）单独采样并报告前后对照。
   - **长任务**：由动效或交互反馈自身引发的 `> 50ms` 主线程 Long Tasks 数为 **0**。
   - **合成与显存纪律**：零闲置 `will-change`（仅活动手势/动画期间挂载并在结束释放）；零布局重排动画；零整棵子树 `filter` 动画。
2. **样式层与守护护栏（严防踩坑 `.agents/dev/notes/errors/css-layering-and-refactor-pitfalls.md`）**：
   - 保持 `@layer theme, tokens, base, vendor, components, shell, modules;` 层序与 `<head>` 内联声明不动；
   - 仅保留 `vendor-overrides.css` 作为唯一不分层白名单（覆盖 sonner 运行时样式）；
   - 类名严格遵守前缀约束（`hu-`、`shell-`、各插件前缀）；
   - `!important` 仅限减少动效与覆写内联/第三方样式且必须附 `/* stylelint-disable declaration-no-important -- 原因 */`；
   - 任何修改 OK 编辑器映射的文件必须跑 `check-ok-class-collisions` 与全套 `pnpm lint`。

# 最新设计类、交互类与动效类实施与协作引导手册

> **用途**：本手册为后续接手 `2026-12-06-whole-project-ux-and-apple-motion` 的 Lead、前端实施者、Gemini 设计/文案/交互顾问与独立 GPT 审查者提供端到端的操作级指引，确保落地水准真正达到「复杂留给系统 + Apple 级细腻丝滑动效」，且严守 Huhu 工程纪律与本机资源红线。
> **注意**：当前 Change 处于规划定稿阶段，**收到用户正式开工授权前严禁修改生产代码**。

---

## 一、技能激活与全流程协作地图

在正式开工与推进的每个阶段，必须按需加载并执行对应技能，不得跳步：

```mermaid
flowchart TD
  S0["阶段 0: 开工前环境与技能准入<br/>dev-workflow + dev-huhu-mode + environment.md"] --> S1
  S1["阶段 1: 原型校准与 Gemini 顾问评审 (票 01)<br/>dev-ui-design + zh-modern-web-guidance + dev-prototype"] --> S2
  S2["阶段 2: 共享动效与浮层地基 (票 02 -> 03)<br/>dev-build + zh-modern-web-guidance + 定向单测"] --> S3
  S3["阶段 3: 壳层与 10 大插件分波实施 (票 04..11)<br/>dev-build + dev-worktree (受控并发, 独占写入域)"] --> S4
  S4["阶段 4: 整合亲手走查与性能实测 (票 12-A)<br/>dev-verify + dev-benchmark + 正常播放与 trace 取证"] --> S5
  S5["阶段 5: 独立 GPT 两轴审查与闭环 (票 12-B)<br/>dev-review (Codex gpt-6.2-sol high)"] --> S6
  S6["阶段 6: 三平台 CI、合并上线与归档收尾 (票 12-C)<br/>dev-pr + dev-archive + worktree/进程回收"]
```

### 必读前置资料清单（接手会话第一步）
1. 根项目规则：`AGENTS.md`（未发布不做兼容、资源硬上限、测试职责、Modern Web Guidance 强制令）
2. 本项目工作方式：`.agents/skills/dev-huhu-mode/SKILL.md`
3. 设计系统与避坑铁律：
   - `.agents/dev/notes/context/design-system.md`
   - `.agents/dev/notes/errors/css-layering-and-refactor-pitfalls.md`（**改任何 CSS 前必读！**）
   - `.agents/dev/notes/errors/electron-e2e-and-ui-pitfalls.md`
   - `.agents/dev/notes/errors/release-and-acceptance-pitfalls.md`
4. 本 Change 权威文档：`brief.md` → `decisions.md` → `design.md` → `spec.md` → `plan.md` → 目标票据 `tasks/<NN>-*.md`

---

## 二、Gemini 方案、文案、交互顾问协作协议

用户明确指定「让 Gemini 当整个的方案、文案、交互顾问」。为了避免顾问角色流于形式或喧宾夺主，遵循以下闭环工作流：

### 1. 顾问介入的三个关键节点
- **节点 A（票 01 — 原型与词表定稿前）**：
  - 交付给 Gemini 顾问的材料：`research.md`、`design.md`（文案词典 + 12 类状态变化矩阵）、`decisions.md` 中标记 `[顾问核定]`/`Prototype-Gated` 的条目，以及离线交互原型 `prototype/index.html`。
  - 重点请 Gemini 顾问把关的 5 个问题：
    1. **隐性复杂度排查**：「在这套流程里，还有哪一步是用户被迫在做系统其实可以猜对的决定？」
    2. **减法审查**：「每个主界面拿掉哪 20% 的控件或文字，用户不仅不迷路反而更爽？」
    3. **中文微文案打磨**：逐条审校核心标签、按钮动词、空态、错误恢复语、撤销 Toast 文案——要求像苹果/优质原生中文工具一样自然、短促、有礼貌、零翻译腔与工程黑话。
    4. **物理动效隐喻核对**：判断每类状态变化（弹出、展开、推入、勾选、复制、数字变化、错误提示）的曲线、方向、时长与退场速度是否「像物理实体一样交代清楚了因果，且高频操作毫不拖沓」。
    5. **手机 H5 触控直觉**：检查 320px/390px 下拇指热区、边滑返回、抽屉手势、长内容截断与安全区留白。
- **节点 B（阶段 3 高复杂度业务波次完成前）**：
  - 对 **Shell/Home/Web-H5（票 04）**、**Notes/Editor/Knowledge（票 07）**、**Automations（票 09）**、**Mail & Ledger（票 10）** 4 个用户体验复杂度最高的切片，在提交合并前把真实运行截图 + 交互说明交给 Gemini 顾问做一轮文案与信息层级快审。
- **节点 C（阶段 4 整合亲手走查后）**：
  - 将完整前后对照（静态截图 + 关键交互录屏/帧序列）交付 Gemini 顾问，确认没有「修了一个点却破坏整体韵律」的体验漂移。

### 2. 顾问结论落盘规则
- 顾问提出的建议不得口头覆盖用户已确认目标；所有被采纳的调整必须记入 `decisions.md`（标明日期、采纳理由与受影响票据），涉及可见布局/交互变更时同步更新 `prototype/` 与 `prototype-review.md`。

---

## 三、原型对齐指南（票 01 · `dev-prototype`）

> **边界铁律（2026-12-07 用户已锁定，D17）**：本 Change 离线原型（`prototype/index.html`）定位为**「方向与动效校准原型」**。实施阶段**必须 100% 保留现有全部模块功能与页面骨架**（含 HomeCLI、SSH、知识库/笔记/档案/Wiki/记忆等全部生产能力及 `#21/#24/#25/#27` 已确认原型布局），**严禁以原型演示浓缩或演示合并 Tab 为由删减任何现有模块功能**；原型仅约束动效语言、共享原语、壳层减噪与局部痛点交互改法。

由于本次涉及全仓物理动效手感、锚定浮层行为、Chrome 减噪重构与手机 H5 手势，**必须先做可实际点击/拖拽/打断的离线交互原型**，获得用户明确确认后再铺开生产改造：

1. **严格复用 Huhu 真实设计基线**：直接从 `packages/ui/src/styles/themes.generated.css` 和 `tokens.css` 提取四套主题（Claude/Apple/Notion/Vercel）深浅色变量、字阶与 Lucide 图标，不在原型里自创偏离 Huhu 视觉风格的样式。
2. **原型必含 5 个可交互校准工作台**（保存于 `prototype/index.html`）：
   - **工作台 A：物理曲线与微交互实验室**：并排对比现行曲线 vs 候选 `linear()` Apple 弹簧曲线（`snappy`/`smooth`/`settle` + `exit`），提供速度滑块（1x / 0.25x 慢放检查过冲与帧流畅度）、快速连点打断压测按钮、实时切换 `reduce` 偏好与 4 主题深浅色。
   - **工作台 B：浮层与可打断原语**：真实演示 `Dialog` 中途打断接续、`AnchoredPopover` 靠边缘自动翻转与从触发角展开、`SlideDrawer` 触屏跟手滑出关闭、`MasterDetailPane` 左缘右滑返回、唯一深浅色自适应 Toast + 5 秒撤销倒计时。
   - **工作台 C：壳层减噪 & 320px/390px/820px/1280px 响应式切换**：前后并排对比新旧标题栏、笔记顶部栏（6 层 → 精简沉浸区）、公开 Host 渐进显露、首页减噪与 H5 安全区。
   - **工作台 D：高频状态变化微动效合集**：Tasks 复选框弹簧勾选 + 5s 撤销 + 离场折叠、Copy↔Check 槽位微交替、Switch 合成层挤压、`ChoiceSegmented` 合成层滑块、数字 `tabular-nums` + 轻微脉冲、Safe 解锁错误微颤 + 30s 倒计时。
   - **工作台 E：高难业务重构交互走查**：Mail 邮箱域名自动识别一步入驻、Ledger 文件优先自动识别导入与即时筛选、Notes 一键无标题新建与 Wiki/记忆减负视图、Automations 统一术语与精简列表。
3. **确认留痕**：用户走查完毕后，在 `prototype-review.md` 精确记录确认版本号/指纹、覆盖范围、用户微调意见及未确认例外。

---

## 四、现代前端与 Apple 级动效编码实战红线

前端实施者（含 `dev-build` 执行者）编写任何 HTML/CSS/TS 代码前，必须遵守以下硬规则：

### 0. 零兼容与彻底重构铁律（D18 — 代码是最新的证据）
- **无需任何兼容性，拒绝补丁式堆叠**：遇到设计模式、状态所有权、组件抽象或 CSS 结构本身存在缺陷时，**绝不在错误设计上继续打补丁或叠覆盖层**，应当直接进行全面重构与干净重建，目标是保持全仓代码结构、架构与设计模式处于最新最优状态。
- **同提交清零旧码**：代码本身是最新的证据，不允许保留任何冗余、残旧、无用的兼容代码、旧开关、双轨组件或死样式导致代码快速膨胀——所有被替换的实现、样式与测试必须在同一提交中彻底删除。
- **保留用户功能，重建不良代码**：严格区分 D17 与 D18——绝不删减用户已有功能点，但对承载这些功能的糟糕代码结构果断推倒重建。

### 1. 强制先查 Modern Web Guidance，不靠过期记忆写 Hack
- 每次着手具体 UI 模式前复核 [reuse.md](reuse.md) 的对应指南，需要细节时再跑 `pnpx modern-web-guidance@latest retrieve "<guide-id>"`。
- **绝对禁止的模式**：
  - ❌ 用 `max-height: 9999px` 做展开动画 → 小型孤立面板经测量后可用 `grid-template-rows: 0fr → 1fr`（子容器 `min-height: 0; overflow: hidden;`）或渐进增强 `interpolate-size: allow-keywords`。
  - ❌ 在 `transition` 简写里写 `allow-discrete`（会令老浏览器整条丢弃 `transition`）→ ✅ 必须单独写 `transition-behavior: allow-discrete;` 在 `transition` 声明之后。
  - ❌ 在不支持 Anchor Positioning 的浏览器里无条件写 `inset: auto; margin: 0;`（会让 `[popover]` 掉在左上角 `(0,0)`）→ ✅ 必须放进 `@supports (position-area: block-end)`，并用 JS 测量回退。
  - ❌ 在交互态改变 `scale`/`rotate`/`translate` 却不在基态声明单位变换 → ✅ 基态写明 `scale: 1;` / `rotate: 0deg;` 防止层叠上下文突变。
  - ❌ 对 `opacity` 或 `color` 使用带过冲（值 >1 或 <0）的 `linear()` 弹簧曲线 → ✅ `opacity`/颜色严格使用 `--ease-out` 或 `--ease-exit`。
  - ❌ 写全局 `* { transition: none !important; animation: none !important; }` 冻死 Spinner 或杀掉 80ms 淡变 → ✅ 用 `@media (prefers-reduced-motion: no-preference)` 包裹空间位移/缩放，用 `reduce` 保留色值/80ms 淡变和温和加载态。
  - ❌ 在手势/滑动元素上滥用 `touch-action: none` 锁死页面竖滚 → ✅ 横向滑动（行滑动、左缘返回、抽屉滑出）严格使用 `touch-action: pan-y`。
  - ❌ 用 `{open && <Dialog open />}` 条件挂载弹窗 → ✅ 保持 `<Dialog open={open} onClosed={...} />` 挂载并配合 `useRetainedValue()` 保住退场期内容。

### 2. 中断与异步竞态标准范式
- **WAAPI 中断模板**（适用于 `Dialog`、`SlideDrawer`、`MasterDetailPane`、`CrossfadeSwitch`）：
  1. 递增单调 `runId` 令牌；
  2. 在 `cancel()` 旧动画**之前**读取当前计算态（`getComputedStyle(el).opacity` / `transform` 矩阵）；
  3. 取消旧动画（始终吞掉 `AbortError`，防止未捕获 Promise rejection）；
  4. 从读取到的当前视觉值作为第 0 帧启动新动画，并按剩余路程比例缩减时长（`duration * remainingRatio`，设置合理下限如 `>= 60ms` 避免突兀）；
  5. 旧动画的 `finished` 回调必须比对 `runId === currentRunId`，过期回调严禁关闭/隐藏/清理已重开的节点；
  6. 监听 `reduced` 变化：播放途中若用户切换减少动效，立刻对活跃动画调用 `.finish()` 或直接收敛到终态。
- **离场焦点与交互安全**：
  - 退场首帧立刻给离场节点加 `inert` + `aria-hidden="true"`（禁用指针与键盘输入，防止 Esc 退出途中敲 Enter 误提交）；
  - 关闭时仅当焦点仍在离场元素内或落到 `body` 时才归还触发器，若用户已主动点击/聚焦他处，**绝不抢回焦点**。

### 3. Huhu CSS 分层与守护防踩坑清单

普通按钮、选中、折叠、忙碌及反馈的造型和动效由 `@huhu/ui` 的公开控件承担。业务传动作、状态、文案与焦点目标，插件 CSS 只部署 Q01 允许的自有容器布局。ECharts、OK、终端等具名区域再经 Q02 的适配器接主题、输入与减动策略。[核心 UI 契约](../2026-12-07-core-ui-plugin-contract/spec.md) 任务快速提交、完成保留 #27 已签圆形，键盘焦点、名称、勾选与触摸命中区由共享控件统一验证。

- 所有新增样式文件首行重复 `@layer theme, tokens, base, vendor, components, shell, modules;`，绝不把共享组件规则写进未分层区域（唯一未分层白名单仅为 `vendor-overrides.css`）。
- 类名必须使用所属包前缀（`hu-`、`shell-`、`tasks-`、`notes-`、`inbox-`、`automations-`、`mail-`、`ledger-`、`safe-`、`ssh-`、`homecli-`、`version-`）。
- 凡涉及 OK 编辑器样式或 `token-map.css`，完成后必须跑 `check-ok-class-collisions`；凡改动共享 CSS 文件列入 Lead 的串行 `pnpm lint`（stylelint + class/color/layer 守护）。
- 切勿使用正则全局替换类名或 `trim()` 拼装类字符串（参见 `css-layering-and-refactor-pitfalls.md` #4–#6）。

---

## 五、亲手走查、动效实测与性能取证指南（票 12-A）

用户明确要求：**「修完亲手用一遍确认」「长内容里也要稳定满帧，自己量过再交付」**。静态截图（Playwright `toHaveScreenshot()` 默认禁动画并快进过渡）**不能证明动效质量**！必须执行三层独立取证：

### 1. 真实环境亲手端到端走查清单
在真实打包/运行的 **Electron 桌面端** 与 **独立 Web/H5 浏览器**（含移动仿真 320px/390px + 粗指针 `pointer: coarse` + `hover: none`）上，用鼠标、键盘（纯 Tab/Shift+Tab/方向键/Enter/Space/Esc/Mod+K/Mod+Shift+N）和触摸逐一跑通：
- 启动与切 Vault（干净直切无白屏闪刷 vs 脏文档拦截）
- 全局快速捕获（写字→Esc 保留草稿→再开提交→Toast 确认+跳转）
- 首页与通知（欢迎卡关闭、看板编辑、习惯删+撤销、通知时区与清已读折叠）
- 10 大业务模块每一条 P0/P1 主流程（新建笔记、任务评论并完成+撤销、依赖搜索、收件箱归档+撤销+转笔记跳转、自动化新建启用+Toast、邮件域名识别+默认全部、账本即时筛选+导入+单笔删除、保险箱解锁+倒计时+保存保筛选、SSH 关分屏保护+右抽屉、HomeCLI 默认 Agent+分段滑块、Versioning 窄屏 diff+批量暂存+文件深链）
- 破坏性/打断压测：快速连点弹窗/抽屉/菜单/切换 Tab 5 次；在 100ms 处反向关闭；在动画播放中突然打开系统 `prefers-reduced-motion: reduce` 或把窗口从 1280px 拽窄到 390px。

### 2. 动效正常播放与性能 trace 测量协议（固定 1,000 条夹具）
1. **固定测量条件**：记录提交 SHA、Electron/Chromium 版本、主机 CPU/内存余量、DPR、视口（1280×800 与 390×844）、主题（Apple Light & Dark）、输入方式、1,000 条任务/收件箱/流水夹具、预热 1 次。
2. **标准压测轨迹（每项连续采样 20 次）**：
   - 连续快速切换 3 个模块（`CrossfadeSwitch`）
   - 在 1,000 条列表中滚动并连续点开/返回 3 条详情（`MasterDetailPane` 宽屏与窄屏栈）
   - 连续快速开关 `Dialog`、`SlideDrawer`、`AnchoredPopover` 与 `CommandPalette`
   - 勾选完成任务 + 5 秒后折叠离场（`CollapsibleRow`）+ 拖拽排序（`SortableList`）
   - 滚动 `CollapsibleHeader` 图片详情与查看 `Ledger` 图表更新
3. **采样指标与合格线**：
   - 从 Chromium DevTools Performance trace 提取：Input-to-Next-Paint 延迟（**P95 ≤ 100ms**）、60Hz 帧耗时 > 33.4ms 占比（**< 5%**）、120Hz（8.3ms 预算）实测报告、主线程 > 50ms Long Tasks（动效自身引发 **= 0**）、Layout/Recalculate Style 耗时无回归。
   - 同时输出正常播放的连续关键帧序列/录屏（保存至被忽略的 `temp/dev/2026-12-06-whole-project-ux-and-apple-motion/`），验证零闪烁、零重排抖动、零裁切溢出。

### 3. 四维视觉矩阵核对
- 固定夹具跑 `pnpm visual:compare` 核对 **4 主题（Claude/Apple/Notion/Vercel）× 浅深色 × 3 密度（默认/紧凑/触摸）× 3 字号（12/14/18）× 4 视口（320/390/820/1280）× 减少动效**，并将高风险页面实机截图与确认原型并排核对。

---

## 六、独立 GPT 审查协议（票 12-B · `dev-review`）

用户明确要求「再用 GPT 帮忙做一下审查」：
1. **独立会话与模型**：按 `.agents/dev/context/team/huhu-development.md`，由 Lead 另起一个**与实施者完全隔离的只读 Codex 会话**（`codex -m gpt-6.2-sol -c model_reasoning_effort=high`），**不带任何预设结论**。
2. **交付给 GPT 审查者的完整输入包**：
   - 用户原始目标（`source/request.md`）与 `spec.md`、`design.md`、`decisions.md`
   - 精确基线 SHA 与候选 HEAD SHA（或完整 diff 范围）
   - 真实运行证据位置：单测/E2E 结果、A09 视觉差异、正常播放帧与 Chromium Performance trace 摘要、未覆盖的环境说明
3. **审查聚焦两轴 + 八项 UX + 动效专项**：
   - 规格一致性（每条 S01–S10 是否真正闭环，有无漏掉调用方或残留旧控件/黑话）
   - 工程与视觉质量（CSS 层序与选择器污染、竞态/内存泄漏/未清理动画、焦点陷阱与 WCAG 2.2 AA、减少动效逻辑、性能退化、边界条件）
4. **闭环要求**：所有 GPT 报出的 P0/P1 真实缺陷修复后，必须提供新提交 SHA 让 GPT 独立复核受影响区域，并将审查模型身份、覆盖范围、发现、修复与终版结论写入最终 `evidence.md`。

---

## 七、本机资源与合并上线纪律（不可违背）

1. **资源准入（`AGENTS.md` + `environment.md`）**：
   - 开 worktree / 启 worker / 跑定向单测前：`MemAvailable ≥ 12 GiB`；
   - 跑构建 / 打包 / 全仓 lint / E2E / `pnpm install` 前：`MemAvailable ≥ 20 GiB` 且磁盘可用 ≥ 40 GiB（使用率 ≤ 85%，inode ≤ 90%）；
   - 同机任何时刻最多 **4 个 Git worktree**（主检出 + 3 个额外）、**7 个 Agent CLI 会话**（1 Lead + 6 worker）、**1 项重负载**；
   - 实施者**只跑受影响的单个单测文件**，写 E2E spec 但不自行跑 E2E/构建/全仓检查；由 Lead 回收空闲 worker 后在单一验收 worktree 串行完成全量验证。
2. **合并与上线门禁（`dev-huhu-mode`）**：
   - 合并至 `main` 前确认三平台 CI（Windows x64、macOS Apple Silicon、Linux x64）与 Linux Standalone Web 构建全部变绿；
   - 不提交任何 `temp/dev/` 下的大截图、录像或 trace 文件；
   - 交付完成后执行 `dev-archive` 提炼长期知识回 `.agents/dev/notes/context/design-system.md` 与 `workbench.md`，彻底回收全部临时 worker 会话、Herdr 终端与额外 worktree，并用 `git worktree list --porcelain`、`hc ls --all`、`df -h` 复核清零。

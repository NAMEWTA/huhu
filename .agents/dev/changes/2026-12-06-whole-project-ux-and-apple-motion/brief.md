# 需求简报：全仓用户体验深修与 Apple 级状态变化动效体系

- **Change 目录**：`.agents/dev/changes/2026-12-06-whole-project-ux-and-apple-motion/`
- **原始请求**：[source/request.md](source/request.md)
- **当前阶段**：已完成全仓只读深度审计与方案/规格/规划/实施引导定稿；**尚未开始代码实施**（等待用户审阅或正式下达实施指令）。
- **代码观察基线**：`main@b2b1352b`（2026-12-06），Electron `44.9.1`（Chromium `152.0.7977.167`）+ 独立 Web / H5（目标 Baseline Widely available + 特性检测渐进增强）。

---

## 1. 核心问题与为什么值得做

经过 11 月至 12 月初的密集功能落地（工作台壳层、T3 UI 体系、Web/H5 统一宿主 #21、自动化重构 #24、插件默认启用 #25、任务树与详情 #27），Huhu 已经具备了完整的多模块能力与第一代动效原语（`CrossfadeSwitch`、`MasterDetailPane`、`SlideDrawer`、`Dialog` 等）。但在对 `b2b1352b` 全仓（`packages/ui`、`packages/workbench`、`packages/editor`、`apps/desktop`、`apps/web` 与全部 10 个插件）完成逐文件只读审计后，发现两大系统性断层严重损害真实使用体验：

1. **复杂度泄漏给用户，跨模块体验割裂（UX 八项原则断层）**：
   - **系统本可判断却留给用户**：邮件默认时间范围为 `"today"` 导致收件箱经常看似为空、添加邮箱不从域名自动推断服务商；HomeCLI 新建菜单忽略用户设置的 `defaultAgent`；账本筛选一半立即生效、一半要点「应用筛选」，金额筛选在单币种下仍报错要求选币种；安全切换干净 Vault 仍强制弹二次确认；导出数据包强制先选路径再点按钮；Web 端快捷键页对 macOS 显示 `Ctrl`。
   - **无效界面噪声与误导交互**：Web 端标题栏 Vault 名称带有不可点击的假下拉箭头；全局 CSS（`core.css:1445`）一刀切 `display: none` 隐藏了所有 `PageHead` 与 `Field` 说明；笔记编辑器顶部堆叠 5–6 层栏位与永久模式提示条；公开 Host 关闭时仍暴露完整 IP/端口/Origin 表单；大量内部工程术语（`Vault`/`Engine`/`HC`/`Space`/`L0`/`compile`/`墓碑`/`缓存代`/`同步游标`/`原发生`/`停止接单`/原始 UUID/字节数）直接面向最终用户。
   - **反馈断裂与破坏性保护倒挂**：全工作台存在 3 个独立 `WorkbenchToaster`（且全部硬编码浅色 `mode="light"` 并在右下角互相重叠），外加编辑器内第 4 个 Sonner `<Toaster>`；自动化模块完全无 Toast；`QuickCapture` 保存无反馈、按 Esc 直接丢弃草稿；保险箱保存条目清空搜索与筛选、锁定时冷却倒计时永不递减；收件箱归档无撤销而无害的「撤销处理」反倒弹确认框；SSH 关终端分屏或断开连接直接杀死运行中 shell 无确认；多处原生 `<select>` / `<input role="switch">` / 居中 Modal 菜单与设计系统组件并存。
2. **动效停留在「局部有骨架、全仓大断层」的状态（距离 Apple 级细腻丝滑差距明显）**：
   - **共享原语有严重缺陷或完全孤立**：`[data-huhu-popover]` 与 `MotionDialog`/`MotionSurface` 全仓 **0 处使用**，导致所有弹出菜单/下拉/日期选择器全部 0ms 闪现；`base.css` 的 `:root[data-motion="reduced"] * { transition: none !important; animation: none !important; }` 一刀切把 loading 旋转动画完全冻僵，且杀死了 Toast 预设的 80ms 淡入淡出、漏掉了伪元素 `::before`/`::after`/`::backdrop`；`CrossfadeSwitch` 缩放模式从 `scale(0.055)`（5.5%）拉大到全屏；`Dialog` 关闭时长 200ms 慢于进入/退出规范且不支持中途打断接续；`collapsible-header.css`（`font-size`）、`ChoiceSegmented`（`width`）、`toggle.css`（`width`）、`CollapsibleRow`（`height`）、`MasterDetailPane`（`filter: brightness`）存在触发布局重排或全子树重绘的动效实现。
   - **10 大业务插件几乎是「动效荒漠」**：`tasks.css`、`inbox.css`、`automations.css`、`notes.css`、`editor.css`、`ledger.css`、`safe.css`、`ssh.css`、`files.css`、`workbench.css` 合计逾万行样式里几乎 **0 条 CSS `transition`**；超过 30 处 `<Dialog open>` 采用条件挂载导致关闭动画 0ms 消失；账本 ECharts 硬编码 `animation: false`；`versioning.css` 硬编码核弹级 `.version-v9 * { transition: none !important; }`；`TasksNav` 悬停显示操作按钮改变 `inline-size` 造成整行文字抖动；移动端 H5 完全缺少 `viewport-fit=cover`、`env(safe-area-inset-*)`、320px 适配与边缘跟手滑动返回。

---

## 2. 总体目标（双支柱）

### 支柱一：复杂留给系统，体验至高无上（UX 八项原则全仓落地）
以全仓无死角为范围，逐项消除 8 类体验摩擦：
1. **系统能判断的，不留给用户**（智能推断、默认选优、减少无意义选项与报错拦截）
2. **此刻没用的，就不出现**（渐进显露、去除无效控件/假交互/多余常驻栏与开发调试信息）
3. **能替人做的，就直接做**（一步直达、自动聚焦、自动触发验证、自动带入上下文与草稿保护）
4. **同一件事，处处一样**（全仓唯一 Toast/Dialog/Popover/Menu/Switch/Select/SearchBox/CopyFeedback 与一致文案/快捷键/图标）
5. **按下去有回应，再按能收回**（乐观响应、异步 `loading` 态、完成确认、可逆动作 5s Undo 与明确取消）
6. **不打断人手上的事**（保住草稿/焦点/选区/筛选/滚动位、取消不必要的全页刷新与模态打断）
7. **常用的好做，会丢东西的难误碰**（高频动作一步直达且键盘友好；危险操作与常用操作隔离，按可恢复性匹配撤销或精准后果确认）
8. **界面自己说明自己**（彻底清除工程术语、UUID、英文口号与重复说明，以清晰状态、标签和就近错误恢复自证其意）

### 支柱二：Apple 级细腻丝滑的状态变化动效体系
以**状态变化**（而非组件清单）为唯一线索，重建全仓统一动效语言：
- **解释而非装饰**：每次出现、消失、移动、变大小、换内容、换图标、数值跳动、按下、悬停、加载、完成、出错，都清晰交代「从哪来、到哪去、与谁有关」。
- **全仓一套物理语言**：基于 CSS `linear()` 物理弹簧与阻尼曲线 + 语义角色 token，统一桌面（Electron Chromium 152）与独立 Web / H5 的节奏与手感，清除所有散落硬编码时长/曲线与重复 keyframes。
- **克制、跟手、可打断**：高频操作更轻更快（进入快、退场更利落）；拖拽/调宽/边滑直接跟手；所有面板/对话/抽屉/切换动画中途再次操作从当前视觉位置自然接续，绝不回弹闪跳。
- **零性能代价、零新缺陷**：100% 合成层优先（`transform`/`opacity`/`clip-path`），清零布局重排/全子树 `filter` 动效；在 1,000 条真实夹具下实测 60Hz/120Hz 帧预算；修复 `reduced-motion`（不冻僵 spinner、保留轻柔 80ms 淡变与色值过渡、覆盖伪元素与系统偏好中途翻转）；全面成立在 **320px/390px 手机 H5、820px 窄窗、1280px+ 宽屏、4 套主题深浅色与 3 档密度** 下。

---

## 3. 范围、协作角色与硬约束

### 覆盖范围
- **共享层**：`packages/ui`、`packages/workbench`、`packages/editor`
- **宿主入口**：`apps/desktop`（Electron 渲染与窗口壳层）、`apps/web`（独立浏览器 / 手机 H5 入口）
- **全部 10 个插件**：`tasks`、`notes`（含档案/Wiki/长期记忆/查看器）、`inbox`、`automations`、`mail`、`ledger`、`safe`、`ssh`、`homecli`、`versioning`

### 明确范围之外
- 不新增全新业务模块或改变核心持久化数据格式（Markdown / Vault / SQLite 领域语义保持不变，仅修正 UI 交互、文案、默认行为与客户端偏好/状态协调）。
- 不保留旧控件别名、旧双轨 Dialog/Popover/Toaster 或过渡兼容层（严格遵守 `AGENTS.md`「未发布阶段：不做任何兼容」）。
- **本次回复与文档阶段严禁实施任何生产代码变更**。

### 关键工程与交付约束
1. **未发布不做兼容**：删除孤立的 `MotionDialog`/`ActionButton`/`IconActionButton`、重复 `Toaster`、废弃 CSS 规则与重复 `@keyframes`，调用方一次切换干净。
2. **Modern Web Guidance 先行**：全部前端改动已对照 12 篇现代 Web 指南（见 [reuse.md](reuse.md)），桌面按 Electron 44.9.1 / Chromium 152，独立 Web 按 Baseline Widely available + 显式能力检测降级。
3. **协作与质量闭环**（见 [guide.md](guide.md)）：
   - **Gemini 担任方案、文案、交互顾问**：在原型校准阶段及关键切片评审中把关产品直觉、中文文案、信息减法与动效质感。
   - **确认原型先行（`dev-prototype`）**：在规模化修改 10 个模块前，先以离线可交互 HTML 原型对齐物理曲线、Popovers/Dialogs 打断、Chrome 减噪、手机 H5 边滑与核心业务状态切换，取得用户明确版本确认。
   - **亲手走查 + 真实性能测量**：在桌面与 Web/H5 真实入口逐路径亲手操作并录制 Chromium Performance trace 与正常播放连续帧，绝不只靠 `toHaveScreenshot()` 静态截图过关。
   - **独立 GPT 审查（`dev-review`）**：实施并自验完成后，将原始目标、规则、精确 diff 与真实运行证据交独立 Codex `gpt-6.2-sol high` 会话审查并闭环所有发现。
   - **合并与上线边界**：遵循 `dev-huhu-mode`（Linux 验证放宽不放宽三平台 CI 产物交付）与本机资源硬上限（`AGENTS.md` + `.agents/dev/context/environment.md`）。

---

## 4. 文档导航

| 文档 | 职责 |
| --- | --- |
| [source/request.md](source/request.md) | 原始需求快照、代码观察基线与 Modern Web Guidance 检索记录 |
| [research.md](research.md) | **全仓只读深度审计报告**（16 区域覆盖矩阵 + 八项原则 P0/P1/P2 清单 + 全状态变化动效盘点） |
| [design.md](design.md) | **完整 UX、文案与 Apple 级动效设计系统方案**（文案替换词典、减噪与默认策略、物理曲线/Token 表、12 类状态变化规范、性能预算） |
| [reuse.md](reuse.md) | 复用评估台账与 Modern Web Platform 能力/回退策略矩阵 |
| [decisions.md](decisions.md) | 关键产品/设计/工程决策台账（D01–D16，区分已定约束与待用户/原型确认项） |
| [spec.md](spec.md) | **正式行为契约与验收规格**（S01–S14 场景契约、逐项可核验收清单、验证与上线门禁） |
| [guide.md](guide.md) | **面向最新设计/交互/动效类的详尽实施与协作引导手册**（技能联动、Gemini 顾问工作流、原型走查、动效编码规范、性能采样、GPT 审查与资源纪律） |
| [plan.md](plan.md) | **实施计划与依赖 DAG**（12 张垂直切片票据、规格覆盖反查表、并行写入边界、整合验收） |
| `tasks/01`–`12` | 12 张自包含可执行票据（每票自带规格范围、直接依赖、独占写入边界、当前代码指针与验收入口） |

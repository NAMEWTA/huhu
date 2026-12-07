# 原型走查与用户确认记录

## 入口与依据

- **原型入口及打开方式**：`.agents/dev/changes/2026-12-06-whole-project-ux-and-apple-motion/prototype/index.html`（完全离线自包含，支持浏览器直接 `file://` 打开，或在仓库根用任意静态文件服务打开，零外部 CDN 依赖）。
- **本次需求/设计/规格文档**：[source/request.md](source/request.md) · [brief.md](brief.md) · [research.md](research.md) · [design.md](design.md) · [decisions.md](decisions.md) · [spec.md](spec.md) · [guide.md](guide.md) · [plan.md](plan.md)
- **完整资源版本**：当前工作树 `.agents/dev/changes/2026-12-06-whole-project-ux-and-apple-motion/prototype/`（共 26 个文件，含离线字体、主题、图标与脚本）。
- **内容指纹（SHA-256）**：`59901219851b04f2c920eb636f8f7492cb2994ab52225d5181ae904aef01f2e1`（由 `node .agents/skills/dev-prototype/scripts/fingerprint.mjs .agents/dev/changes/2026-12-06-whole-project-ux-and-apple-motion/prototype` 计算于 2026-12-06）。
- **继承的项目页面、组件与 token 来源**：直接复用 Huhu 仓库 `packages/ui/src/styles/themes.generated.css`（Claude / Apple / Notion / Vercel 四套明暗主题）、离线变量字体、品牌标识 `assets/brand/huhu-mark.svg` 与 Lucide 图标几何；在此基线上叠加新设计的 Apple 物理弹簧 `linear()` 曲线、零重排合成层控件与精细化减少动效规则（[prototype/motion-tokens.css](prototype/motion-tokens.css)）。
- **模拟内容及无法由原型证明的后台约束**：所有业务列表、邮件测连、账单解析、保险箱验证、导出打包、远端 SSH 与 Git 提交均为确定性前端模拟数据（右上「重置数据」可一键复位）；真实 Engine 持久化、多端 IPC、真实 1,000 条大夹具 Chromium Performance trace（60Hz/120Hz 掉帧与长任务）、OK 编辑器样式碰撞守护与三平台 CI 产物须在生产实施与 [tasks/12](tasks/12-integrated-verification-gpt-review-and-release.md) 阶段通过真实入口验证。

---

## 原型约束边界（2026-12-07 用户已锁定）

本原型定位为**「方向与动效校准原型」**（见 [decisions.md](decisions.md#d17--原型边界锁定方向与动效校准原型保留全部既有功能与页面骨架已定) **D17**），用于对齐全仓动效手感、共享交互原语、壳层减噪与局部痛点改法，**不是**替代各业务模块完整架构的 1:1 线框图：

1. **严禁删减任何现有模块功能或页面骨架**：实施阶段必须 100% 保留现有生产实现、`#21/#24/#25/#27` 已确认原型与 `#28` 规格中的完整模块结构与全部功能点（包括但不限于：HomeCLI 的多机/空间侧栏、终端分屏、文件/变更/历史面板、外部 Agent 发现与 `#28` 启动环境选择；SSH 的主机树、跳板机、SFTP 浏览器、传输中心、隧道与监控；知识库的档案 Archives、PDF/附件预览、OK 富文本编辑器、Wiki 编译/大纲/双向链接与长期记忆编辑；以及各独立模块在左侧栏的既有入口）。
2. **演示合并 Tab 仅作走查浓缩**：原型中将 Safe/SSH/HomeCLI/Versioning 合并到 `ops-suite`、将 Mail/Ledger 合并到 `mail-ledger` 仅为了离线单页演示便捷，**绝不代表生产代码要合并这些独立模块**。
3. **本原型的精确权威覆盖范围**：① Apple 物理动效语言与手感（曲线、时长、中断接续、零重排、精细减少动效不冻死 Spinner）；② 共享原语（唯一自适应深浅色 Toast + 5 秒撤销、`Dialog`/`AnchoredPopover`/`ContextMenu`、`SlideDrawer`/`MasterDetailPane` 跟手手势）；③ 壳层减噪、无重载切 Vault、`QuickCapture`/`CommandPalette`/首页/通知、320px 与安全区；④ 各模块在既有页面骨架上就地落地的局部体验痛点修复与文案净化（详见 `tasks/04–11`）。
4. **对功能保留 vs 对代码重构的区分（D18）**：保留既有**用户功能与页面骨架**不等于保留烂代码——内部架构、组件拆分、状态所有权与样式层享有彻底重构与重建授权（零兼容、不允许冗余死码与补丁式堆积，见 [decisions.md](decisions.md#d18--零兼容与结构性重构铁律代码是最新的证据拒绝补丁堆叠架构不良即重建已定) **D18**）。

---

## 需求与场景覆盖

| 需求 / 规格场景 | 页面入口与前提 | 可操作交互、状态变化与可见结果 | 取消 / 异常 / 恢复 | 实际 HTML / CSS / JS 定位 | 生产验证入口或未覆盖项 |
| --- | --- | --- | --- | --- | --- |
| **S01 物理动效引擎、精细减少动效与零重排基础** | 左侧图标栏第 1 项「动效实验室」+ 顶部控制条「慢放 0.25x」「减少动态」 | 并排对比旧 `ease-in-out` vs Apple `linear()`（Snappy/Smooth/Settle）；纯合成层 Switch (`scaleX`)、Segmented (`translateX+scaleX`)、监控柱条 (`scaleY`)、Copy↔Check 槽位交替、数字 `tabular-nums` 轻脉冲；勾选「减少动态」验证位移归零但 `.hu-spin` 转为 `hu-reduced-pulse` 绝不冻僵 | 运动途中连点「触发曲线对比」立即反向不跳闪；随时切换减少动态与 4 主题深浅色 | `prototype/motion-tokens.css`（`--ease-spring-*`、`hu-reduced-pulse`、`.hu-switch`、`.hu-segmented`）、`prototype/views-core.js`（`renderMotionLab`） | 生产端需用 1,000 条夹具录 Chromium Performance trace（60Hz/120Hz）与 `collapsible-header` 滚动实测 |
| **S02 唯一自适应 Toast、可打断 Dialog 与 AnchoredPopover** | 动效实验室卡片 2/6、顶部「连点打断弹窗」、各模块 `...` / 筛选 / 日期菜单 | 四角触发器自动避边翻转且 `transform-origin` 贴合接触角；连点打断弹窗采样当前 `opacity`/`transform` 平滑接续且退场（140ms）快于入场（180ms）；切换浅/深色验证右下角唯一 Toast 实时自适应 | 按 Esc / 点外部立即收起并归还焦点；5s 撤销 Toast 带进度条与「撤销」回滚 | `prototype/state.js`（`openDialog`/`closeDialog`/`showPopover`/`pushToast`）、`prototype/workbench.css`（`.hu-dialog-*`/`.hu-toast`/`.hu-popover`） | 生产端需核对 Chromium 152 原生 `[popover]` + `position-area` 与 Firefox/Safari 回退路径及移除全部 3 处多余 Toaster |
| **S03 壳层减噪、无闪切 Vault、快速捕获、命令面板、通知与 H5 手机** | 标题栏资料库菜单、`⌘K`、`⌘⇧N`、铃铛、首页 + 顶部视口切换（390px / 320px） | 桌面干净资料库零弹窗直切无重载；切至 390px/320px 仿真手机 H5 展示安全区刘海/底条且**自动去除假下拉箭头**；`⌘⇧N` 写一半按 Esc 保草稿；`⌘K` 单字中文「动」不频闪；首页欢迎卡可收起、习惯删后 5s 撤销、专注进行中重置保护；手机端支持抽屉跟手滑出与详情左缘右滑返回 | 模拟脏草稿切库弹出保护确认；勾选「模拟断连」才平滑展开异常横幅与「重新连接」；勾选「旧版痛点对照」可直观对比优化前后 | `prototype/index.html`、`prototype/app.js`（`openQuickCapture`/`openCommandPalette`/`openNotificationDrawer`/`renderTitlebar`）、`prototype/state.js`（`bindDrawerSwipe`/`attachMasterDetail`）、`prototype/views-core.js`（`renderHome`） | 生产端需在真实 Electron 与独立 Web/H5 浏览器实测 `env(safe-area-inset-*)` 与 320px 零溢出 |
| **S04 系统设置（乐观响应 + 渐进显露 + 一步导出）** | 左侧图标栏「系统设置」 | 密度统一 `Segmented`；字号滑块拖动实时预览、松手单次保存；关闭「网页与远程访问」自动隐藏监听地址/端口，开启后平滑展开并配 MCP 复制按钮；「导出数据包」一步点击即打包；「恢复默认外观」带 5s 撤销 | 恢复默认点撤销完整还原原密度与字号 | `prototype/views-modules.js`（`renderSettings`） | 生产端同步覆盖 `PluginCenterModule`、`HealthModule`、`GatewayModule`（详见票 `05`） |
| **S05 任务（Tasks）** | 左侧图标栏「任务」（可配顶部「旧版痛点对照」） | 侧栏文件夹悬停零抖动（对照旧版 24px 推挤抖动）；文件夹 `...` 与快速新建目录、详情截止日期全用就地 `AnchoredPopover`；前置依赖可搜索过滤；评论空内容禁用，「发表并完成」与勾选共享 5s 撤销 + 平滑折叠离场 | 点击撤销完整恢复任务；窄屏（390px）主从栈支持左缘右滑返回 | `prototype/views-core.js`（`renderTasks`/`completeTaskWithUndo`）、`prototype/workbench.css`（`.tasks-folder-tail`/`.task-check`） | 生产端需验 1,000 条任务与真实日历/依赖图视图（票 `06`） |
| **S06 笔记、Wiki 与记忆（Notes）** | 左侧图标栏「知识与笔记」 | 「新建笔记」零弹窗一键直达聚焦；移除常驻 34px 教学条（对照开关可复现旧版）；切到「知识维基 / 长期记忆」自动平滑收起左侧文件树并彻底净化 `L0`/`compile`/`墓碑`/`occurrenceId` 黑话（排障收进折叠「技术详情」）；源码模式 Undo 正常可用；检查器「关联任务」直达任务详情 | 删除笔记带 5s 撤销；检查器平滑开关无 330px 硬跳 | `prototype/views-core.js`（`renderNotes`）、`prototype/workbench.css`（`.notes-tree`/`.notes-inspector`） | 生产端需验 Tiptap/OK 编辑器子树 reduced-motion 与 `check-ok-class-collisions`（票 `07`） |
| **S07 收件箱（Inbox）** | 左侧图标栏「收件箱」 | 单一行内收集无冗余来源选择；归档立刻折叠行 + 5s 撤销；「撤销处理」一步直达零确认弹窗；转为任务/笔记后全部提供「打开原任务 / 打开原笔记」直达按钮；来源全中文 | 归档与撤销处理均支持即时回滚 | `prototype/views-core.js`（`renderInbox`） | 生产端需补全批量归档单次失效与转档案深链（票 `08`） |
| **S08 自动化计划（Automations）** | 左侧图标栏「自动化计划」 | 全页统一「计划 / 触发记录 / 运行结果」；合并为统一「新建计划」（含行内报错微颤校验与智能「创建后立即启用」）；筛选收进锚定弹层；启停/立即运行/删除全接 Toast 与撤销 | 空标题提交行内标红+聚焦；启停/删除支持 5s 撤销 | `prototype/views-modules.js`（`renderAutomations`） | 生产端需清理 10+ 条件 Dialog 与修复双滚动条（票 `09`） |
| **S09 邮件与账本（Mail & Ledger）** | 左侧图标栏「邮件与账本」 | **邮件**：默认显示「全部最近往来」；添加邮箱输 `alice@gmail.com`/`bob@qq.com` 自动识别服务商并自动测连；邮件 AI 默认预选正文一键总结；**账本**：搜索/类型/单币种最低金额统一即时筛选；行尾收敛为「更多」锚定菜单（复制撤销 + 一步直删）；导入账单先选文件自动识别微信/支付宝；柱状图响应减少动效 | 账本删除/复制支持 5s 撤销；无筛选自动隐藏「清除筛选」 | `prototype/views-modules.js`（`renderMailLedger`/`renderMailBody`/`renderLedgerBody`） | 生产端需验真实 ECharts 动画开关与邮件多账号同步（票 `10`） |
| **S10 保险箱、SSH、HomeCLI 与版本历史** | 左侧图标栏「保险箱与运维」 | **保险箱**：自聚焦、错密微颤、3 次错误真实 1s 倒计时冷却、保存不丢搜索词、全字段复制 + 30s 剪贴板清除实时倒计时、自动补 `https://`；**SSH**：关分屏/断开弹出活跃进程保护、右侧抽屉方向正确、`scaleY()` 监控柱条；**工作空间**：默认选 `Claude Code`、右侧工具再点可收回、新建目录优先自动命名；**版本历史**：窄屏 `MasterDetailPane` 全宽 diff、全部暂存/取消、提交 loading Toast、编辑文件直达笔记 | 所有危险关闭/断开均有确认保护，错密保留锁定倒计时 | `prototype/views-modules.js`（`renderOpsSuite`/`renderSafe`/`renderSsh`/`renderHomecli`/`renderVersioning`） | 生产端需验真实 PTY 会话保护与核弹 `.version-v9 *` 清理（票 `11`） |

---

## 实际走查（无头 Chromium 自动化与截图视觉复核）

- **检查日期与环境**：2026-12-06，Playwright Headless Chromium（本机 `wta-ubuntu`），覆盖 `1366×860`（宽屏桌面浅/深色）、`390×812`（手机 H5 深色）与 `320×680`（极窄手机），以及 `data-motion="reduced"` 开关。
- **实际操作与结果**：共执行 **23 项真实浏览器交互断言，23/23 全部通过，0 条 console error，0 条 pageerror**（覆盖：动效实验室曲线/四角 Popover/弹窗中途打断/减少动效 Spinner 保持 `hu-reduced-pulse`、QuickCapture Esc 保草稿、CommandPalette 单字中文检索、首页习惯删+撤销、Tasks 评论并完成撤销、Notes 一键新建与 Wiki 自动收起文件树、Inbox 转换直达、Automations 行内校验与创建启用、Mail 域名识别、Ledger 即时金额筛选、Safe 解锁、SSH 活跃分屏确认、Settings 渐进展开、390px 去除假 Vault 箭头、320px 零横向溢出）。
- **视觉截图复核发现与即时修正**：
  - 首轮人工查看截图发现：左侧未打开的 `#drawer-panel` 在桌面端缺少初始离屏 `transform: translateX(-100%); opacity: 0;`，导致页面左侧 300px 出现空白遮挡块；同时在 `workbench.css` 与 `state.js` 补齐了 WAAPI 结束后释放 `fill: "forwards"`、以及 `.hu-segmented { width: fit-content; }`。
  - 修复后重新运行全部 23 项浏览器断言并复查 4 张新截图（`temp/dev/2026-12-06-whole-project-ux-and-apple-motion/prototype-walkthrough/01–04*.png`），确认桌面浅色、桌面深色、任务三栏与手机 390px 深色界面均渲染干净无遮挡、无错位。
- **未执行的检查与边界**：本轮仅在 Linux 无头 Chromium 完成交互与截图自检，真实手指触屏手感、Safari/Firefox 物理曲线观感及 Gemini 顾问/用户的实机主观体验评审需由用户打开原型亲自走查后补充。

---

## 用户反馈与确认

- **已确认（2026-12-07）**：用户已锁定本原型为**「方向与动效校准原型」**（**D17**）：保留现有全部功能与页面骨架，本原型仅约束动效语言、共享原语、壳层减噪与局部痛点交互，严禁删减任何现有模块功能；同时确认全仓实施遵循零兼容与彻底重构铁律（**D18**）。
- **尚待确认**：本原型具体版本号（指纹 `59901219851b04f2c920eb636f8f7492cb2994ab52225d5181ae904aef01f2e1`）经 Gemini 顾问评审后的实操走查与 D03/D07/D10 参数定稿尚未最终签收；仅在收到真实走查确认后更新本行并解锁 `02`–`11`。

- **待用户与 Gemini 顾问重点走查与拍板的条目**：
  1. 在「动效实验室」开启/关闭「慢放 0.25x」，确认 `Snappy / Smooth / Settle` 曲线过冲幅度与入场（180ms）/ 退场（140ms）节奏是否达到预期的 Apple 细腻丝滑手感（锁定 [decisions.md](decisions.md) **D03**）。
  2. 在「任务 / 笔记 / 手机 390px」切换顶部「旧版痛点对照」，确认顶栏减噪、笔记沉浸区、无抖动文件夹树、320px/390px H5 布局与中文术语（如 `Vault`→资料库、`HC`/Space→工作空间、`原发生`→触发记录）是否符合预期（锁定 **D07 / D10**）。
  3. 实际体验「连点打断弹窗」「390px 详情左缘右滑返回」「手机左侧抽屉向左拖出关闭」「安全区与深浅色唯一 Toast」「减少动态下 Spinner 不冻死」等交互细节。

---

## 修订与交接

- **当前状态**：原型已交付并完成无头浏览器实机走查与视觉缺陷修正；**尚未修改任何生产代码**，等待用户审阅反馈并确认版本（指纹 `59901219851b04f2c920eb636f8f7492cb2994ab52225d5181ae904aef01f2e1`）后，即可按 [plan.md](plan.md) 从 [02 物理动效令牌](tasks/02-motion-tokens-and-reduced-motion-engine.md) 正式进入生产实施。

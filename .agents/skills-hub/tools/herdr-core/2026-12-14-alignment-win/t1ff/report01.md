# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1ff（Windows 本机默认 Core，HC_TERMINAL_ID 与 manifest.tsv 的 active 行一致）
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1ff\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1ff\report01.md
- 业务验收报告 — 本轮无单独业务报告。由 Lead 沿用主树 2026-12-13-program-system-alignment 与 2026-12-12-workbench-ui-ux 原票，本次未编辑。
- 执行结果 — done（分工内实施交回，未验收，跨模块缺口见下）

## 成果与运行指针

- 工作目录 — D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui
- 分支 — alignment/ui。基准 f1f70fe928f76a0603feb6bdfea52b790b6ac051，提交 0d3e87a382f9acb3b24412f7161748ec16665471。按文件名限定 git -c core.symlinks=false commit --only，提交后该配置的 status --short 无输出。未推送、合并、派发或清理。
- 首轮只读来源 — D:/Document/code/huhu/temp/skills-hub/dev/2026-12-13-program-system-alignment/integration/windows-1214/freeze-f1f70fe92/11-all-e2e/ 下 errors-current.json、report.json、results/<sub>/error-context.md 及部分既有 trace 的操作记录。未新增附件。
- 依据 — 主树工作台 P7 的 spec、design、motion 和 U01、U02、U05、U12、U13、U16、U17 旧记录。Electron 44.9.1 所带 Chromium 152.0.7977.167 见联合项目 program.md。共享端沿用现有 Web 能力和设计令牌。
- 已按 Modern Web Guidance 搜索并获取触控适配、无障碍和 CSS 指南。
- 分工内直接等待 engine-state 与共用 engineReady 均已有 20_000 毫秒超时。切库沿用 session-slow-bridge 的 20_000 毫秒等待。未修改共用 helpers 或性能门槛。

### 提交文件

- `packages/ui/src/components/SwipeActionRow.tsx`
- `packages/ui/src/styles/components/content-controls.css`
- `packages/workbench/src/gateway/ToolPolicyCatalog.tsx`
- `plugins/tasks/src/ui/TaskDetail.tsx`
- `packages/ui/test/control-feedback.test.tsx`
- `packages/ui/test/swipe-action-row.test.tsx`
- `packages/workbench/test/system-motion.test.tsx`
- `plugins/tasks/test/tasks-module.test.tsx`
- `tests/e2e/window-chrome.spec.ts`
- `tests/e2e/workflows/gateway-availability.spec.ts`
- `tests/e2e/workflows/h5-navigation.spec.ts`
- `tests/e2e/workflows/mcp-aggregation.spec.ts`
- `tests/e2e/workflows/p7-shell.spec.ts`
- `tests/e2e/workflows/plugin-center-layout.spec.ts`
- `tests/e2e/workflows/safe-tags.spec.ts`
- `tests/e2e/workflows/t3-ui-01-controls.spec.ts`
- `tests/e2e/workflows/t3-ui-02-appearance.spec.ts`
- `tests/e2e/workflows/t3-ui-06-modules.spec.ts`
- `tests/e2e/workflows/u02-shell.spec.ts`
- `tests/e2e/workflows/ui09-calendar-targets.spec.ts`
- `tests/e2e/workflows/ui09-focus-token.spec.ts`
- `tests/e2e/workflows/ui09-professional-tracks.spec.ts`
- `tests/e2e/workflows/ux-motion-foundation.spec.ts`
- `tests/e2e/workflows/ux-shell-workbench.spec.ts`
- `tests/e2e/workflows/ux-system-settings.spec.ts`

### 首轮失败对应处理

以下为 20 个 spec 的 37 条首轮记录，行号相对基准 tests/e2e。各项均待 Lead 验证。

| 首轮文件与行 | 用例 | 处理或缺口 |
| --- | --- | --- |
| window-chrome.spec.ts:171 | four themes and system mode keep the native caption transparent and send root symbol and canvas colors | 顶栏底色按 --chrome，与原生透明、符号色和画布断言分开。 |
| window-chrome.spec.ts:240 | native caption tracks focus, maximizing, minimizing and system fullscreen | 全屏从全高功能栏右边缘量到视口右侧，两端误差均小于 1px。 |
| workflows/gateway-availability.spec.ts:11 | 新库未启用外部来源时仍可检查内置能力，按键往返所属插件 | 能力目录重新激活时消费返回目标，保留筛选并回焦原按钮。 |
| workflows/gateway-availability.spec.ts:99 | 切换后的知识工具按开放名单登记，网关与插件授权均无向量工具 | 只在活动的 notes 详情核对允许项与已移除项。 |
| workflows/h5-navigation.spec.ts:36 | HomeCLI 手机深链回到同一分栏，仅控制者可以使用输入条 | Windows 输入 PowerShell 输出表达式，保留 Ctrl+M、完整中文输出行和观察者否定对照。 |
| workflows/h5-navigation.spec.ts:180 | U16 网页任务草稿跨越横竖屏与导航断点，保存后桌面从同库读回 | 详情面板尺寸改变后将当前编辑控件滚入视口，不转移焦点，保留全可见、草稿和跨端保存检查。 |
| workflows/h5-navigation.spec.ts:283 | 手机主从与终端控制条 | SSH 受保护存储不可用，交 Lead。 |
| workflows/mcp-aggregation.spec.ts:329 | P1 Gateway 添加本地 stdio、检查并开放 echo，重开 Vault 后公开名稳定 | 许可文件相对路径报 PATH_OUTSIDE_VAULT，交 Lead 修 Engine。 |
| workflows/mcp-aggregation.spec.ts:375 | 关闭发布后短检结束即回收，停插件和切库无旧连接 | 许可文件相对路径报 PATH_OUTSIDE_VAULT，交 Lead 修 Engine。 |
| workflows/mcp-aggregation.spec.ts:552 | P2 导入三个本地来源、聚合同名工具、刷新分页目录并即时撤权 | 许可文件相对路径报 PATH_OUTSIDE_VAULT，交 Lead 修 Engine。 |
| workflows/mcp-aggregation.spec.ts:637 | P3 正式来源页面添加服务、预览发布并访问真实资源和提示 | 确认后断言授权框消失及许可可撤销，再检查连接。须联同 Engine 路径复测。 |
| workflows/p7-shell.spec.ts:321 | P7 U03 布局备份、目录筛选、草稿离开与隐藏恢复不改原布局 | 滚动到参数背面标题后仍检查真实视口、尺寸和布局。 |
| workflows/plugin-center-layout.spec.ts:96 | 插件选择同步更新功能栏与快捷操作，旧菜单项失效且重新启用后顺序不变 | 明确启用笔记，核对四项顺序及停用、重启后的旧节点和顺序。 |
| workflows/safe-tags.spec.ts:465 | 保险箱离场当帧清除明文，锁库回执前快返也无法复用会话 | 离场帧断言内容为空且无明文，快返后锁回执前断言正在锁定，放行后核实已锁。 |
| workflows/t3-ui-01-controls.spec.ts:9 | T3 共享控件容器断点、焦点与粗指针命中 | 按 any-pointer: coarse 核对默认与紧凑高度，保留触摸密度、焦点与 CDP 命中。 |
| workflows/t3-ui-01-controls.spec.ts:244 | P7 工作台普通、图标和微型操作分档，按压只缩图形，触摸保持九点命中 | 分档核对桌面尺寸与粗指针 44px，图标、按压和九点命中检查保留。 |
| workflows/t3-ui-02-appearance.spec.ts:25 | T3 外观三档密度重开、换 Vault 与失败回退 | 复用 waitForVaultSwitch，核对路径、库名及引擎就绪。 |
| workflows/t3-ui-02-appearance.spec.ts:143 | T3 四主题设置组 12px 与 32rem 断点 | Web 产物中 --accent-fg 为 #fff，展开三位色值后逐项比较。 |
| workflows/t3-ui-05-workspaces.spec.ts:105 | T3 SSH 同排工具、主机概览和左右断点导航 | SSH 受保护存储不可用，交 Lead。 |
| workflows/t3-ui-06-modules.spec.ts:16 | T3 Tasks、Inbox、Mail 的列表操作、空态与窄屏回焦 | 等待窄屏单栏就位，区分新按下和滑动尾击，保留详情回焦及延迟提交。后段邮件依赖存储。 |
| workflows/tasks-layout.spec.ts:108 | U05 中文长标题、独立完成命中、撤销计数和日历定位 | 共享完成按钮居中网格轨道，保留 17px 圆点和原误差。 |
| workflows/tasks-layout.spec.ts:242 | 分类轨道与关系图共用依赖 | 沿用相同的居中修正，保留全部路径端点误差、拓扑及交互检查。 |
| workflows/u02-shell.spec.ts:26 | U02 全高功能栏、单行页签与状态区按 P7 分配空间，菜单与提示归焦 | 按明暗模式分组定位跟随系统，保留独立动效偏好与布局检查。 |
| workflows/ui09-calendar-targets.spec.ts:265 | UI09 H5 320px 日记、日期字段和账本日历的触控区域与键盘操作 | 全月滚动后按两帧同步定位，核对可信触摸按下、抬起、点击及原日期确认。 |
| workflows/ui09-calendar-targets.spec.ts:265 | UI09 Web 820px 日记、日期字段和账本日历的触控区域与键盘操作 | 820px 按导航断点退出笔记抽屉，保持非手机 Web 上下文并经导航抽屉进入账本。 |
| workflows/ui09-focus-token.spec.ts:136 | UI09 Electron 单一焦点宽度在设置、邮件和任务间传播并恢复 | 按新建、标题、目录、提交的实际顺序走 Tab 与 Shift+Tab，保留逐阶段令牌传播、恢复与提交。 |
| workflows/ui09-focus-token.spec.ts:136 | UI09 Chromium Web 单一焦点宽度在设置、邮件和任务间传播并恢复 | 按新建、标题、目录、提交的实际顺序走 Tab 与 Shift+Tab，保留逐阶段令牌传播、恢复与提交。 |
| workflows/ui09-professional-tracks.spec.ts:200 | UI09 Electron 提交图谱最窄列仍可调宽并选择提交 | 按粗指针 44px 或桌面 8px 核对初始分隔条，保留拖拽、键盘和提交选择。 |
| workflows/ui09-professional-tracks.spec.ts:272 | UI09 Electron SSH 连接面板和双栏文件表可独立调宽与排序 | 初始分隔条按输入设备核对。首轮 SSH 受保护存储不可用，交 Lead。 |
| workflows/ui09-professional-tracks.spec.ts:311 | UI09 Electron SSH 自定义网格与附属文件分栏保存比例并保留原会话 | 初始分隔条按输入设备核对。首轮 SSH 受保护存储不可用，交 Lead。 |
| workflows/ui09-touch-targets.spec.ts:459 | UI09 H5 320px 粗指针边缘命中、相邻操作与键盘焦点 | 保存隔离邮箱失败，交 Lead 处理本机凭据存储，未跳过后续命中检查。 |
| workflows/ui09-touch-targets.spec.ts:459 | UI09 H5 390px 粗指针边缘命中、相邻操作与键盘焦点 | 保存隔离邮箱失败，交 Lead 处理本机凭据存储，未跳过后续命中检查。 |
| workflows/ui09-touch-targets.spec.ts:459 | UI09 Web 1280px 粗指针边缘命中、相邻操作与键盘焦点 | 保存隔离邮箱失败，交 Lead 处理本机凭据存储，未跳过后续命中检查。 |
| workflows/ui09-touch-targets.spec.ts:459 | UI09 Electron 1280px 粗指针边缘命中、相邻操作与键盘焦点 | 保存隔离邮箱失败，交 Lead 处理本机凭据存储，未跳过后续命中检查。 |
| workflows/ux-motion-foundation.spec.ts:133 | UX02 桌面保留减动色值和加载反馈，分段首帧直接落位 | 恢复按钮按触控 44px 或桌面 26px 断言，保留图标及减动反馈。 |
| workflows/ux-shell-workbench.spec.ts:22 | UX04 Electron 窗口下限、快速收集与干净资料库无重载切换 | 功能栏按 53px 或 37px 精确断言，复用切库等待并保留无重载检查。 |
| workflows/ux-system-settings.spec.ts:236 | J16 日志与通知的来源、空结果和清除筛选，窄窗查找系统与插件设置 | 沿用 P7 U15，写入隔离收件事件并等到来源可查，按名称选定后检验空结果与清除。 |

## 阻碍与接续

- MCP 的 P1、回收和 P2 均在本机许可文件报 PATH_OUTSIDE_VAULT，首轮展示的相对路径含 Windows 反斜杠。请 Lead 核对 apps/engine/src/boot.ts:380 的 path.relative 与存储路径约定。P3 确认后原生对话框仍拦截检查连接，需复测同一授权链，不能据此认定 P3 已修复。
- 4 条 SSH 和 4 条邮箱用例在本机受保护存储处失败。未改系统存储或绕开凭据检查，未触碰真实数据与凭据。请 Lead 在受支持的隔离环境复测。T3 模块用例的后段同样涉及隔离邮箱。
- 尚未观察修正后的实际交互。请重点复核 320px 日记首次边缘点击、网关快速返回、任务行在缩窗后的首次点击、390×320 草稿可见性及粗指针下全部键盘与相邻目标。日历命令覆盖全部五种屏幕和宿主。

### 未运行项

按派发要求由 Lead 独占验证额度。未运行任何单测、E2E、类型检查、lint、knip、视觉取证、安装、构建、打包或全量验证。以上记录仅为首轮证据分析及实现交回。

### 待 Lead 串行验证命令

由 Lead 在整合版本按资源门槛和隔离要求逐项执行。E2E 采用仓库单 worker 设置，需先准备对应整合产物。路径与用例名按提交后版本定位。

```powershell
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm exec vitest run packages/ui/test/control-feedback.test.tsx
pnpm exec vitest run packages/ui/test/swipe-action-row.test.tsx
pnpm exec vitest run packages/workbench/test/system-motion.test.tsx
pnpm exec vitest run plugins/tasks/test/tasks-module.test.tsx
pnpm e2e tests/e2e/window-chrome.spec.ts -g 'four themes and system mode keep the native caption transparent and send root symbol and canvas colors|native caption tracks focus, maximizing, minimizing and system fullscreen'
pnpm e2e tests/e2e/workflows/gateway-availability.spec.ts -g '新库未启用外部来源时仍可检查内置能力，按键往返所属插件|切换后的知识工具按开放名单登记，网关与插件授权均无向量工具'
pnpm e2e tests/e2e/workflows/h5-navigation.spec.ts -g 'HomeCLI 手机深链回到同一分栏，仅控制者可以使用输入条|U16 网页任务草稿跨越横竖屏与导航断点，保存后桌面从同库读回|手机主从与终端控制条'
pnpm e2e tests/e2e/workflows/mcp-aggregation.spec.ts -g 'P1 Gateway 添加本地 stdio、检查并开放 echo，重开 Vault 后公开名稳定|关闭发布后短检结束即回收，停插件和切库无旧连接|P2 导入三个本地来源、聚合同名工具、刷新分页目录并即时撤权|P3 正式来源页面添加服务、预览发布并访问真实资源和提示'
pnpm e2e tests/e2e/workflows/p7-shell.spec.ts -g 'P7 U03 布局备份、目录筛选、草稿离开与隐藏恢复不改原布局'
pnpm e2e tests/e2e/workflows/plugin-center-layout.spec.ts -g '插件选择同步更新功能栏与快捷操作，旧菜单项失效且重新启用后顺序不变'
pnpm e2e tests/e2e/workflows/safe-tags.spec.ts -g '保险箱离场当帧清除明文，锁库回执前快返也无法复用会话'
pnpm e2e tests/e2e/workflows/t3-ui-01-controls.spec.ts -g 'T3 共享控件容器断点、焦点与粗指针命中|P7 工作台普通、图标和微型操作分档，按压只缩图形，触摸保持九点命中'
pnpm e2e tests/e2e/workflows/t3-ui-02-appearance.spec.ts -g 'T3 外观三档密度重开、换 Vault 与失败回退|T3 四主题设置组 12px 与 32rem 断点'
pnpm e2e tests/e2e/workflows/t3-ui-05-workspaces.spec.ts -g 'T3 SSH 同排工具、主机概览和左右断点导航'
pnpm e2e tests/e2e/workflows/t3-ui-06-modules.spec.ts -g 'T3 Tasks、Inbox、Mail 的列表操作、空态与窄屏回焦'
pnpm e2e tests/e2e/workflows/tasks-layout.spec.ts -g 'U05 中文长标题、独立完成命中、撤销计数和日历定位|分类轨道与关系图共用依赖'
pnpm e2e tests/e2e/workflows/u02-shell.spec.ts -g 'U02 全高功能栏、单行页签与状态区按 P7 分配空间，菜单与提示归焦'
pnpm e2e tests/e2e/workflows/ui09-calendar-targets.spec.ts -g '日记、日期字段和账本日历的触控区域与键盘操作'
pnpm e2e tests/e2e/workflows/ui09-focus-token.spec.ts -g 'UI09 Electron 单一焦点宽度在设置、邮件和任务间传播并恢复|UI09 Chromium Web 单一焦点宽度在设置、邮件和任务间传播并恢复'
pnpm e2e tests/e2e/workflows/ui09-professional-tracks.spec.ts -g 'UI09 Electron 提交图谱最窄列仍可调宽并选择提交|UI09 Electron SSH 连接面板和双栏文件表可独立调宽与排序|UI09 Electron SSH 自定义网格与附属文件分栏保存比例并保留原会话'
pnpm e2e tests/e2e/workflows/ui09-touch-targets.spec.ts -g 'UI09 H5 320px 粗指针边缘命中、相邻操作与键盘焦点|UI09 H5 390px 粗指针边缘命中、相邻操作与键盘焦点|UI09 Web 1280px 粗指针边缘命中、相邻操作与键盘焦点|UI09 Electron 1280px 粗指针边缘命中、相邻操作与键盘焦点'
pnpm e2e tests/e2e/workflows/ux-motion-foundation.spec.ts -g 'UX02 桌面保留减动色值和加载反馈，分段首帧直接落位'
pnpm e2e tests/e2e/workflows/ux-shell-workbench.spec.ts -g 'UX04 Electron 窗口下限、快速收集与干净资料库无重载切换'
pnpm e2e tests/e2e/workflows/ux-system-settings.spec.ts -g 'J16 日志与通知的来源、空结果和清除筛选，窄窗查找系统与插件设置'
```

## Lead 验收

Lead 已核实交回范围、提交 0d3e87a382f9acb3b24412f7161748ec16665471 和差异检查。定向验证与集中验收由 Lead 在整合时执行，见整体编排 Windows 第三十六轮起的记录及组合 04。

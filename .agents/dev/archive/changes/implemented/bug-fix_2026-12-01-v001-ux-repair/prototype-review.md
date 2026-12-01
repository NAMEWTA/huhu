# v0.0.1 实机反馈修复 · 确认原型走查与用户确认

## 入口与依据

- 原型入口：[prototype/index.html](prototype/index.html)，浏览器直接以 `file://` 打开即可运行，无外网 CDN、无构建步骤。右下角「演示」面板（默认收起）提供 5 步走查跳转、四套主题（`claude` / `notion` / `apple` / `vercel`）与明暗模式切换、图 1 修复前不透明亮框对比、`homecli` 终端退出/断线模拟与全局重置。URL 带 `#chrome`、`#timezone`、`#tasks`、`#homecli`、`#ssh` 可直达对应专题。
- 需求与决策依据：[原始反馈](source/feedback-2026-12-01.md) · [简报](brief.md) · [技术审计](audit.md) · [两轮决策 D01–D13](decisions.md) · [行为规格 R1–R7](spec.md) · [实施计划 P00–P06](plan.md)。
- 继承的项目事实：
  - `prototype/kit/themes.generated.css`、`tokens.css`、`base.css` 逐字节复制自 `packages/ui/src/styles/`（基线 `main@a0ffef81`）；
  - `prototype/kit/fonts.css` 内联 5 组生产 WOFF2 字体，保留许可证文本；
  - 外壳尺寸层次沿用上一轮工作台确认原型（`2026-11-30-workbench-ux-repair`），SSH 文件区沿用 `#20` 已确认原型文件表层次并按 D07、D12 收敛工具入口。
- 模拟内容与无法由原型证明的后台约束：
  - 所有数据为内存样例（常用 Space 持久化使用原型专用 `localStorage` 键，点击「恢复初始演示状态」清空）；
  - 窗控为 DOM 模拟 Windows 11 合成；真实 Electron 44.9.1 / Windows DWM 透明合成、DPI 缩放与原生按钮命中须在生产实机验证；
  - `#chrome` / `#timezone` 弹窗中的日期时间框使用浏览器原生 `<input type="date">` / `<input type="datetime-local">` 占位演示，**生产实施沿用现有 React Aria `CalendarDateField` / `DateTimeField`**，不改回原生日期控件；
  - 真实 `hc` 远端中继与 PTY 输入租约、Automations 调度器跨午夜重建、Ledger 引擎持久化缓存失效、真实 SFTP/SCP/ZIP 远端操作由 P01–P06 实施与验收验证。

## 需求与场景覆盖

| 需求 | 前提与入口 | 操作、状态与可见结果 | 取消 / 异常 / 恢复 | 实际定位 | 未覆盖或生产验证 |
| --- | --- | --- | --- | --- | --- |
| R1 桌面窗控与模态遮罩（图 1，D02） | `#chrome` 顶栏与「打开新建任务模态框」「打开新建账本模态框」 | 原生 `<dialog>` `showModal()` 暗化整个工作台，右上角 `- □ ×` 透明叠层与暗化遮罩自然融合，下排标签栏右侧按钮无重叠；弹窗底部与演示区可勾选「对比：修复前不透明亮框」直观看差异 | `Esc` / 点击遮罩（`closedby="any"`）关闭并回焦触发按钮 | `.wco-overlay`、`[data-wco-compare]`、`kit/proto-ui.js dialog()` | Windows 100/125/150% DPI 与真实 Electron `titleBarOverlay` DWM 合成归 P01 / P06 实机项 |
| R2 全仓选择框居中（图 2、8、9，D03） | `#chrome`「选择框」陈列、`#timezone`、`#tasks` | 任务执行方式、账本页头、默认币种、30px 紧凑密度、窄宽中英文截断、禁用态、聚焦态 7 组真实 `<select class="hu-select">` 均生效 `appearance: base-select; display: flex; align-items: center; padding-right: 10px`，文字与下拉箭头严格居中且可展开选择 | 非 `base-select` 浏览器保留原生回退样式 | `#select-showcase`、`kit/proto-ui.css` `@supports (appearance: base-select)` | 生产全仓 82 个 TSX 文件、9 处插件局部 CSS 与 `DateFields.tsx:144` 月年选择器由 P01 核验 |
| R3 单一全局时区（图 3、9，D04、D09） | `#timezone` | 工作台全局时区切换（`Asia/Taipei` / `UTC` / `America/New_York` 等）及「恢复系统时区」；提醒、跟进、自动化规则摘要与下次触发实时更新，**无「修改时区」折叠**；「新建账本」弹窗**无「业务时区」**；既有账本流水（`2026-11-30T16:30:00Z`、`2026-12-01T16:30:00Z`）实时跨日/跨月重算并联动月度合计；外部 CSV / HomiBook 导入保留唯一例外「导入数据来源时区」 | 演示区可载入纽约 DST 跳时（就地报错）与重叠（较早/较晚单选） | `#timezone-page`、`setZone()`、`wallTimeCandidates()`、`#ledger-records`、`openBookDialog()` | 生产 Engine 动态 `settingsZone` 注入、调度器切区重建 `T` 边界、账本缓存失效由 P02 验证 |
| R4 任务行首单一状态入口（图 4，D05） | `#tasks` | 分组列表（进行中 2 / 未开始 2 / 已完成 1）每行仅有单一状态图标下拉触发器 `TaskStatusMenu`，**无左侧冗余空心圆圈**；三态 `menuitemradio` 支持鼠标与键盘（`Enter`/`Space`/`ArrowDown`/`ArrowUp`/`Home`/`End`/`Esc`）切换并移动分组；含只读禁开行与未开始 Agent 任务禁直选「进行中」；「新建任务」两栏表单含空名称校验 | `Esc` 关闭回焦触发器；空名称阻断提交并标 `aria-invalid` | `#task-groups`、`.task-row`、`taskStatusMenu()`、`openTaskDialog()` | 看板、月历、详情与首页小组件快捷完成回归由 P03 验证 |
| R5 + R6 `homecli` 派生 Space 与直开终端（图 5、6，D06、D10、D11、D13） | `#homecli` | `Spaces` 下 `ubuntu26` 自动显示动态派生 Space `huhu`（`/home/wta/projects/huhu` +「运行中」标记）；`Agents` 无只读预览卡、无「固定/标为已读」；点击 `ubuntu26/t23z` 或 `ubuntu26 → huhu` 立即进入主区交互终端并聚焦输入框，可键入 `pwd`、`ls`、`git status`、`help` 获得实时回显；顶栏可一键「保存为常用 Space」；关闭视图仅 detach 不结束远端进程 | 演示区「模拟终端全部退出」：未保存派生 Space 从侧栏自动收起、当前画布内联「进程已退出」并保留保存/关闭入口；已保存 Space 退出后保留；「模拟断线」内联展示「重新附着」恢复输入 | `#homecli-page`、`spaceList()`、`openSpace()`、`[data-terminal-form]`、`simulateExit()`、`simulateConnection()` | 生产真实 `/ws/terminal/:id`、进程代次校验、单输入租约与 `SpaceStore` 持久化由 P04 验证 |
| R7 SSH 文件抽屉与相邻 5 面板（图 7，D07、D12） | `#ssh`（抽屉：`文件`/`隧道`/`监控`/`传输`；顶栏：`独立文件页签`/`工作区运行配置`/`SSH 共享工具`） | 文件抽屉删除「更多文件工具」与嵌套裸 `<details>`：单行可编辑面包屑地址栏（后退/前进/上级/编辑/刷新）+ 单行紧凑 `role="toolbar"`（上传、新建文件夹、搜索开关、书签 popover、`⋮ 更多` popover）；`⋮ 更多` 含新建文件/符号链接/登录目录、勾选显示隐藏文件与目录跟随、ZIP 归档与文件后端二级弹层、打开独立页签；默认态文件列表占比 **89.4%**；勾选文件出现原位批量栏；5 个相邻面板（隧道、监控、传输、运行配置、共享工具）均无按钮墙与裸 `<details>` | 路径编辑 `Esc` 取消、搜索取消恢复列表、批量删除可撤销、弹层 `Esc`/外点关闭并回焦 | `#ssh-files-panel`、`#ssh-files-more`、`#ssh-bookmarks`、`archiveDialog()`、`backendDialog()`、`ForwardingPanel()`、`MonitorSidebar()`、`TransferCenter()`、`WorkspaceRunView()`、`SshSharedTools()` | 真实 SFTP/SCP/ZIP、桌面 sudo 权限与 Web 宿主能力裁剪由 P05 / P06 验证 |

## 实际走查（Lead 离线浏览器实测）

- **环境与版本**：本机 Playwright Chromium `158.0.8127.18`，持 `/home/wta/projects/huhu/temp/dev/verify.lock` 以 `file://` 直接打开 `prototype/index.html`（locale `zh-CN`，timezone `Asia/Taipei`）；检查脚本与 14 张实测截图存于本地忽略目录 `temp/dev/2026-12-01-v001-ux-repair/prototype-check/`（`verify-proto.mjs`、`results.json`、`01-*.png`–`14-*.png`）。
- **自动化检查结果**：**42/42 项断言全部通过，`console.error` = 0，`pageerror` = 0，`requestfailed` = 0**。
  - **选择框实测**：7 个可见 `.hu-select` 均匹配 `appearance: base-select; display: flex; align-items: center; padding-top: 0px; padding-bottom: 0px; padding-right: 10px`（标准高 `36px`、紧凑高 `30px`、窄宽 `145px` 截断正常）。
  - **原生 `<dialog>` 核查**：`showModal()` 打开时无冗余 `role="dialog"` / `aria-modal`，配置 `closedby="any"`，`Esc` 正常关闭。
  - **全局时区实测**：页面零「修改时区」文案；「新建账本」弹窗零「业务时区」字段；全局时区从 `Asia/Taipei` 切至 `UTC` 后，`订阅续费（2026-11-30T16:30:00Z）` 与 `交通支出（2026-12-01T16:30:00Z）` 业务日立即由 `2026-12-01 / 2026-12-02` 重算为 `2026-11-30 / 2026-12-01`；外部导入区保留「来源时区」。
  - **任务列表实测**：5 行任务零重复 checkbox，点击首行 `123` 状态触发器弹出精确 3 个 `menuitemradio` 选项。
  - **`homecli` 实测**：`ubuntu26` 下自动显示派生 Space `huhu`，页面零「固定」「标为已读」与只读卡；点击运行中 Agent 立即挂载聚焦交互终端输入框，输入 `pwd` 回显 `/home/wta/projects/huhu`；关闭视图后远端 Agent 仍在运行；触发「模拟终端全部退出」后未保存的 `huhu` 从 `ubuntu26` 侧栏自动收起，当前主区显示内联「进程已退出」提示且保留「保存为常用 Space」与关闭按钮。
  - **SSH 实测**：文件面板及隧道、监控、传输、独立文件、运行配置、共享工具全部零裸 `<details>`；`1280×800` 下 399px 宽抽屉默认态文件列表滚动区高 `548px` / 文件面板总高 `613px` = **89.4%**（远高于规格 ≥75% 要求）；`⋮ 更多` 菜单切换「显示隐藏文件」立即刷新文件列表。
  - **三档分辨率溢出矩阵**：`1920×1080`、`1280×800`、`800×600` × 5 个专题共 **15 组视口全部 0 横向溢出**（`docScrollW === innerW`）。
- **目视审查**：Lead 逐张人工审查了全部 14 张截图（含 `claude` 浅色/深色、图 1 修复前/后对比、账本建账弹窗、任务菜单展开、homecli 终端与退出态、SSH 抽屉/更多菜单/隧道/监控/共享工具），排版层级、对齐与对比度均符合预期。
- **未执行的检查**：Windows 11 / macOS 实机与 125%/150% 缩放、200% 文字放大、读屏软件；深色模式仅抽检 `#chrome`；`notion` / `apple` / `vercel` 主题仅确认与生产逐字节一致未逐页截图。

## 用户反馈与确认

- **当前状态：已作为实施基线（P00 门禁关闭）。**
- 2026-12-01 20:05（台北），用户在本会话 `/goal` 指令中要求按 `program.md` 统一调度完成本 Change 及另外四个 Change 的全部规格，「确保所有的 spec 都完成，都按原型设计确认的那样」，并强调「该复制复刻的就复制复刻」。Lead 将该指令登记为对下列指纹版本五页（`#chrome`、`#timezone`、`#tasks`、`#homecli`、`#ssh`）的实施确认，范围为 R1–R7 全部可见效果与交互；原型的模拟边界（窗控合成、终端回显、调度器、SFTP/ZIP）仍按「入口与依据」一节由生产实现与 Linux 候选验收证明。
- 确认时复核指纹：目录 `.agents/dev/changes/2026-12-01-v001-ux-repair/prototype`，SHA-256 `782f19089f257d2bd828a138f876c1fb3726eb8c41e4f06eae8e38d0c3934f62`（21 个文件，2026-12-01 20:08 重算一致）。
- 后续若用户走查提出修订，按「修订与交接」一节登记新版本并标出受影响的实施票。

## 修订与交接

- 影响的原确认：无（首版）。
- 实施对接：`spec.md` §1–§7 与 `plan.md` P00–P06 已指向本原型各 hash 入口；确认后 `P01`–`P05` 以确认指纹版本为界面与交互基线。

## 版本

- 目录：`.agents/dev/changes/2026-12-01-v001-ux-repair/prototype`
- SHA-256 指纹：`782f19089f257d2bd828a138f876c1fb3726eb8c41e4f06eae8e38d0c3934f62`（21 个文件；每次修改原型后需重新运行 `node .agents/skills/dev-prototype/scripts/fingerprint.mjs .agents/dev/changes/2026-12-01-v001-ux-repair/prototype` 重算）

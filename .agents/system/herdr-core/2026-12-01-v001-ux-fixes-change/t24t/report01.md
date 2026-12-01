# Task 01 原型交付回执

## 交付

已交付五个可交互专题，覆盖 9 张反馈图的 7 个问题簇，以及隧道、监控、传输、工作区运行配置、SSH 共享工具 5 个相邻面板。浏览器中双击 `index.html` 即可进入，右下角「演示」默认收起。生产主题、字体与原型资源随目录提供。 [打开原型](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/prototype/index.html)

窗控通过 DOM 模拟 Windows 11 的合成位置。homecli 与 SSH 终端执行内置演示命令，SSH 文件、转发和传输使用页面内的模拟数据。账本与日程使用固定样例，通过浏览器的 IANA 时区规则实时换算。常用 Space 通过原型专用的 `localStorage` 键保存，浏览器允许本地文件存储时刷新后保留。「恢复初始状态」清除该演示存储并还原所有场景。

## 文件清单

下列路径相对于 `prototype/`。共 21 个文件。

| 文件 | 内容与定位 |
| --- | --- |
| `index.html` | 工作台外壳，`#module-tabs`、`#workspace`、`#demo-toggle`、`#demo` |
| `app/app.js` | `renderRoute()` 处理五个 hash，`start()` 建立走查控制，`resetAll()` 恢复场景 |
| `app/app.css` | 标题栏、窗控安全留白、模块标签、状态栏、演示面板、任务与时区布局、homecli 双栏 |
| `app/mod-chrome-select.js` | `renderChrome()`、`#chrome-page`、`#select-showcase` |
| `app/mod-timezone-tasks.js` | `renderTimezone()`、`openBookDialog()`、`renderTaskGroups()`、`taskStatusMenu()`、`openTaskDialog()` |
| `app/mod-homecli.js` | `renderHome()`、`spaceList()`、`bindTerminal()`、`simulateExit()`、`simulateConnection()` |
| `app/mod-ssh.js` | `renderSsh()`、`renderPanel()`、`followDirectory()`、`launchWorkspace()` |
| `app/mod-ssh-files.js` | `filesPanelHtml()`、`bindFilesPanel()`、`archiveDialog()`、`backendDialog()` |
| `app/mod-ssh-panels.js` | `ForwardingPanel()`、`MonitorSidebar()`、`TransferCenter()`、`WorkspaceRunView()`、`SshSharedTools()` |
| `app/ssh.css` | `.ssh-connection` 的 400 px 抽屉，`.ssh-file-scroll` 的独立滚动区及各相邻面板样式 |
| `kit/proto-ui.js` | `dialog()`、`select()`、`popup()`、`bindMenus()`、`bindToolbars()`、表单错误与提示 |
| `kit/proto-ui.css` | 原生选择框增强、两种弹层定位、紧凑工具栏、焦点及动效 |
| `kit/themes.generated.css` | 按字节复制生产的 Claude、Notion、Apple、Vercel 四套明暗主题 |
| `kit/tokens.css` | 按字节复制生产字号、间距、层级及动效 token |
| `kit/base.css` | 按字节复制生产基础规则 |
| `kit/fonts.css` | 生产字体声明，五组 Latin 与 Latin Extended WOFF2 内联为数据 URL |
| `kit/fonts/inter-LICENSE.txt` | Inter 字体授权文本 |
| `kit/fonts/newsreader-LICENSE.txt` | Newsreader 字体授权文本 |
| `kit/fonts/geist-LICENSE.txt` | Geist 字体授权文本 |
| `kit/fonts/geist-mono-LICENSE.txt` | Geist Mono 字体授权文本 |
| `kit/fonts/jetbrains-mono-LICENSE.txt` | JetBrains Mono 字体授权文本 |

外壳与共享原语沿用上一轮工作台原型的组件层次、图标和生产 token。SSH 文件面板采用 #20 原型的地址栏、文件区、批量操作层次，再按 D07、D12 合并工具入口。墙钟回退沿用生产账本 `matchingClockTimes()` 的候选时间换算。以下链接固定在调查基线。 [工作台外壳](https://github.com/NAMEWTA/huhu/blob/a0ffef81b9f6901e734d7bb8070e0fa46cefee20/.agents/dev/changes/2026-11-30-workbench-ux-repair/prototype/index.html) · [SSH #20 文件面板](https://github.com/NAMEWTA/huhu/blob/a0ffef81b9f6901e734d7bb8070e0fa46cefee20/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/prototype/files.js) · [账本时钟换算](https://github.com/NAMEWTA/huhu/blob/a0ffef81b9f6901e734d7bb8070e0fa46cefee20/packages/contracts/src/ledger.ts)

## 场景与源码定位

| 入口 | 操作与可观察结果 | 定位 |
| --- | --- | --- |
| `#chrome` · 图 1、2、8、9 · D02、D03 | 打开新建任务或账本。右上角透明窗控与遮罩合成，关闭按钮悬停变红。通过演示区或弹窗底部切换「对比：修复前不透明亮框」。用 Esc 或点击遮罩关闭。选择框覆盖任务类型、账本、币种、30 px、窄宽中英混排、禁用与聚焦样例。 | `#select-showcase`、`.wco-overlay`、`[data-wco-compare]`、`dialog()`、`kit/proto-ui.css` 的 `@supports (appearance: base-select)` |
| `#timezone` · 图 3、9 · D04、D09 | 将 Asia/Taipei 切为 UTC，再切 America/New_York 或恢复系统时区。任务提醒、跟进、每日规则的摘要和触发预览更新。交通支出的业务日可在 12-01 与 12-02 之间切换，订阅续费可跨月，11 月与 12 月合计联动。演示控制可载入纽约跳时及重叠时间，重叠时选择较早或较晚一次。CSV 和 HomiBook 的来源时区单独解释样例。新建账本提交后出现在选择器。 | `#timezone-page`、`setZone()`、`wallTimeCandidates()`、`nextDaily()`、`updateLedger()`、`#ledger-records`、`#ledger-months`、`openBookDialog()` |
| `#tasks` · 图 2、4 · D03、D05 | 三组初始为 2、2、1 条。任务 123 可借单一状态图标改组。Enter、Space、方向键、Home、End、Esc 用于打开、选择与返回。只读状态入口禁用，未开始的 Agent 在菜单中显示「启动 Agent 后自动进入进行中」。新建任务可走空名称、填表、提交和查看新任务详情。 | `#task-groups`、`.task-row`、`taskStatusMenu()`、`renderTaskGroups()`、`openTaskDialog()` |
| `#homecli` · 图 5、6 · D06、D10、D11、D13 | 点 `ubuntu26 → huhu` 或远端 Agent，主区附着 `ubuntu26/t23z` 并焦点到命令行。试 `pwd`、`ls`、`git status`、`help`。关闭视图后 Agent 仍运行，重新点击可附着。对照未保存、已保存两支终端退出路径，并用断线横幅的「重新附着」恢复输入。 | `#homecli-page`、`spaceList()`、`openSpace()`、`[data-terminal-form]`、`simulateExit()`、`simulateConnection()` |
| `#ssh` 的文件抽屉与独立页签 · 图 7 · D07、D12 | 路径面包屑、历史与上级可导航。点空白或编辑按钮，Enter 跳转，Esc 取消。搜索递归筛选，书签可增删。更多菜单中切换隐藏文件和目录跟随，打开 ZIP 或文件后端。勾选文件后可排队下载、归档或删除并撤销。单行菜单可重命名、查属性或删除。独立页签复用同一文件视图和状态。 | `#ssh-files-panel`、`#ssh-files-more`、`#ssh-bookmarks`、`#ssh-file-list`、`archiveDialog()`、`backendDialog()`、`setView('files')` |
| `#ssh` 的隧道、监控和传输 · D12 | 转发可启停、新建、改自动端口、改启动计划、查看指纹、编辑或删除。监控周期切换会更新指标与采样弹层。传输筛选可观察进行中、完成及失败，队列支持暂停、继续、重试和清除。 | `ForwardingPanel()`、`MonitorSidebar()`、`TransferCenter()`、`#ssh-transfers` |
| `#ssh` 的运行配置和共享工具 · D12 | 切换预设，保存布局与启动项后打开工作区。共享工具可在能力目录、客户端配置、网关活动之间切换。客户端配置支持复制或选中文本后手动复制。 | `WorkspaceRunView()`、`launchWorkspace()`、`SshSharedTools()` |

## 已运行的静态检查

- 对 `prototype/app/*.js` 和 `prototype/kit/*.js` 逐文件执行 `node --check`，8 个文件通过。逐文件传参保证所有脚本都被检查。
- 用仓库现有 PostCSS 对 `kit/`、`app/` 的 7 个 CSS 文件逐个解析，全部通过。
- 用 Python `HTMLParser` 检查入口静态 ID 和资源引用。8 个普通 `defer` 脚本和 7 个样式表均解析到原型目录中的文件。扫描确认无外部样式资源、模块入口、运行时 `fetch()` 与裸 `<details>`。
- 与生产源逐字节比较 `themes.generated.css`、`tokens.css`、`base.css`，三份相同。解码核对 10 个内联字体，均与生产依赖文件相同。

## 待运行的验证

由 Lead 在验证锁内打开交付入口，检查 `file://` 实际加载、控制台、键盘和指针交互、四主题及明暗模式，并实测 1920×1080、1280×800、800×600 的横向溢出、选择框像素居中、SSH 400 px 抽屉中文件列表高度占比。浏览器、Playwright、构建、打包、全仓检查及原型指纹均未由本任务运行。生产 Electron 44.9.1 / Chromium 152 的透明 WCO 和 Windows DPI 实测属于生产验收。

## Lead 验收

- 结论：通过（2026-12-01）。Lead 在验证锁下以 Playwright Chromium `158.0.8127.18` 实测 `file://` 直接打开原型（`temp/dev/2026-12-01-v001-ux-repair/prototype-check/verify-proto.mjs`）：**42/42 项断言通过，console/pageerror/requestfailed 均为 0**；1920×1080、1280×800、800×600 × 5 个模块共 15 组视口全部 0 横向溢出；全部 7 个可见 `.hu-select` 均生效 `appearance: base-select; display: flex; align-items: center; padding-right: 10px`；SSH 399px 抽屉默认文件列表可视高度占比实测 **89.4%**（`548 / 613 px`，高于规格 ≥75% 要求）；全部 14 张实测截图（含亮/暗模式与对比态）已由 Lead 逐张目视审查通过。
- 后续动作：计算目录 SHA-256 指纹、写入 `prototype-review.md`（标注待用户走查确认）并回收 `t24t`。

## 实现依据

### Modern Web Guidance

- **`branded-select-styling`** 我在 `@supports` 中同时启用原生选择框和 picker 的 `base-select`，并给文字与箭头明确的交叉轴居中规则。外层保留操作系统选择器样式（“Apply `appearance: base-select` to both the `<select>` element and the `::picker(select)` pseudo-element”）。
- **`dialog`** 我用 `showModal()` 交给浏览器管理顶层、焦点和关闭请求，同时在对话框与 backdrop 设置滚动隔离（“DON'T add `role="dialog"`, `aria-modal`, a focus trap, `inert` toggling or an `Esc` handler”）。
- **`light-dismiss-a-dialog`** 我为弹窗启用 `closedby="any"`，浏览器缺少 `closedBy` 时检测指针按下与抬起都在对话框边界外再关闭（“checking if a click occurred outside the dialog content's boundaries”）。
- **`toolbar`** 我让文件操作和批量操作各只有一个 Tab 入口，由 `focusgroup="toolbar wrap"` 或本地 roving tabindex 回退管理方向键（“Only one item is in the tab order at a time”）。
- **`menu`** 我同步菜单 `toggle` 与 `aria-expanded`，用 `<hr>` 分组、`aria-checked` 映射勾选，并通过 Escape 与 Tab 退出和恢复焦点（“Separate item groups with `<hr>` inside the focusgroup”）。
- **`viewport-aware-dropdowns`** 我让溢出菜单贴近触发器，通过两轴翻转贴合视口。浏览器缺少锚点能力时，在 `toggle` 上计算并限制坐标（“If it overflows both (e.g., in a corner), flip on both axes”）。
- **`content-first-noise-reduction`** 我把 ZIP、文件后端和次要行操作收进按需菜单与弹层，让 SSH 文件列表占据其余空间（“Move extra items into a popover menu or drawer instead”）。
- **`coordinate-global-events`** 我用 `Temporal.ZonedDateTime.from()` 比较 `earlier` 和 `later`，在缺少 Temporal 的浏览器上沿用生产账本的 `Intl` 候选算法，识别跳时和重叠（“Use the `disambiguation` option to control behavior when a time is ambiguous or does not exist”）。
- **`motion`** 我把按钮反馈和 toast 的过渡放在 `prefers-reduced-motion: no-preference` 之下（“default to the static state and enable the animation inside `@media (prefers-reduced-motion: no-preference)`”）。
- **`html`** 我用有实际 hash 目标的链接切换专题，用显式 `type="button"` 的按钮调用表单外动作（“Use `<button>` for triggered actions (JS, Modals, Forms) and `<a>` strictly for URL navigation”）。
- **`css`** 我用生产主题的 CSS 变量配合逻辑尺寸构建布局，主题切换复用根节点的 `data-theme` 和 `data-mode`（“Use CSS custom properties on `:root` to define core design variables”）。
- **`js`** 我用 `replaceChildren()` 原位清空批量工具栏，并将终端与预览文本作为文本写入节点（“Use `element.replaceChildren(...nodesOrStrings)` to clear a container or replace all of its existing children in a single operation”）。
- **`forms`** 我在提交时设置字段旁错误与 `aria-invalid`，用户修正时清除错误状态（“set `aria-invalid="true"` on form controls that fail custom validation, and clear it once resolved”）。
- **`accessibility`** 我用 `aria-describedby` 把字段与错误及导入提示关联，操作返回或更新列表后将焦点移到新的可继续操作位置（“Link hints to inputs via `aria-describedby`”）。

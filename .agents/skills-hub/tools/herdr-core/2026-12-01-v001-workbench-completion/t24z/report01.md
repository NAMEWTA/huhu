# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t24z
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t24z/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t24z/report01.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/evidences/P05-ssh-files-and-panels-redesign.md（Lead 唯一写入，worker 未改）
- 执行结果 — done（代码、单测、E2E spec 已提交；E2E、视觉对照、实机项待 Lead / 用户）

## 成果与运行指针

### ① 提交与关键文件

- 提交 `e7e8c972`（分支 `v001/remote`，仅含 `plugins/ssh/**` 与 `tests/e2e/**` 的 SSH spec；未碰 `plugins/homecli/**`、`packages/**`、锁文件、`.agents/dev/changes/**`）。
- 新增：`FloatingMenu.tsx`（原生 popover 菜单）、`Toolbar.tsx`（单 Tab 入口工具栏）、`FileAddressBar.tsx`（地址栏）、`file-address.ts`（面包屑拆分/折叠）、`FileBackendDialog.tsx`、`menus.css`；单测 `file-address.test.ts`、`floating-menu.test.tsx`、`files-panel.test.tsx`、`ssh-panels.test.tsx`。
- 重写：`FilesPanel.tsx`（抽屉与独立页签共用）、`FileTable.tsx`（图标、行末菜单、右键、抽屉紧凑列）、`FileWorkspace.tsx`（挂载入口、本机侧、独立页签单行会话头）、`ArchiveTools.tsx`（改为弹层）、`MonitorSidebar.tsx`、`TransferCenter.tsx`、`ForwardingPanel.tsx`、`WorkspaceRunView.tsx`、`SshSharedTools.tsx`、`files.css`、`workbench.css`。
- 同提交删除：`<details className="ssh-file-tools">`、嵌套的「远端 ZIP 归档」「文件后端」折叠、重复路径输入、按钮墙、`filePathMode` 设置（`device-preferences.ts`、`SshSettingsPage.tsx`）、`.ssh-compact-files/.ssh-file-breadcrumbs/.ssh-current-file-path/.ssh-compact-file-toolbar/.ssh-file-bulk/.ssh-file-tools/.ssh-transfer-table/.ssh-transfer-filter` 等旧样式，以及旧 summary/按钮定位。无兼容层。

### ② 对照原型 782f1908 / 规格 §7 / 票内清单

已完成：
- **地址栏**：抽屉与独立页签同一组件。后退/前进/上级图标 + 可编辑面包屑 + 刷新；超过 5 段折叠中间段（开头 2 + ⋮ 菜单 + 末尾 2）；点空白或编辑键切单行完整路径；Enter 成功跳转并更新历史，失败保留输入、`aria-invalid`、错误提示留在面板；Esc 取消并回焦编辑键；无历史/根目录按钮禁用。完整路径另保留视觉隐藏的 `data-testid="files-path"`（折叠后屏幕阅读器仍读到全路径，也给既有断言用）。
- **操作栏**：单行 `role="toolbar"` 名「远端文件操作」，上传、新建文件夹 | 搜索、书签 | 更多。图标按钮均有 `aria-label` 与 `title`，28px，最小 24px；单一 Tab 入口，左右/Home/End 移动。搜索在工具栏下展开一行（输入、「递归」开关、开始搜索、取消搜索），默认收起；Esc 或取消停止该次搜索并回焦搜索键。书签为独立 popover（添加/删除当前目录、选取）。
- **更多菜单**（`popover="auto"` + `command="toggle-popover"`）：新建文件 / 新建符号链接 / 回到登录目录 ｜ 显示隐藏文件、终端与目录跟随（`menuitemcheckbox` + `aria-checked`）｜ 远端 ZIP 归档…、文件后端与权限…（仅桌面端）｜ 在新页签打开独立文件视图（仅有 `openStandalone` 的入口；独立页签本身不出现）。Web 端没有 ZIP 与文件后端条目。
- **定位与键盘**：`@supports (position-area: block-end)` 内锚定并 `flip-block/flip-inline`、限高；不支持时脚本按触发器与视口矩形放置、翻转、限界，随滚动/缩放更新。方向键、Home/End 循环，Space 切换勾选项且保持打开，Enter/点击收起，Tab 离开，Esc/外点关闭并回焦触发器；`command` 不可用时退回 `popoverTarget`。二级对话框（ZIP、后端、新建/重命名/删除/下载确认等均为原生 `<dialog>`）Esc 后回焦原触发器。
- **文件列表**：默认态依次为地址栏、操作栏、列表（无搜索/批量栏/提示时不渲染）；列表自身滚动，表头吸顶；抽屉用紧凑列（名称+大小+修改时间+行末 ⋮），独立页签保留列宽调整等原功能。勾选后在列表原位出现「已选文件」工具栏（已选 N 项、归档（单个目录/ZIP）、删除、清除选择；双栏时仍有上传/下载所选项目）；属性、编辑、下载、跨 SSH 复制、重命名、删除在行末 ⋮ 与右键菜单；覆盖、删除、下载、重命名确认由内联 alertdialog 改为 `<dialog>`（testid 保留）。SFTP 不可用时 SCP 单文件传输面板、浏览器上传/下载面板仍在列表区。
- **几何断言**：新增 `P05 抽屉高度、菜单回焦与独立文件页签`，1280×800 下分别量 380、420px，要求列表可滚动视口高度 ÷ 文件面板高度 ≥ 0.75，并确认默认态没有搜索/批量/提示行，工具栏按钮 28–32px，更多菜单在视口内。数值作为附件 `p05-drawer-geometry` 保存（本检出未运行，数值由 Lead 运行时产出）。
- **相邻五面板**：
  - MonitorSidebar：采样周期 `Segmented`（1/2/5 秒）、CPU/内存/磁盘/网络指标卡 + 小柱图、「详细采样」弹层（含每核/网卡/样本历史，原 `<details>` 改为分节）；停靠、暂停/继续、重试、监控 sudo、服务器工具、新窗口、关闭监控进「监控操作」菜单。
  - TransferCenter：状态筛选胶囊（全部/进行中/已完成/失败）、每行一条进度、行末唯一主操作（处理冲突/暂停/继续/重试原任务/重查提交结果）+ ⋮（传输详情、返回原文件会话、取消传输）；来源/目标路径与暂存/备份位置进「传输详情」；冲突决策沿用原对话框并作用于原任务。
  - ForwardingPanel：每条规则一个 `ChoiceSwitch`（名称「<规则名> 启用转发」，开=运行/启动中/等待指纹/停止中），⋮ 里是核对主机指纹、改用自动分配端口、断线恢复计划、编辑、删除，按状态出现；状态、监听、流量说明仍在行内。
  - WorkspaceRunView：单行「连接代次 + 运行布局选择器 + 最大化/还原 + 本机布局偏好… + 分栏操作 ⋮」；交换、关闭、分割方向/比例、分割活动分栏…、移至新窗口、收起文件面板进菜单；「本机布局偏好」与「分割活动分栏」改为按需对话框，保存/取消后原分栏连接不动。
  - SshSharedTools：`Segmented` 三页签（能力目录、客户端配置、网关活动），脱敏配置示例与复制保持，`MCP 端点` 状态与策略版本保持。
- **回归定位**已改：`file-properties.spec.ts`（后端/ZIP/行菜单/地址栏）、`ssh-workspaces.spec.ts`（搜索、ZIP、传输、目录跟随、分割、行菜单）、`remaining.spec.ts`（布局偏好、分栏菜单、移窗）、`settings.spec.ts`（路径栏模式、共享工具页签、下载）、`monitoring.spec.ts`、`forwarding.spec.ts`；`workbench.ts` 增加 `fileMore/fileRowAction/fileGoto/transferAction` 助手。

未做 / 取舍（请 Lead 知悉）：
1. **「终端与目录跟随」合并两个偏好**：规格只列一个勾选项，菜单项同时切换 `followShellDirectory` 与 `followFileDirectory`（任一不为开则显示未勾选）。两个方向各自开关仍在 SSH 设置 → 文件与传输。因此 `ssh-workspaces.spec.ts` 的 H6.4 改为用 `localStorage` 写偏好（`setFollow`），并断言菜单项 `aria-checked="false"`。工具栏取 `canFollow`（仅工作区附属文件）时可用，抽屉里该项禁用。
2. 原型把监控/传输/转发作为抽屉页签；真实代码里监控在分栏侧栏、传输在工具/独立页签、转发在抽屉「隧道」页，本票只重做各自视图，未新增抽屉页签（超出票范围）。
3. 批量栏在抽屉不提供「下载」（需要本机目录授权，沿用双栏的「下载所选项目」）；「归档」仅在选中单个目录或 ZIP 时可用（后端归档能力是单目标）。
4. ZIP 弹层保留既有“选择归档项目 → 生成/清单/解压（二次确认）”能力，未照原型换成文件名输入 + 列表，以免改变真实归档边界。
5. 传输筛选由 12 状态多选改为 4 个状态组（单选胶囊）。
6. `packages/workbench`（`SshHostGrants` 等）未改。
7. 没有对照 P00 画面做视觉验收，也未抓图。

### ③ 实际运行的定向单测（每次一个文件，均经 `flock …/verify.lock pnpm exec vitest run <文件>`）

- `plugins/ssh/test/file-address.test.ts` — 3 通过
- `plugins/ssh/test/floating-menu.test.tsx` — 6 通过（菜单角色/键盘/回焦/Space 勾选、工具栏单 Tab 入口、地址栏禁用与 Enter/Esc/错误保留）
- `plugins/ssh/test/files-panel.test.tsx` — 4 通过（无 `<details>`、工具栏标签、更多菜单三组与桌面/Web 差异、批量栏出现与收起、行菜单、搜索筛选与取消）
- `plugins/ssh/test/ssh-panels.test.tsx` — 5 通过（传输主操作与筛选、转发开关与菜单、共享工具页签与脱敏、监控卡片/周期/详情）
- `plugins/ssh/test/file-batch-pointer.test.tsx` — 3 通过；`host-sidebar.test.tsx` — 3 通过；`file-history.test.ts` — 2 通过
- `pnpm exec tsc --noEmit -p .`（`plugins/ssh` 单包，flock）：输出仅有 `vendor/cordis`、`vendor/cosmokit` 的既有类型噪声（未先跑 `build:types`），`plugins/ssh/src` 与 `test` 无错误。
- `oxfmt` 与 `oxlint -c oxlint.json` 仅对本次改动文件运行：无报告。

### ④ 需 Lead 执行的 E2E（`pnpm e2e <spec> -g '<用例名>' --workers=1`，逐条串行）

1. `tests/e2e/ssh/prototype-workbench.spec.ts` — `P05 抽屉高度、菜单回焦与独立文件页签`（新增，含 380/420 几何附件）；同文件 `SSH 未连接时只有主机目录`（独立文件入口改走更多菜单）。
2. `tests/e2e/ssh/file-properties.spec.ts` — `A09|A08|A07|H6.2`（后端弹层、ZIP 弹层、行菜单属性/编辑、地址栏跳转与错误、独立入口）。
3. `tests/e2e/workflows/ssh-workspaces.spec.ts` — `A05 adding a split|H6.1 附属文件|H6.4|H7.1/H7.2|H7.2 两个回环|H7.1–2 批量目录|H7.3|H6.3`。
4. `tests/e2e/ssh/monitoring.spec.ts` — `Workbench monitors|H9.3|A11 native`。
5. `tests/e2e/ssh/forwarding.spec.ts` — `A10 Workbench forwards|P07 Workbench ViaShell`。
6. `tests/e2e/ssh/remaining.spec.ts` — `H5.2|A06 独立 Web|H4.3 整工作区换窗|交换、最大化和关闭 SSH 分栏`。
7. `tests/e2e/ssh/settings.spec.ts` — `H10.2 文件表列宽|SSH settings reflect`（路径栏模式设置已删除）。

视觉验收检查点（明/暗、380/420px、键盘）：
- 抽屉首屏：地址栏一行 + 操作栏一行 + 列表占满剩余高度；行末 ⋮ 悬停/聚焦才显示；批量栏出现时列表高度变化只在其下方。
- 更多/书签/行菜单：在抽屉右缘与窗口底缘附近打开应翻转/限高，不出视口；勾选项左侧有 ✓；`prefers-reduced-motion` 下无动画。
- 长路径折叠 ⋮ 菜单、编辑态单行路径、错误提示位置。
- 传输行：状态文字颜色、进度条、主操作与 ⋮ 对齐；监控指标卡 2×2；转发开关与菜单；工作区偏好对话框；共享工具三页签。

### ⑤ 遵循的 modern-web-guidance 规则（`--skill-version 2026_11_16-268fb9ea`，search/retrieve：menu、viewport-aware-dropdowns、toolbar、breadcrumbs、switch、dialog、content-first-noise-reduction）

- **menu**：触发器用 `commandfor` + `command="toggle-popover"`、popover 紧跟触发器；方向键/Home/End 自己实现（不依赖 focusgroup），键盘开启才进入首项，Esc 回焦触发器，勾选项 Space 保持打开（"Enter on a checkbox toggles and closes the menu; Space toggles and stays open"）；`aria-expanded` 只在 `toggle` 事件里更新。
- **viewport-aware-dropdowns**：`position-area: block-end span-inline-*` + `position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline`，全部包在 `@supports (position-area: block-end)` 内（"gate the anchored rules behind @supports … and position the menu from script when it fails"），不支持时脚本 fixed 定位并限界。
- **toolbar**：单行 `role="toolbar"`、一个 Tab 停靠点、方向键移动；图标按钮同时有名称与 title，目标 ≥24px。
- **breadcrumbs**：`<nav aria-label>` + `aria-current="location"`，中间段折叠为菜单。
- **switch**：转发启停用共享 `ChoiceSwitch`（`role="switch"`）。
- **dialog / content-first-noise-reduction**：二级操作走原生 `<dialog>`（Esc、回焦）；次要信息（详情、偏好、归档）放到按需入口，默认态不渲染搜索/批量/提示行。

### ⑥ 未运行项

- 未运行 Playwright E2E、build、打包、全仓 typecheck/lint、`knip`、`pnpm lint` 中的 CSS 检查脚本（`check-css-classes/ownership/duplicates/layers`、stylelint）。本票新增类名均以 `ssh-`/`hu-` 前缀并已核对在 CSS 中有定义、无硬编码颜色/`!important`，但这些脚本须由 Lead 在整合候选上执行确认。
- `plugins/ssh/test/workspace-device-layout.test.ts`：本机 Node 的实验性 `localStorage` 使 11 个用例全部在 `window.localStorage.setItem` 处失败（环境问题，与本次改动无关；带 `--localstorage-file` 仍报 "unable to open database file"），未能验证 `filePathMode` 删除后的偏好解析。偏好 schema 为非严格 `z.object`，旧记录里的该键会被丢弃；`FileTable`/`SshSettingsPage` 经 tsc 与 oxlint 检查。
- 未做 Linux 实机截图、明暗/窄抽屉视觉对照、真实 SSH 主机与 sudo、Windows/macOS 实机项。

## 阻碍与接续

- 无阻塞。需要 Lead 决定的两点：① 「终端与目录跟随」合并两个方向（见 ②-1）是否接受；② 若希望抽屉按原型增加「监控/传输」页签，需另立票（涉及 `ConnectionWorkspace` 与会话状态）。
- E2E 若发现旧定位遗漏，优先看 `tests/e2e/ssh/workbench.ts` 的 `fileMore/fileRowAction/transferAction` 助手；`packages/workbench` 未改。

## Lead 验收

（由 Lead 填写）

- 清单决定：done（2026-12-01，Lead 核对提交 e7e8c972 并以双亲合并 e4cde926 合入 main，静态检查/knip/typecheck/build 通过；业务验收报告 P05-ssh-files-and-panels-redesign.md 将于整合 E2E 与视觉复核后统一填写）。

# task01.md #20 SSH 工作台按已确认原型彻底重建 UI 与交互

Lead 发布前已核对全部绝对路径可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity`
- topic — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/topic.md`
- manifest — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/manifest.tsv`
- terminal_address — `t24f`
- 身份核对 — 本机 `wta-ubuntu`、默认 `herdr-core` (`bf341a064d4a7cf3ad684180ce76bddb`)、worker 进程中 `$HC_TERMINAL_ID` 应为 `t24f`
- 当前任务 — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24f/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24f/report01.md`
- 业务票据和验收 — `.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/tasks/{03,05,06,07,08,10}*.md`（worker 不改 `evidences/`，由 Lead 统一签收）
- Lead 回告方式 — Lead 为外部 Antigravity 主会话（无 `$HC_TERMINAL_ID`）；完成终稿发布后在终端打印回执绝对路径并停止等待即可
- 工作目录 — `/home/wta/projects/huhu/.agents/dev/worktree/wave2-ssh`（分支 `wave2/ssh`）
- 接续依据 — 无（本主题首轮派发）

## 目标与输入

用户在 Windows 实测 `v0.0.4-rc.2` 对 SSH 页面给出截图 11 批注：「你确定整体按我说的改了？」——Lead 核查 `plugins/ssh/src/ui/SshModule.tsx` 和 `1440-远程连接.png`，确认上一轮几乎原封不动保留了旧版（截图 14）的杂乱侧栏（工作区 / 独立文件会话 / 端口转发 / 监控 / SSH 主机 / 快速连接 / 主机目录 / 连接配置 / 本机 SSH 认证 / SSH 设置 / 已知主机 / 密钥 / 跳板路由 / 会话日志 / 快捷命令 / 全部连接审计）和未连接时常驻的 6 个顶栏页签（连接概览 | 交互终端 | Exec | 文件 | 审计 | 已知主机），**完全违背**用户确认的 `#20` 原型 `.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/prototype/`（SHA-256 `a7800215`）及 `.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/decisions.md` 中的信息架构决定！

请在本 worktree 内，完整阅读 `#20` 确认原型的全部源码：
- `.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/prototype/{side.js,hostform.js,connect.js,session.js,files.js,tunnels.js,settings.js,app.js,ssh.css}`
- `.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/prototype-review.md`
- `.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/{spec.md,decisions.md}`

并对照参考截图 `temp/dev/2026-11-30-prototypes/issue-20-ssh-workbench/{00-initial.png,01-host-new.png,03-host-jump-d.png,13-session.png,15-split3.png,20-files.png,24-transfer-center.png}`，**彻底重构 `plugins/ssh/src/ui/` 的界面与交互**（直接替换并删除旧布局/旧冗余代码，不做兼容，但完整复用并对接现有已验证通过的 `plugins/ssh/src/engine/` 全部后端能力与协议！）：

### 必须落实的核心原型结构

1. **纯净主机目录侧栏（对照 `side.js` 与 `00-initial.png`）**
   - 顶行：标题「远程连接」+ 右侧 ⚡ 快速连接图标按钮 + `+` 主按钮（新建主机）。
   - 搜索框：「搜索主机、地址、备注」（实时过滤主机名、地址、用户、备注、分组；无匹配时显示清晰空态与「清除搜索」按钮）。
   - 树列表：全部**左对齐**——「最近」分区 + 按文件夹分组的可折叠主机列表（每行显示绿/红/黄/灰状态圆点 + 主机名 + 等宽地址 IP + 悬停直连播放按钮 + 右键菜单：连接 / 编辑… / 复制主机 / 删除…）。
   - 底部固定两项：`设置` 和 `命令 Ctrl K`（打开 SSH 命令面板）。
   - **彻底删除旧侧栏里平铺的 15 个杂乱入口及说明文字**（工作区、独立文件会话、端口转发、监控、快速连接文字按钮、主机目录、连接配置、本机 SSH 认证、连接 PTY 与 Exec 独立管理、SSH 设置、已知主机、密钥、跳板路由、会话日志、快捷命令、全部连接审计）。每个功能只有一个清晰入口！
   - 窄容器（容器查询 `≤ 900px`）自动将侧栏变为顶部「主机目录」抽屉按钮，支持 Esc / 点外部关闭。

2. **未连接时无会话页签 + 清晰主机概览页（对照 `side.js hostPageHtml` 与 `00-initial.png`）**
   - **彻底删除**旧的常驻 6 页签（连接概览 / 交互终端 / Exec / 文件 / 审计 / 已知主机）！
   - 未选择/无主机时：居中空态（图标 +「还没有主机」+「新建一台主机，或用快速连接试连。」+ `+ 新建主机` 主按钮；并在右上或设置保留「导入主机」入口）。
   - 选中主机且未连接时，显示干净的主机概览页：
     - 页头：主机名 + 状态徽标（未连接 / 已连接 / 不可达）+ `user@address` 等宽副标题；右侧 `[编辑]` `[⋯]` `[▷ 连接]` 主按钮。
     - 内容双栏卡片网格：
       - 左卡「连接信息」：地址、端口、用户名、认证方式与口令状态、分组、版本、备注（清晰键值列表）。
       - 右卡「路由」（右上「编辑路由」按钮）：可视化垂直跳板链 `Engine (本机) → bastion-a → gateway-b → relay-c → 目标主机`，标注「目标」与「共用 · 还有 N 台」徽标，如有环/缺失路由显示危险横幅。
       - 下方跨双栏「隧道规则」卡（直接列出该主机隧道规则，支持新建/启动/停止/编辑/删除）和「最近会话」卡。

3. **两栏新建/编辑主机对话框（对照 `hostform.js` 与 `01-host-new.png`、`03-host-jump-d.png`）**
   - 按共享两栏表单对话框版式：
     - 左栏：名称、地址 + 端口、用户名、认证方式（密码 / 密钥 / Agent / 证书）、口令选项（新建：保存/仅本次/暂不设置；编辑：保留/替换/清空/仅本次）、默认收起的「高级」分区（分组、保活、终端类型、出站代理、备注）。
     - 右栏「路由」：直连 / 经跳板单选；选直接跳板后实时展示完整递归链，每个跳板节点有 `⋯` 菜单（编辑地址与账号 / 更换上级 / 移除上级 / 改直连）；自环、间接环、超深、缺失就地报错阻止保存；修改共用跳板保存前弹出「确认修改共用跳板」影响预览对话框（`RouteImpactDialog`），含 revision 冲突提示。
     - 固定底栏：左侧 `[测试]`（逐跳草稿测试结果框，修改字段后标「已过期」，不建会话不落盘），右侧 `[取消]` `[保存]` `[保存并连接]`。
     - 受保护存储不可用时，保留「仅内存临时连接」与「改为暂不设置」路径。

4. **连接进度页签、指纹/OTP 挑战与 Termix 式会话工作区（对照 `connect.js`、`session.js`、`files.js`、`tunnels.js` 与 `13-session.png`）**
   - 仅在发起连接后才在顶部出现会话页签栏，统一使用 `@huhu/ui` 的 `TabStrip`（§2.6：右键关闭/关闭其他/关闭左侧/关闭右侧/全部关闭 + 单行/多行切换，关闭仍在运行的终端会话先确认）。
   - 连接过程中展示逐跳进度（等待 / 拨号 / 核对指纹 / 认证中 / 等待回答 / 已就绪）与逐行日志、取消连接按钮；支持首次指纹信任框（默认聚焦取消）、指纹变更阻断框（原/新指纹对比 + 跳已知主机）、keyboard-interactive OTP 挑战框（次数与倒计时）。
   - 连接就绪后进入 Termix 式会话工作区（`13-session.png`）：
     - 顶部会话条：绿/红状态点 + 主机名 + `user@addr` + 状态徽标 + 完整跳板链面包屑 `Engine → A → B → C → D` + 右侧 `[分栏]` `[面板]` `[断开]` + 租约摘要 `终端 N · 文件 M · 隧道 K`。
     - 左侧主终端画布：支持向右/向下分栏（最多 6 格）、切换方向、交换、最大化（Esc 还原）、焦点高亮，复用 `@huhu/ui` `TerminalView` 与现有 `SshTerminal` 传输层；关闭单个终端不中断文件与隧道，关到 0 个仍保留连接并提示「打开新终端」。
     - 右侧可收起且可拖拽/键盘调宽的辅助面板（`role="separator"`，280–640px；容器宽 ≤900px 自动为覆盖抽屉），含两个干净页签：**「文件」**（面包屑、上一级、上传、新建文件夹、刷新、在新页签打开独立文件视图、隐藏文件开关、可排序多选文件表与批量操作栏、远端文本编辑与保存冲突、同名冲突弹窗、底栏 SFTP 能力标识 +「传输中心」入口）与 **「隧道」**（Local / Remote / SOCKS5 / HTTP CONNECT 规则列表、新建/编辑规则对话框、启动/停止/探测、端口冲突改用自动分配）。
     - 底部状态栏显示引擎/连接数/「传输中心」按钮（打开 `TransferCenter` 表格，支持暂停/恢复/重试/状态筛选）。

5. **统一「设置」子视图与命令面板（对照 `settings.js`）**
   - 点击侧栏底部「设置」进入干净的 SSH 设置子视图，通过顶部或左侧清晰子导航统一承载全部工具，每个工具唯一入口：
     - `授权`（两个清晰分离的区块/表：「使用选定主机」与「Vault SSH 配置管理权」+ 各主体实际权限总览）
     - `已知主机`（`KnownHostsPanel`）
     - `跳板路由`（`RoutePanel`）
     - `密钥`（`KeyLibraryPanel`）
     - `会话日志`（含区间日期筛选与审计记录、`TerminalRecordings`）
     - `快捷命令`（`ShortcutPanel`）
     - `导入`（`HostImportDialog` / SSH config 导入）
     - `监控与工作区模板`（复用现有 `MonitorDashboard`、`WorkspaceLibrary` 与 `SshVaultSettings`，确保自动化跳转来源 `ssh-monitor-panel` / `ssh-forward-recovery` 依然正常工作！）
   - `Ctrl+K` / 侧栏「命令」打开 SSH 命令面板（快速连接主机、新建主机、打开传输中心、跳转设置各页等）。

## 读写范围与产物

- 可读范围 — 全仓（重点读取 `.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/{spec.md,decisions.md,prototype-review.md,prototype/**}`、`plugins/ssh/src/engine/`、`AGENTS.md`）
- 可写业务范围 —
  - `plugins/ssh/`
  - `tests/e2e/ssh/`
- 禁止改动 —
  - 严禁修改 `packages/ui/`、`packages/workbench/`、`packages/herdr-client/`、`packages/contracts/`、`plugins/homecli/`、`plugins/notes/`、`plugins/{inbox,ledger,tasks,automations,mail}/`
  - 保留 `plugins/ssh/src/engine/` 已验证的后端契约与能力名不变（除非 UI 需要补充只读字段且不破坏已有单测）
  - 删除被替换的无用旧 UI 组件和旧 CSS，不要留下死代码（避免 `pnpm knip` 报错！）
  - 遵守 CSS `@layer` 与 `ssh-` 前缀规范（stylelint 不报错）
- 预期产物 — 全部重构干净提交到分支 `wave2/ssh`，更新对应 `plugins/ssh/test/` 单测与 `tests/e2e/ssh/` 规格（E2E 只写不跑）。

## 验收与验证

- 修改 HTML/CSS/前端 TS 前遵守 `zh-modern-web-guidance`（`dialog`、`viewport-aware-dropdowns`、`forms`、`responsive-table`、`css-layout`、`tabs`）。
- 实施者**只运行受影响的单个定向单测文件**，每次一个文件，通过 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单测文件>` 执行。
- **禁止**运行 `pnpm build`、全量 `pnpm test`、全仓 `typecheck`、全仓 `lint`、`pnpm knip`、Playwright E2E 或打包。
- 运行附件 — 无。

## worker 执行约定

1. 读 `topic.md` 和 `manifest.tsv`，核对自身 `HC_TERMINAL_ID` 为 `t24f`，确认 `manifest.tsv` 中 `t24f` 指向 `task01.md` 且为 `active`。
2. 逐文件对照 `.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/prototype/` 重建 `plugins/ssh/src/ui/`，确保视觉层次、侧栏结构、主机概览、两栏表单、终端+文件/隧道分栏、设置分页与确认原型高度一致，彻底消除截图 11 中的旧布局残留。
3. 所有代码改动提交到当前分支 `wave2/ssh`，确保 `git status` 干净，且不留未使用文件/导出。
4. 按标准回执格式发布终稿至 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24f/report01.md`，列出 commit SHA、改动与删除的文件清单、定向单测命令与结果、建议 Lead 运行的 E2E 用例与视觉验收点、遵循的 `modern-web-guidance` 规则与未运行项。
5. 发布终稿后在终端输出回执绝对路径并停止等待 Lead 验收。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity
- terminal_address — t24f
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24f/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24f/report01.md
- 业务验收报告 — 无（由 Lead 整合验收后统一更新 #20 各票）
- 执行结果 — done

## 成果与运行指针

...

## 阻碍与接续

无

## Lead 验收

```

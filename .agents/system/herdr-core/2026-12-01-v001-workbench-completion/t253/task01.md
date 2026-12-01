# task01.md 修复独立审查阻塞（#3/#4/#5）与 SSH 定向 E2E 回归

Lead 发布前已核对全部绝对路径可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/manifest.tsv
- terminal_address — t253
- 身份核对 — 本机 `wta-ubuntu`、默认 `herdr-core`，worker 进程 `$HC_TERMINAL_ID` 应为 `t253`
- 当前任务 — task01.md（须与 manifest 一致）
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t253/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t253/report01.md
- 业务票据和验收 — P05 审查阻塞与 E2E 修复（`evidences/` 下同名报告由 Lead 唯一写入，worker 不改）
- Lead 回告方式 — `hc send t24v "<回执绝对路径>"`
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/fix-ssh（分支 v001/fix-ssh）
- 接续依据 — 无


## 目标与输入

先读独立审查报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/report01.md`（重点 #3/#4/#5 与非阻塞 FileAddressBar）、确认原型 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/prototype/`（指纹 782f1908：`app/mod-ssh.js`、`app/mod-ssh-files.js`、`app/mod-ssh-panels.js`、`app/ssh.css`、`kit/proto-ui.js`、`kit/proto-ui.css`）以及 Lead 定向 E2E 日志（`/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/e2e-targeted/p05-proto.log`、`p05-props.log`、`p05-rem.log`、`p05-ws.log`），在分支 `v001/fix-ssh` 彻底修复以下全部问题：

1. **审查阻塞 #3（R7 SSH 连接抽屉补齐确认原型的「监控」和「传输」页签）**：
   - 用户明确要求：必须完全按已确认原型实现，不要自行省略交互！
   - 确认原型 `app/mod-ssh.js:7-10,67-70` 及截图 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-ux-repair/prototype-check/09-ssh-files-drawer.png`：已连接工作区右侧抽屉顶部有 4 个紧凑页签：**文件 | 隧道 | 监控 | 传输**。
   - 位置：`plugins/ssh/src/ui/ConnectionWorkspace.tsx:350-384` 及关联组件。
   - 修复：在 `ConnectionWorkspace` 右侧抽屉补齐「监控」（挂载当前连接的紧凑 `MonitorSidebar`，复用已有采样控制）与「传输」（挂载紧凑 `TransferCenter`，复用已有传输队列与冲突处理）页签，保持 4 页签顺序「文件 | 隧道 | 监控 | 传输」；同时保留既有底栏传输中心入口和运行布局监控侧栏的兼容性与 E2E（确保 `monitoring.spec.ts` 和 `forwarding.spec.ts` 继续全过，且抽屉 `aria-label` 或角色定位不影响既有测试，必要时同步更新 `prototype-workbench.spec.ts`）。

2. **审查阻塞 #4（R7 连接抽屉中「终端与目录跟随」永远禁用 + 混合偏好显示失真）**：
   - 位置：`plugins/ssh/src/ui/ConnectionWorkspace.tsx:371-372`、`FileWorkspace.tsx:33-58,103-110`、`FilesPanel.tsx:110-116,393-401`、`device-preferences.ts:105-106`、`WorkspaceRunView.tsx:255`。
   - 问题：① 连接抽屉只给 `AttachedFiles` 传了 `compact`，没传活动 shell session 与 `followDirectory`，导致已连接状态下更多菜单里的「终端与目录跟随」永远禁用；② 默认 `followShellDirectory=true` / `followFileDirectory=false`，菜单用 AND 判断得到「未勾选」但实际一个方向仍在跟随。
   - 修复：将当前连接活动 shell session 与目录跟随能力接入抽屉 `AttachedFiles`，使其在已连接抽屉内可用；并与确认原型 `app/mod-ssh.js:42-49`、`app/mod-ssh-files.js:455-459` 对齐，消除「菜单显示未勾选却实际在跟随」的矛盾（统一默认态或正确表达混合态/同步切换两个方向，确保 SSH 设置与菜单行为一致且 `ssh-workspaces.spec.ts` 的 H6.4 预期正确）。

3. **审查阻塞 #5（R7 `FloatingMenu` 无 Popover API 的独立 Web 回退）**：
   - 位置：`plugins/ssh/src/ui/FloatingMenu.tsx:20-39,73-93,109-112,130-159,183-185`、`plugins/ssh/src/ui/menus.css:20-36,95-109`。
   - 对照确认原型 `kit/proto-ui.js:184,258-277`、`kit/proto-ui.css:230-232`：显式探测 `typeof HTMLElement !== "undefined" && "showPopover" in HTMLElement.prototype`。当不支持原生 Popover API 时：使用 React 受控 `open` 状态 + `data-open="true"` + CSS 默认隐藏（`[data-fallback="true"]:not([data-open="true"]) { display: none; }`）+ 脚本定位（fixed 翻转与视口限界）+ 外点点击与 Esc 关闭并回焦触发器 + 键盘导航。在 `plugins/ssh/test/floating-menu.test.tsx` 补充模拟无 `showPopover` 环境的完整单测！

4. **审查非阻塞（`FileAddressBar` 失败回焦）**：
   - 位置：`plugins/ssh/src/ui/FileAddressBar.tsx:69-81,124-142`。
   - 修复：在路径跳转失败且 `busy` 状态清零后（通过 effect/ref 在 `editing && !busy` 时）可靠地将焦点回到输入框并选中/保留编辑态，补充单测覆盖。

5. **P05 SSH 定向 E2E 全部失败项修复（对照日志 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/e2e-targeted/p05-*.log`）**：
   - `p05-proto.log`（`prototype-workbench.spec.ts:152`）：排查为何 `menu.getByRole("menuitemcheckbox", { name: "显示隐藏文件", exact: true })` 找不到（检查 `FloatingMenu.tsx` 勾选图标 `✓` 是否未标 `aria-hidden="true"` 导致可访问名称包含 `✓`，或菜单被意外关闭）。修复组件或测试，确保 `P05 抽屉高度、菜单回焦与独立文件页签` 全过（并补测新增的抽屉「监控」「传输」页签切换！）。
   - `p05-props.log`（`file-properties.spec.ts:504`，A07）：`FileWorkspace` 独立文件页签头部应保留带主机名的语义标题（如 `<h3>`），恢复无障碍结构并使 A07 通过。
   - `p05-rem.log`（`remaining.spec.ts` 4 条失败：120、184、219、610）：逐条读取 `p05-rem.log` 与对应源码，区分真实缺陷与过时断言/选择器（例如 `第 1 跳可达` 新文案、`分栏操作` popover 菜单需先打开、`返回 SSH` 按钮、原生窗口终端回放），逐项彻底修复。
   - `p05-ws.log`（`workflows/ssh-workspaces.spec.ts`）：检查第 43 行 `openWorkspace` 仍在点旧版 `工作区` 按钮（应按新 SSH 侧栏/工具入口如 `sshTool(page, "工作区模板")`），并逐一核查该文件内全部用例在新面板/菜单结构下的选择器，保持原业务断言完整。

## 读写范围与产物

- 可写业务范围 — 仅 `plugins/ssh/**`、`tests/e2e/ssh/**`、`tests/e2e/workflows/ssh-workspaces.spec.ts`。**禁止改动其他插件、`packages/**`、`apps/**`（由 `t252` 在另一 worktree 独占）。**
- 预期产物 — 在 `v001/fix-ssh` 上干净提交，回执 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t253/report01.md`。

## 验收与验证

- 逐文件跑受影响单测（`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`），包含新增的抽屉四页签、目录跟随、无 Popover 回退与地址栏失败回焦单测；改动文件过 `oxfmt --check`、`oxlint` 与 CSS 检查脚本（`check-css-layers/classes/ownership/duplicates`、`stylelint` 仅查改动 CSS）。
- 运行附件 — 无。

## 通用约束（全部必须遵守）

- 先读根 `/home/wta/projects/huhu/AGENTS.md`。项目未发布：直接替换旧实现，同一提交删除被替换的代码、样式、测试与文档，不写兼容、迁移、别名、开关。
- **复用优先、复制复刻优先。** 先看 Huhu 现有实现，再看 `/home/wta/projects/huhu/temp/sources` 中的参考项目（herdr-app、herdr-core、termix、netcatty、electerm、open-knowledge、orca 等），可直接复制、移植、改写源码与交互，不要按自己的想法自创交互或视觉。确认原型是可见效果与交互的唯一依据：逐个打开原型源码（HTML/CSS/JS），按原型的结构、层次、尺寸、文案与状态实现，不做表面微调。复刻时在提交信息或代码注释里写明来源固定提交 URL。
- 涉及 HTML、CSS 或客户端 TS 前，按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve 并遵循结果。桌面按 Electron 44.9.1 / Chromium 152，Web 按 Baseline Widely available；桌面能力走 `window.huhuHost`。
- 落地符合 Huhu 的命名、目录、设计系统（`packages/ui` 组件与 token、样式层规则）、能力描述符和测试规范。
- **验证。** 只运行受影响的单个定向单测文件，每次一个：`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <测试文件>`。**禁止**运行 build、全量 test、全仓 typecheck/lint、knip、Playwright E2E、打包、截图；可以对单个包运行 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm --filter <包名> exec tsc --noEmit -p .` 之类的单包类型检查，但每次一个。E2E 只写 spec，在回执中列出需 Lead 执行的 spec 路径与 `-g` 用例名。
- **提交。** 在本工作目录的分支上按票独立提交（形如 `fix(ssh): ... (P05)`），提交前 `git status` 核对只包含本任务路径；与他人共用检出时只用 `git commit -m ... -- <自己的路径>` 提交自己的文件，不 `git add -A`、不 stash、不 reset、不改他人文件。不得修改 `.agents/dev/changes/**`、根 `AGENTS.md`、依赖锁文件（确需新依赖先在回执说明）。不得启动其他 agent。
- 遇到跨票的共享文件冲突、规格矛盾或无法判断的产品取舍，写入回执「阻碍与接续」并 `hc send t24v` 说明，不自行扩大范围。

## worker 执行约定

1. 读 topic 和 manifest，核对自身 `HC_TERMINAL_ID` 为 `t253`，manifest 中 `t253` 指向 `task01.md` 且为 `active`。
2. 先查回执路径，已有身份匹配的终稿只回告路径。
3. 完成后先写临时稿，核对身份后用不覆盖已有文件的方式发布终稿（如 `ln report.tmp report01.md && rm report.tmp`），格式见下。回执写明：① 提交 SHA 与关键改动文件；② 逐条对照原型/规格的完成情况（含未做与原因）；③ 实际跑过的定向单测命令与结果；④ 需 Lead 执行的 E2E spec 路径与用例名及视觉验收检查点；⑤ 遵循的 modern-web-guidance 规则；⑥ 未运行项。
4. 发布后 `hc send t24v "/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t253/report01.md"`，然后等待 Lead 下一项派发。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t253
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t253/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t253/report01.md
- 业务验收报告 — <原票同名 evidences 路径，或无>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

## 阻碍与接续

## Lead 验收

```

# task01.md 修复独立审查阻塞（#1/#2/#6/#7/#8）与 homecli/ui/tasks 定向 E2E 回归

Lead 发布前已核对全部绝对路径可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/manifest.tsv
- terminal_address — t252
- 身份核对 — 本机 `wta-ubuntu`、默认 `herdr-core`，worker 进程 `$HC_TERMINAL_ID` 应为 `t252`
- 当前任务 — task01.md（须与 manifest 一致）
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t252/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t252/report01.md
- 业务票据和验收 — P01/P02/P03/P04 审查阻塞与 E2E 修复（`evidences/` 下同名报告由 Lead 唯一写入，worker 不改）
- Lead 回告方式 — `hc send t24v "<回执绝对路径>"`
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/fix-core（分支 v001/fix-core）
- 接续依据 — 无


## 目标与输入

先读独立审查报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/report01.md` 与 Lead 定向 E2E 日志目录 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/e2e-targeted/`（`p01-rerun.log`、`p03-tasks.log`、`p03-a11y.log`、`p02-shell.log`），在分支 `v001/fix-core` 彻底修复以下全部问题并补充定向单测：

1. **审查阻塞 #1（R5/R6 homecli 跨 Vault 元数据泄漏）**：
   - 位置：`plugins/homecli/src/engine/workbench-agents.ts:207-216,249-303,337-349`、`hc-machines.ts:337,380-388`、`launch-binding.ts:66-74`。
   - 根因：同一 Core 上带有其他 Vault 标记（`huhu.vault`）的受控进程在 `liveFacts` 仅把 `sessionId` 置空，仍投影进当前 Vault 的 Agents 与派生 Spaces。
   - 修复：在构造 Agents 树与派生 Space 之前，直接过滤掉带有其他 Vault `huhu.vault` 标签的受控进程；补充定向单测证明其他 Vault 受控进程绝不出现在当前 Vault 的 Agents 或派生 Spaces 中。

2. **审查阻塞 #2（R5 homecli 本机已管理会话断线被误判为退出）**：
   - 位置：`packages/herdr-client/src/client.ts:322,336-342`、`plugins/homecli/src/engine/terminal-bridge.ts:154-155,269-274`、`packages/ui/src/components/TerminalView.tsx:373-390`、`plugins/homecli/src/ui/LiveWorkspaceTerminal.tsx:41-44,69-72`。
   - 根因：本机已管理会话在 Core 传输断开时 `finish(null)` 仍下发 `closed`，终端视图当成已退出而隐藏「重新附着」。
   - 修复：将 Core 传输丢失（无退出码/无正常退出原因的 `finish(null)`）对本机已管理会话也统一转为异常断开状态（同外部 `hcTerminal`），显示断线与「重新附着」入口；保留真正进程退出（带 exitCode / 进程结束）时的已退出状态。补充定向单测。

3. **审查非阻塞（homecli 长时会话记录清理）**：
   - 位置：`plugins/homecli/src/engine/hc-machines.ts:58,272-284`、`workbench-agents.ts:145-149,342-370`、`terminal-bridge.ts:151,175-188`。
   - 修复：回收已关闭视图/已保存 Space 后的旧记录（保留「进程已结束后仍可保存」语义），并在桥接释放后清理空的 `demoted` 数组映射。

4. **a11y 严重违规（`p03-a11y.log`）**：
   - 位置：`plugins/homecli/src/ui/WorkbenchSpaces.tsx:60,237`、`plugins/homecli/src/ui/WorkbenchAgentTree.tsx:157`。
   - 问题：`<i className="homecli-status-dot" aria-label=... />` 触发 axe serious `aria-prohibited-attr`。
   - 修复：改为 `<span role="img" className="homecli-status-dot" aria-label=... />`（或确认视觉样式对 `span.homecli-status-dot` 一致）。

5. **`shell.spec.ts` 中 6 条 homecli 失败（`p02-shell.log`）**：
   - 行号：`tests/e2e/shell.spec.ts` 1401（history-resume）、2465（workspace-pane-launch）、2572（workspace-pane-launch）、2631（workspace-pane-close）、2673（workspace-pane）、2750（homecli-review-toggle）。
   - 逐条核对真实原因是生产回归还是 wave2/homecli + P04 交互变更（例如空 Space 不再预建空 pane、Changes 按钮位置变化或历史侧栏打开方式变化），若是生产缺陷修代码，若是过时 E2E 入口则按新确认原型入口同步更新 `shell.spec.ts`（保持原业务断言不降级）。

6. **审查阻塞 #6（R3 自动化时间 `GMT+812:05:00` 粘连）**：
   - 位置：`plugins/automations/src/ui/plan-presentation.ts:27-38`、`OccurrenceHistory.tsx:92`、`RuleDetails.tsx:82`。
   - 修复：使用 `Intl.DateTimeFormat#formatToParts` 或将日期时间与 `timeZoneName: "shortOffset"` 显式用空格/括号分隔（如 `2026/12/1 12:05:00 (GMT+8)`），保证任何 IANA 时区在 `zh-CN` 下绝不出现 `GMT+812:05:00` 粘连。补充定向单测。

7. **审查阻塞 #7（R3 任务日期分组与自动化执行记录遗漏全局时区）**：
   - 位置：`plugins/tasks/src/ui/TasksModule.tsx:22-23,53`、`plugins/tasks/src/ui/useTaskToday.ts:4-10`、`plugins/automations/src/ui/RunsPanel.tsx:25-48`。
   - 修复：
     - `TasksModule` / `useTaskToday`：在全局时区设置加载成功前或加载失败时，不得用浏览器本地时区代算「今天」导致与 Engine 日期分组不一致；等待设置或给出设置错误与重试。
     - `RunsPanel.tsx`：格式化运行开始/结束时间时显式使用工作台全局 `timeZone`（读取 `useWorkbenchTimeZone` / 设置），与其余页面一致。补充定向单测。

8. **审查阻塞 #8（R1 窗口原生符号色未随焦点变化）**：
   - 位置：`apps/desktop/src/main/window-chrome.ts:14-25,56-73,80-93`、`apps/desktop/test/window-chrome.test.ts`。
   - 修复：`color` 始终保持 `WINDOW_CHROME_OVERLAY_COLOR = "#00000000"`；在窗口 `focus` / `blur` 事件中同步更新 `titleBarOverlay.symbolColor`（聚焦用主题 `text`，失焦用同主题调色板的 `muted`，确保在当前浅/深主题与焦点变化时重绘不被短路）。保留 `WINDOW_CHROME_OVERLAY_COLOR` 透明主方案（二号方案仍仅在 Windows 实机证实异常时启用）。补充单测。

9. **P01 & P03 定向 E2E 修正（`p01-rerun.log`、`p03-tasks.log`）**：
   - `tests/e2e/workflows/window-chrome-select.spec.ts:151`：Chromium 152 在 flex/grid 子项内会将 `inline-flex` blockify 为 `flex`，且 `getComputedStyle` 会把 `margin-inline-start: auto` 解析为像素值（如 `60.25px`）。修正断言为 `display` / `iconDisplay` 匹配 `/^(inline-)?flex$/`，`iconMarginStart` 为 `"auto"` 或数值 `>= 0`；并按 `t251` 建议增加真实盒坐标居中校验（测量控件文字/箭头相对边框盒中点或补测 `notes-toolbar-mode-select` 44px 窄容器）。
   - `tests/e2e/workflows/tasks-layout.spec.ts:210`：对 `aria-disabled="true"` 的只读状态按钮验证点击不弹菜单时使用 `.click({ force: true })`（或触发原生点击事件），避免 Playwright 等待 enabled 超时。

## 读写范围与产物

- 可写业务范围 — `apps/desktop/**`、`packages/ui/**`、`packages/herdr-client/**`、`plugins/homecli/**`、`plugins/automations/**`、`plugins/tasks/**`、`tests/e2e/{a11y,shell,workflows/window-chrome-select,workflows/tasks-layout}.spec.ts`。**禁止改动 `plugins/ssh/**` 和 `tests/e2e/ssh/**` / `ssh-workspaces.spec.ts`（由 `t253` 在另一 worktree 独占）。**
- 预期产物 — 在 `v001/fix-core` 上干净提交（按模块 1–3 个提交），回执 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t252/report01.md`。

## 验收与验证

- 所有修改均有定向单测通过（每次一个文件，`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`），修改的文件通过 `pnpm exec oxfmt --check` 与 `oxlint`（仅针对改动文件）。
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

1. 读 topic 和 manifest，核对自身 `HC_TERMINAL_ID` 为 `t252`，manifest 中 `t252` 指向 `task01.md` 且为 `active`。
2. 先查回执路径，已有身份匹配的终稿只回告路径。
3. 完成后先写临时稿，核对身份后用不覆盖已有文件的方式发布终稿（如 `ln report.tmp report01.md && rm report.tmp`），格式见下。回执写明：① 提交 SHA 与关键改动文件；② 逐条对照原型/规格的完成情况（含未做与原因）；③ 实际跑过的定向单测命令与结果；④ 需 Lead 执行的 E2E spec 路径与用例名及视觉验收检查点；⑤ 遵循的 modern-web-guidance 规则；⑥ 未运行项。
4. 发布后 `hc send t24v "/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t252/report01.md"`，然后等待 Lead 下一项派发。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t252
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t252/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t252/report01.md
- 业务验收报告 — <原票同名 evidences 路径，或无>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

## 阻碍与接续

## Lead 验收

```

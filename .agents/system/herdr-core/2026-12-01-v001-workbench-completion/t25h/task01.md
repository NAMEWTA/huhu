# task01.md 终轮收口（#20 SSH + v001 P05）：审查阻塞 + pi 视觉缺口 + 剩余 SSH E2E

Lead 发布前已核对全部绝对路径可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/manifest.tsv
- terminal_address — t25h
- 身份核对 — 本机 `wta-ubuntu`、默认 `herdr-core`，worker 进程 `$HC_TERMINAL_ID` 应为 `t25h`
- 当前任务 — task01.md（须与 manifest 一致）
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25h/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25h/report01.md
- 业务票据和验收 — 终轮收口：#20 SSH + P05（`evidences/` 下同名报告由 Lead 唯一写入，worker 不改）
- Lead 回告方式 — `hc send t24v "<回执绝对路径>"`
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/final-ssh（分支 v001/final-ssh）
- 接续依据 — 无


## 目标与输入

先读独立复核报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/report02.md`（#5 残留、新阻塞 #1、非阻塞 #3/#4）、`pi` 视觉验收报告 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/pi-reviews/s20-b1.md`、`s20-b2.md`、`s20-b3.md`、`v001-b1.md`、`v001-b2.md` 与 Lead 定向 E2E 失败日志 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/e2e-reverify/{p05-proto,p05-rem,p05-ws}.log`，对照确认原型（`782f1908` 与 `a7800215`）与并排图 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/pairs/{s20,v001-ssh}-*.pair.png`，在分支 `v001/final-ssh` 彻底修清以下全部问题：

### A. `t251` 独立复核阻塞与非阻塞项
1. **`t251` #5 残留（`plugins/ssh/src/ui/ConnectionWorkspace.tsx:250-267`）**：
   - 问题：`ConnectionWorkspace` 的 capture 阶段 `Escape` 监听先于原生 Popover、原生 `<dialog>` 与地址栏编辑输入执行，导致窄窗抽屉或最大化分栏中按 Esc 先收抽屉/取消最大化并 `preventDefault()` 阻止浮层关闭。
   - 修复：在 `ConnectionWorkspace` capture 阶段处理 Esc 前检查：若存在打开的原生 popover（`document.querySelector(':popover-open')`）、打开的回退菜单（`[data-fallback="true"][data-open="true"]`）、打开的模态对话框（`dialog[open]`）或当前焦点在输入框/地址栏（`INPUT`/`TEXTAREA`），则直接 `return` 放行，让最内层浮层先响应 Esc！补充单测。
2. **`t251` 新阻塞 #1（`ConnectionWorkspace.tsx:175-180,381-385`、`FileWorkspace.tsx:50-74,99-110`）**：
   - 问题：将活动分栏 `selected` 传给 `AttachedFiles` 后，effect 依赖 `shellSessionId`，导致每次切换活动分栏都销毁并重建附属文件会话，中断正在进行的文件操作。
   - 修复：将附属文件会话生命周期（按 `connectionId` / 连接代次稳定保持）与目录跟随所观察的活动 `shellSessionId` 解耦！切换分栏只更新目录跟随订阅的 `shellSessionId`，不关闭、不重建已有文件会话。补充单测！
3. **`t251` 非阻塞 #3（独立 Web 抽屉「传输」页签）**：
   - 在 `ConnectionWorkspace.tsx` 抽屉「传输」页签中，检查宿主是否为桌面/具备 `ssh.transfers.list` 能力；在独立 Web 下显示清晰的 Web 传输说明（提示浏览器上传/下载在文件页签进行，桌面端支持完整传输队列），不发起必被拒绝的桌面 RPC！
4. **`t251` 非阻塞 #4（`FloatingMenu.tsx` 无 Popover 回退 Tab 关菜单）**：
   - 在 `data-fallback="true"` 模式下，当鼠标打开菜单后从触发器按 `Tab`/`Shift+Tab` 或焦点离开触发器+菜单容器（`blur` 且 `!wrapper.contains(relatedTarget)`）时关闭菜单。在 `floating-menu.test.tsx` 补充单测！

### B. `pi` 视觉验收真实 UI / 排版缺陷 + `p05-proto`
5. **抽屉默认态去除被动噪声提示 + 全选框与行高（`v001-ssh-files-drawer`、`prototype-workbench.spec.ts:118`）**：
   - 根因：`v001-ssh-files-drawer.pair.png` 中工具栏下方被动显示了 `此 Shell 没有可用的目录集成`（`.ssh-files-notices`），既污染首屏又导致 `prototype-workbench.spec.ts:118` 的 `measured.noise === false` 失败！
   - 修复：当用户未主动操作目录跟随且处于默认态时，不渲染被动的「此 Shell 没有可用的目录集成」提示条（将该提示放进更多菜单「终端与目录跟随」的禁用说明/title 或仅在用户主动切换跟随时提示）；同时在抽屉 `FileTable` 表头左侧补全选复选框（对照原型 `782f1908`）并适度收紧抽屉行高（~28px）。
6. **地址栏编辑焦点框顶部裁切（`v001-ssh-address`，`plugins/ssh/src/ui/files.css`）**：
   - 对照 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/pairs/v001-ssh-address.pair.png`：地址输入框顶部焦点线与圆角被父容器 `overflow: hidden` 裁切。修正 `.ssh-file-address` 内边距或 `outline-offset` 使完整焦点环清晰可见！
7. **批量选中行高亮（`v001-ssh-batch`，`plugins/ssh/src/ui/FileTable.tsx` & `files.css`）**：
   - 为已勾选的文件行添加清晰柔和的选中底色（`var(--accent-soft)` 或对应行选 token），与原型一致。
8. **独立双栏文件表横向截断（`v001-ssh-standalone`，`plugins/ssh/src/ui/files.css`）**：
   - 对照 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/pairs/v001-ssh-standalone.pair.png`：独立双栏中远程列表出现横向滚动条并截断修改时间列。收紧列宽与 `min-inline-size: 0` 让名称、大小、修改时间完整可见。
9. **终端输出区裸露按钮收回标题栏（`s20-drawer-closed`，`plugins/ssh/src/ui/ConnectionWorkspace.tsx` / `SshTerminal.tsx`）**：
   - 对照 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/pairs/v001-ssh-files-drawer.pair.png` 与 `s20-drawer-closed.pair.png`：「将终端移至新窗口」「查找终端回滚」目前浮动遮挡在终端输出区顶部左右两侧。将它们收进终端分栏标题栏的紧凑图标按钮（保持 `aria-label` / 按钮名称及 E2E 可点击，且不遮挡终端内容！注意检查 `tests/e2e/ssh/remaining.spec.ts` 和 `ssh-workspaces.spec.ts` 中对这两个按钮的定位，确保全部兼容）。
10. **主动取消连接标题误报「失败」（`s20-connect-cancel`，`plugins/ssh/src/ui/`）**：
    - 对照 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/pairs/s20-connect-cancel.pair.png`：取消连接时标题与当前跳点显示「失败」而非「已取消」。对 `canceled` 状态专门显示「已取消」标题与柔和状态徽标，不呈现为连接故障。
11. **隧道新建弹窗底部按钮被裁切（`s20-tunnels`，`plugins/ssh/src/ui/ForwardingPanel.tsx`）**：
    - 对照 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/pairs/s20-tunnels.pair.png`：使用共享 `.hu-modal` 可滚动正文 + 固定底部页脚，确保 800px 视口下保存/取消按钮始终首屏可见。
12. **变更主机密钥指纹对比 + 密钥列表空态（`s20-changed-key`、`s20-settings-keys`）**：
    - 主机密钥变更对话框将旧指纹与新指纹分为两块独立浅底边框卡片（新指纹带醒目边框/标注）便于肉眼比对；
    - SSH 设置 → 密钥页在 0 个密钥时渲染清晰 `EmptyState`（不再一片留白）。

### C. 剩余 SSH E2E 失败项彻底排查修复（`p05-rem.log`、`p05-ws.log`）
13. **`remaining.spec.ts:120,219`（H4.3 弹出窗口 `.xterm-rows` 为空！）**：
    - 两条 H4.3 用例（单终端换窗 120 行 + 整工作区换窗 219 行）**共同症状**：弹出窗口（`ssh-terminal-window` / `ssh-workspace-window`）中的 `.xterm-rows` 为空字符串 `""`！
    - 重点检查 `SshTerminalWindow.tsx`、`SshWorkspaceWindow.tsx`、`SshTerminal.tsx`、`plugins/ssh/src/engine/` 的 handoff 逻辑与窗口打开时序（是否弹出窗口没有及时附着/回放，或 `visible` 为 false，或测试前原窗口已断开，或新窗口里 xterm 尺寸 0 导致未渲染行！注意：不要改动 `packages/ui/src/components/TerminalView.tsx` 以免与他仓冲突，若根因确实在 `TerminalView.tsx` 请先 `hc send t24v` 报知 Lead！）。
14. **`remaining.spec.ts:184`**：将 `toHaveText("测试结果已过期，请重新测试。")` 改为 `toContainText("测试结果已过期")`（或核对 `HostEditorDialog` 状态文案与原型一致）。
15. **`ssh-workspaces.spec.ts` 5 条失败**：
    - 682 行（H4.2）：将残留旧版 `getByRole("button", { name: "工作区", exact: true })` 改为 `sshTool(page, "工作区模板")`；
    - 995 行（H6.3）：在 `tests/e2e/ssh/workbench.ts:83` 的 `fileRowAction` 中精确限定到该行的打开菜单 `files.getByRole("menu", { name: `操作 ${name}` })`（消除 `not-utf8.txt` / `too-big.txt` strict mode 冲突）；
    - 1558 行（H7.1-2）：修复 `ssh-workspaces.spec.ts:1471` `dragFileBatch` 对本机栏和滚动容器的 CSS 类选择器；
    - 1732 行（H7.3 ZIP）：不要在 ZIP 探测不支持时把「远端 ZIP 归档…」菜单项 `disabled`，保持菜单项可打开 ZIP 弹层并在弹层内展示不支持状态与原因（与 H7.3 断言和用户可理解性一致）；
    - 544 行（H6.4 Zsh）：排查为何未等到 `fixture> ` 输出（核对终端焦点/就绪等待）。

## 读写范围与产物

- 可写业务范围 — 仅 `plugins/ssh/**`、`tests/e2e/ssh/**`、`tests/e2e/workflows/ssh-workspaces.spec.ts`。**禁止改动其他插件、`packages/**`、`apps/**`。**
- 预期产物 — 在 `v001/final-ssh` 上干净提交，回执 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25h/report01.md`。

## 验收与验证

- 逐文件运行受影响单测（`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`），改动文件通过 `oxfmt --check`、`oxlint` 与 CSS 检查脚本（`stylelint`、`check-ui-colors`、`check-css-*`）。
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

1. 读 topic 和 manifest，核对自身 `HC_TERMINAL_ID` 为 `t25h`，manifest 中 `t25h` 指向 `task01.md` 且为 `active`。
2. 先查回执路径，已有身份匹配的终稿只回告路径。
3. 完成后先写临时稿，核对身份后用不覆盖已有文件的方式发布终稿（如 `ln report.tmp report01.md && rm report.tmp`），格式见下。回执写明：① 提交 SHA 与关键改动文件；② 逐条对照原型/规格的完成情况（含未做与原因）；③ 实际跑过的定向单测命令与结果；④ 需 Lead 执行的 E2E spec 路径与用例名及视觉验收检查点；⑤ 遵循的 modern-web-guidance 规则；⑥ 未运行项。
4. 发布后 `hc send t24v "/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25h/report01.md"`，然后等待 Lead 下一项派发。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t25h
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25h/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25h/report01.md
- 业务验收报告 — <原票同名 evidences 路径，或无>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

## 阻碍与接续

## Lead 验收

```

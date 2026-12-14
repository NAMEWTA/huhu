# task01.md v001 P05 SSH 文件抽屉、独立文件页签与相邻五个面板重做

Lead 发布前已核对全部绝对路径可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/manifest.tsv
- terminal_address — t24z
- 身份核对 — 本机 `wta-ubuntu`、默认 `herdr-core`，worker 进程 `$HC_TERMINAL_ID` 应为 `t24z`
- 当前任务 — task01.md（须与 manifest 一致）
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t24z/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t24z/report01.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/tasks/P05-ssh-files-and-panels-redesign.md（`evidences/` 下同名报告由 Lead 唯一写入，worker 不改）
- Lead 回告方式 — `hc send t24v "<回执绝对路径>"`
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/v001-remote（分支 v001/remote，与 t24y 共用，只写 plugins/ssh/**）
- 接续依据 — 无


## 目标与输入

完成 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/tasks/P05-ssh-files-and-panels-redesign.md`，提交到分支 `v001/remote`。

必读输入：
- 规格 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/spec.md` §1、§7（R7：两个入口、单行地址栏、单行操作栏、更多菜单、弹层定位与键盘、文件列表 ≥75%、相邻五面板、复用依据、回归定位）；决定 D07、D12、Q04；审计 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/audit.md` §7。
- 已确认原型（指纹 782f1908）：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/prototype/index.html#ssh`，源码 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/prototype/app/mod-ssh.js`、`mod-ssh-files.js`、`mod-ssh-panels.js`、`ssh.css`；原型实测截图 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-ux-repair/prototype-check/09–13-*.png`；用户截图 `source-screenshots/07-ssh-files-drawer.png`。
- 复刻来源（直接移植结构与交互）：`/home/wta/projects/huhu/temp/sources/` 下 termix 文件管理器（`FileManagerToolbar.tsx` 地址栏）、`netcatty`（`components/sftp/SftpPaneToolbar.tsx`、`SftpBreadcrumb.tsx`）、`electerm`（`src/client/components/sftp/address-bar.jsx`、`list-table-ui.jsx`），以及 #20 已确认原型 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/prototype/files.js`、`ssh.css`。
- 本检出与 P04（终端 `t24y`，只写 `plugins/homecli/**`）共用。你**只写** `plugins/ssh/**`、`tests/e2e/ssh/**` 及 spec 中列出的其他 SSH 回归 spec 定位修改（`remaining.spec.ts`、`settings.spec.ts` 中仅 SSH 相关用例），只提交自己的路径（`git commit -- <paths>`）。共享工具中网关相关组件如在 `packages/workbench`（如 `SshHostGrants.tsx`）需要改，先告知 Lead。

## 读写范围与产物

- 可写业务范围 — `plugins/ssh/**`、SSH 相关 E2E spec。
- 预期产物 — 分支 `v001/remote` 上 P05 的提交；回执。

## 验收与验证

- 票内验收清单逐条满足；抽屉默认态文件列表比例 ≥75%（1280×800、抽屉 380–420px）写成 E2E 几何断言。删除全部裸 `<details>` 与按钮墙。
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

1. 读 topic 和 manifest，核对自身 `HC_TERMINAL_ID` 为 `t24z`，manifest 中 `t24z` 指向 `task01.md` 且为 `active`。
2. 先查回执路径，已有身份匹配的终稿只回告路径。
3. 完成后先写临时稿，核对身份后用不覆盖已有文件的方式发布终稿（如 `ln report.tmp report01.md && rm report.tmp`），格式见下。回执写明：① 提交 SHA 与关键改动文件；② 逐条对照原型/规格的完成情况（含未做与原因）；③ 实际跑过的定向单测命令与结果；④ 需 Lead 执行的 E2E spec 路径与用例名及视觉验收检查点；⑤ 遵循的 modern-web-guidance 规则；⑥ 未运行项。
4. 发布后 `hc send t24v "/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t24z/report01.md"`，然后等待 Lead 下一项派发。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t24z
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t24z/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t24z/report01.md
- 业务验收报告 — <原票同名 evidences 路径，或无>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

## 阻碍与接续

## Lead 验收

```

# task01.md 额度兜底接力（final-ssh）：补齐剩余 SSH 修复与 E2E 并收尾提交 v001/final-ssh

Lead 发布前已核对全部绝对路径可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/manifest.tsv
- terminal_address — t25k
- 身份核对 — 本机 `wta-ubuntu`、默认 `herdr-core`，worker 进程 `$HC_TERMINAL_ID` 应为 `t25k`
- 当前任务 — task01.md（须与 manifest 一致）
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25k/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25k/report01.md
- 业务票据和验收 — 额度兜底接力：final-ssh 收尾（`evidences/` 下同名报告由 Lead 唯一写入，worker 不改）
- Lead 回告方式 — `hc send t24v "<回执绝对路径>"`
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/final-ssh（分支 v001/final-ssh）
- 接续依据 — .agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25h/task01.md（Claude 5h 触顶交接，20 文件已在工作区）


## 目标与输入

前序执行者 `t25h`（Claude Sonnet 5.5）在 2026-12-02 00:28 触及 Claude 5 小时额度上限前，已在当前 worktree `/home/wta/projects/huhu/.agents/dev/worktree/final-ssh` 完成了 20 个文件的改动（大部分审查阻塞与视觉缺陷已改，仍在写单测和剩余 E2E）。按 `huhu-development.md` 额度兜底规则由你（Codex `gpt-6.2-sol xhigh`）无缝接力，沿用已有改动彻底收口。

先读原任务 `.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25h/task01.md`，再核查当前 `git status` 与 `git diff`：
1. 逐项核对原任务第 1–15 项（尤其检查：**第 1–4 项** `t251` 阻塞与非阻塞、**第 5–12 项** `pi` 视觉缺陷、以及 **第 13–15 项** 剩余 SSH E2E： 含 H4.3 弹出窗口  空白根因、、、）——把 `t25h` 尚未完成的部分全部补齐！
2. 特别注意 `t25h` 已改动了 `plugins/ssh/huhu-plugin.json`、`capabilities.ts`、`file-sessions.ts`、`index.ts` 与 `SshTerminalWindow.tsx`，请仔细核对改动是否干净、无破坏现有能力描述符契约，并确保所有 SSH 定向单测通过（每次一个文件，经 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`）：
   - `plugins/ssh/test/attached-files.test.tsx`
   - `plugins/ssh/test/connection-drawer.test.tsx`
   - `plugins/ssh/test/floating-menu.test.tsx`
   - `plugins/ssh/test/files-panel.test.tsx`
   - `plugins/ssh/test/ssh-panels.test.tsx`
   - `plugins/ssh/test/file-address.test.ts`
   - 及其他受 `file-sessions.ts`/`capabilities.ts` 影响的 `plugins/ssh/test/*.test.ts`。
3. 对改动文件运行 `oxfmt --check`、`oxlint -c oxlint.json`、`stylelint` 及 `check-ui-colors/css-layers/css-classes/css-ownership/css-duplicates`，修复任何报错或格式问题。
4. 在 `v001/final-ssh` 上干净提交，确保 `git status` 干净，写回执并 `hc send t24v`。

## 读写范围与产物

- 可写业务范围 — 仅 `plugins/ssh/**`、`tests/e2e/ssh/**`、`tests/e2e/workflows/ssh-workspaces.spec.ts`。
- 预期产物 — `v001/final-ssh` 分支提交与回执。

## 验收与验证

- 所有受影响 SSH 定向单测与局部静态/CSS 检查通过；`git status` 干净。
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

1. 读 topic 和 manifest，核对自身 `HC_TERMINAL_ID` 为 `t25k`，manifest 中 `t25k` 指向 `task01.md` 且为 `active`。
2. 先查回执路径，已有身份匹配的终稿只回告路径。
3. 完成后先写临时稿，核对身份后用不覆盖已有文件的方式发布终稿（如 `ln report.tmp report01.md && rm report.tmp`），格式见下。回执写明：① 提交 SHA 与关键改动文件；② 逐条对照原型/规格的完成情况（含未做与原因）；③ 实际跑过的定向单测命令与结果；④ 需 Lead 执行的 E2E spec 路径与用例名及视觉验收检查点；⑤ 遵循的 modern-web-guidance 规则；⑥ 未运行项。
4. 发布后 `hc send t24v "/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25k/report01.md"`，然后等待 Lead 下一项派发。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t25k
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25k/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25k/report01.md
- 业务验收报告 — <原票同名 evidences 路径，或无>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

## 阻碍与接续

## Lead 验收

```

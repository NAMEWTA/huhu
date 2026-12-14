# task02.md 复核 v001 整合修复提交（ff800458..e1da6fd4）

Lead 发布前已核对全部绝对路径可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/manifest.tsv
- terminal_address — t251
- 身份核对 — 本机 `wta-ubuntu`、默认 `herdr-core`，worker 进程 `$HC_TERMINAL_ID` 应为 `t251`
- 当前任务 — task02.md（须与 manifest 一致）
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/report02.md
- 业务票据和验收 — 无（独立复核）（`evidences/` 下同名报告由 Lead 唯一写入，worker 不改）
- Lead 回告方式 — `hc send t24v "<回执绝对路径>"`
- 工作目录 — /home/wta/projects/huhu（主检出 main@e1da6fd4，只读复核）
- 接续依据 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/task01.md 与 report01.md（初审 8 项阻塞）


## 目标与输入

按 `dev-review` 复核 `ff800458..e1da6fd4`（合并了 `v001/fix-core` 与 `v001/fix-ssh`），逐一核对你自己在 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/report01.md` 中提出的 **8 项阻塞缺陷** 与 **3 项非阻塞建议** 是否已彻底解决，且未引入新缺陷或回归。

参考回执：
- `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/report01.md`（你的初审报告）
- `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t252/report01.md`（`v001/fix-core` 修复回执：#1/#2/#6/#7/#8 + 清理 + a11y + E2E）
- `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t253/report01.md`（`v001/fix-ssh` 修复回执：#3/#4/#5 + FileAddressBar + SSH E2E）

## 读写范围与产物

- 可读范围 — 整个仓库（只读，不修改文件，不跑 build/test/E2E）
- 预期产物 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/report02.md`，逐条给出 8 项阻塞 + 3 项建议的复核结论（已解决 / 仍有缺口）及任何新发现。

## 验收与验证

- 用 `git diff ff800458..e1da6fd4` 与实际代码行号核验；给出明确的「可放行 / 仍有阻塞」结论。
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

1. 读 topic 和 manifest，核对自身 `HC_TERMINAL_ID` 为 `t251`，manifest 中 `t251` 指向 `task02.md` 且为 `active`。
2. 先查回执路径，已有身份匹配的终稿只回告路径。
3. 完成后先写临时稿，核对身份后用不覆盖已有文件的方式发布终稿（如 `ln report.tmp report02.md && rm report.tmp`），格式见下。回执写明：① 提交 SHA 与关键改动文件；② 逐条对照原型/规格的完成情况（含未做与原因）；③ 实际跑过的定向单测命令与结果；④ 需 Lead 执行的 E2E spec 路径与用例名及视觉验收检查点；⑤ 遵循的 modern-web-guidance 规则；⑥ 未运行项。
4. 发布后 `hc send t24v "/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/report02.md"`，然后等待 Lead 下一项派发。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t251
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/report02.md
- 业务验收报告 — <原票同名 evidences 路径，或无>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

## 阻碍与接续

## Lead 验收

```

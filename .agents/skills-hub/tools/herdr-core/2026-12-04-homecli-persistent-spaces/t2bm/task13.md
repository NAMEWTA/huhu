# task13.md 第四轮视觉：文件树选中行、变更栏标题与图谱模式切换

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bm
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bm
- 当前任务 — task13.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task13.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report13.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/05-pane-context.md；验收报告 /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/05-pane-context.md（Lead 唯一写入，worker 不改）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bm task13`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-views（分支 `hc/views`）
- 接续依据 — 同目录 task12.md / report12.md

## 目标与输入

第四轮视觉评审（整合头 `ef20331c`，23 状态重拍）：PASS 0 / P1 19 / P0 5，评审表 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r4/b1.md`–`b3.md`，并排图 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/pairs/`。stage3-notes、stage3-vault、stage3-vault-graph 三个 P0 按 spec §5.2 保留，不改。同轮 E2E：homecli 六个 spec 47 项全过，shell/acceptance/workbench-baseline 子集 22 过 1 跳过。逐张打开你负责的并排图核对。hc/core、hc/frame、hc/views 当前都指向 `ef20331c`。
你负责：
1. **stage3-files / files-dark**：共享文件树选中行按原型为左侧细强调线（原型 `shared-views.css`），不是沿底边的描边；键盘焦点表现另按原型。预览卡标题栏的返回箭头若原型没有则去掉（保留键盘返回）。文件区多出的刷新入口按原型收敛。
2. **stage3-changes**：右栏标题按原型为「变更」（与 t2bn 已把文件栏改为「文件」一致），栏内区块仍为「工作区变更」。
3. **stage3-graph**：「统一／并排」按原型放在差异卡片头部右侧；右侧文件列表默认形态按原型（列表或树以原型为准）。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — 共享文件树、变更、图谱、差异相关的 `packages/ui` 与 `plugins/homecli/src/ui/` 文件、样式与单测。
- 禁止改动 — 页头、页签、标签条、空态、弹窗、截图夹具（t2bn）；会话、窗格、菜单（t2bk）。不改其他检出。不运行 E2E 与截图。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/views` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

逐项给出修改位置与原型依据；定向单测与相关单包 tsc 通过；回执列出需 Lead 重跑与重拍的项。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task13/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report13.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/views`。
5. 回执先写临时稿 `report13.md.tmp`，核对后用不覆盖目标的方式发布为 `report13.md`（如 `ln report13.md.tmp report13.md && rm report13.md.tmp`）。
6. 发布后在终端输出 `DONE t2bm task13` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bm
- task — task13.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task13.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report13.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/05-pane-context.md
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

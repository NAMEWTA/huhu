# task12.md 合入整合头与第三轮视觉：变更与图谱面板

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bm
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bm
- 当前任务 — task12.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task12.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report12.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/05-pane-context.md；验收报告 /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/05-pane-context.md（Lead 唯一写入，worker 不改）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bm task12`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-views（分支 `hc/views`）
- 接续依据 — 同目录 task11.md / report11.md

## 目标与输入

A. **合并**：将 `hc/frame` 的整合头 `e89fb70b`（已含你的 `2810e9f7` 及之前的全部提交，加上 t2bn 的 v5 页头/页签/侧栏、t2bk 的菜单修复与 hc08 用例，整合说明见 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report10.md`）合入 `hc/views`，`git merge --no-ff`。`HomecliModule.tsx` 主区 JSX（liveTerminal / remote / 本机三个分支）冲突较大：保留 frame 的 `spaceHeader`、页签与主区结构，保留你的 UX10 启动器焦点归还、历史 toolKey 与审查树修复。合并后跑 workbench-motion、workspace-canvas、tool-exposure 定向单测与 homecli 单包 tsc。
B. 第三轮视觉评审（整合头 `e89fb70b`，23 个状态全部重拍）：PASS 0 / P1 17 / P0 6，评审表在 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r3/b1.md`、`b2.md`、`b3.md`，并排图在 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/pairs/`（左原型 v5，右 Linux Electron）。P0 中 stage3-notes、stage3-vault、stage3-vault-graph 属于 spec §5.2 定下的入口位置（笔记留在知识库、Vault 同步在「版本管理 → 同步」，原型只用走查工具把它们框在 Home CLI 内演示），不改。其余差异按 prototype-review「实现与原型不一致时先改实现」处理。逐张打开你负责的并排图核对，不只看评审文字。
你负责：
1. **stage3-changes**：原型「打开图谱」在分组头右端，而非独立一行；原型无「树形／列表」切换（若为既有功能，保留功能但按原型位置收进现有控件）；底部「提交…／刷新」按原型位置；差异卡片高度按原型。
2. **stage3-graph**：主标题字号按原型；「统一／并排」放在差异卡片头部右侧（原型位置）；文件区「树形／列表」同上处理。
3. **stage3-vault**：页面结构按 spec §5.2 保留「版本管理 → 同步」，但「打开图谱」的位置与差异卡片样式按原型同步对比区对齐。
C. 第 A 步合并完成后先提交，再做 B。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — 合并冲突涉及的文件；变更、图谱、Vault 同步差异相关的 `packages/ui`、`plugins/homecli/src/ui/`、`plugins/versioning/src/ui/sync/` 文件、样式与单测。
- 禁止改动 — 页头、页签、侧栏、空态、文件面板外框、`visual-stage3.spec.ts`（t2bn）；窗格头、离线提示、Space 菜单、会话与机器视图（t2bk）。不改其他检出。不运行 E2E 与截图。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/views` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

合并提交双亲正确；B 各项给出修改位置与原型依据（固定提交 URL）；定向单测与单包 tsc 通过；回执列出需 Lead 重跑的用例与重拍状态。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task12/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report12.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/views`。
5. 回执先写临时稿 `report12.md.tmp`，核对后用不覆盖目标的方式发布为 `report12.md`（如 `ln report12.md.tmp report12.md && rm report12.md.tmp`）。
6. 发布后在终端输出 `DONE t2bm task12` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bm
- task — task12.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task12.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report12.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/05-pane-context.md
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

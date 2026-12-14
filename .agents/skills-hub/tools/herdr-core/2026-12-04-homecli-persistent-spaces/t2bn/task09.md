# task09.md 页头、侧栏与页签改动的 E2E 回归

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bn
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bn
- 当前任务 — task09.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task09.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report09.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/08-integrated-acceptance.md；验收报告 无（Lead 唯一写入，worker 不改）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bn task09`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls（分支 `hc/frame`）
- 接续依据 — 同目录 task08.md / report08.md

## 目标与输入

Lead 在 `d2e9c01b` 上运行 E2E，日志与 error-context 在 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/frame-01/` 与 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/frame-01b/`。由你的第二批改动引入、需要修复的失败：
1. `tests/e2e/agents/homecli-machines.spec.ts:616` hc01 A1 :691 —— 页头 `.homecli-space-heading` 不再含「box · <路径>」，实际为「box/Space已连接同名项目新建会话<路径>main」。按 v5 页头结构更新断言（或实现），保持同样的检查意图：机器与目录可见。
2. `homecli-machines.spec.ts:1000` hc02 :1034 —— 侧栏 `/分离 HEAD · dac6aec/` 同时命中折叠按钮「收起 分离 HEAD · dac6aec 的会话」与检出按钮，严格模式失败。修断言或可访问名称（按 v5）。
3. `homecli-terminal-canvas.spec.ts:190` A6 :207 与 `homecli-workbench-tools.spec.ts:90` hc05 :129 —— 找不到 `getByTestId('space-session')` 的对应会话行。核查新侧栏是否默认折叠检出下的会话、改了 testid 或会话行不再渲染，按 v5 修复实现或测试。
4. `tests/e2e/shell.spec.ts:1559` :1699 —— `history-transcript` 内找不到 `history-locate`。查明是否由页签／页头改动引入并修复。
5. `homecli-workbench-tools.spec.ts:204` :248 —— 历史面板里的 `history-view` 点击超时。判断是否由你的页签改动引起；是则修，否则在回执说明，交 t2bm（其 task09 正处理 hc05 :175、:201）。
另有 3 项「Space 菜单项禁用，title 目标机未连接」（acceptance.spec.ts :2389、hc01 A16、canvas A16）已在 hc/core `bbba7f9f` 修复，不在本任务范围，忽略。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — 页头、页签、侧栏相关的 `plugins/homecli/src/ui/` 文件、样式、对应单测与上列 E2E spec。
- 禁止改动 — `SpaceActionsMenu.tsx` 的连接判断（t2bk 已修）；工具面板内部（t2bm）。不改其他检出。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/frame` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

五项各给出根因与修改位置；定向单测通过；回执列出需 Lead 重跑的 spec 与用例名。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task09/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report09.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/frame`。
5. 回执先写临时稿 `report09.md.tmp`，核对后用不覆盖目标的方式发布为 `report09.md`（如 `ln report09.md.tmp report09.md && rm report09.md.tmp`）。
6. 发布后在终端输出 `DONE t2bn task09` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task09.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task09.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report09.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

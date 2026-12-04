# task07.md hc04 外部 HC 终端归属、全部会话筛选分组与状态标记

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bk
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bk
- 当前任务 — task07.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task07.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report07.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/04-external-sessions.md；验收报告 /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/04-external-sessions.md（Lead 唯一写入，worker 不改）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bk task07`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core（分支 `hc/core`）
- 接续依据 — 同目录 task06.md / report06.md

## 目标与输入

基于整合提交 `2d112a32`（已含 hc01–03、hc06、hc09、hc10）实施 hc04：外部 `hc run` 会话的归属（同机唯一、核实的最深目录命中，否则进该机「未归类」；工作台会话按 hc03 回执归属）、同目录保存与「归入 Space」只移动该代进程、退出后的收起规则、A15 全部会话的搜索／状态／机器筛选与按优先级或 Space 分组、A18 四个优先级标题与会话行的统一状态标记（侧栏与窗格沿用）。复用 hc02 的规范 Git 公共目录与检出清单、hc03 的 `launchReceipt` 与 `HcMachines.matchingLaunch`。保留阶段二 `sessions.ts`／`terminal-bridge.ts` 的点查与 versioning 优化。界面以原型 v5 `model.js` 的 `resolveSpace`、`workbench.js` 的 `inboxView`、`index.html?view=sessions`、批注 `source/06-session-filter-grouping.png` 与 `source/09-session-state-markers.png` 为准。

注意：t2bm 同时在 `hc/views`（同一基线）实施 hc05（跨工作树分栏焦点与工具跟随），可能触及 `HomecliModule.tsx` 的焦点／工具状态部分；你避免大范围重排该文件，归属与会话列表逻辑尽量放在独立模块。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — `plugins/homecli/src/engine/` 中会话发现、归属、workbench-agents、sessions（保留阶段二点查）、能力描述，`plugins/homecli/src/ui/` 中会话列表、全部会话工具栏、未归类视图、状态标记组件与样式，`packages/ui/` 中如需新增的通用状态标记原语，`plugins/homecli/test/` 对应单测与夹具，`tests/e2e/agents/homecli-machines.spec.ts`（唯一写者），本票票据进度行。
- 禁止改动 — `homecli-terminal-canvas.spec.ts`、`homecli-workbench-tools.spec.ts`、`hc09-shared-file-tree.spec.ts`、`hc10-change-graph.spec.ts`；窗格焦点与工具跟随（hc05）；共享文件树与图谱本体；`terminal-bridge.ts` 的写入语义。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/core` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

票据五条验收条件逐项给出实现位置与验证方式；归属匹配（最深目录、等深冲突、前缀邻居、跨机同路径、嵌套仓库）、去重、退出收起、筛选与分组计数补定向单测并通过；桌面行为写入 `homecli-machines.spec.ts`，用例标题以 `hc04 ` 开头。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task07/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report07.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/core`。
5. 回执先写临时稿 `report07.md.tmp`，核对后用不覆盖目标的方式发布为 `report07.md`（如 `ln report07.md.tmp report07.md && rm report07.md.tmp`）。
6. 发布后在终端输出 `DONE t2bk task07` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task07.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task07.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report07.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/04-external-sessions.md
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

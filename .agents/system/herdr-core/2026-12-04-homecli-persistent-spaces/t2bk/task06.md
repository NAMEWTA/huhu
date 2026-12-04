# task06.md 整合：把 hc/controls 与 hc/views 并入 hc/core，接上收起全部视图

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bk
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bk
- 当前任务 — task06.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task06.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report06.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/08-integrated-acceptance.md（整合准备；01、06、09 的交叉点）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bk task06`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core（分支 `hc/core`）
- 接续依据 — 同目录 task05.md / report05.md

## 目标与输入

Lead 已在 controls 检出建立 `hc/integration`（= `hc/controls` 9e17d2bc + `hc/views` 5e1338d9，无冲突，提交 18806c0c）。请在 `hc/core` 执行 `git merge --no-ff hc/integration`，提交信息用中文（如「merge: 并入 hc06 终端控制与 hc09/hc10 共享视图」）。Lead 试合并的冲突文件：`plugins/homecli/src/ui/HomecliModule.tsx`、`TargetWorkspaceCanvas.tsx`、`WorkspaceFilesPanel.tsx`、`plugins/homecli/test/target-workspaces.test.ts`、`workbench-motion.test.tsx`。

解决原则：两侧行为都保留。
- hc06（controls）：× 只收起、`WorkspaceCloseDialog`、中断提示只在底栏、`requestCloseAllViews(space, from?)`、单写者。
- hc09/hc10（views）：`WorkspaceFilesPanel` 用共享树（逐目录加载、分页、截断），变更树与图谱入口。
- hc01–hc03（core）：Space 菜单、文件标题分支图标、`WorkspaceWorktrees`、所选检出标题、启动回执、「在此工作树启动」。参阅 t2bk/report02 的合并点说明、t2bn/report02「阻碍与接续」、t2bm/report02。

合并后：
1. **A16 接线。** 在 hc01 的 Space 菜单（`SpaceActionsMenu.tsx`）加「收起全部视图」菜单项，调用 `requestCloseAllViews(space, from)`，`from` 传触发元素以便取消归还焦点。文案以原型 v5 `space-menu.js` 为准。核对 `homecli-terminal-canvas.spec.ts` 中 A16 用例的定位与新菜单一致（hc06 用例当前点 `getByRole("button", {name: "收起全部视图"})`，若菜单项角色为 `menuitem`，改用例）。
2. **treeitem 选择器。** 按 t2bm/report02「阻碍与接续」更新 `homecli-machines.spec.ts` 中文件节点的定位（原行号 162、342、174 附近，按合并后实际位置）。同时检查 hc02/hc03 新用例里是否有文件节点点击需同步。
3. 加锁逐个运行受影响的单测文件（至少 `target-workspaces.test.ts`、`workbench-motion.test.tsx`、`workspace-lifecycle.test.ts`、`terminal-bridge.test.ts`、`project-worktrees.test.ts`、`launch-reconcile.test.ts`、`packages/ui/test/file-tree.test.tsx`），以及 `@huhu/plugin-homecli`、`@huhu/ui` 单包类型检查。

本任务授权你修改上述冲突文件、`SpaceActionsMenu.tsx`、`homecli-terminal-canvas.spec.ts` 中 A16 用例，以及 `homecli-machines.spec.ts`。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — 合并涉及的全部文件（仅解决冲突与接线所需），`SpaceActionsMenu.tsx`，`homecli-terminal-canvas.spec.ts` 的 A16 用例，`homecli-machines.spec.ts`。
- 禁止改动 — 与合并无关的重构；不改 `hc/views`、`hc/controls`、`hc/integration` 分支本身。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/core` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

合并提交双亲正确、工作区干净；冲突逐文件说明取舍；A16 接线；单测与类型检查结果；回执列出 Lead 需运行的整合 E2E（homecli-machines、homecli-terminal-canvas、hc09、hc10、homecli-workbench-tools、shell 中 homecli 相关用例）。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task06/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report06.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/core`。
5. 回执先写临时稿 `report06.md.tmp`，核对后用不覆盖目标的方式发布为 `report06.md`（如 `ln report06.md.tmp report06.md && rm report06.md.tmp`）。
6. 发布后在终端输出 `DONE t2bk task06` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task06.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task06.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report06.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

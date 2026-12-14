# task04.md 整合提交 2d112a32 的五项回归

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bn
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bn
- 当前任务 — task04.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task04.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report04.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/08-integrated-acceptance.md（整合回归；涉及 02、06、09）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bn task04`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls（分支 `hc/int-fix`）
- 接续依据 — 同目录 task03.md / report03.md

## 目标与输入

Lead 已在本检出新建分支 `hc/int-fix`（起点为整合提交 `2d112a32` = hc/core 的 hc01–03 + hc/controls 的 hc06 + hc/views 的 hc09/hc10，合并由 t2bk 完成，见 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report06.md`）。在该提交上运行五个 homecli spec：29 通过、5 失败，各分支单独运行时均通过，因此是合并后的交互回归。日志与 error-context 在 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-01/`。
1. `hc09-shared-file-tree.spec.ts:30` A10 Home CLI — 工作区文件树中 `[data-item-path="source/nested/"]` 的 treeitem 不存在。
2. `homecli-machines.spec.ts:894` hc02 文件标题工作树入口 — 「工作区文件」中找不到 `treeitem` readme.txt。1 与 2 可能同源：合并后的 `WorkspaceFilesPanel.tsx`（共享 `DirectoryFileTree` + 所选检出作用域）未加载或未渲染根目录内容。
3. `homecli-terminal-canvas.spec.ts:30`「#19 08 跨 Tab 中心交换…」— 布局多出 `pane-space-…` 叶子，sessionId 不符。
4. `homecli-terminal-canvas.spec.ts:136` A6 — 出现两个 `workspace-pane-close`，其中一个属于「· 空分栏」。
5. `homecli-terminal-canvas.spec.ts:209` A16 — 确认文案为「3 个标签」，期望 2。
3–5 可能同源：hc02/hc03 的「默认布局含空占位标签／在此工作树启动」与 hc06 的布局、收起逻辑叠加，多出一个空占位标签或分栏，并计入标签数。
请按原型 v5 判断占位标签是否应存在、是否计入收起数量、启动第一个终端后是否应被替换，然后修产品，并补定向单测。只有在确认原型要求时才改用例期望，回执写明依据。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — `plugins/homecli/src/ui/`（HomecliModule、TargetWorkspaceCanvas、WorkspaceCanvas、WorkspaceFilesPanel、WorkspaceWorktrees 及相关）、`plugins/homecli/src/engine/workspace-layout.ts` 与 `target-workspaces.ts` 的布局部分、`packages/ui` 的 DirectoryFileTree（如需）、对应单测、上述三个 spec 中失败用例。
- 禁止改动 — 会话发现与归属、全部会话工具栏（hc04，t2bk 正在 hc/core 实施）；焦点与工具跟随（hc05，t2bm 正在 hc/views 实施）。只做修复，不做重构，便于 Lead 再合并到两条分支。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/int-fix` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

五项各给根因、修改位置与是否产品缺陷；补定向单测；提交到 `hc/int-fix`，工作区干净；回执列出需 Lead 重跑的用例。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task04/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report04.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/int-fix`。
5. 回执先写临时稿 `report04.md.tmp`，核对后用不覆盖目标的方式发布为 `report04.md`（如 `ln report04.md.tmp report04.md && rm report04.md.tmp`）。
6. 发布后在终端输出 `DONE t2bn task04` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task04.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task04.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report04.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

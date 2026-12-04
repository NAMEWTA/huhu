# task02.md hc09 收尾（笔记接入、锁文件、选择器）与 hc10 共享变更图谱

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bm
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bm
- 当前任务 — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report02.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/09-shared-file-tree.md 与 /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/10-shared-change-graph.md；验收报告 /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/09-shared-file-tree.md、/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/10-shared-change-graph.md（Lead 唯一写入，worker 不改）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bm task02`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-views（分支 `hc/views`）
- 接续依据 — 同目录 task01.md / report01.md

## 目标与输入

分两步，各自提交。

**第一步：hc09 收尾。** 授权你修改 `packages/editor/src/vendor/open-knowledge/app/src/components/` 中笔记资源树接入共享文件树所需的文件，以及根 `pnpm-lock.yaml` 中 `@huhu/ui` 新依赖声明对应的条目（只改该包条目，不升级其他依赖；不运行 `pnpm install` 全量安装，锁文件可用你草案中的条目或 `pnpm install --lockfile-only --filter @huhu/ui` 加锁生成，生成后核对 diff 只涉及该包）。应用草案 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task01/待授权的笔记接入与锁文件.patch` 并验证。同时把文件节点改为 `treeitem` 后受影响的选择器更新到 `tests/e2e/shell.spec.ts` 与 `tests/e2e/agents/homecli-workbench-tools.spec.ts`（你是后者唯一写者；shell.spec.ts 本步授权）。`homecli-machines.spec.ts` 属 hc/core，不改，在回执列出需要更改的行号与新选择器，由 Lead 合并时处理。Lead 已在本检出构建 vendor 类型，单包 `tsc` 现可正常检查，请对 `@huhu/ui`、`@huhu/plugin-homecli`、`@huhu/plugin-ssh`、版本管理与 editor 包（改动的）逐个加锁检查。

**第二步：实施 hc10**（Orca Changed → Graph 图谱，工作区与 Vault 同步两入口）。按票据实施范围复刻 `temp/sources` 中 Orca 的固定提交实现（如未克隆，先在 `temp/sources` 浅克隆并在回执写固定提交 URL），图谱放共享 UI，继续使用 `ReviewDiff`，以确认原型 v5 的版式和文案为准。只在现有读接口缺父 ID、refs 或版本内容处补数据，不改变提交、预览、拉取、推送、冲突的权限与确认。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — `packages/ui/` 文件树、变更树、图谱与差异组件及样式，第一步授权的 editor vendor 组件与锁文件条目，`plugins/homecli/src/` 中文件／变更面板与 Git 读接口，`plugins/versioning/`（或版本管理实际所在包）的同步预览与读接口，`plugins/ssh/` 文件树接入，对应单测，`tests/e2e/agents/hc09-shared-file-tree.spec.ts`、`tests/e2e/agents/homecli-workbench-tools.spec.ts`（唯一写者）、新建 `tests/e2e/agents/hc10-change-graph.spec.ts`、第一步授权的 `tests/e2e/shell.spec.ts` 选择器，两张票据进度行。
- 禁止改动 — Space／机器行与 Space 菜单、worktree 工具（hc01/hc02，hc/core）、窗格关闭与终止（hc06，hc/controls）；`homecli-machines.spec.ts`、`homecli-terminal-canvas.spec.ts`。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/views` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

第一步：笔记资源树走共享渲染且保留菜单、拖放、保护规则与重定位；锁文件只增该包条目；选择器同步。第二步：票据验收条件逐项给出实现位置与验证方式；泳道布局、refs 归类、父提交跳转、ahead/behind 计算与浏览无副作用等补定向单测并通过；桌面行为写入 `hc10-change-graph.spec.ts`，用例标题以 `hc10 ` 开头。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task02/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report02.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/views`。
5. 回执先写临时稿 `report02.md.tmp`，核对后用不覆盖目标的方式发布为 `report02.md`（如 `ln report02.md.tmp report02.md && rm report02.md.tmp`）。
6. 发布后在终端输出 `DONE t2bm task02` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bm
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report02.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/09-shared-file-tree.md、/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/10-shared-change-graph.md
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

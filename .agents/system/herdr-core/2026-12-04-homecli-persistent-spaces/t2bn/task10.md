# task10.md 整合 hc/core 与 hc/views 到 hc/frame

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bn
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bn
- 当前任务 — task10.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task10.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report10.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/08-integrated-acceptance.md；验收报告 无（Lead 唯一写入，worker 不改）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bn task10`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls（分支 `hc/frame`）
- 接续依据 — 同目录 task09.md / report09.md

## 目标与输入

在 hc/frame（`b4ca822f`）上依次合入：
1. `hc/core` 的 `bbba7f9f`（t2bk Space 菜单来源判断修复，见 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report11.md`）。
2. `hc/views` 的 `2810e9f7`（t2bm 工具面板主区图谱、ReviewDiff、文件卡片、Vault 差异、hc05 和历史定位引擎修复，见 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report09.md`、`report10.md`）。t2bm 预检的重叠：`HomecliModule.tsx`、`WorkbenchPalette.tsx`、`workbench-motion.test.tsx`、`homecli-workbench-tools.spec.ts`。保留你的页头、页签（终端/文件/变更/历史）、侧栏与可访问面板名，也保留 t2bm 的主区图谱、历史请求核对与审查树定位；两边测试都保留并对齐到合并后的界面。
使用普通双亲合并（`git merge --no-ff`），合并提交信息用中文并以 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` 结尾不需要，按你的惯例即可。
3. 同步 `tests/e2e/visual-stage3.spec.ts` 中 changes 工具夹具：查询树名改为「未提交变更」，截图等待条件覆盖图谱详情差异卡片与同步页首个真实差异（t2bm report09 已说明）。
合并后：依次运行 `plugins/homecli/test/workbench-motion.test.tsx`、`plugins/homecli/test/workspace-canvas.test.tsx`、`plugins/homecli/test/tool-exposure.test.ts`、`packages/ui/test/commit-graph.test.ts`、`packages/ui/test/file-tree.test.tsx`、`packages/ui/test/terminal-view.test.tsx` 定向单测（每次一个文件、加锁），以及 `@huhu/ui`、`@huhu/plugin-homecli`、`@huhu/plugin-versioning` 的单包 tsc。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — 合并冲突涉及的所有文件；`tests/e2e/visual-stage3.spec.ts`。
- 禁止改动 — 不改其他检出；不运行 E2E 与截图。t2bm 正在 hc/views 上修 hc05 审查树和 UX10 焦点，其后续提交由 Lead 再合入。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/frame` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

合并提交双亲正确、工作区干净；定向单测与三包 tsc 通过；回执列出冲突文件与取舍。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task10/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report10.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/frame`。
5. 回执先写临时稿 `report10.md.tmp`，核对后用不覆盖目标的方式发布为 `report10.md`（如 `ln report10.md.tmp report10.md && rm report10.md.tmp`）。
6. 发布后在终端输出 `DONE t2bn task10` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task10.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task10.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report10.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

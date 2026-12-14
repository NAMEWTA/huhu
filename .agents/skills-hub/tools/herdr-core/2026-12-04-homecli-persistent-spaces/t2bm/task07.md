# task07.md 合并 hc/core 到 hc/views，并补 Vault 同步选中项恢复

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bm
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bm
- 当前任务 — task07.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task07.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report07.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/05-pane-context.md（整合）；验收报告 /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/05-pane-context.md（Lead 唯一写入，worker 不改）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bm task07`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-views（分支 `hc/views`）
- 接续依据 — 同目录 task06.md / report06.md

## 目标与输入

两步，各自提交。

**第一步：合并。** 在 `hc/views`（54182390）执行 `git merge --no-ff hc/core`。`hc/core` 为 `bb0d1cde`，含 hc04 外部会话归属／全部会话／状态标记、hc07 断线重连／检测与更新，以及 `hc/int-fix` 的整合回归修复、零标签空 Space、文件面板 Esc 和视觉采集 spec。合并提交信息用中文。Lead 试合并时的冲突文件：`plugins/homecli/src/engine/index.ts`、`target-workspace-capabilities.ts`、`target-workspaces.ts`、`plugins/homecli/src/ui/HomecliModule.tsx`、`TargetWorkspaceCanvas.tsx`、`plugins/homecli/test/target-workspaces.test.ts`、`workbench-motion.test.tsx`。两侧行为都保留：你的 hc05 焦点与工具作用域；hc04/hc07 的归属、离线 try/catch、撤销旧流、检测更新；int-fix 的零标签后备（`{ tabs: [] }`，不再用 `emptyLayout`）。合并后加锁逐个运行受影响的单测，并对 `@huhu/plugin-homecli`、`@huhu/ui` 做单包类型检查。

**第二步：Vault 同步对比选中项恢复。** 授权修改 `plugins/versioning/src/ui/`（`VersioningModule.tsx`、`sync/SyncPage.tsx` 等同步入口）及其定向测试。按 Vault 与同步配置保留当前子页、对比预览、分组和选中文件，切回时不重建，桌面用例写入 `homecli-workbench-tools.spec.ts`（标题以 `hc05 ` 开头）。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — 合并涉及的文件；第二步授权的 `plugins/versioning/src/ui/` 与 `plugins/versioning/test/`；`tests/e2e/agents/homecli-workbench-tools.spec.ts`、`homecli-terminal-canvas.spec.ts`。
- 禁止改动 — 与合并无关的重构；`hc/core` 分支本身（t2bk 不在其上工作，Lead 在你完成后把 hc/core 快进到你的提交）。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/views` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

合并提交的双亲正确，逐文件说明冲突取舍，单测与类型检查通过；第二步给出实现位置和定向单测；回执列出 Lead 要运行的 E2E。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task07/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report07.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/views`。
5. 回执先写临时稿 `report07.md.tmp`，核对后用不覆盖目标的方式发布为 `report07.md`（如 `ln report07.md.tmp report07.md && rm report07.md.tmp`）。
6. 发布后在终端输出 `DONE t2bm task07` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bm
- task — task07.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task07.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report07.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/05-pane-context.md
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

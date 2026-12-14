# task02.md hc01 遗留 E2E 修复与 hc02 同一 Git 项目的工作树

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bk
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bk
- 当前任务 — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report02.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/02-project-worktrees.md；验收报告 /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/02-project-worktrees.md（Lead 唯一写入，worker 不改）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bk task02`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core（分支 `hc/core`）
- 接续依据 — 同目录 task01.md / report01.md

## 目标与输入

分两步，各自提交。

**第一步：hc01 遗留（先做、单独提交）。** Lead 在 `ca940b3f` 上构建后运行 `tests/e2e/agents/homecli-machines.spec.ts`，12 通过、2 失败，日志与 error-context（含页面快照、trace）在 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-01/`（`e2e.log`、`test-results/*/error-context.md`、`trace.zip`）：
1. :66「homecli 停用 SSH 后添加 HC machine 并在断线后重挂原终端」— :78 `dialog("机器管理").getByTestId("homecli-machine-entry").filter({has: summary "本机"}).locator("summary").click()` 超时。
2. :150「homecli 同路径双机各自预览、探测 CLI、启动和提交，移除 worktree 前确认影响」— :197 右键 box Space 后 `getByRole("button", {name: "新建 Worktree", exact: true})` 超时。
按页面快照判断是实现缺陷还是用例仍用旧入口，按原型 v5 修正产品或用例（不得为通过而削弱断言）。同时把回执列出的两处过期规格同步到新入口：`tests/e2e/workflows/acceptance.spec.ts:2397`（Space 改名／删除改走「的 Space 操作」菜单）与 `tests/e2e/visual-audit.spec.ts:742`（机器截图改走「机器管理」）。这两个文件本步授权你修改。

**第二步：实施 hc02**（票据见上）。同一 Git 项目的主工作树与关联检出收进一个 Space；本机与远端识别项目、列举工作树，从侧栏 Space 菜单（hc01 已有）与文件工具标题栏分支图标（A13）打开、创建、移除检出；移除沿用既有影响预览。注意 hc09（另一 worker，`hc/views`）在重做共享文件树，文件面板标题栏入口只加分支图标与工作树工具接线，不改文件树本体；若必须触及 `plugins/homecli/src/ui/` 下文件树组件，在回执写明改了哪几行以便 Lead 合并。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — `plugins/homecli/src/engine/` 中 worktree、target-workspaces、spaces 及能力描述相关文件，`plugins/homecli/src/ui/` 中 Space 侧栏、Space 菜单、worktree 工具与文件标题栏入口，`plugins/homecli/test/` 对应单测与夹具，`tests/e2e/agents/homecli-machines.spec.ts`（你是唯一写者），第一步列出的两处过期规格，本票票据进度行。
- 禁止改动 — `homecli-terminal-canvas.spec.ts`（hc/controls）、`homecli-workbench-tools.spec.ts`（hc/views）、共享文件树与 change graph 本体（hc09/hc10）、窗格关闭与终止确认（hc06）。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/core` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

第一步：两项失败用例在代码层面修正并说明根因；两处过期规格同步。第二步：票据五条验收条件逐项给出实现位置与验证方式；引擎语义（项目识别、worktree 列举、同名分支跨项目独立、detached HEAD、移除取消无副作用）补定向单测并通过；桌面行为写入 `homecli-machines.spec.ts`，新用例标题以 `hc02 ` 开头，供 Lead 用 `-g` 选中。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task02/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report02.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/core`。
5. 回执先写临时稿 `report02.md.tmp`，核对后用不覆盖目标的方式发布为 `report02.md`（如 `ln report02.md.tmp report02.md && rm report02.md.tmp`）。
6. 发布后在终端输出 `DONE t2bk task02` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report02.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/02-project-worktrees.md
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

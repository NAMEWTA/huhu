# task03.md hc03 在所选工作树可靠地启动 Agent CLI 或 Shell

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bk
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bk
- 当前任务 — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report03.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/03-checkout-launch.md；验收报告 /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/03-checkout-launch.md（Lead 唯一写入，worker 不改）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bk task03`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core（分支 `hc/core`）
- 接续依据 — 同目录 task02.md / report02.md

## 目标与输入

实施 hc03（A2 启动、A7 重试与失败、A8 模板）。在 hc02 的 `WorktreeLocation`／规范 Git 公共目录基础上，本机与目标机启动绑定发起 Space 与启动检出，交付可核对的受管进程回执（机器、Core、地址、代次、Space、检出），供 hc04 外部会话归属与 hc05 窗格定位复用。保留现有 CLI 的模型、推理强度、追加参数、快速模式、模板与启动环境授权；双击、重试、布局写冲突与响应超时取回原回执不再新建进程，无法核实显示「待核对」；默认 Shell 与 Agent 同一选择器，目标机程序或目录缺失给出原因。界面以原型 v5 的 `launchForm`（`actions.js`）「启动第一个会话」「新建分栏」为准。

注意：Lead 的 hc02 E2E 尚在排队，若失败会在下一任务给出修复项；本任务只做 hc03，不要等待。共享文件树（hc09）与窗格关闭（hc06）在其他分支，整合由 Lead 负责，避免大范围重排 `HomecliModule.tsx`、`WorkspaceFilesPanel.tsx`。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — `plugins/homecli/src/engine/` 中启动、回执、launch-binding、target-workspaces、sessions（仅启动目录与回执相关，保留阶段二点查）、能力描述，`plugins/homecli/src/ui/` 中启动菜单与表单、空检出启动入口，`plugins/homecli/test/` 对应单测与夹具，`tests/e2e/agents/homecli-machines.spec.ts`（唯一写者），本票票据进度行。
- 禁止改动 — `homecli-terminal-canvas.spec.ts`（hc/controls）、`homecli-workbench-tools.spec.ts`（hc/views）、共享文件树与图谱本体（hc09/hc10）、窗格关闭与终止确认（hc06）、`terminal-bridge.ts`。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/core` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

票据三条验收条件逐项给出实现位置与验证方式；回执幂等、超时与冲突取回、待核对、零新增等引擎语义补定向单测并通过；桌面行为写入 `homecli-machines.spec.ts`，新用例标题以 `hc03 ` 开头。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task03/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report03.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/core`。
5. 回执先写临时稿 `report03.md.tmp`，核对后用不覆盖目标的方式发布为 `report03.md`（如 `ln report03.md.tmp report03.md && rm report03.md.tmp`）。
6. 发布后在终端输出 `DONE t2bk task03` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report03.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/03-checkout-launch.md
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

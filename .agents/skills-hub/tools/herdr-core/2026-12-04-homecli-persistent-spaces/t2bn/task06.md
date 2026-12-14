# task06.md 临时 Core 收尾缺口与阶段三视觉对照采集

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bn
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bn
- 当前任务 — task06.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task06.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report06.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/08-integrated-acceptance.md（候选验收准备）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bn task06`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls（分支 `hc/int-fix`）
- 接续依据 — 同目录 task05.md / report05.md

## 目标与输入

两步，各自提交到 `hc/int-fix`。

**第一步：临时 Core 收尾缺口。** Lead 在 `b8782080` 上用 `-g 'homecli|Agent 文件面板|ACC-AG|同步：|UX10'` 运行 `tests/e2e/shell.spec.ts`、`tests/e2e/workflows/workbench-baseline.spec.ts`、`tests/e2e/workflows/acceptance.spec.ts`。23 项全部通过，但运行后仍多出 3 组 `hc-serve-*`/`hc-hold-*`，其 `HUHU_VAULT` 为 `/tmp/huhu-e2e-*`。日志在 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-03b/`。用代码阅读与 `e2e.log` 中的用例顺序定位，哪些用例或 helper 启动了 homecli Core 却不经 `stopVaultCore`/`closeHomecliFixture` 收尾，例如直接 `electron.launch`、重启 Electron、自建 Vault。修复后不要自行运行 E2E（根 AGENTS.md：实施者 E2E 只写不跑）；在回执列出需 Lead 单独运行以核对单元数的用例名，Lead 运行并比较修前修后单元数。

**第二步：阶段三视觉对照采集。** 仿照阶段一的工具（`/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/` 中的 `proto-capture.mjs`、`pair.mjs`、`states.md`，以及仓库的 `tests/e2e/visual-stage1.spec.ts`）准备阶段三：
- 在仓库新增 `tests/e2e/visual-stage3.spec.ts`，由 `HUHU_SHOTS_DIR` 开关控制，每个状态输出 `<id>.app.png`（1280×800，亮色为主，关键视图加 `-dark`）。
- 在 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/` 写 `states.md`、`proto-capture.mjs`（打开原型 v5 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/index.html?view=…` 并操作到同一状态，输出 `<id>.proto.png`）和 `pair.mjs`（拼成压缩 JPEG）。这三个文件不进仓库。
- 状态覆盖原型 v5 的各视图：`machines`、`space-menu`、`remote-menu`、`files`、`changes`、`graph`、`vault`、`vault-graph`、`notes`、`sessions`、`hc-check`，以及工作台主画面、空 Space 与「视图已收起」、新建会话表单、终止确认、全部收起确认、未归类、离线／重连。
- hc04（全部会话、状态标记、未归类）和 hc07（离线／重连、检测与更新）在 `hc/core` 上尚未并入本分支，用 `git show hc/core:<路径>` 读取其组件与可访问名称来编写定位。这些状态在本分支跑不通是预期的，在回执中标出。
- 只写不跑截图：视觉截图由 Lead 在最终整合版本上运行。可以运行 `node --check` 和对 spec 做 `tsc`／oxlint 检查。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — `tests/e2e/` 中 helper 与相关 spec 的收尾路径，新增 `tests/e2e/visual-stage3.spec.ts`，`temp/dev/2026-12-03-homecli-persistent-spaces/visual/` 下的工具脚本。
- 禁止改动 — 产品代码（除非第一步定位到产品退出路径确实漏停 Core，此时在回执中说明）；其他分支。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/int-fix` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

第一步：给出泄漏的用例和 helper、修复位置，以及单用例修前修后的单元数。第二步：列出状态清单，写明每个状态对应的原型 view 与应用入口，标注依赖 hc04/hc07 的状态，并给出 Lead 运行命令。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task06/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report06.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/int-fix`。
5. 回执先写临时稿 `report06.md.tmp`，核对后用不覆盖目标的方式发布为 `report06.md`（如 `ln report06.md.tmp report06.md && rm report06.md.tmp`）。
6. 发布后在终端输出 `DONE t2bn task06` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task06.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task06.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report06.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

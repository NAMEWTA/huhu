# task08.md 原型 v5 视觉对齐（第二批：Home CLI 框架与截图夹具）

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bn
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bn
- 当前任务 — task08.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task08.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report08.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/08-integrated-acceptance.md（视觉对照）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bn task08`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls（分支 `hc/frame`）
- 接续依据 — 同目录 task07.md / report07.md

## 目标与输入

用户已确认 v5，并要求「实现与原型不一致时先改实现」。依据如下：`/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r2/b1.md`–`b3.md` 的 pi 评审（23 个状态，PASS 0 / P1 10 / P0 13）、`/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/pairs/` 的并排图、原型 v5 源码 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（固定提交 9489bc4d），以及规格 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`。已裁定不改的有：Vault 同步对比仍放在「版本管理 → 同步」（规格 §5.2 的入口），笔记仍在知识库模块，原型把它们放进 Home CLI 只是演示框架。Huhu 外壳（模块栏、顶部标签、状态栏）不计。示例数据差异不计。三位 worker 并行分区：t2bn 负责 Home CLI 框架（页头、视图页签、侧栏）与截图夹具；t2bm 负责工具面板（文件、变更、图谱）；t2bk 负责机器、会话、未归类与离线。不要越区修改。

Lead 在本检出新建分支 `hc/frame`，起点 `d7905506`（hc/core，含全部 10 票、整合修复与 t2bk 第一批视觉对齐）。

**第一步：Home CLI 框架**，以原型 `workbench.js`、`workbench.css` 为准：
1. **页头。** 面包屑「本机 / Space」，大号项目标题；元数据行为目录图标、所选检出路径、分支图标与分支名；右上为连接状态、主题色主按钮「＋ 新建会话」和「…」菜单。保留 hc02 的所选检出标题规则与 hc01 的 Space 菜单。
2. **视图页签。** 用「终端／文件／变更／历史」页签（下划线选中态）替代现在右上的英文 Files、Changes 与历史按钮。文件、变更、历史仍以右侧辅助栏打开（原型 files 视图是双窗格加右侧文件栏）。所有 E2E 中 `getByRole("button", { name: "Files" | "Changes" | "历史" })` 的定位同步更新，用 `rg` 全仓查找。
3. **侧栏。** 顶部是「全部会话」入口，然后是「机器与 Space」分区：机器行带连接状态和「＋」；Space 行带会话计数；展开后依次是检出（主工作树／worktree 标记）与会话；机器下有「未归类 · N」；底部固定「机器管理」。现在的「Spaces」与独立「Agents」两段式按原型合并。保留 hc04 的全部会话视图与状态标记，以及 hc01 的分色。
4. 空 Space 的首会话入口与页头「新建会话」并存时，文案和层级按原型 `stage3-empty`。

**第二步：截图夹具**（`tests/e2e/visual-stage3.spec.ts`）：
- workbench、workbench-dark、parked、terminate、close-all 截图前，打开文件栏并选中原型同一文件（原型这些状态都展开着右侧文件栏）。
- empty 等「检查宿主」结束后再拍。
- graph、vault-graph、vault、notes 等「正在读取…」「加载中…」消失后再拍。
- 同步更新 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/states.md`。

第一步改产品并补定向单测；不运行 E2E 和截图，回执里列出需 Lead 重跑的 E2E。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — `plugins/homecli/src/ui/` 中的 HomecliModule 页头与页签、WorkbenchSpaces、WorkbenchAgentTree、侧栏相关组件和样式，`tests/e2e/` 中受页签与侧栏定位影响的行，`tests/e2e/visual-stage3.spec.ts`，`temp/dev/.../visual/states.md`。
- 禁止改动 — 工具面板内部（文件、变更、图谱，归 t2bm）；机器管理、全部会话列表、未归类视图、离线提示（归 t2bk）；引擎语义。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/frame` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

逐项给出修改位置与原型依据（文件与行号）；定向单测与 homecli 单包类型检查通过；回执列出受影响的 E2E 与需重拍的视觉状态。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task08/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report08.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/frame`。
5. 回执先写临时稿 `report08.md.tmp`，核对后用不覆盖目标的方式发布为 `report08.md`（如 `ln report08.md.tmp report08.md && rm report08.md.tmp`）。
6. 发布后在终端输出 `DONE t2bn task08` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task08.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task08.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report08.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

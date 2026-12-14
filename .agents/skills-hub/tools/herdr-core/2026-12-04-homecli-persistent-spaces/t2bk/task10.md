# task10.md 原型 v5 视觉对齐（第二批：机器、会话、未归类与离线）

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bk
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bk
- 当前任务 — task10.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task10.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report10.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/08-integrated-acceptance.md（视觉对照；涉及 04、07）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bk task10`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core（分支 `hc/core`）
- 接续依据 — 同目录 task09.md / report09.md

## 目标与输入

用户已确认 v5，并要求「实现与原型不一致时先改实现」。依据如下：`/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r2/b1.md`–`b3.md` 的 pi 评审（23 个状态，PASS 0 / P1 10 / P0 13）、`/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/pairs/` 的并排图、原型 v5 源码 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（固定提交 9489bc4d），以及规格 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`。已裁定不改的有：Vault 同步对比仍放在「版本管理 → 同步」（规格 §5.2 的入口），笔记仍在知识库模块，原型把它们放进 Home CLI 只是演示框架。Huhu 外壳（模块栏、顶部标签、状态栏）不计。示例数据差异不计。三位 worker 并行分区：t2bn 负责 Home CLI 框架（页头、视图页签、侧栏）与截图夹具；t2bm 负责工具面板（文件、变更、图谱）；t2bk 负责机器、会话、未归类与离线。不要越区修改。

`hc/core` 当前为 `d7905506`（Lead 已把 hc/views a344f3d2 并入你的 48863e6d）。本批：
1. **stage3-machines：** 状态文案按规格 §5.4 改为「已连接／未连接／连接失败／连接中」，不用「离线」。点的样式：绿实点、灰空心点、红点带横线、虚线圈。展开行用原型底色高亮。实机多出的一排操作按原型收拢，失败行的「重试连接」与未连接远端的「连接」放到行尾图标。登录、指纹、检测与更新、管理登记仍在展开详情里。
2. **stage3-unclassified：** 标题层级按原型；补上「外部发现」层级标识和每行右侧的进入箭头。
3. **stage3-offline：** 原型在终端窗格里保留上次的会话画面，外加离线提示和「重新连接」。实机现在卸载终端，换成居中的「待核对」占位。改为保留最后一帧终端内容（只读、不可输入）并叠加离线状态。hc07「撤销旧流、拒绝旧输入」的语义不变。
4. **stage3-reconnected：** 窗格状态点的位置与文案按原型（左侧点加状态文字）。
5. **stage3-sessions：** 全部会话的标题层级，以及行图标按 provider 显示（不要都用通用终端图标）。搜索框焦点描边只在获得焦点时出现，截图时不要默认聚焦，或按原型处理初始焦点。
「全部会话」入口移到侧栏顶部归 t2bn，你不做。改产品并补定向单测，同步受影响的 `homecli-machines.spec.ts` 定位，不运行 E2E 和截图。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — `plugins/homecli/src/ui/` 中的 HcMachinesDialog、HcUpdateControl、SessionBrowser、SessionMarker、未归类视图、MachineOfflineNotice、LiveWorkspaceTerminal、TargetWorkspaceCanvas 的离线部分与样式，`packages/ui` 的 TerminalView（仅在保留最后一帧时需要），对应单测，以及 `homecli-machines.spec.ts`。
- 禁止改动 — 页头、视图页签与侧栏结构（t2bn）；工具面板（t2bm）。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/core` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

逐项给出修改位置与原型依据；定向单测与类型检查通过；回执列出受影响的 E2E 与需重拍的视觉状态。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task10/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report10.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/core`。
5. 回执先写临时稿 `report10.md.tmp`，核对后用不覆盖目标的方式发布为 `report10.md`（如 `ln report10.md.tmp report10.md && rm report10.md.tmp`）。
6. 发布后在终端输出 `DONE t2bk task10` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task10.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task10.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report10.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

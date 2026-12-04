# task09.md hc05 余下两项与原型 v5 视觉对齐（第二批：工具面板）

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bm
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bm
- 当前任务 — task09.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task09.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report09.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/05-pane-context.md 与 /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/08-integrated-acceptance.md（视觉对照；涉及 09、10）；验收报告 /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/05-pane-context.md（Lead 唯一写入，worker 不改）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bm task09`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-views（分支 `hc/views`）
- 接续依据 — 同目录 task08.md / report08.md

## 目标与输入

你刚做过上下文压缩，先读 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report08.md` 及其 Lead 验收节恢复现场。分三步，各自提交。

**第一步：同步基线。** 在 `hc/views`（ccb20fd0）执行 `git merge --no-ff hc/core`。hc/core 现为 `d7905506`，含 t2bk 第一批视觉对齐：启动表单、Space 菜单、机器管理、终止与收起确认、已收起提示、TerminalView 搜索按钮。解决冲突时两侧都保留。

**第二步：hc05 余下两项。** Lead 在 `ccb20fd0` 上运行 `homecli-workbench-tools.spec.ts`：3 通过、2 失败，日志在 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bm-08/`。
- :90 已越过搜索步骤，停在 :175，`review-panel` 里找不到 `review-file` same.md。会话审查改用共享变更树后，可能是虚拟行或定位的问题，参照 hc09 已有修法。
- :201 恢复会话后，等不到新会话 `sess-…` 的 `workspace-pane`。核对恢复后的会话是否真的落进了分栏，产品问题修产品。

**第三步：工具面板视觉对齐。** 用户已确认 v5，并要求「实现与原型不一致时先改实现」。依据如下：`/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r2/b1.md`–`b3.md` 的 pi 评审（23 个状态，PASS 0 / P1 10 / P0 13）、`/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/pairs/` 的并排图、原型 v5 源码 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（固定提交 9489bc4d），以及规格 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`。已裁定不改的有：Vault 同步对比仍放在「版本管理 → 同步」（规格 §5.2 的入口），笔记仍在知识库模块，原型把它们放进 Home CLI 只是演示框架。Huhu 外壳（模块栏、顶部标签、状态栏）不计。示例数据差异不计。三位 worker 并行分区：t2bn 负责 Home CLI 框架（页头、视图页签、侧栏）与截图夹具；t2bm 负责工具面板（文件、变更、图谱）；t2bk 负责机器、会话、未归类与离线。不要越区修改。

本区：
1. **stage3-graph／vault-graph：** 规格 §5.2 写「打开图谱进入可占主区的历史视图，返回时恢复该分栏及原工具」，原型也是主区页面。现在的实现是带遮罩的大弹窗，改为主区视图。工作区一侧占 Home CLI 主区；Vault 一侧占版本管理同步页主区，并保留返回入口。提交详情、文件列表和差异按原型初始展开。
2. **stage3-changes：** 按原型显示「未提交变更」分组，文件差异走共享 `ReviewDiff` 并带「统一／并排」切换，不再显示原始补丁文本。提交表单的位置按原型。
3. **stage3-files：** 文件选中态按原型改为底色，不用描边；预览用原型的独立卡片（标题行加内容）。
4. **stage3-vault：** 同步页的差异卡片控件与增删配色对齐原型（统一／并排、红绿行）。入口仍在版本管理，不改。
改产品并补定向单测，同步受影响的 E2E 定位（如 hc10、hc09、shell 中的图谱弹窗定位）。不运行 E2E 和截图。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — `packages/ui/` 中的 CommitGraph、ReviewDiff、ChangeFileTree、FileTree 及样式；`plugins/homecli/src/ui/` 中的 WorkbenchChanges、WorkspaceFilesPanel、ReviewPanel、图谱入口；`plugins/versioning/src/ui/sync/`；对应单测；受影响的 E2E 定位。
- 禁止改动 — 页头、视图页签与侧栏（t2bn，在 hc/frame）；机器管理、全部会话、未归类与离线（t2bk，在 hc/core）。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/views` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

三步分别提交；第二步给出根因；第三步逐项给出原型依据；定向单测与类型检查通过；回执列出受影响的 E2E 与需重拍的视觉状态。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task09/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report09.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/views`。
5. 回执先写临时稿 `report09.md.tmp`，核对后用不覆盖目标的方式发布为 `report09.md`（如 `ln report09.md.tmp report09.md && rm report09.md.tmp`）。
6. 发布后在终端输出 `DONE t2bm task09` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bm
- task — task09.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task09.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report09.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/05-pane-context.md
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

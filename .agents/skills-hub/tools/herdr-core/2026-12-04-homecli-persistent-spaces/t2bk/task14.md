# task14.md hc08 A16 定位与第三轮视觉：窗格、离线、菜单、会话与机器

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bk
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bk
- 当前任务 — task14.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task14.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report14.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/08-integrated-acceptance.md；验收报告 /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/08-integrated-acceptance.md（由 Lead 写，你不改）（Lead 唯一写入，worker 不改）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bk task14`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core（分支 `hc/core`）
- 接续依据 — 同目录 task13.md / report13.md

## 目标与输入

A. **hc08 A16**：在 `0b6afcff` 上 `getByRole('tab', { name: '终端', exact: true })` 命中两个元素（日志与 error-context 在 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-13/`）。查清两个元素各是什么；若是界面重复渲染属产品缺陷，修实现；否则把定位限定到 homecli 模块的视图页签。
B. 第三轮视觉评审（整合头 `e89fb70b`，23 个状态全部重拍）：PASS 0 / P1 17 / P0 6，评审表在 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r3/b1.md`、`b2.md`、`b3.md`，并排图在 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/pairs/`（左原型 v5，右 Linux Electron）。P0 中 stage3-notes、stage3-vault、stage3-vault-graph 属于 spec §5.2 定下的入口位置（笔记留在知识库、Vault 同步在「版本管理 → 同步」，原型只用走查工具把它们框在 Home CLI 内演示），不改。其余差异按 prototype-review「实现与原型不一致时先改实现」处理。逐张打开你负责的并排图核对，不只看评审文字。
你负责（实现，夹具由 t2bn 改）：
1. **stage3-offline（P0）**：离线提示条在原型里位于页头元数据下方、视图页签上方，「重新连接」是紧跟提示文字的小按钮；实机提示条在页签下方、按钮在最右端。按原型改位置与按钮样式。
2. **窗格头与活动窗格**（stage3-workbench、workbench-dark、files、files-dark、reconnected）：原型窗格头为两行（名称 · 状态 · 地址与操作，下一行分支图标 + 分支 + 路径），活动窗格以顶边强调线表示；实机为单行且整圈圆角描边。按原型 v5 `workbench.js`/`workbench.css` 改。
3. **stage3-space-menu、stage3-remote-menu**：「删除 Space 配置…」用原型的红色危险样式。
4. **stage3-sessions、sessions-dark**：「筛选」按钮外框；子会话用原型的 ↳ 箭头而非竖线缩进；受控任务显示「受控任务」标识；侧栏「全部会话」选中底色按原型。
5. **stage3-unclassified**：主区右上「已连接」状态标识，以及列表下方该机器 HC 会话摘要（按原型）。
6. **stage3-machines**：失败行不用描边突出（按原型）；行尾操作图标按原型；底部「添加机器」折叠区若原型没有，判断是否属既有功能入口：保留功能但对齐原型形态，并在回执说明。
7. **stage3-reconnected**：窗格状态点与文字随真实会话状态，确认「待命」/「运行中」的映射与原型一致。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — 窗格、窗格头、离线提示条、Space 菜单、会话浏览、未归类、机器管理相关的 `plugins/homecli/src/ui/` 与 `packages/ui` 文件、样式、单测；`tests/e2e/agents/hc08-integrated.spec.ts`。
- 禁止改动 — 页头、页签、侧栏外框、空态、文件面板外框、`visual-stage3.spec.ts`（t2bn）；变更与图谱面板（t2bm）。不改其他检出。不运行 E2E 与截图。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/core` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

逐项给出修改位置与原型依据（固定提交 URL）；定向单测通过；回执列出需 Lead 重跑的用例与重拍状态。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task14/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report14.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/core`。
5. 回执先写临时稿 `report14.md.tmp`，核对后用不覆盖目标的方式发布为 `report14.md`（如 `ln report14.md.tmp report14.md && rm report14.md.tmp`）。
6. 发布后在终端输出 `DONE t2bk task14` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task14.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task14.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report14.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/08-integrated-acceptance.md（由 Lead 写，你不改）
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

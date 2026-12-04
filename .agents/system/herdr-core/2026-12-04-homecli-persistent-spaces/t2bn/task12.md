# task12.md 第四轮视觉：夹具终态与框架细节

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bn
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bn
- 当前任务 — task12.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task12.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report12.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/08-integrated-acceptance.md；验收报告 无（Lead 唯一写入，worker 不改）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bn task12`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls（分支 `hc/frame`）
- 接续依据 — 同目录 task11.md / report11.md

## 目标与输入

第四轮视觉评审（整合头 `ef20331c`，23 状态重拍）：PASS 0 / P1 19 / P0 5，评审表 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r4/b1.md`–`b3.md`，并排图 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/pairs/`。stage3-notes、stage3-vault、stage3-vault-graph 三个 P0 按 spec §5.2 保留，不改。同轮 E2E：homecli 六个 spec 47 项全过，shell/acceptance/workbench-baseline 子集 22 过 1 跳过。逐张打开你负责的并排图核对。hc/core、hc/frame、hc/views 当前都指向 `ef20331c`。
你负责：
1. **stage3-machines（P0）**：机器管理弹窗遮罩下应是双终端 + 右侧文件树的工作台（同 stage3-hc-check 的做法），现在是 Vault 终端页。
2. **stage3-launch**：遮罩后背景按原型停在「文件」页签且右侧文件栏打开。
3. **stage3-workbench / workbench-dark**：「接口调整」窗格按原型显示黄色「需要处理」状态（夹具让该会话上报需要处理的真实 HC 状态）；截图前清除文件树 `ui` 目录残留的焦点描边（截图时焦点不应停在树上，按原型）。
4. **stage3-reconnected**：原型窗格为蓝色「待命」，实机为绿色「运行中」；夹具让重连后的会话处于 idle/done 状态（t2bk report14 已说明映射：清单带 `done:` 显示「待命」）。
5. **stage3-offline / stage3-space-menu**：工作区终端标签条的标签按原型为圆角胶囊（`开发环境 · 2 栏` 那种），不要用视图页签的下划线样式。
6. **stage3-empty**：标题字号与按钮高度按原型。
7. **Space 标题字体**：stage3-parked 等页头「Huhu 开发」使用衬线字，原型为无衬线粗体；按原型 v5 `workbench.css` 的标题字体改。
8. **stage3-close-all**：确认文案下多出的一行会话信息，若原型没有则去掉或并入原型已有文案（同名 Space 辨识需求已由标题中的名称承担时可去掉）。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — 页头、页签、标签条外观、空态、弹窗相关 `plugins/homecli/src/ui/` 文件与样式、对应单测；`tests/e2e/visual-stage3.spec.ts` 中除 sessions／sessions-dark／unclassified 外的夹具（这三个由 t2bk 在 task15 中改）。
- 禁止改动 — 会话与未归类夹具、会话行（t2bk）；文件树行样式、变更与图谱面板（t2bm）。不改其他检出。不运行 E2E 与截图。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/frame` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

逐项给出修改位置与原型依据；定向单测通过；回执列出需 Lead 重拍的状态。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task12/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report12.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/frame`。
5. 回执先写临时稿 `report12.md.tmp`，核对后用不覆盖目标的方式发布为 `report12.md`（如 `ln report12.md.tmp report12.md && rm report12.md.tmp`）。
6. 发布后在终端输出 `DONE t2bn task12` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task12.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task12.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report12.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

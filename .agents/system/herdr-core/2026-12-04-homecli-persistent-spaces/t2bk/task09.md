# task09.md 原型 v5 视觉对齐（第一批：局部组件）

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bk
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bk
- 当前任务 — task09.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task09.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report09.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/08-integrated-acceptance.md（视觉对照；涉及 01、03、06、07）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bk task09`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core（分支 `hc/core`）
- 接续依据 — 同目录 task08.md / report08.md

## 目标与输入

Lead 在 `bb0d1cde` 上采集了 14 个状态的原型 v5／Linux Electron 并排图，经 pi 评审后在 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r1/` 得到 b1.md、b2.md，并排 JPEG 在 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/pairs/`。用户已确认 v5，规定「实现与原型不一致时先改实现」。本批只处理局部组件，不改 Home CLI 页头与工作台整体布局；那部分等 hc05 合并后另派。逐项按原型 v5 源码（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/` 的 `actions.js`、`space-menu.js`、`workbench.js`、`workbench.css`、`theme.css`）对齐：
1. **stage3-launch：** 新建会话的程序选择缺少原型的「HC 模板」选项，顺序与原型不一致。按 `launchForm` 对齐，模板选项接 hc03 已有的模板能力。
2. **stage3-space-menu／remote-menu：** 菜单项间距偏大；首项缺少原型的焦点描边；顶部路径被裁切；底部出现横向滚动条。机器段按原型显示「机器管理 · HC 版本」和检测入口（A17）。
3. **stage3-hc-check／machines：** 「机器管理」对话框比原型宽很多；本机行缺少选中描边；原型把检测放在行尾图标，实机放在展开详情里的「检测与更新」。按原型 `machines`、`hc-check` 视图对齐，功能不减。
4. **stage3-terminate：** 「终止进程」确认按原型 `stopForm` 只有两个操作，确认按钮样式也按原型；实机多了「仅收起视图」，确认按钮为红色实底，弹窗偏高。
5. **stage3-close-all：** 「仅收起视图」应为原型的主按钮样式。
6. **stage3-parked：** 「视图已收起」提示的位置，以及「打开原终端」入口的样式（原型为图标文字链接）。
7. **终端「查找终端回滚」按钮：** 浮在终端输出上，与首行文字重叠，见 workbench、files、space-menu 的右侧终端。它来自 `packages/ui/src/components/TerminalView.tsx`，SSH 也在用。保留功能和可访问名称「查找终端回滚」（SSH 用例依赖），改成不遮挡输出的样式，例如带表面底色的紧凑图标按钮，或放进窗格标题栏，参照原型窗格头的 `…` 位置。
先读 pi 评审和对应并排图，再改；每项注明原型依据（固定提交 `9489bc4d` 的文件与行号）。按需更新受影响的 E2E 定位（`homecli-machines.spec.ts`、`homecli-terminal-canvas.spec.ts` 与 SSH 相关 spec 中的本项定位）。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — `plugins/homecli/src/ui/` 中 LaunchMenu、SpaceActionsMenu、HcMachinesDialog、HcUpdateControl、WorkspaceCloseDialog、收起提示组件及样式，`packages/ui/src/components/TerminalView.tsx` 与相关样式，对应单测，受影响的 E2E 定位行。
- 禁止改动 — Home CLI 页头、工作台整体布局、窗格头的分支／路径行（hc05 正在 hc/views 合并，避免冲突）；`HomecliModule.tsx` 只做必要的接线。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/core` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

逐项给出修改位置、原型依据与定向单测结果；回执列出 Lead 需重拍的视觉状态和需重跑的 E2E。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task09/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report09.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/core`。
5. 回执先写临时稿 `report09.md.tmp`，核对后用不覆盖目标的方式发布为 `report09.md`（如 `ln report09.md.tmp report09.md && rm report09.md.tmp`）。
6. 发布后在终端输出 `DONE t2bk task09` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task09.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task09.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report09.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

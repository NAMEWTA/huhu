# task11.md 第三轮视觉：框架、空态与截图夹具

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bn
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bn
- 当前任务 — task11.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task11.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report11.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/08-integrated-acceptance.md；验收报告 无（Lead 唯一写入，worker 不改）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bn task11`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls（分支 `hc/frame`）
- 接续依据 — 同目录 task10.md / report10.md

## 目标与输入

第三轮视觉评审（整合头 `e89fb70b`，23 个状态全部重拍）：PASS 0 / P1 17 / P0 6，评审表在 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r3/b1.md`、`b2.md`、`b3.md`，并排图在 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/visual/pairs/`（左原型 v5，右 Linux Electron）。P0 中 stage3-notes、stage3-vault、stage3-vault-graph 属于 spec §5.2 定下的入口位置（笔记留在知识库、Vault 同步在「版本管理 → 同步」，原型只用走查工具把它们框在 Home CLI 内演示），不改。其余差异按 prototype-review「实现与原型不一致时先改实现」处理。逐张打开你负责的并排图核对，不只看评审文字。
你负责：
1. **stage3-empty（P0）**：空态整组（图标、标题、说明、「启动第一个会话」）在主内容区水平垂直居中，与原型一致。
2. **stage3-hc-check（P0）**：机器管理弹窗遮罩下的背景应与原型一样是双终端加文件侧栏的工作台，而非空 Space。改 `tests/e2e/visual-stage3.spec.ts` 的夹具顺序。
3. **工作区页签名称**：原型视图页签显示「开发环境 · 2 栏」（首个分栏名 · 分栏数），实机显示单会话名「接口调整」。按原型 v5 `workbench.js` 的页签文案实现（查清原型规则，例如多分栏时「<名> · N 栏」）。
4. **文件面板**：面板标题为「文件」，内部区块标题「工作区文件」与根路径，和原型一致；stage3-workbench、stage3-workbench-dark、stage3-parked、stage3-terminate 夹具不要预先打开文件预览卡（原型仅显示文件树）。stage3-files 与 stage3-files-dark 保留预览。
5. **stage3-offline 夹具**：原型是机器「未连接」（非「连接失败」）的离线状态，夹具改为断开而不是连接超时。离线提示条位置与「重新连接」按钮样式由 t2bk 改实现，你只改夹具。
6. 次要：stage3-launch 弹窗「取消」原型为纯文字按钮、整体高度；stage3-close-all、stage3-terminate 弹窗标题字重与高度。按原型对齐。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — 页头、页签、侧栏、空态、文件面板外框相关 `plugins/homecli/src/ui/` 文件与样式、对应单测；`tests/e2e/visual-stage3.spec.ts`。
- 禁止改动 — 窗格内部与窗格头、离线提示条、Space 菜单、会话与机器视图（t2bk）；变更与图谱面板（t2bm）。不改其他检出。不运行 E2E 与截图。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/frame` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

逐项给出修改位置与原型依据（固定提交 URL）；定向单测通过；回执列出需 Lead 重拍的状态。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task11/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report11.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/frame`。
5. 回执先写临时稿 `report11.md.tmp`，核对后用不覆盖目标的方式发布为 `report11.md`（如 `ln report11.md.tmp report11.md && rm report11.md.tmp`）。
6. 发布后在终端输出 `DONE t2bn task11` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task11.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task11.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report11.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

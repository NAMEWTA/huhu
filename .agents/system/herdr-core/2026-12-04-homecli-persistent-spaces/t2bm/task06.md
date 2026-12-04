# task06.md hc05 跨工作树分栏的焦点与工具跟随

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bm
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bm
- 当前任务 — task06.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task06.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report06.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/05-pane-context.md；验收报告 /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/05-pane-context.md（Lead 唯一写入，worker 不改）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bm task06`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-views（分支 `hc/views`）
- 接续依据 — 同目录 task05.md / report05.md

## 目标与输入

`hc/views` 已快进到整合提交 `2d112a32`（含 hc01–03、hc06、hc09、hc10）。在此基础上实施 hc05：从会话身份定位唯一窗格；恢复最后选中的有效标签与窗格；把当前焦点分栏的检出传给文件、变更／图谱、原生历史与下一次启动；旧目录迟到响应不覆盖新视图，已预览写操作不因换焦点改写另一份检出；各工具（文件树展开项、图谱提交与差异端点、Vault 同步对比选中项）按窗格／检出分别保留；草稿、滚动、输入权在切换工具、排序、四向移动、取消拖放后保留；窄窗辅助抽屉可关闭。复用 hc03 回执的进程代次与布局 `sessionId` 定位原分栏。以原型 v5 `actions.js` 的 `markFocused` 与 `workbench.js` 的 `auxiliary` 为准。

注意：t2bk 同时在 `hc/core`（同一基线）实施 hc04（外部会话归属、全部会话筛选分组与状态标记），会改会话列表与侧栏会话行。你避免改动会话列表／筛选／状态标记，焦点与工具状态尽量放在独立模块，减少 `HomecliModule.tsx` 的大范围改动。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — `plugins/homecli/src/ui/` 中焦点、窗格定位、辅助面板与工具作用域相关文件，`plugins/homecli/src/engine/` 中历史恢复与布局恢复所需的读接口，`packages/ui/` 中文件树／图谱的受控状态接口（如需），对应单测，`tests/e2e/agents/homecli-workbench-tools.spec.ts`（唯一写者）、`tests/e2e/agents/homecli-terminal-canvas.spec.ts`（本任务起由你写入，用于焦点与分栏用例），本票票据进度行。
- 禁止改动 — 会话发现、归属、全部会话工具栏与状态标记（hc04，hc/core）；`homecli-machines.spec.ts`；机器管理与 Space 菜单本体。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/views` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

票据四条验收条件逐项给出实现位置与验证方式；焦点切换的作用域传递、迟到响应丢弃、写操作绑定原检出、按窗格保留工具状态补定向单测并通过；桌面行为写入 `homecli-workbench-tools.spec.ts`／`homecli-terminal-canvas.spec.ts`，用例标题以 `hc05 ` 开头。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task06/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report06.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/views`。
5. 回执先写临时稿 `report06.md.tmp`，核对后用不覆盖目标的方式发布为 `report06.md`（如 `ln report06.md.tmp report06.md && rm report06.md.tmp`）。
6. 发布后在终端输出 `DONE t2bm task06` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bm
- task — task06.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task06.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report06.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/05-pane-context.md
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

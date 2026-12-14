# task13.md hc08 A16 用例在 v5 框架上的定位

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bk
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bk
- 当前任务 — task13.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task13.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report13.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/08-integrated-acceptance.md；验收报告 /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/08-integrated-acceptance.md（由 Lead 写，你不改）（Lead 唯一写入，worker 不改）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bk task13`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core（分支 `hc/core`）
- 接续依据 — 同目录 task12.md / report12.md

## 目标与输入

hc/core 已快进到整合头 `e89fb70b`（含 t2bn 的 v5 页头、页签、侧栏与 t2bm 的工具面板）。Lead 在该提交上运行 `tests/e2e/agents/hc08-integrated.spec.ts`：3 通过，「hc08 A16 取消远端同名 Space 操作保留本机双分栏草稿与两台 HC 进程」在 :317 失败：`homecli-workspace-tabstrip` 内找不到「新终端」按钮（日志、error-context、trace 在 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-01/`）。对照 v5 原型与当前实现（空 Space 可能展示空状态与页头「新建会话」，tabstrip 未渲染），修正用例的启动方式，保持检查意图不变。若确认是产品缺陷（v5 要求该处有按钮），在回执说明并修实现。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — `tests/e2e/agents/hc08-integrated.spec.ts`；若是产品缺陷，相关 `plugins/homecli/src/ui/` 文件与单测。
- 禁止改动 — 其他 spec；不改其他检出。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/core` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

根因与修改位置；必要时定向单测通过；回执列出需 Lead 重跑的用例。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task13/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report13.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/core`。
5. 回执先写临时稿 `report13.md.tmp`，核对后用不覆盖目标的方式发布为 `report13.md`（如 `ln report13.md.tmp report13.md && rm report13.md.tmp`）。
6. 发布后在终端输出 `DONE t2bk task13` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task13.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task13.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report13.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/08-integrated-acceptance.md（由 Lead 写，你不改）
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

# task04.md hc09/hc10 余下两项 E2E

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bm
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bm
- 当前任务 — task04.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task04.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report04.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/09-shared-file-tree.md 与 /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/10-shared-change-graph.md；验收报告 /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/09-shared-file-tree.md、/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/10-shared-change-graph.md（Lead 唯一写入，worker 不改）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bm task04`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-views（分支 `hc/views`）
- 接续依据 — 同目录 task03.md / report03.md

## 目标与输入

Lead 在 `86cc6cd7` 上重跑 11 项，9 通过，余 2 项（日志与 error-context 在 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bm-03/`）：
1. `hc09-shared-file-tree.spec.ts:126`「A10 SFTP 逐目录读取…」— `getByTestId("ssh-settings").getByRole("status")` 严格模式解析到两个元素：「已保存到本机。」与「正在读取库内设置…」。先判断「正在读取库内设置…」在保存完成后仍挂着是否为产品问题（加载状态应结束；若确是常驻且合理则改用例定位）。
2. `shell.spec.ts:3003` 同步冲突 — 选中 `共享.md` 后找不到 `getByTestId("sync-preview-result").getByRole("region", {name: "差异 共享.md", exact: true})`。核对共享差异区域的可访问名称与同步预览中选中文件后实际渲染，修正产品或用例（保持原断言意图：差异正文含「第0行」）。
另外请检查快照中可见片段「共享. md」：中间截断在文件名与扩展名间是否出现可见空格／间隙，如是视觉缺陷一并修正。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — 与 task03 相同。
- 禁止改动 — 与 task03 相同。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/views` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

两项各给根因、修改位置与是否产品缺陷；产品缺陷补定向单测；回执列出需重跑用例。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task04/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report04.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/views`。
5. 回执先写临时稿 `report04.md.tmp`，核对后用不覆盖目标的方式发布为 `report04.md`（如 `ln report04.md.tmp report04.md && rm report04.md.tmp`）。
6. 发布后在终端输出 `DONE t2bm task04` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bm
- task — task04.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task04.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report04.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/09-shared-file-tree.md、/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/10-shared-change-graph.md
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

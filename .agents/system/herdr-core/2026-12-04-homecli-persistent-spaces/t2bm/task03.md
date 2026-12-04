# task03.md hc09/hc10 E2E 失败修复

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bm
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bm
- 当前任务 — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report03.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/09-shared-file-tree.md 与 /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/10-shared-change-graph.md；验收报告 /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/09-shared-file-tree.md、/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/10-shared-change-graph.md（Lead 唯一写入，worker 不改）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bm task03`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-views（分支 `hc/views`）
- 接续依据 — 同目录 task02.md / report02.md

## 目标与输入

Lead 在 `26fc98f6` 上的运行结果：6 通过、5 失败。日志、error-context（含页面快照）与 trace 在 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/t2bm-02/`（`e2e.log`、`test-results/`）。
1. `hc09-shared-file-tree.spec.ts:97`「A10 笔记沿用文件字形…」— 界面显示改名后条目，但 :114 磁盘上 `source/nested/renamed.md` 不存在。查清是改名未落盘、落到别处还是断言时序，产品缺陷就修产品。
2. `hc09-shared-file-tree.spec.ts:120`「A10 SFTP 逐目录读取…」— `ssh/workbench.ts:57` 等不到 SSH 设置导航中的「文件与传输」按钮。核对该 helper 在基线上其他用例是否仍可用，按实际 SSH 设置入口修正。
3. `hc10-change-graph.spec.ts:96`「hc10 Vault 同步保持待推拉方向…」— 期望 `/远端领先\s*1/`，实际「本地领先 2 · 落后远端 1 将推送 · 12 将拉取 · 1 不会同步 · 0 冲突」。另外预览区出现「没有权限调用：此文件不在可预览的同步范围。」，以及树行文本疑似重复（快照中「agentsagents」「SKILL.SKILL.」之类成对出现）。按原型 v5 文案核对计数措辞；权限报错与重复文本若是产品问题一并修复，并说明「12 将拉取」是否符合夹具预期。
4. `shell.spec.ts:2951` ACC-AG-10 — `getByTestId("review-file").filter({hasText: "审查.md"})` 找不到：会话审查改用共享变更树后丢了原 testid 或结构变了。
5. `shell.spec.ts:2999` 同步冲突 — `getByTestId("preview-push").filter({hasText: "共享.md"})` 找不到，同上。
对 4、5：保留语义稳定的定位（优先 role／名称），必要时在共享变更树行上保留来源提供的 testid；不得削弱断言。
附注：本分支运行 E2E 会留下私有 Core（回收修复在 hc/controls，整合后生效），与你的改动无关，无需处理。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — 与 task02 相同（`packages/ui/` 文件树、变更树、图谱与差异，editor vendor 笔记树接入，homecli 文件／变更面板与 Git 读接口，版本管理同步预览，ssh 文件树接入，对应单测），`tests/e2e/agents/hc09-shared-file-tree.spec.ts`、`tests/e2e/agents/hc10-change-graph.spec.ts`、`tests/e2e/agents/homecli-workbench-tools.spec.ts`、`tests/e2e/agents/ssh/` 下 helper（仅当 2 需要）、`tests/e2e/shell.spec.ts` 中上述两个用例。
- 禁止改动 — Space／机器行与 Space 菜单、worktree 工具、启动（hc/core）、窗格关闭与终止（hc/controls）；`homecli-machines.spec.ts`、`homecli-terminal-canvas.spec.ts`。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/views` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

五项各给根因、修改位置与是否产品缺陷；修复处补定向单测（产品缺陷时）；回执列出需 Lead 重跑的用例名。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bm/task03/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report03.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/views`。
5. 回执先写临时稿 `report03.md.tmp`，核对后用不覆盖目标的方式发布为 `report03.md`（如 `ln report03.md.tmp report03.md && rm report03.md.tmp`）。
6. 发布后在终端输出 `DONE t2bm task03` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bm
- task — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bm/report03.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/09-shared-file-tree.md、/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/10-shared-change-graph.md
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

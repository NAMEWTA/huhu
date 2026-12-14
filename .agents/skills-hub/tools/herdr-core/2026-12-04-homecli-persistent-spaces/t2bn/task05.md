# task05.md 整合回归第二轮

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/manifest.tsv
- terminal_address — t2bn
- 身份核对 — 本机 wta-ubuntu 默认 Core，`HC_TERMINAL_ID` 应为 t2bn
- 当前任务 — task05.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report05.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/tasks/08-integrated-acceptance.md（整合回归）
- Lead 回告方式 — 回执写好后在终端最后输出一行 `DONE t2bn task05`；Lead 轮询读取
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-hc-controls（分支 `hc/int-fix`）
- 接续依据 — 同目录 task04.md / report04.md

## 目标与输入

Lead 在 `c6a97b99` 上的运行结果，日志与 error-context 在 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-02/` 和 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-02b/`：
1. `hc09-shared-file-tree.spec.ts:30` A10 — 你加的「Escape 已关闭辅助栏」断言在真实 Electron 里失败：Esc 后 `complementary「工作区文件」` 仍可见。按 trace 和 error-context 找出 Esc 时实际的焦点目标，修产品。
2. `homecli-machines.spec.ts:894` hc02 — End 后 Enter，`getByLabel("所选文件")` 不出现。核对共享树的 End／Enter 在真实 Electron 中是否选中并预览，修产品或步骤。
3. `shell.spec.ts:2560`「Agent 文件面板按两个 Space 开文件，并从授权仓库建立和打开 worktree」— 点「建立 worktree」后 Git 清单里没有 `branch refs/heads/review-fixture`。hc02 把工作树工具统一成 `WorkspaceWorktrees`，核对表单字段与提交是否仍创建所填分支。若是产品缺陷就修，若只是入口变化就同步用例。
4. `shell.spec.ts:2817`「homecli 关窗等分栏保存回执…」— 重开后找不到「这个 Space 没有打开的标签」。零标签空态改用了新文案或组件，以原型 v5 空 Space 文案为准同步产品或用例。
5. `shell.spec.ts:2864`「homecli 的启动响应丢失后…」— 期望「待核实」，实际「启动结果待核对。可使用原请求找回终端。」hc03 票据规定用「待核对」，同步用例。
另外：这次 shell 运行后留下 3 个临时 Core。检查 shell.spec.ts 中失败用例的收尾路径是否在断言失败时仍执行 `stopVaultCore`，例如 finally 是否覆盖。若有缺口一并修复。
本任务授权修改 `tests/e2e/shell.spec.ts` 中上述三个用例及其共用 helper。

必读（按需深入）：
- 项目规则 `/home/wta/projects/huhu/AGENTS.md` 与工作方式 `/home/wta/projects/huhu/.claude/skills/dev-huhu-mode/SKILL.md`（复刻优先、不做兼容、被替换代码同批删除）。
- 涉及 HTML/CSS/客户端 TS 时，先按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve，再实现；Electron 能力按捆绑 Chromium 核对。
- Change：`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/spec.md`、`design.md`、`research.md`、`decisions.md`、`prototype-review.md`，已确认原型 v5 在 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/`（界面版式、文案与交互以它为准，不自创控件）。
- 承接边界：沿用阶段一 `packages/ui` 的交互原语与终端保活，保留阶段二 homecli `sessions.ts`／`terminal-bridge.ts` 免全量 JSON 解析的点查和 versioning 优化（`/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md` 的「阶段三」节）。

## 读写范围与产物

- 可读范围 — 整个仓库及 `/home/wta/projects/huhu/temp/sources` 参考源码。
- 可写业务范围 — 与 task04 相同，加 `tests/e2e/shell.spec.ts` 上述用例与 helper。
- 禁止改动 — 与 task04 相同。 不改其他检出，不改 `.agents/system/` 下除本回执外的文件，不改业务验收报告。不用 `pkill`/`killall` 之类按名字匹配的批量结束命令。
- 预期产物 — 在分支 `hc/int-fix` 上提交（中文 conventional 提交信息，一票一个或少量提交），工作区干净；回执列出提交、改动文件、定向单测结果与需 Lead 运行的 E2E spec 和用例名。

## 验收与验证

五项（含 Core 收尾检查）各给根因与修改位置；产品缺陷补定向单测；提交到 `hc/int-fix`；回执列出重跑用例。

验证约束（根 AGENTS.md）：
- 只运行受影响的单测，每次一个文件，必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run <文件>`。
- 允许对改动的单个包做类型检查（同样加锁，如 `flock … pnpm --filter <包名> exec tsc --noEmit -p .`），以及对改动文件运行 `pnpm exec oxfmt <文件>` 与 `pnpm exec oxlint -c oxlint.json <文件>`。
- 不运行 E2E、构建、打包、全仓类型检查、全仓 lint、`pnpm knip`、视觉截图。E2E spec 只写不跑，回执中列出 spec 路径与用例名，由 Lead 运行。
- 回执单列未运行的验证，不得记为通过。
- 运行附件 — 需要保留的调查输出写 `/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bn/task05/`，不提交。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID`、地址与当前任务；manifest 当前行须为 `active`。
2. 已有身份匹配的 report05.md 终稿则只回告路径。
3. 一个终端同时只执行一项任务；同一任务的重复消息接续原执行。
4. 在给定范围内实现并验证，提交到 `hc/int-fix`。
5. 回执先写临时稿 `report05.md.tmp`，核对后用不覆盖目标的方式发布为 `report05.md`（如 `ln report05.md.tmp report05.md && rm report05.md.tmp`）。
6. 发布后在终端输出 `DONE t2bn task05` 并等待。同一 Bug 两次修复仍未解决时暂停并在回执写 blocked，交给 Lead。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bn
- task — task05.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bn/report05.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交、改动文件、实现要点（含复刻来源固定提交 URL）、定向单测命令与结果、需 Lead 运行的 E2E spec 与用例名、未运行的验证>

## 阻碍与接续

<无阻碍写无>

## Lead 验收

<worker 留空>
```

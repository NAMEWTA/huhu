# Task: 阶段一候选 5 打包验收用例对齐 · t29k

- **终端**：`t29k`；**报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t29k/report01.md`（先写完整临时稿，再以不覆盖方式发布终稿）。共享根与连接见 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/topic.md`。
- **工作目录**：`/home/wta/projects/huhu-program-work`（分支 `feat/tasks-motion-efficiency`，HEAD `d9b3eb9a` 之后）。同一目录里还有 4 个 worker 在做效率 Change 的阶段二（引擎代码、单测、`.agents/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/`），Lead 在改 `tests/e2e/motion-perf.spec.ts`、`tests/e2e/workflows/task-journey.spec.ts` 的 `openTask`（已改好，勿动）。**不要** git commit/stash/reset/checkout/clean，不改别人的文件；只改下面「范围」内的文件。
- **背景**：阶段一（tasks-nexttodo nx01–10 + workbench-interaction-motion mo01–11）已合入，候选 5（`d9b3eb9a`）的全量 Linux 验收里，下列只在 `scripts/accept-linux-candidate.sh` 按环境变量门控运行的打包验收用例失败。它们在阶段一开发期间没跑过，多半是用例落后于阶段一的契约和界面（例如 `tasks.create` 不再接受 `type:"agent"`，Agent 待办改走 `tasks.agent.create`；删除/清除类操作改为居中确认；看板默认布局变化；选中任务再点会收起详情；HomeCLI 工作区入口与空态变化），也可能是真实的产品回退。规格在 `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md`、`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md` 及各自 `decisions.md`；原型确认版本见各自 `prototype-review.md`。**未发布阶段不做兼容**（见 `AGENTS.md`）。
- **失败证据**：候选日志 `/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/accept-<mode>.log`；同一安装包复现的 Playwright 输出（error-context、trace.zip）在 `/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/rerun1/ctx/<mode>/`。Electron 的 error-context 没有页面快照，需要对照源码判断当时界面。trace.zip 可用 `unzip` 后读 `test.trace`（JSON 行）看动作顺序。

## 范围
- **tasks**：`tests/e2e/workflows/task-journey.spec.ts` 的「T7.2 候选安装包：后台到期、原生问题同会话继续、一次结果与人工完成」。已知 `openTask` 再点同一任务会收起详情（Lead 已改 `openTask`，你核对 T7.2 其余步骤）。
- **workspace**：同文件「W8.1 候选安装包：Vault 数据包恢复分栏与未绑定终端，保持零隐式启动」「W8.2/W8.3 候选安装包：跨 Space 分栏、原生会话重连、消费 ACK 重交与历史恢复」——等不到 `workspace-pane-launch`。
- **web-terminal**：`tests/e2e/workflows/web-terminal-widgets.spec.ts`「G7.2 同包 Web Agent 观察、接管并刷新原 shell 会话」——同样等不到 `workspace-pane-launch`。对照普通 E2E 中开终端的现行写法（例如 `tests/e2e/agents/homecli-workbench-tools.spec.ts`、`tests/e2e/shell.spec.ts` 用 `homecli-workspace-tabstrip` 的「新终端」）。
- **native**：`tests/e2e/agents/linux-environment.spec.ts` 两例——等不到 `.agent-add-cli`。
- **rule**：`tests/e2e/workflows/automation-linux-environment.spec.ts`「Linux 桌面批准 sh，CLI 和 MCP 配置及运行沿用原请求」——`helpers/candidate-desktop.ts:60` lstat 的 Core 套接字不存在（`/tmp/hc-d-*/runtime/huhu-*.sock`）。判断是用例对 Core 套接字路径/启动时机的假设过期（对照 `plugins/homecli/src/engine/` 与本机 `hc 0.1.22`），还是产品没有拉起 Core。
- 共享夹具 `tests/e2e/helpers/candidate-desktop.ts` 由你负责（另一个 worker 只读）。

## 要求
1. 逐个失败判定根因：**用例过期**（按阶段一规格与当前生产实现更新用例，保持用例原本要证明的行为与副作用，不删断言凑通过；能用生产 testid/角色名就用）、或**产品缺陷**（给出最小复现推理、修复生产代码并补定向单测）。拿不准是规格变更还是回退时，写明依据并按规格判定。
2. 同一模式里一个失败修好后，后面的步骤可能还会因同类过期而失败：顺着用例把后续步骤都对照当前实现检查一遍，尽量一次改全。
3. 只运行定向单测（每次一个文件，`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`）和对自己改动文件的 `pnpm exec oxfmt <文件>`、`pnpm exec oxlint -c oxlint.json <文件>`。**不运行** E2E、打包验收、构建、全仓类型检查、knip。E2E 由 Lead 用同一安装包复跑。
4. 不改 `scripts/accept-linux-candidate.sh` 的期望用例数，除非用例数量确实改变（改变时同步 `.github/workflows/preview-platforms.yml` 的对应期望，并说明）。

## 交付
- 改动的文件清单；每个失败的根因判定（过期/缺陷）与依据（规格行或源码 文件:行）。
- 交给 Lead 复跑的模式与用例名（`accept-linux-candidate.sh <mode>` 及 `-g` 片段）。
- 未运行的验证单列。
完成后在终端输出一行 `DONE t29k`。

# Task: 阶段一候选 5 打包验收用例对齐 · t29m

- **终端**：`t29m`；**报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t29m/report01.md`（先写完整临时稿，再以不覆盖方式发布终稿）。共享根与连接见 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/topic.md`。
- **工作目录**：`/home/wta/projects/huhu-program-work`（分支 `feat/tasks-motion-efficiency`，HEAD `d9b3eb9a` 之后）。同一目录里还有 4 个 worker 在做效率 Change 的阶段二（引擎代码、单测、`.agents/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/`），Lead 在改 `tests/e2e/motion-perf.spec.ts`、`tests/e2e/workflows/task-journey.spec.ts` 的 `openTask`（已改好，勿动）。**不要** git commit/stash/reset/checkout/clean，不改别人的文件；只改下面「范围」内的文件。
- **背景**：阶段一（tasks-nexttodo nx01–10 + workbench-interaction-motion mo01–11）已合入，候选 5（`d9b3eb9a`）的全量 Linux 验收里，下列只在 `scripts/accept-linux-candidate.sh` 按环境变量门控运行的打包验收用例失败。它们在阶段一开发期间没跑过，多半是用例落后于阶段一的契约和界面（例如 `tasks.create` 不再接受 `type:"agent"`，Agent 待办改走 `tasks.agent.create`；删除/清除类操作改为居中确认；看板默认布局变化；选中任务再点会收起详情；HomeCLI 工作区入口与空态变化），也可能是真实的产品回退。规格在 `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md`、`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md` 及各自 `decisions.md`；原型确认版本见各自 `prototype-review.md`。**未发布阶段不做兼容**（见 `AGENTS.md`）。
- **失败证据**：候选日志 `/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/accept-<mode>.log`；同一安装包复现的 Playwright 输出（error-context、trace.zip）在 `/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/rerun1/ctx/<mode>/`。Electron 的 error-context 没有页面快照，需要对照源码判断当时界面。trace.zip 可用 `unzip` 后读 `test.trace`（JSON 行）看动作顺序。

## 范围
- **package**：`tests/e2e/packaged/packaged.spec.ts`「打包后：自动化发生、运行抽屉与任务详情使用同一笔派遣」——用 `tasks.create` 建 `type:"agent"` 任务后「立即运行」，25 秒内没有出现 `scan-` 派遣（期望 blocked）。核对 Agent 待办创建接口、agent_tasks 规则的扫描与准入（nx07），以及「立即运行」是否改为需确认。
- **git**：`tests/e2e/workflows/git-credentials-package.spec.ts`「P10.2 …」——点「清除认证」后状态仍是「认证已配置」（疑为改成居中确认）。
- **external-agent**：`tests/e2e/workflows/external-agent-desktop.spec.ts` 两例——CLI `huhu call tasks.create` 带 `type:"agent"` 失败（输出为空，需从源码判断现行接口）。
- **dashboard**：`tests/e2e/workflows/dashboard-appearance-package.spec.ts` 两例——键盘下移后提示「第 6 行」而用例期望「第 7 行」（默认布局 y 变化）；第二例看 ctx 输出。
- **smoke-cli**：`scripts/smoke-cli.sh` 在候选 3、5 均失败：「应用没有在 25 秒内创建 Vault」，实际循环只等 20 次 1 秒（与提示不符）。查打包应用首次以 `HUHU_VAULT` 启动到写出 `.huhu/vault.json` 的路径为什么在本机超过 20 秒（读源码与 `apps/desktop` 启动流程；可以手动运行已打好的 `/home/wta/projects/huhu/.agents/dev/worktree/huhu-s1/apps/desktop/release/linux-unpacked/huhu` 计时，但只用 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 包住、每次一个进程、完成后确认无残留）。决定是修产品启动，还是把等待与提示统一并说明依据（CI 的 Linux 发布工作流也用这个脚本）。
- **versioning 单测偶发**：`plugins/versioning/test/domain-exposure.engine.test.ts`「catalog and 23 actions are default off…」在候选 5 失败一次：`sync.auth.get: expected 81 to be 80`（只读操作期间 `GitRunner.run` 多了一次调用，前三个候选都通过）。找出这次额外 git 调用的来源（例如上一步写入触发的历史防抖或后台状态刷新），按真实语义修测试或产品，并用该文件定向单测验证（可重复运行几次）。

## 要求
1. 逐个失败判定根因：**用例过期**（按阶段一规格与当前生产实现更新用例，保持用例原本要证明的行为与副作用，不删断言凑通过；能用生产 testid/角色名就用）、或**产品缺陷**（给出最小复现推理、修复生产代码并补定向单测）。拿不准是规格变更还是回退时，写明依据并按规格判定。
2. 同一模式里一个失败修好后，后面的步骤可能还会因同类过期而失败：顺着用例把后续步骤都对照当前实现检查一遍，尽量一次改全。
3. 只运行定向单测（每次一个文件，`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`）和对自己改动文件的 `pnpm exec oxfmt <文件>`、`pnpm exec oxlint -c oxlint.json <文件>`。**不运行** E2E、打包验收、构建、全仓类型检查、knip。E2E 由 Lead 用同一安装包复跑。
4. 不改 `scripts/accept-linux-candidate.sh` 的期望用例数，除非用例数量确实改变（改变时同步 `.github/workflows/preview-platforms.yml` 的对应期望，并说明）。

## 交付
- 改动的文件清单；每个失败的根因判定（过期/缺陷）与依据（规格行或源码 文件:行）。
- 交给 Lead 复跑的模式与用例名（`accept-linux-candidate.sh <mode>` 及 `-g` 片段）。
- 未运行的验证单列。
完成后在终端输出一行 `DONE t29m`。

# Task 03: 授权的产品修复 —— 动效模式双写与剪贴板 IPC

- **工作树**：`/home/wta/projects/huhu-program-work`（`feat/tasks-motion-efficiency`，Lead 已提交上一轮改动）。同一工作树另有 worker，**不得 commit、stash、reset、checkout，不改可写范围外的文件**。
- **报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report03.md`；写完后终端输出 `DONE t27p`。
- **约束同 task01**：不兼容旧实现；前端改动先走 zh-modern-web-guidance；不放宽断言换绿；单测加锁 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单文件>`；不跑 E2E/构建/lint/knip。
- **本轮实机证据（Lead 在构建后的同一候选上运行）**：`/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass4/<id>.log`，以及 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass4/r/<id>/**/{error-context.md,trace.zip}`（trace 可用 `unzip -p` 读取其中 `*.trace`/`*.network` JSON 行，或 `pnpm exec playwright show-trace --help` 了解格式；不要启动图形界面）。
- **上一轮 Lead 复验结果**：通过 —— W-A、U04 100%/125%、MO03 删除焦点、MO08 记忆详情、MO08 档案排序、添加邮箱三步、nx10、任务解锁自动派发。

- **授权扩展的可写范围（仅本任务）**：`packages/ui/src/theme.ts`、`packages/ui/src/components/motion.tsx`、`packages/workbench/src/shell/AppShell.tsx`、`apps/desktop/src/main/index.ts`（仅剪贴板 IPC 段）及其对应单测。**本任务不改 `tests/e2e/**`**（Lead 正在用当前 spec 跑 E2E）。

1. **动效模式双写**（你在 report02 发现）：`theme.ts:41` 把未解析的设置值写回与 `motion.tsx` 解析结果相同的 DOM 属性；`AppShell.tsx:279` 固定传 `system`。按 `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/design.md` 的动效设置语义，让一个状态源负责解析后的有效模式（system→随系统 reduce 与否解析为 reduced/full；standard/完整、减少按设置），删除重复写入，所有调用方同批修改。补单测覆盖：系统未要求减少时 system→full、系统要求减少时任意设置→reduced（若规格如此）、切换设置即时生效。
2. **剪贴板 IPC 未等待异步写入**：`apps/desktop/src/main/index.ts:688–691`。Electron 44 的 clipboard 读写返回 Promise，复制 IPC 需等待写入结果，失败时把拒绝传回渲染器，使「无法复制密码」反馈和 30 秒清理基于真实结果。核对清理计时器的「剪贴板仍是原密码」判断也按异步读取。补可行的单测。
3. 报告写明 Lead 需复验的 E2E（至少 motion-perf mo11、safe-tags 第三账号、shell.spec 中动效设置相关用例名）。

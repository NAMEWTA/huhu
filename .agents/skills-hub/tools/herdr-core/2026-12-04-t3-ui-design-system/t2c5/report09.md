# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c5
- task — task09.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task09.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report09.md
- 执行结果 — done，两项用例已修正，一项已确认验收环境根因和复跑条件

## 成果与运行指针

`t3/frame` 从 `5629c521` 推进到 `cef6c7d2`，发布前工作区干净。本轮覆盖派发指定的第 355、369、376 例。 [全量 E2E 日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/e2e.log)

| 编号及用例 | 根因、证据及处理 | 提交 |
| --- | --- | --- |
| 355 · `shell.spec.ts` · 版本与同步：文件历史查看/恢复；Git 页初始化、暂存、提交 | 测试流程沿用旧入口。基线 `23e6baf1` 从「恢复到此版本」直接发起写入，票 06 `541d6b8d` 增加明确的恢复确认框。失败 trace 止于打开确认框后等待成功文案，快照显示「确认恢复」仍可操作。用例现在核对焦点在「取消」以及确认前磁盘仍为第二版，再点击「确认恢复」，保留恢复提示、真实文件内容、恢复前快照、Git 初始化、暂存和提交。 [失败 trace](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/shell-版本与同步：文件历史查看-恢复；Git-页初始化、暂存、提交/trace.zip) · [票 06](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/06-module-adoption-and-standards.md) | `cef6c7d2` |
| 369 · `shell.spec.ts` · 自动化运行：Agent 规则经 Tasks 派遣，运行页显示已完成和结果并可定位原会话 | 验收环境缺少固定 provider。trace 在第 3317 行、创建夹具与启动桌面前报 `HUHU_CODEX_DISPATCH_BIN 需要指向验收固定的 Codex 可执行文件`。该次 Playwright 进程的环境中没有此变量，前一例已通过。基线 `23e6baf1` 有相同前置校验，上一轮 U07 也记录过同类缺失。保留校验和真实派遣用例。 [失败 trace](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/shell-自动化运行：Agent-规则经-Tasks-派遣，运行页显示已完成和结果并可定位原会话/trace.zip) · [U07 验收记录](../../../../dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U07-automations.md) | 仅核对环境 |
| 376 · `shell.spec.ts` · 能力网关：开放/关闭能力开关、不可开放的能力无开关；创建令牌只显示一次并可撤销；MCP 开关 | 测试定位范围过宽。基线的列宽手柄是 `role="separator"`，票 03 使它成为支持键盘调宽的按钮。现行部分名称匹配把「调整“最近检查 / 目录”列宽」与测试台「检查」同时命中。用例将三次检查限定在能力测试台并使用精确按钮名，保留开放策略、令牌安全与撤销、MCP 切换、调用和目录断言。 [失败 trace](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/shell-能力网关：开放-关闭能力开关、不可开放的能力无开关；创建令牌只显示一次并可撤销；MCP-开关/trace.zip) · [规格 A07](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/spec.md#a07) | `cef6c7d2` |

第 369 例复跑时，把 `HUHU_CODEX_DISPATCH_BIN` 设为 `/home/wta/projects/huhu/temp/dev/codex-0.170.0/codex-x86_64-unknown-linux-musl`。已确认文件可执行，SHA-256 为 `880819aab735adcf16f36cd628940b9f1e652a36c01d10a5d32f83cc84902971`，与 Linux 候选验收脚本的锁定值一致。 [候选验收脚本](../../../../../../temp/skills-hub/worktree/wave-t3-settings/scripts/accept-linux-candidate.sh)

### 已运行的验证

- 改动文件的 oxfmt、`oxlint -c oxlint.json` 及 `git diff --check` 通过。
- 核对三份 trace、相关基线源码及 provider 指纹。

## 未运行的验证

共享验证锁仍由 Lead 的全量 E2E 持有。相关定向单测为 `plugins/versioning/test/workbench-motion.test.tsx` 和 `packages/workbench/test/system-motion.test.tsx`，待锁释放可逐个加锁运行。改动仅在 `tests/e2e/shell.spec.ts`。本轮 E2E、构建、打包和全仓检查未运行。

## 阻碍与接续

Lead 定向复跑上表三例。第 355、376 例需读取本次更新的测试源码，第 369 例需注入上文已核对的固定 Codex 路径。

## Lead 验收

- 2026-12-05 Lead 收到；待全量结束后复跑。manifest 记 `done`。

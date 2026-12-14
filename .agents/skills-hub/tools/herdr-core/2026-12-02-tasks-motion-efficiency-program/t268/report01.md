# Task 01 · Tasks / Automations 后端复审修复

- 状态 `done`
- 工作区 `/home/wta/projects/huhu`，分支 `main`
- 基线 `2e5576cb45f734c942f6a1bbaeb319a1bce51a18`
- 提交 `804aa80ba51f17e7e903f9d4845d16631dc79acc`，仅包含本任务的 13 个源码与测试文件
- 派发与复审 [task01.md](task01.md) · [t261/report04.md](../t261/report04.md)

## 修复结果

1. 分类删除在恢复处理每项任务时核对原子树成员身份，并在系统删除的提交回调再次复核。子分类在两次提交之间或在系统删除前移出时，任务保留，逐项返回冲突并提示重新预览及确认。
2. 分类删除凭同一操作已提交的清边记录更新待删任务的有效版本。带着旧确认恢复时，同一操作会请求按当前条目修订签发的新确认。永久删除要求提交新确认，外部版本变化仍返回冲突。回归覆盖了清边后记录写入中断、重启后重新确认和外部编辑。
3. 规则预览、发生冻结、首次受理和重试在 Vault 图写队列外查目标。同批请求共用每个工作区的一次列表查询，发生中的单项受理会独立取得新证据。最终写入前重新核对任务、前置条件、规则与工作区身份。原宿主绑定核验及发送前准入继续生效。回归用受控的慢探测验证普通状态写入和改边先完成、列表查询去重、并发改绑拒绝发出新派遣，以及计划停用后候选被跳过。
4. `session-busy`、`session-unavailable`、`session-unsupported` 都有中文文案。`RuleDetails.tsx` 与 `RuleEditor.tsx` 经原有路径读取同一字典，UI 变更仅提交 `i18n.ts`。
5. AW6 AU17 的只读重启分支断言外层 `READ_ONLY_VAULT`。源插件停用的 `INVALID_INPUT` 与只读计划重读相等断言均保留。

## 验证

下列六份定向单测经 `temp/dev/verify.lock` 串行逐文件执行，共 231 项通过。

| 文件 | 通过 |
| --- | ---: |
| `plugins/tasks/test/service.test.ts` | 49 / 49 |
| `plugins/tasks/test/persistence-http.test.ts` | 68 / 68 |
| `plugins/automations/test/task-scan-occurrences.test.ts` | 51 / 51 |
| `plugins/automations/test/service.test.ts` | 49 / 49 |
| `plugins/automations/test/scan.test.ts` | 10 / 10 |
| `plugins/tasks/test/agent-dispatch-executor.test.ts` | 4 / 4 |

`packages/contracts`、`plugins/tasks`、`plugins/automations` 的 `pnpm --dir <包> typecheck` 逐包通过。13 个改动文件的 `oxfmt --check` 和 `oxlint -c oxlint.json` 通过。提交前 `git diff --cached --check` 通过，提交文件清单与精确暂存清单一致。原始通过日志在 [temp/dev/t268-verification](../../../../../../temp/skills-hub/dev/t268-verification/)。

修复前，回归复现了移出子树的任务被删、清边后待确认项误报冲突、目标探测期间图写入等待，以及三个原因缺失中文映射。

未运行全仓测试、Playwright E2E、全仓类型检查、构建、Knip、打包或真实远端探测。慢探测用例经 HTTP 与真实 Vault 入口执行，使用可暂停的目标列表替身。任务的验证进程均已退出。两个 `huhu-development*.md` 文件仍为原有未暂存状态，本回执独立于 Git 提交发布。

## Lead 验收

- 2026-12-02 17:14 Lead 核对：`804aa80b` 已精确提交在 `main`，6 个单测文件 231/231 全通过（含 `AW6 AU17` 51/51），3 包 typecheck、oxfmt、oxlint 与 diff 检查全绿，未碰用户未提交文件。派发新鲜 reviewer 复审 `2e5576cb..804aa80b` 最终闭环。回收 `t268`。

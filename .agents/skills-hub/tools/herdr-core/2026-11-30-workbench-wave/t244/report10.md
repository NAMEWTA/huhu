# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t244
- task — task10.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/task10.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/report10.md
- 业务验收报告 — [11 候选](/home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/11-candidate.md)
- 执行结果 — done

## 成果与运行指针

- `wave/remote` 先用 `git merge --no-edit main` 快进到 `6c19d729`，随后在 t246 快进到 `0babd8fe` 的共享基线上提交，已向 t246 回告。
- 测试夹具 `f4e87e5424180c2be7379c3e05e90678d87213c8`。自动化夹具的只读判定切换为当前 Space、会话列表和会话输出能力名，写调用仍须提供幂等键。看板单跑实际失败字段为 `widgetType`，夹具用现行 homecli 卡片验证实例 ID、布局、配置及隐藏状态，并保留其余 v1 业务卡的恢复断言。 [Lead Vitest 日志](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/final-vitest.log)
- 静态检查修复 `0a7590e80e0893bdcaef1d8cc8fdb045b9ed1627`。记录文件传输失败后重试清理暂存目录的技术定时器用途，定时器随插件停用清理。移除未使用的导入和类型，双机 E2E 使用 `test.info().attach()`，登录 E2E 直接核对完整 `argv`。Knip 在 homecli 工作区登记 Windows 宿主命令 `taskkill.exe`，CSS 检查器使用现行 `homecli-` 前缀。 [Lead 静态检查明细](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/pre-lint-t244.txt)
- 验收记录提交 `659c84c88533a1ba6f18137c30af3eab87475ab4`，已更新 #19 06、10、11 的实施记录。

Linux、Node 24.22.1、共享验证锁下逐项执行。 [运行附件](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/11-candidate/)

| 命令或检查 | 结果 |
| --- | --- |
| `pnpm exec vitest run plugins/automations/test/service.test.ts` | 修复前 25 失败、24 通过，修复后 49 项通过，`10-automations-red.log`、`10-automations-green.log`。 |
| `pnpm exec vitest run apps/engine/test/dashboard-recovery.test.ts` | 修复前 1 失败、5 通过，修复后 6 项通过，`10-engine-red.log`、`10-engine-green.log`。 |
| `pnpm exec vitest run plugins/homecli/test/target-workspaces.test.ts` | 6 项通过，`10-target-workspaces-green.log`。 |
| `pnpm --filter <包> run typecheck` | `@huhu/plugin-automations`、`@huhu/engine`、`@huhu/plugin-homecli` 分别通过，`10-{automations,engine,homecli}-types.log`。 |
| `pnpm exec oxlint -c oxlint.json --format json <本任务源码、测试和检查脚本>` | 8 文件、0 条诊断、退出 0，`10-oxlint-result.log`。 |
| CSS 前缀与引用定向探针、Knip 工作区配置检查 | 两份样式中的 91 个现行类名获前缀规则接受，插件代码的 83 个类名引用均有定义，确认 `taskkill.exe` 的工作区配置，`10-css-knip-probe.log`、`10-css-reference-probe.log`。 |
| `git diff --check` | 通过。 |

Lead 在同一整合候选复跑全量 Vitest、lint（含 stylelint/CSS 检查）和 Knip，以及以下 E2E。

- `tests/e2e/agents/homecli-candidate.spec.ts`「#19 11 停用 SSH 后用两台隔离 HC 启动 Agent，断流重挂并区分同名历史」。
- `tests/e2e/agents/homecli-machines.spec.ts`「homecli 区分机器协议重连和可见的官方登录终端」。

实施者未运行上述全量检查和 E2E，未运行构建、打包或截图取证。Windows/macOS、真实 SSH 和密钥、真实远程 HC machine 与发布打包未验证（用户自测）。

## 阻碍与接续

无。

## Lead 验收

done。最终候选 main@90936598：全量 Vitest 270 文件/2778 例通过、test:vendor 526 文件/9146 例通过、typecheck 全部通过（/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/final-*.log）。本任务 lint/knip 项已在候选中消失。保留待全量 E2E。

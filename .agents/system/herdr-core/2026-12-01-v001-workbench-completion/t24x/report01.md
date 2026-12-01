# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t24x
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t24x/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t24x/report01.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/evidences/P02-unified-global-timezone.md
- 执行结果 — done

## 成果与运行指针

- 分支 `v001/timezone`，提交 `e58bdd77c298a99257c8144fb5c30d7932cff49b`，工作树干净。`git merge-tree --write-tree v001/ui HEAD` 成功，检查了 P01/P03 共用的 CSS 和用例。
- 设置由 `packages/kernel/src/capabilities/system.ts` 持久化，并在成功提交后通知同一 Vault 的客户端。恢复系统时区由 Engine 解析。`apps/engine/src/boot.ts` 让现有消费者、账本和自动化共用动态 getter，读取与 Cron 切区一起保存的生效时刻。`packages/workbench/src/engine-client/query.ts` 取消当前 Vault 正在读取的旧查询并刷新已打开视图，未打开的视图下次读取新区。定向用例验证旧响应迟到时仍保留新区和其他 Vault 的缓存。
- 设置页采用确认原型的下拉、恢复按钮和保存反馈。选项包含原型常用区、当前区及运行环境提供的 IANA 列表。任务提醒、跟进、收件箱提醒及自动化编辑器共用工作台时区。删除了局部折叠、局部时区草稿、规则及计划触发字段。读取失败显示重试并保留草稿，依赖时区的新提交需成功读取设置。绝对时刻切区只换显示。纽约 2026-03-08 02:30 的 gap 和 2026-11-01 01:30 的 05:30Z/06:30Z 选择由共享日期组件校验。
- `plugins/automations/src/engine/scheduler.ts`、`service.ts` 和发生项入口在切区后重装钟面规则，屏蔽过期回调与未受理的旧排队操作，已持久受理的发生项继续完成。00:15 示例在 `2026-12-01T16:30Z` 从 UTC 切台北，下一次为 `2026-12-02T16:15Z`。定向测试覆盖旧 UTC 槽无回执、任务扫描日界、重启只补宽限内最近一项、重复切区及 interval 节拍。
- `plugins/ledger/src/engine/store.ts` 在读写快照中捕获全局区。账本配置与 Huhu 备份只保存账本事实。日界消费者包括总览、流水、账户、对账、预算、报表、固定收支、贷款和 CSV。两本账的 `2026-11-30T16:30:00Z` 流水切台北后从 11 月移至 12 月，切回复原。单测对照两个月、单日余额及流水身份。固定收支测试确认既有期次及原时刻得到保留，未来期次随新区重算。
- 建账和账本设置去除业务时区，建账弹窗依次显示名称、默认币种、首个资金账户。第三方账单与 HomiBook 提供「导入数据来源时区」，默认跟随全局，可在当前向导覆盖。HomiBook 单测同时核对无偏移量和含偏移量的原值及入库后的跨日归集。原生 Huhu 恢复界面按导入类型隐藏该字段。
- 对照了确认原型 `782f1908` 源码、原型截图 04/05 和用户标注截图 03/09。生产设置、任务、自动化与账本各自承载对应界面。沿用 Huhu 日程表单、日期转换、Croner 和账本查询。提交信息记录了确认原型源码的固定提交链接。

### 实际运行

逐文件执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <路径>`，最终 15 文件通过，共 215 个用例。服务测试首次发现 Scheduler 回调旧断言漏了新受理检查参数，修正后 49 项通过。日期测试通过并输出已有 React `act` 警告。

| 文件 | 通过 |
| --- | ---: |
| `packages/ui/test/date-fields.test.tsx` | 11 |
| `packages/workbench/test/engine-client.test.ts` | 39 |
| `packages/kernel/test/notifications.test.ts` | 7 |
| `packages/contracts/test/automation-plan.test.ts` | 3 |
| `packages/contracts/test/ledger.test.ts` | 13 |
| `plugins/automations/test/scheduler.test.ts` | 14 |
| `plugins/automations/test/task-scan-occurrences.test.ts` | 43 |
| `plugins/automations/test/default-task-scan.test.ts` | 7 |
| `plugins/automations/test/cron-presets.test.ts` | 13 |
| `plugins/automations/test/service.test.ts` | 49 |
| `plugins/ledger/test/reports-engine.test.ts` | 4 |
| `plugins/ledger/test/import-engine.test.ts` | 3 |
| `plugins/ledger/test/homibook-migration.test.ts` | 3 |
| `plugins/ledger/test/recurring-engine.test.ts` | 3 |
| `plugins/ledger/test/backup-engine.test.ts` | 3 |

`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm --filter @huhu/workbench exec tsc --noEmit -p . --pretty false` 通过。同样命令对 `@huhu/plugin-automations` 和 `@huhu/plugin-ledger` 各因 `vendor/cordis`、`vendor/cosmokit` 的 105 条 TypeScript 诊断未通过，输出未出现对应插件或公共业务代码的 TypeScript 诊断。`git diff --check` 通过。

### Lead 验收入口

- `pnpm e2e tests/e2e/workflows/task-journey.spec.ts -g 'T4.1 与 T5.5' --workers=1`。核查 DST、设置读取失败重试、草稿保留、切区预览和规则写入。
- `pnpm e2e tests/e2e/workflows/automation-forms.spec.ts -g 'P02 设置变更重排未来计划且发生项唯一' --workers=1`。对照规则预览、计划下次时间和实际发生项。
- `pnpm e2e tests/e2e/workflows/ledger.spec.ts -g 'P02 两本账切区跨月与导入来源' --workers=1`。核查另一已打开客户端刷新、两账本切回、来源默认值与覆盖。
- `pnpm e2e tests/e2e/shell.spec.ts -g '设置：时区改变后' --workers=1`。核查设置下拉保存和 Engine 拒绝非法 IANA 时区。
- 对照原型截图 04、05 核查设置下拉与恢复按钮、日程摘要与重试状态、新建账本三字段及焦点、来源时区与「跟随全局」。补核 HomiBook 与原生恢复步骤、账本预算和报表下钻。

### Modern Web Guidance

- `coordinate-global-events` 强调 “detect and warn users about scheduling conflicts during DST transitions”。沿用项目已装的 `@internationalized/date` 判断 gap/fold 和 `Intl.DateTimeFormat` 显式指定 IANA zone 显示 instant，符合独立 Web 的 Baseline 目标。
- `forms` 要求 “always associate `<label>` with its input”。全局设置和导入继续通过项目原生 Select 及字段标签操作，加载失败由可访问告警和重试按钮反馈。

## 阻碍与接续

- 按实施分工，Playwright、实机截图、构建、打包、全仓测试、全仓 typecheck/lint 与 knip 均未运行。其余更新后的夹具由 Lead 终验。两项插件单包类型检查的 vendor 诊断仍待整合验收核对。
- 无运行附件。未修改业务票、业务验收报告和 manifest。

## Lead 验收

- 清单决定：done（2026-12-01，Lead 核对提交 e58bdd77 并以双亲合并 16d50f5f 合入 main，静态检查/knip/typecheck/build 通过；业务验收报告 P02-unified-global-timezone.md 将于整合 E2E 与视觉复核后统一填写）。

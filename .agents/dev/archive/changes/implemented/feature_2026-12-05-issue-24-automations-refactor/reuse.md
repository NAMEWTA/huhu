# 复用台账：Issue #24

> 依据根 `AGENTS.md` 的复用优先顺序。基线 `b391f0a6`。

## 1. 复用评估表

| 需求点 | ① Huhu 现有实现 | ② temp/sources 本地核实 | ③ 成熟依赖 | ④ GitHub 参考 | 决定 |
| --- | --- | --- | --- | --- | --- |
| 周期计划的配置、修订与准入边界 | `PeriodicPlans`（`periodic-plans.ts`）、`PERIODIC_PLANS_SERVICE` | — | — | — | 复用并扩展为唯一计划服务；删除来源名单硬编码与 `legacy`/`defaults` 导入 |
| 发生的唯一键与 SQLite 日志 | `PeriodicOccurrences`（`periodic-occurrences.ts`） | — | — | — | 复用 |
| cron、间隔、错过判断 | `shared/cron.ts`（`PRESETS`、`missedRun`、`nextIntervalAt`）；`scheduler.ts` 使用 croner | — | croner ^11.0.0（已在 `plugins/automations/package.json` 中） | — | 复用 croner 与现有工具函数；不新增依赖 |
| 全局暂停 | `ScheduleGate`（`schedule-gate.ts`） | — | — | — | 复用 |
| 时区 | `settings.time.zone`，`periodic-plans.ts` 的 `timeZoneChanged()` | — | — | — | 复用 |
| 计划列表、详情、主从布局 | `PlanDirectory.tsx`（886 行）、`plan-presentation.ts`、`shared/plan-directory.ts` | 见 ②（Orca） | — | — | 复用布局与焦点行为；去掉按动作分支的专用弹窗与三个并列入口 |
| 历史 | `OccurrenceHistory.tsx`、`shared/occurrence-history.ts` | — | — | — | 复用 |
| 声明式字段表单 | `CronScheduleFields.tsx`、`PlanScheduleControls.tsx`（已有排期控件） | 见 ②（Orca 的 cron 面板）、见 ④（Cronicle 字段声明） | — | — | 复用排期控件；参数表单由动作定义的 schema 驱动，需新写 |
| 管理类型与字段策略 | 无 | 无 | 无 | Cronicle 参数定义（固定 URL 见第 3 节）、Orca 插件 API `creationKey`（固定 URL 见第 3 节） | **自行设计（⑥）**：未发现现成实现；参考 ② 与 ④ 的做法，并以 Huhu 的契约风格落地 |
| 动作注册（`registerAction`） | 无统一注册；各来源以 `api.provide(periodicPlanSourceService(...))` 提供 `PeriodicPlanSource` | 无 | — | — | 基于现有 `PeriodicPlanSource` 小范围适配（⑤） |
| 错过策略 | `catchUp: "enabled-windows"`、`missedRunGraceMinutes` | — | — | Kestra 恢复选项（固定文件与行号见第 2、3 节） | 复用现有；按动作声明 skip / 最近一次 / 有限窗口 |
| 执行与结果核对 | 各领域回执（Tasks `acceptRule`、Mail `outbox.submit`） | — | — | T3Code 挂起发生 E2E（见 ②） | 复用领域回执，计划层只存关联 ID |
| 工作台“计划”视图的 E2E | `tests/e2e/workflows/automation-center.spec.ts` | — | — | — | 复用并扩充 |

## 2. 实施时的固定提交核验

Lead 从 GitHub 按完整 commit SHA 读取 commit、tree 和原 Issue 给出的每个文件，按 Git blob 编码复算对象 ID，逐一核对源文件中的引用行范围。以下快照位于 `temp/sources/pinned/`，路径按上游保留。

| 来源及固定提交 | Git tree | 快照与文件数 |
| --- | --- | --- |
| [Orca](https://github.com/stablyai/orca/commit/272f5641458f6f26b3ea95ee154dda1f0f550b61) | `99009ec69f6e622f01ccd19741ed79400183a346` | `orca-272f5641/`，5 个 |
| [T3 Code](https://github.com/pingdotgg/t3code/commit/6a00740f738fc6e1b762aee17eeff1673e6a7a54) | `18045d759d94fe9e7e2e47d8f71ad8f380f50fb3` | `t3code-6a00740f/`，2 个 |
| [Cronicle](https://github.com/jhuckaby/Cronicle/commit/58594f350f695e82b4ef43f1879367540025db71) | `e5ea03ce75ece4da13ca85b59cef09de6c83c423` | `Cronicle-58594f35/`，2 个 |
| [Kestra](https://github.com/kestra-io/kestra/commit/61fba4983b322a669bff428aa0f31e49db423a80) | `37b5d4bfee25be6c3c83ef470eb9f5b7cd15f0f4` | `kestra-61fba498/`，1 个 |

原件目录 `temp/dev/2026-12-05-program-issues-21-24-25/runs/` 中的 `pin-*.json` 记录路径、blob、SHA-256、行数与锚点。实施引用下表范围时可以直接读取原文。[Issue 固定引用](source/issue-24.md)

## 3. 已核验的引用位置

- Orca（`272f5641`）：列表 `AutomationListTableHeader.tsx` L19–43；详情 `AutomationDetailActions.tsx` L45–100；cron 编辑器 `AutomationCustomCronPanel.tsx` L28–65；到期处理 `automation-trigger-runs.ts` L53–98；插件 API `plugin-host-api.md` L346–375。
- T3Code（`6a00740f`）：局部面板 `ThreadAutomationsPanel.tsx` L76–102；挂起 E2E `held-scheduled-occurrence.e2e.ts` L57–75。
- Cronicle（`58594f35`）：参数定义 `docs/WebUI.md` L683–706；表单实现 `Schedule.class.js` L1662–1710；首页 `docs/WebUI.md` L96–139。
- Kestra（`61fba498`）：恢复交互 `TriggerEnableDialog.vue` L15–68；恢复选项 kestra.io 文档（外部页面，未读取）。

## 4. ⑤ 小范围适配计划（待 spec 确认）

1. 字段声明表单：参考 Cronicle 的参数声明，但 schema 用 Huhu 的 zod 契约（`packages/contracts`）表达，前端只渲染。
2. 预览与 cron 说明：参考 Orca 的 cron 面板（未来三次时间与自然语言说明），与现有 `CronScheduleFields.tsx` 合并，避免第二套。
3. 挂起发生展示：参考 T3Code 的挂起 E2E 形式，写入 Huhu 的 E2E 规格。

## 5. ⑥ 确需自行开发的部分

- 内置实例的用户覆盖与升级合并（“只更新未覆盖字段”）：未发现现成实现。
- 服务端字段策略（`editableFields` / `fixedFields` / `allowedOperations` 的推导与校验）：未发现现成实现。

## 6. 许可证

根 `AGENTS.md` 写明：参考项目的源码可直接复制或改写，但须符合 Huhu 的命名、目录、设计系统与测试规则，并在规格中写明固定提交 URL。本台账满足该要求；本次未复制任何上游源码。

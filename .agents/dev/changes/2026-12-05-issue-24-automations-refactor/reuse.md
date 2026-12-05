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
| 错过策略 | `catchUp: "enabled-windows"`、`missedRunGraceMinutes` | — | — | Kestra 恢复选项（固定 URL 见第 3 节，本地未克隆） | 复用现有；按动作声明 skip / 最近一次 / 有限窗口 |
| 执行与结果核对 | 各领域回执（Tasks `acceptRule`、Mail `outbox.submit`） | — | — | T3Code 挂起发生 E2E（见 ②） | 复用领域回执，计划层只存关联 ID |
| 工作台“计划”视图的 E2E | `tests/e2e/workflows/automation-center.spec.ts` | — | — | — | 复用并扩充 |

## 2. ② temp/sources 本地核实（HEAD 与路径）

| 克隆 | 本地 HEAD | 说明 | Issue 引用的固定提交 | 本地是否可读 |
| --- | --- | --- | --- | --- |
| `temp/sources/orca` | `7041ea02` | 独立 git 仓库 | Orca `272f5641` | **否**：`git cat-file` 失败（禁止惰性拉取时） |
| `temp/sources/orca-latest` | `33751fd037` | 独立 git 仓库 | 同上 | 同上 |
| `temp/sources/t3code-latest` | `9c5dea3b0` | 独立 git 仓库 | T3Code `6a00740f` | **否** |
| `temp/sources/t3code-pin-5c9b36d` | 无 | **不是 git 仓库**（`git` 上溯到 Huhu 仓库，不能用作上游提交证据）；目录内含文件，mtime 为 2026-12-04 | 名称暗示 `5c9b36d`，与 Issue 的 `6a00740f` 不一致 | 文件可读，提交归属无法证明 |
| `temp/sources/t3code` | 无 | 空仓库：`master` 无提交，`FETCH_HEAD` 存在，惰性拉取失败 | — | 不可用 |
| Cronicle | — | 本地无克隆（`temp/sources/cronicle` 不存在） | 固定 URL 见第 3 节 | **未读取**，仅依据 Issue 引用 |
| Kestra | — | 本地无克隆 | 固定 URL 见第 3 节 | **未读取**，仅依据 Issue 引用 |

### 路径存在性核对（按 HEAD 或指定版本）

| 路径 | 所在克隆 | 结果 |
| --- | --- | --- |
| `src/renderer/src/components/automations/listing/AutomationListTableHeader.tsx` | orca @ `7041ea02` | 存在 |
| `src/renderer/src/components/automations/authoring/AutomationCustomCronPanel.tsx` | orca @ `7041ea02` | 存在 |
| `docs/reference/plugin-host-api.md` | orca @ `7041ea02` | 存在 |
| `src/renderer/src/components/automations/details/AutomationDetailActions.tsx` | orca @ `7041ea02` | **不存在**；在 orca-latest `33751fd0` 中存在 |
| `src/main/automations/automation-trigger-runs.ts` | orca @ `7041ea02` | **不存在**；在 orca-latest `33751fd0` 中存在 |
| `src/renderer/src/components/automations/details/AutomationDetail.tsx` | orca-latest `33751fd0` | 存在 |
| `apps/web/src/components/chat/ThreadAutomationsPanel.tsx` | t3code-latest `9c5dea3b0` | 存在 |
| `scripts/scenarios/held-scheduled-occurrence.e2e.ts` | t3code-latest `9c5dea3b0` | 存在 |

**结论**：Issue 引用的固定提交与行号无法在本地核对；只能确认 HEAD 上的同名文件存在。规格中的固定 URL 在实施前应以 `git ls-remote` 或联网读取补核，本次未联网，未核对。

## 3. ④ 固定 URL（来自 Issue #24，未在本地读取其内容）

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

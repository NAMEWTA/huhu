# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs
- terminal_address — t2cd
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cd/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cd/report01.md
- 业务验收报告 — 无
- 执行结果 — done（文档交付完成；按任务要求未运行构建、测试或全仓检查）

## 成果与运行指针

- /home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-24-automations-refactor/research.md
- /home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-24-automations-refactor/reuse.md
- /home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-24-automations-refactor/brief.md
- 观察基线 SHA：main HEAD `b391f0a6993dc616db1ba985c9532411cac8a6f2`；Issue 基线 `5eee0e9e`，二者间仅 1 个文档提交，审计路径无漂移。

关键发现：
1. 契约 `PlanSummary` 无管理类型（builtin/user）与字段策略（editableFields/fixedFields），Issue 陈述成立。
2. 周期来源名单写死在 `automations/src/engine/index.ts:375`；计划存储分六套，规则 cron 仍走独立 `Scheduler`。
3. 违反“未发布阶段不做兼容”的旧读取器：periodic `legacy`/`defaults` 导入与 `imported`、`readLegacyOccurrence`、`envRefs`/`hasLegacyTerminalEnvironment`、mail `readLegacy`、versioning `legacy()`。
4. Mail Outbox 当前无定时发送，属新增能力。
5. #25 耦合：五处各自返回 `plugin-disabled`（periodic、task-reminder、focus、follow-ups、observations），需统一；kernel `plugin-manager.disable()` 发布 `plugin.stateChanged`。
6. #21 耦合：`task-scan-tools.ts:105-107` 外部主体只接受 cli/mcp/http，拒绝 desktop 与 web:*；注入点 `apps/engine/src/boot.ts:640`。
7. 上游：Orca `272f5641` 与 T3Code `6a00740f` 本地不可读；`t3code-pin-5c9b36d` 不是 git 仓库；`temp/sources/t3code` 为空仓库；Cronicle、Kestra 本地无克隆，仅依据 Issue 固定 URL 记录。
8. lint 门禁 `queuesItself` 只识别标识符回调，箭头函数形式的自调度 setTimeout（如 ssh `monitors.ts:515`）可能漏检（推断，待实施确认）。

## 阻碍与接续

未完成的核对（均已在文档中标注，非阻塞交付）：
- 未逐行通读：`service.ts`、`follow-ups.ts`、`observations.ts`、`reminder-deliveries.ts`、`terminal-environment.ts`、`scan.ts`、`focus-deadline.ts` 及 UI 大部分文件；仅确认符号与入口。实施前需补读。
- 未联网核对 Issue 引用的固定提交 URL；Orca `272f5641`、T3Code `6a00740f` 需 `git ls-remote` 或联网补核。
- `plugins/notes/src/engine/wiki/capabilities.ts`、`execution-receipts.ts` 的豁免注释未逐行核对。
- 未运行任何构建、类型检查或测试（任务范围禁止）。

## Lead 验收

- 清单决定：`done`（2026-12-05 12:23 +08:00，Lead `t2c8` 验收通过）
- 核验产物：`.agents/dev/changes/2026-12-05-issue-24-automations-refactor/{research.md,reuse.md,brief.md}` 全部落盘、链接有效、无源码改动；全仓现役定时消费者、旧格式读取器清单与跨 Change 耦合完整记录。
- 后续安排：回收临时 worker `t2cd`，待 `t2cf` 完成后统一收敛跨 Change 契约并进入 Wave 2。

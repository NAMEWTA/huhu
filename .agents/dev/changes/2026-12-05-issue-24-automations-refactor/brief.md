# 需求简报：Issue #24 Automations 通用定时插件重构

> 来源：GitHub Issue #24（`NAMEWTA/huhu`，状态 OPEN，评论 0 条）。原文快照见 [source/issue-24.md](source/issue-24.md)，原生 JSON 见 [source/issue-24.json](source/issue-24.json)，来源说明见 [source/README.md](source/README.md)。
> 分析依据：[research.md](research.md)、[reuse.md](reuse.md)。

## 用户目标

- 谁：Huhu 用户（Vault 所有者）与模块开发者。
- 问题：Vault 内的业务定时分散在各插件，中心与来源页面的模型不统一，用户看不到全部定时的运行时间、负责方和允许修改的内容；模块新增定时需要改中心代码。
- 期望：一个页面列出本 Vault 的全部业务定时；每条计划标明“内置”或“用户创建”，并清楚显示哪些参数可改、哪些由模块固定；模块注册一次动作即可接入，无需修改中心 UI 或调度循环。
- 交付到：自动化中心（计划 / 触发记录 / 运行三个视图）与 Tasks、Mail 的来源视图。

## 来源与已有决定

| 来源 | 版本 / 时间 | 相关事实或用户决定 |
| --- | --- | --- |
| Issue #24 正文 | 创建与更新 2026-12-05T02:19:08Z；抓取 2026-12-05T12:10:00+08:00 | 需求正文 16942 字符；无评论；无附件 |
| Issue 引用的 Huhu 基线 | `5eee0e9e` | 与初审 `b391f0a6` 相比仅有 1 个文档提交，相关路径无变化 |
| 根 `AGENTS.md` | 当前 | 未发布阶段不做兼容；复用优先；本机资源与测试边界 |

已有决定（来自 Issue，本次未改动）：
- 允许替换旧 schema、写接口、表单和持久化布局，不要求兼容旧版本。
- 内置计划对用户不可删除；用户计划可删除。
- Tasks 默认扫描为内置，频率可改，归属与动作锁定。
- 三条必须跑通的真实链：To Do 提醒、Tasks → homecli 派遣（模板每次一份新任务）、Mail 指定版本草稿的定时发送（首版限一次性）。
- 「每个对象确保一条内置计划」由 Mail 账户同步和最小测试插件验证。

正式行为规格与决策依据见 [spec.md](spec.md)、[decisions.md](decisions.md)。
架构方案与实施计划见 [design.md](design.md)、[plan.md](plan.md)。

## 首次调研基线（`b391f0a6`）

摘要（详见 [research.md](research.md)）：

- 契约 `packages/contracts/src/automation-plan.ts` 有 `PlanSummary`、`PlanWrite`、`PeriodicPlanSource`，但没有管理类型或字段策略。
- 周期来源名单硬编码在 `plugins/automations/src/engine/index.ts` 第 375 行。
- 计划存储分为规则、周期计划（`periodic-plans.json`）、任务提醒（`task-reminder-plans.json`）、观察、跟进、专注截止六套，目录在 `plans.ts` 的 `catalogue()` 中合并。
- 规则 cron 仍使用独立的 `Scheduler`（`scheduler.ts`），与周期引擎并存。
- 现存多处旧格式读取器（`legacy`、`defaults` 导入、`readLegacyOccurrence`、`envRefs`、`hasLegacyTerminalEnvironment`、mail `readLegacy`、versioning `legacy`），与 AGENTS.md 冲突，应在本次删除。
- Mail Outbox 当前没有任何定时发送能力，需新增。
- 默认任务扫描已是 `every15` 规则，删除后有 tombstone 标记。
- 未经验证的推断：SSH 监控面板存在计划与 UI 租约两条采样路径，需设计时统一（见 research.md 第 5 节）。

## 范围与非目标

范围内：
- 统一计划契约：管理类型（内置 / 用户创建）、来源、owner、字段策略、允许操作。
- 动作注册与内置计划定义；内置实例对象生命周期登记与注销。
- 统一的写入服务与服务端校验（越权字段、混合补丁整体拒绝、版本冲突）。
- 统一工作台列表、详情、编辑、历史（桌面与窄屏）。
- 以 Tasks 默认扫描、用户提醒、Tasks → homecli、Mail 草稿定时发送为首批消费者；其余消费者逐项归类（research.md 第 5 节）。
- 删除被替换的旧调度入口、旧导入路径、旧读取器与旧 UI 分支（同一提交内）。

非目标（依 Issue 与 AGENTS.md）：
- 不迁移旧计划、不重放旧发生；旧计划由用户按新版重建。
- 不为 Windows / macOS 做验证范围之外的运行验证；交付仍按 CI 三平台出包。
- 不在本 Change 内改 Tasks 或 Mail 的业务正文与凭据逻辑。

## 成功条件

Issue 验收清单（原文见 [source/issue-24.md](source/issue-24.md) 的“验收用例”）：
- 分类与来源：内置与用户提醒在“全部”中可见，并可按管理类型切换；模板只生成用户计划。
- 锁定一致性：内置扫描可在允许值之间改频率并恢复默认；固定字段在桌面、Web、CLI/MCP 与内部路径均被拒绝且不部分落盘。
- 注册即接入：最小测试插件注册字段后，中心自动出现表单、只读原因与历史；插件停用与恢复状态正确。
- 时间与幂等：一次性、间隔、日历、全局时区变化、夏令时、错过窗口、暂停恢复均可预期；重复 tick 与重传不重复受理。
- 三条领域链：To Do 完成后不误提醒；模板每次一份任务；邮箱测试传输覆盖草稿变更、异步受理、部分成功与未知回执。
- 工作台：桌面双栏与窄屏可完成查询、查看、改期、保存、返回；键盘可完成全部操作。
- 规模与回归：1,000 计划与 100,000 模拟发生的首屏与翻页基线（实测尚未进行）。
- 架构门禁：业务插件不新增私有定时循环（见 research.md 第 10 节的门禁缺口）。

八项验收的实现与验证归属见[计划反查表](plan.md#原-issue-八项验收反查)。

## 已决事项与当前交接

[初次调查的问题与原编号](https://github.com/NAMEWTA/huhu/blob/18aa6bea6be8d15c80997ef41e80649ad5c7f8d8/.agents/dev/changes/2026-12-05-issue-24-automations-refactor/brief.md#待决问题)

| 调查事项 | 现行决定 |
| --- | --- |
| 注册、停用与恢复 | Kernel 注入受信作用域，Automations 负责动作目录、计划与唯一时钟。停用保留已存计划，拒绝新执行。首次启用按对象确保内置实例。 |
| SSH 与工作台专注 | 每个 SSH 监控面板一条内置计划。用户启动专注时建立一条用户计划，首页与中心共享 planId。 |
| 状态与旧规则 | 计划及发生记录使用 Vault 本地单一 SQLite。升级时按新版重建旧规则。领域已受理的工作在原模块可查。 |
| Mail 草稿与执行身份 | 发送计划绑定确认的草稿修订。手动运行使用统一主体，定时发生按实例、修订、时隙领取。 |
| 获准终端 | #28 01 交付 HC 启动接口，#24 06 保留动作批准和领域回执并迁移唯一执行点。 |

D03、D10、D13 和工作台原型已于 12 月 6 日确认。D09 和复用台账给出四个外部实现的固定提交与核验范围。[决策与来源](decisions.md) · [签收记录](prototype-review.md) · [实施进展](plan.md)

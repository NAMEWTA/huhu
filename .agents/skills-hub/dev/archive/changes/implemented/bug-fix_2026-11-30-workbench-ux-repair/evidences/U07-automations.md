# U07 自动化与提醒类表单验收

**未验证。** 本轮只交付文档。实施后按票中的验收项记录候选版本、环境、操作、实测结果与未覆盖范围。[实施票](../tasks/U07-automations.md)

## 实施记录

**实施完成，待 Lead 验收。** 实现提交 `33f5250dcbbae8e63bfddba51ae6a2e5b8fdedbd`。验证环境为 Linux x86_64、Node 24.22.1。

- 规则编辑沿用共享原生对话框、容器双栏和固定底栏。左侧是“做什么”，右侧是“何时”，“高级”默认收起。错过宽限、扫描并发、派遣窗口、模型高级设置和候选预览都保留在对应动作下。四种已有动作的验证和写入参数沿用原 Engine。
- 分钟间隔、每日、每周指定日、自定义共用一套表单。分钟选择覆盖可由一个现有 cron 表达式准确表示的间隔，包含原来的 5 分钟、15 分钟和每小时。每日、工作日和指定星期使用拟保存的 cron 生成摘要，任意合法自定义表达式仍可提交。时区默认取工作台设置，修改入口在摘要旁，后三次触发继续由 Engine 预览。
- 自动化中心、任务详情的一次性提醒与跟进、各类计划改期共用“做什么 / 何时”的表单和时区摘要。一次性表单用同一个 UTC 时刻作为保存值。收件箱入口与中心模板都创建周期整理提醒，保存为暂停，启用后发站内通知提醒用户处理待办记录。
- 版本冲突保留草稿，未知结果继续核对原请求。复用了既有动作、能力描述符、计划写入和前端预览。依赖和锁文件无变更。 [固定原型和源码](../../../../../../../../docs/upstream/ledger.md#u07-自动化与提醒表单)

### 已运行

测试和包检查全程串行持 `/home/wta/projects/huhu/temp/dev/verify.lock`，启动前检查系统、父 cgroup 与磁盘余量。命令前缀为 `volta run --node 24.22.1`，其后使用 `pnpm exec vitest run <文件>` 或 `pnpm --filter @huhu/<包> run typecheck`。原始日志在 `/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U07-automations/`。

6 个定向单测文件共 36 项通过。

| 定向单测文件 | 通过 |
| --- | ---: |
| `plugins/automations/test/cron-presets.test.ts` | 12 |
| `plugins/automations/test/plan-directory.test.ts` | 4 |
| `plugins/automations/test/use-draft-dismissal.test.tsx` | 7 |
| `plugins/automations/test/periodic-plans.test.ts` | 1 |
| `packages/ui/test/date-fields.test.tsx` | 9 |
| `packages/ui/test/shared-layout.test.tsx` | 3 |

- 包级类型检查通过的包为 `ui`、`plugin-automations`、`plugin-tasks`、`plugin-inbox`、`workbench` 与 `desktop`。
- `git diff --check` 和 5 个变动的 Playwright spec 语法检查通过。分钟档位的激活间隔、时区改选后绝对时刻与日程摘要、原预设往返与自定义保真有定向单测覆盖。

### 待 Lead 运行的 E2E

| 路径 | 用例 |
| --- | --- |
| `tests/e2e/workflows/automation-forms.spec.ts` | U07 四种规则动作在 1280×800、125% 下可一屏创建，预设摘要与保存计划一致<br>U07 收件箱整理提醒和任务一次性提醒共用表单，保存实际计划 |
| `tests/e2e/workflows/automation-center.spec.ts` | AW2：模板只填草稿，目录组合筛选并保留原计划身份<br>AW3：扫描草稿预览无写入，关闭保护草稿并保留并发冲突输入<br>AW3：独立 Web 窄容器保留编辑内容和返回焦点<br>AW3：保存请求在途时退出不被取消，响应返回后桌面进程退出 |
| `tests/e2e/workflows/task-journey.spec.ts` | T4.1 与 T5.5 在工作台处理 DST 回拨与缺口、保留启用状态并预览三次新触发（U02 重跑和 U07 时区修改） |
| `tests/e2e/workflows/acceptance.spec.ts` | 任务详情的一次性跟进可辨别时钟回拨、改期和取消（U02 重跑）<br>F28：关联任务的周期提醒在任务来源和中心使用同一计划<br>F31：自动化中心建立、改期、暂停和删除任务观察 |
| `tests/e2e/shell.spec.ts` | 自动化规则编辑器：新建 Agent 规则（Space / CLI / 提示词 / 每天 09:30）默认暂停，编辑后提示词与时间写入规则文件<br>自动化运行：Agent 规则经 Tasks 派遣，运行页显示已完成和结果并可定位原会话<br>自动化终端命令：新建 terminal 规则并立即运行，输出写入运行记录文件 |

### 未验证

- Linux 真实桌面的一屏布局、获邀 Web 窄屏、实际保存和改期交互、参考截图对照由 Lead 验收。实施者未启动 E2E。
- Windows/macOS、真实 SSH 主机和密钥、真实远程 HC machine 与 release 打包，未验证（用户自测）。

### task07 第二轮审查修复

实施完成，待 Lead 验收。修复提交 `48dd9c7b8a1e6182742efd5a3b2fde41a98877bf`。

按确认原型接受 1 至 1440 的整数分钟。90 分钟保存为 `@every 90m`，重开仍显示 90。以 Unix UTC 起点固定间隔边界，Engine 的预览、实时触发和重启补跑共用该边界，跨夏令时保持 90 分钟。可准确用五字段表达的原预设继续使用 Croner，时区仍用于界面展示。

原型使用已确认的分钟输入。生产端复用现行规则表单、Croner、Scheduler 与计划预览。 [U07 复用台账](../../../../../../../../docs/upstream/ledger.md#u07-自动化与提醒表单)

命令使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1` 前缀，逐文件和逐包串行运行。

- `pnpm exec vitest run plugins/automations/test/cron-presets.test.ts`，13 项通过。[task07-green-schedule.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-green-schedule.log)
- `pnpm exec vitest run plugins/automations/test/scheduler.test.ts`，13 项通过。[task07-green-scheduler.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-green-scheduler.log)
- `pnpm --filter @huhu/plugin-automations run typecheck`，0 错误。[task07-type-automations.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-type-automations.log)
- 合并基线上的新增回归复现问题。[task07-red-schedule.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-red-schedule.log) · [task07-red-scheduler.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-red-scheduler.log)

Lead 复跑以下 Playwright 用例。

- `tests/e2e/workflows/automation-forms.spec.ts` · U07 保存 90 分钟间隔，预览与重开规则一致
- `tests/e2e/workflows/automation-forms.spec.ts` · U07 四种规则动作在 1280×800、125% 下可一屏创建，预设摘要与保存计划一致

未运行 Linux Playwright、截图、构建、打包和全量套件。Windows、macOS、真实 SSH 主机和密钥、真实远程 HC machine 及 release 打包未验证（用户自测）。

### task08 第四批集成复验修复

实施完成，待 Lead 验收。变更提交 `4b4e4c7826f34cecac9b6bc2124d756350030912`。原失败使用 `main@283f71b9`，修复基线为 `7eff73d3`。

继续使用 FormDialog 的双栏布局、独立正文和固定底栏。 [表单实现](../../../../../../../../packages/ui/src/components/Dialog.tsx)

以下为诊断结果和 Lead 复跑的用例。

- `tests/e2e/workflows/automation-forms.spec.ts` 原 L24 · **U07 四种规则动作在 1280×800、125% 下可一屏创建，预设摘要与保存计划一致**。产品。Trace 在任务扫描的双栏及正文高度断言处循环。缩减规则编辑器的纵向内边距及组间距，通过结构、正文溢出像素和逐动作名称报告结果。保留高级默认折叠、四动作保存、预设摘要与 Engine 写入值等要求。 [原失败 e2e-4-0](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-4-0.log)
- `tests/e2e/shell.spec.ts` 原 L3048 · **自动化运行：Agent 规则经 Tasks 派遣，运行页显示已完成和结果并可定位原会话**。验收环境。缺少固定 Codex 变量，桌面启动前即失败。已重算现有隔离夹具的 SHA-256，复跑时注入下文路径。原用例继续要求真实的锁定二进制和受控派遣验证。 [原失败 e2e-4-3](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-4-3.log)

Lead 复跑派遣用例时传入 `HUHU_CODEX_DISPATCH_BIN=/home/wta/projects/huhu/temp/dev/codex-0.170.0/codex-x86_64-unknown-linux-musl`。SHA-256 为 `880819aab735adcf16f36cd628940b9f1e652a36c01d10a5d32f83cc84902971`，匹配本仓库候选脚本锁定值。

逐项使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1` 前缀执行下列命令。

- `pnpm exec vitest run plugins/automations/test/use-draft-dismissal.test.tsx` · 7 项通过 · [task08-automation-draft.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-automation-draft.log)
- `pnpm exec vitest run plugins/automations/test/cron-presets.test.ts` · 13 项通过 · [task08-automation-cron.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-automation-cron.log)
- `pnpm --filter @huhu/plugin-automations run typecheck` · 0 错误 · [task08-type-automations.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-type-automations.log)

Linux Playwright 与实际界面截图待 Lead 验收。Windows/macOS、真实 SSH 主机和密钥、真实远程机器及 release 打包未验证（用户自测）。

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：`plugins/automations/test/` 在全量 Vitest（`c12-vitest.log`）通过；`tests/e2e/workflows/automation-forms.spec.ts`、`tests/e2e/workflows/automation-center.spec.ts`（`c2-e2e-workflows-1.log`）与 `u09c-5.log`（18/18）全通过。Windows/macOS 为未验证（用户自测）。

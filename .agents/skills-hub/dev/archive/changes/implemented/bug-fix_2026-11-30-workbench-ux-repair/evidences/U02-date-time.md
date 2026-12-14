# U02 统一日期、日期时间、时刻与区间组件验收

**未验证。** 本轮只交付文档。实施后按票中的验收项记录候选版本、环境、操作、实测结果与未覆盖范围。[实施票](../tasks/U02-date-time.md)

## 实施记录

**实施完成，待 Lead 验收。** 实现提交 `78c38fea77c4b85582d8c68b0c0a52048552a79a`，运行环境为 Linux x86_64、Node 24.22.1。

- `packages/ui` 新增日期、日期时间、时刻和日期区间控件。账本报表使用双月历和“本月”“本年”快捷项。流水起止字段支持单独筛选一端。
- 替换 6 个文件中的 9 处旧共享组件调用和 15 处原生输入。移除旧日期组件、样式和 Tasks 私有夏令时换算。任务保留 ISO 绝对时刻，指定时区的壁钟值可写入 `disambiguation`。
- 日期框跟随工作台文档语言，中文分段依次为年、月、日，月历周一开头。弹层挂载在最近的 Huhu 原生对话框内，复用 React Aria 的日历键盘导航和焦点恢复。
- React Aria Components 1.22.1 与 `@internationalized/date` 3.12.4 由 `pnpm add --filter @huhu/ui` 持锁安装，更新 `packages/ui/package.json` 和根 `pnpm-lock.yaml`。[上游固定提交和落点](../../../../../../../../docs/upstream/ledger.md#u02-共享日期组件)

### 已运行

下列包级类型检查和定向验证均持 `/home/wta/projects/huhu/temp/dev/verify.lock` 串行执行。原件位于 `/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U02-date-time/`。

| 命令 | 观察 |
| --- | --- |
| `volta run --node 24.22.1 pnpm exec vitest run packages/ui/test/date-fields.test.tsx` | 7 个用例通过。覆盖三种值往返、Asia/Taipei、America/New_York 回拨两种偏移和春季跳时、中文分段与键盘、表单序列化、区间及原生对话框内 Esc 恢复焦点。 |
| `volta run --node 24.22.1 pnpm exec vitest run apps/desktop/test/host-ui-contract.test.ts` | 5 个用例通过。 |
| `volta run --node 24.22.1 node scripts/check-lint-rules.mjs` | 违规夹具被拦截，`<time>` 和含日期数据属性的文本框通过。 |
| `volta run --node 24.22.1 pnpm exec stylelint packages/ui/src/styles/components/view-etc.css` | 通过。 |
| `volta run --node 24.22.1 pnpm --filter <包名> run typecheck` | `@huhu/ui`、`@huhu/plugin-ledger`、`@huhu/plugin-tasks`、`@huhu/plugin-automations`、`@huhu/plugin-inbox`、`@huhu/desktop` 均 0 错误。 |
| TypeScript JSX 语法树盘点 | 核对 249 个产品 JSX 源文件，静态原生 `date`、`time`、`datetime-local`、`month` 输入为 0。变更的 8 个 E2E 文件和辅助文件通过语法解析。 |

### Lead 待运行的 E2E

| Spec | 用例 |
| --- | --- |
| `tests/e2e/workflows/workbench-pages.spec.ts` | UX05：窄窗口可填写长中文、多个标签与 Agent 日期字段，保存后可重新打开<br>UX06 / TW8 AT-A14：转换身份、待处理跳转与通知清除保留原任务和投递 |
| `tests/e2e/workflows/workbench-baseline.spec.ts` | U1 Inbox、Task 和 Automation 在真实对话框中共享浮层与表单行为 |
| `tests/e2e/workflows/task-journey.spec.ts` | T4.1 与 T5.5 在工作台处理 DST 回拨与缺口、保留启用状态并预览三次新触发 |
| `tests/e2e/workflows/acceptance.spec.ts` | 任务详情的一次性跟进可辨别时钟回拨、改期和取消 |
| `tests/e2e/workflows/ledger.spec.ts` | L5 同一业务午夜在日历和报表可下钻，离线节假日与卡片可以调整<br>L7 账本启用和中心暂停操作同一个固定收支计划，预览未来期次无记账副作用<br>AW4 AU16 账本与中心双向改期同一计划且删除后插件重开不复活<br>L10 财务笔记可关联、打开和修复，Notes 停用时仍可记账和预览复盘 |
| `tests/e2e/workflows/automation-center.spec.ts` | AW3：保存请求在途时退出不被取消，响应返回后桌面进程退出 |
| `tests/e2e/shell.spec.ts` | 自动化规则编辑器：新建 Agent 规则（Space / CLI / 提示词 / 每天 09:30）默认暂停，编辑后提示词与时间写入规则文件<br>任务界面：分类计数、搜索、新建对话框（截止日 / 项目 / Agent 执行）、列表 / 看板 / 月历、详情面板、编辑与删除 |

### 未验证

- Linux 桌面与独立 Web 的真实页面行为、窄窗实际弹层位置、各控件视觉尺寸、主题和参考截图对照，由 Lead 在整合候选上验证。
- Windows/macOS、真实 SSH 与密钥、真实远程机器和 release 打包，未验证（用户自测）。

### Lead 首轮 Linux E2E 回归修复

- Lead 在 `main@6ac07fe2` 的 `e2e-1-3.log` 观察到 DST 缺口提交后找不到 alert。日期字段已经阻止无效提交并显示文案，React Aria 的字段错误未对辅助技术通告。修复在字段错误内加入 alert，保留原来的原生校验与字段关联。
- `e2e-1-4.log` 的一次性跟进断言把分段容器当成焦点目标。共享对话框现在把可编辑的日期分段作为第一字段候选，跳过验证用的隐藏输入。E2E 核对焦点落在中文“年”分段，并保留 Esc 后返回触发按钮的断言。T4.1 使用 Agent 任务作为夹具，使 U04 收敛执行字段后仍覆盖实际入口。
- 修复提交 `c71f7018f6870ecd779aa51f74b9f30cd6470a31`。Node 24.22.1 持锁运行 `pnpm exec vitest run packages/ui/test/date-fields.test.tsx`，修复前两项失败，修复后 8 项通过。原测试核对缺口显示，新断言同时核对通告、禁止提交、首次焦点及 Esc 归还。`pnpm exec vitest run packages/ui/test/shared-layout.test.tsx` 3 项通过，`pnpm --filter @huhu/ui run typecheck` 通过。日志在 `/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U07-automations/`。
- Lead 需重跑上表中 `task-journey.spec.ts` 的 T4.1/T5.5 及 `acceptance.spec.ts` 的一次性跟进。派发时的 trace 当前在指定目录已不可读，定位使用原失败日志与定向夹具。

### 第三批 Linux E2E 回归修复

- 状态 — 实施完成，待 Lead 验收。
- 提交 — `3b3dab774b7290e27daed600850c24f4c4c2ddd7`（`fix(e2e): select daylight saving overlap by its label (U02)`）。
- 沿用 React Aria `Radio`。两处 E2E 点击可见标签，随后核对 radio 已选中，原来的 DST 选择、保存和后续行为断言继续执行。
- Lead 基线为 `main@ae25366e`（Linux、xvfb）。[原始日志与 trace](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead)

以下命令在同一个共享锁的保护下串行执行，每次只运行一个测试文件或一个包的类型检查。

- `volta run --node 24.22.1 pnpm exec vitest run packages/ui/test/date-fields.test.tsx` · 9 项通过。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-ui-date-fields.log)
- `volta run --node 24.22.1 pnpm --filter @huhu/ui run typecheck` · 退出码 0。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/typecheck-ui.log)

Lead 复跑以下用例。

- `tests/e2e/workflows/task-journey.spec.ts` · T4.1 与 T5.5 在工作台处理 DST 回拨与缺口、保留启用状态并预览三次新触发。
- `tests/e2e/workflows/acceptance.spec.ts` · 任务详情的一次性跟进可辨别时钟回拨、改期和取消。

Windows/macOS 和发布包未验证（用户自测）。

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：`packages/ui/test/date-fields.test.tsx`（含 React Aria 3.53.1 F10 补丁回归共 11 例）在全量 Vitest（`c12-vitest.log`）通过，`lint-date-inputs` 门禁 0 错误（`c12-static.log`），`tests/e2e/workflows/task-journey.spec.ts`、`tests/e2e/workflows/ledger.spec.ts`、`tests/e2e/workflows/automation-center.spec.ts`、`tests/e2e/workflows/acceptance.spec.ts` 与 U09 任务/账本/自动化矩阵（`u09c-2.log`、`u09d-3.log`、`u09c-5.log` 各 18/18）全通过。Windows/macOS 为未验证（用户自测）。

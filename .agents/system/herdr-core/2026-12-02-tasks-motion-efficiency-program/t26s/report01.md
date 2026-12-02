# 阶段一 E2E 修复回执

- 执行者为 Herdr Core `t26s`，对应 [task01.md](task01.md)。
- 工作树为 `/home/wta/projects/huhu-s1-fix-e2e`，分支为 `fix/s1-e2e`。
- 基线为 `1c34eb780d1099942c9aa4ef5e42a07e069e91a8`，交付提交为 `ce983b05a9bd3bfaaa5062a51b80dcbc3d90ada4`。
- 实施和静态检查完成，工作树 clean。18 个提交文件都在 `tests/e2e/**`。实际 E2E 等待 Lead 验收。
- 失败原件在 `/home/wta/projects/huhu/temp/dev/stage1-e2e/`。动效 11 号票据在基线中的实际路径为 `workbench-interaction-motion/tasks/11-integration.md`。

## 修改与证据

| 任务项 | 修复与验收依据 | 基线证据 |
| --- | --- | --- |
| 1 · 性能 | `mo11` 及其夹具搬到 `motion-perf.spec.ts`，文件顶层关闭 Playwright trace、截图和录像。静态比对确认用例正文、旅程和预算保持一致。主动采集的 Chromium trace、减少动效截图和 metrics 随用例搬迁。常规配置匹配 `tests/e2e` 内的 spec，`perf.spec.ts` 的其它用例继续使用全局失败 trace。 | `perf.log`、`playwright.config.ts`、`package.json` |
| 2 · Tasks CLI 旅程 | 拆出共享 `helpers/task-codex.ts`。覆盖隔离运行时目录时移除继承的 `WAYLAND_DISPLAY`，保留 `DISPLAY`。C01 使用 Playwright 已有的 env 省略语义，T7.2、W8.2/W8.3 候选包启动也清理了各自的子进程环境。共享夹具明确使用私有 Core、临时资料目录和回环响应服务，并回收夹具。 | `task-journey-nx10.log` |
| 3–4 · Tasks 组合与布局 | 删除回执从弹窗底部关闭。关系图用例精确匹配「打开任务 写文案」，保留轨道、图和按需加载断言。 | `tasks-motion-combo.log`、`tasks-layout.log` |
| 5 · 收件箱删除、分类和弹窗 | 从实际 Electron 渲染窗口读取 `innerWidth/innerHeight` 校验居中。面板计数仅在收件箱分类控件内查询，计入退出层以验证转场结束后仅剩一个面板。筛选空态通过当前分类面板的可访问 heading 核验。 | `knowledge-del.log`、`compact-inbox.log` |
| 6–8 · 记忆与档案 | 知识库先切「记忆」再走审核队列和宽窄屏路径。记忆筛选以实际视口校验。档案字段排序在 Esc 后等待手柄回位至 1px 内并重读双方坐标，仍验证取消与实际排序。档案删除菜单定位到记录面板。 | `knowledge-recall.log`、`knowledge-journey.log`、`archives-tabs.log` |
| 9 · 保险箱 | 验证真实第三账号粘贴后写入唯一剪贴板测试文本，锁定后断言成功取到但延迟的密码回执未覆盖它。原剪贴板文本留在主进程，结束时仅当当前值属于夹具才还原。标签目录在会话挂载或明确刷新时读取。快返可在外壳淡出期间复用原组件，所以旧测试可能等不到 `safe.tags.list`。本例等待淡出层卸载后返回，截住真实目录回执并在锁库后放行，继续检查目录和筛选清空。专门验证同帧清理明文的用例仍执行快返，使用真实的「工作台」标签。 | `safe-tags.log`、`SafeModule.tsx`、`PersonalWorkspace.tsx`、`AppShell.tsx` |
| 10 · 邮件 | 修改连接信息返回第 2 步时，没有保存按钮，第 3 步仍为 inert，列表无新增账户。重新验证后才可进入文件夹步骤。仅在测试 BrowserWindow 降低最小尺寸，继续按实际邮件容器验证 699px 为 stack、700px 为 split，保留 650/920px、草稿和返回焦点校验。 | `mail.log` |
| 11 · 账本 | 备份恢复和三条 U05 以当前活跃层定位，解决淡出期间重复标题、空态和下拉框。多选案例固定双宿主宽屏尺寸，等待流水页和筛选弹层状态，对真实 CSV 请求和下载各设 10 秒等待，保留 CSV 内容、窄屏取消及行选择断言。基线 #9 只有整例 60 秒超时，失败 trace 在共享位置不可用，具体超时点待复验。 | `ledger.log`、`LedgerLayout.tsx`、`Records.tsx` |
| 12 · 外壳 | 引擎重启后进入「已完成」检查一条已完成任务。保险箱窄窗验证 stack 详情打开与主栏 inert / aria-hidden，并核对返回焦点。清除认证、清除索引、撤销令牌分别增加取消初始焦点、取消保留、确认生效。通知用 Esc 收起抽屉。新建任务取消后重开恢复草稿，检查无新增任务。编辑时确认放弃并核对原值。搜索按钮几何校验对四个字段保留 1px 阈值。 | `shell.log` |
| 13 · 提前派遣、一次性跟进和扫描 | 失效 `existing` 目标在提前派遣确认后显示「所选会话已失效或无法使用」，无派遣记录或新会话，重开保留原目标和最早时间。一次性跟进精确匹配保存反馈。W-A 使用真实 `inbox.convert` 并核对任务来源。解锁用例保留等待前置时的扫描拒绝及 UI 完成路径。两条成功场景以 `mode: "new"` 走受控派遣，核对重复扫描、任务详情与自动化运行页同一 `runId`、单次请求、真实结果与任务保持 open。 | `acceptance.log`、`automation-nx08.log`、`804aa80b`、`850f0072` |

T3 在持久化前拒绝不可用的 `existing` 会话。显式 `mode: "new"` 仍在 Automations 中核验候选配置和可用性。两条成功用例复用固定的本机白名单 Codex 和既有 Responses 夹具，模型请求只进入回环服务，在真实 Tasks / HomeCLI 链路产生回执。两条用例在 Linux 缺少 `HUHU_CODEX_DISPATCH_BIN` 时报告前置失败。其它平台沿用现有受控夹具的 Linux 覆盖范围。Linux CI 已配置该二进制。

## 已运行验证

- 对 18 个变更文件执行逐文件 `oxfmt --check`、`oxlint -c oxlint.json` 和 `node --check`，均通过。
- 静态逐字比对 `mo11` 采样正文，核对其他性能用例名。检查顶层 `test.use` 与常规 Playwright 文件匹配。
- `git diff --cached --check` 与 `git show --format= --check HEAD` 通过。提交后 `git status --porcelain=v1` 输出为空。

## 未运行验证

任务单指定由 Lead 运行 E2E。未启动 E2E 或 Playwright 列表、Vitest、构建、打包、全仓 typecheck、lint、knip。

以下命令在同一已构建的 Linux 候选上串行执行。固定 Codex、Core 和 CLI bundle 沿用验收环境。候选包组使用原用例要求的制品、SHA 与验收变量。

```bash
pnpm e2e tests/e2e/perf.spec.ts
pnpm e2e tests/e2e/motion-perf.spec.ts -g 'mo11 交互动效首反馈 P95、慢帧占比与长任务预算$'

HUHU_CODEX_DISPATCH_BIN="$pinned_codex" HUHU_HOMECLI_HC_BIN="$core_bin" pnpm e2e tests/e2e/workflows/task-journey.spec.ts -g '(CLI 创建到派发回执与人工完成|C01 任务编辑器直接恢复|受控 Task 只调用授权工具|同一受控任务写授权文件|TW1 各可信终态|停用时已受理|受控 Task 经公开入口使用 SSH)'
pnpm e2e tests/e2e/workflows/task-journey.spec.ts -g '(T7\.2 候选安装包：后台到期|W8\.2/W8\.3 候选安装包：跨 Space)'  # 候选发行验收环境

pnpm e2e tests/e2e/workflows/tasks-motion-combo.spec.ts -g '阶段一组合：Tasks 窄屏转场、筛选、跨夹删除收行与 Inbox 即时入列$'
pnpm e2e tests/e2e/workflows/tasks-layout.spec.ts -g '分类轨道与关系图共用依赖$'
pnpm e2e tests/e2e/knowledge/system-deletion.spec.ts -g 'MO03 收件箱行删除：初始焦点在取消'
pnpm e2e tests/e2e/knowledge/compact-inbox.spec.ts -g '(MO02 收件箱状态分类|MO03 收件箱新建弹窗（宽屏）|MO03 收件箱新建弹窗（窄屏）|MO03 收件箱筛选弹窗)'
pnpm e2e tests/e2e/knowledge/unified-recall.spec.ts -g 'MO08 记忆详情'
pnpm e2e tests/e2e/knowledge/journey.spec.ts -g 'MO08 档案列表 → 记录页'
pnpm e2e tests/e2e/workflows/archives-tabs.spec.ts -g 'E01/E04 档案标签随 Vault 记录'
pnpm e2e tests/e2e/workflows/safe-tags.spec.ts -g '(保险箱只复制所选第三个账号|保险箱标签：多标签交集|保险箱离场当帧清除明文)'
pnpm e2e tests/e2e/workflows/mail.spec.ts -g '(添加邮箱三步流程|邮箱账号行独立刷新与管理两个账号)'
pnpm e2e tests/e2e/workflows/ledger.spec.ts -g '(L9 独立 Web 导出账本包|U05 账本九页|U05 记账后总览)'
pnpm e2e tests/e2e/workflows/ledger.spec.ts -g 'U05 桌面与 Web 组合类型和账户多选'
pnpm e2e tests/e2e/shell.spec.ts -g '(任务：新建、改状态|保险箱：窄窗创建三账号|同步设置用 Versioning 凭据|设置：数据与存储|首页：专注计时到点|任务界面：分类计数|08 展开搜索|能力网关：开放/关闭能力开关)'
pnpm e2e tests/e2e/workflows/acceptance.spec.ts -g '(任务详情：提前派遣预检拒绝不可用目标|任务详情的一次性跟进)'
HUHU_CODEX_DISPATCH_BIN="$pinned_codex" HUHU_HOMECLI_HC_BIN="$core_bin" pnpm e2e tests/e2e/workflows/acceptance.spec.ts -g '工作流 W-A：收件箱想法进入 Agent 任务后'
HUHU_CODEX_DISPATCH_BIN="$pinned_codex" HUHU_HOMECLI_HC_BIN="$core_bin" pnpm e2e tests/e2e/workflows/automation-center.spec.ts -g '任务解锁至自动派发仅受理一次$'
```

### 关联用例

- 合入 `t26r` 后复验 `tasks-layout.spec.ts` 的「接下来、快速收集与完成历史」以及「U04 1280×800」的 100% 和 125% 组合。
- 同候选复验 `mail.spec.ts` 的「邮件空态保留三栏」「邮件草稿保存失败时保留工作区」，以及 `ledger.spec.ts` 的 L4 平账、L7 固定收支、L8 贷款期次、AW4 AU16 双向改期、L11 总览三张卡片。
- `shell.spec.ts` 复验「MO06 启动页导览」。外部验收场景「自动化运行：Agent 规则经 Tasks 派遣」按原测试环境提供 `HUHU_CODEX_DISPATCH_BIN`。
- 基线日志另记录「任务月历选日创建和统一提醒」「首页看板：宽屏拖动与缩放预览保持草稿」「命令面板：桌面和 Web 按命中身份」「F6 / Shift+F6」。这些基线失败不在本派发的修复范围。

## Lead 验收

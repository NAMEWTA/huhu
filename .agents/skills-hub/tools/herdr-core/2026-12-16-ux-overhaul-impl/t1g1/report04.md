# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl
- terminal_address — t1g1
- task — task04.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g1\task04.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g1\report04.md
- 业务验收报告 — .agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/ 下对应业务票，由 Lead 登记
- 执行结果 — done（完成本票可写范围内的规格同步和静态核对，待 Lead 串行验证）

## 成果与运行指针

共享工作目录为 D:\Document\code\huhu，HEAD 为 93ad02760。已核对 topic、manifest、HC_TERMINAL_ID 和相关票回执。以本票接手时的文件内容为基准，改动 61 个 TypeScript 文件，其中 56 个规格和 5 个助手。未提交，未改动业务实现、其他回执或保留给 Lead 的 p7-sessions.spec.ts。

- 邮件与账本。用可见的失败原因、投递结果、重试对象和引擎回读核对发送失败。覆盖本机 IMAP / SMTP、失败时保留输入、更多筛选的焦点与保留值、七张报表对应数据及切换库时区后的记账日。
- SSH。连接栏按 Shell、并排、SFTP 定位。连接信息、会话操作和面板页签分别定位。核对默认宽 350、上下限 220 与 560、键盘调宽、窄屏抽屉和焦点返回。快捷文本与广播按触发按钮所控制的浮层定位，广播启动后回到工作区停止。
- 权限与知识库。授权到期沿用 UTC 次日零点边界，核对台北和檀香山的投影与同一 expiresOn。仅推进页面时钟以观察到期状态，引擎侧核对存储值。共享披露按按钮和 aria-expanded 断言。知识记录核对运行来源、状态、重试时间和内部编号不可见。文档折叠用例单独运行，不依赖 P7 截图目录。
- 自动化。按计划详情抽屉、最近触发、运行结果与操作回执、返回计划详情和焦点定位。内部标识由 data 属性或能力回读校验。
- 任务与 Home CLI。编辑失焦或字段变化后等候保存状态、写入回执或持久化回读。核对受控配置不可用的具体原因、定位原会话时复用标签、关闭后进程退出及布局持久化。非当前 Space 的取消路径在停止范围预览中验证，保留所有会话。提醒计划改为浮层内编辑。同步跨端、移动端、动效和取证脚本的共用入口。

### 已做的静态核对

- 以 TypeScript createSourceFile 解析全部 61 个改动文件，parseDiagnostics 共 0 条。oxfmt 单线程格式化完成。对改动路径及整个 tests/e2e 分别执行 git diff --check，退出码均为 0。
- 扫描 tests/e2e 下 231 个 TypeScript 文件，四个命名用例各出现 1 次。全目录检索 detail-save、WorkspaceCloseDialog、仅收起视图、查看技术详情、更多信息、旧工作区关闭与预览 test id、放入新标签、返回计划目录、收起全部视图、添加任务提醒、在中心管理等均无命中。
- 文档编辑器仍需核对 Markdown 折叠的原生 summary，保留 editor-parity-closeout 两个规格及新增的文档用例。unified-recall 对 details 的零数量断言用于检查已移除入口。

### 变更路径

- `tests/e2e/agents/hc08-integrated.spec.ts`
- `tests/e2e/agents/hc09-shared-file-tree.spec.ts`
- `tests/e2e/agents/homecli-control-ownership.spec.ts`
- `tests/e2e/agents/homecli-terminal-canvas.spec.ts`
- `tests/e2e/agents/homecli-workbench-tools.spec.ts`
- `tests/e2e/agents/u09-homecli.spec.ts`
- `tests/e2e/helpers/disclosure-target.ts`
- `tests/e2e/helpers/homecli-tools.ts`
- `tests/e2e/helpers/ux-module-keyflows.ts`
- `tests/e2e/helpers/ux-motion-journeys.ts`
- `tests/e2e/knowledge/knowledge-plans.spec.ts`
- `tests/e2e/knowledge/memory-maintenance.spec.ts`
- `tests/e2e/knowledge/wiki-first-build.spec.ts`
- `tests/e2e/shell.spec.ts`
- `tests/e2e/ssh/forwarding.spec.ts`
- `tests/e2e/ssh/host-records.spec.ts`
- `tests/e2e/ssh/independent-runtime.spec.ts`
- `tests/e2e/ssh/invited-journey.spec.ts`
- `tests/e2e/ssh/lifecycle.spec.ts`
- `tests/e2e/ssh/management-grants.spec.ts`
- `tests/e2e/ssh/prototype-workbench.spec.ts`
- `tests/e2e/ssh/remaining.spec.ts`
- `tests/e2e/ssh/shortcuts.spec.ts`
- `tests/e2e/ssh/trust.spec.ts`
- `tests/e2e/ssh/u10-remote.spec.ts`
- `tests/e2e/ssh/workbench.ts`
- `tests/e2e/visual-audit.spec.ts`
- `tests/e2e/visual-stage1.spec.ts`
- `tests/e2e/visual-stage3.spec.ts`
- `tests/e2e/workflows/a09-screen-pairs.spec.ts`
- `tests/e2e/workflows/acceptance.spec.ts`
- `tests/e2e/workflows/alignment-workbench.spec.ts`
- `tests/e2e/workflows/automation-forms.spec.ts`
- `tests/e2e/workflows/automation-mail-chain.spec.ts`
- `tests/e2e/workflows/automation-workbench.spec.ts`
- `tests/e2e/workflows/automations-ux09.spec.ts`
- `tests/e2e/workflows/external-agent-desktop.spec.ts`
- `tests/e2e/workflows/external-task-web.spec.ts`
- `tests/e2e/workflows/gateway-availability.spec.ts`
- `tests/e2e/workflows/h5-navigation.spec.ts`
- `tests/e2e/workflows/http-lan-capabilities.spec.ts`
- `tests/e2e/workflows/lan-client-baseline.spec.ts`
- `tests/e2e/workflows/ledger-ux10.spec.ts`
- `tests/e2e/workflows/ledger.spec.ts`
- `tests/e2e/workflows/mail-ux10.spec.ts`
- `tests/e2e/workflows/mail.spec.ts`
- `tests/e2e/workflows/mcp-aggregation.spec.ts`
- `tests/e2e/workflows/ops-ux11.spec.ts`
- `tests/e2e/workflows/p7-domains.spec.ts`
- `tests/e2e/workflows/p7-knowledge.spec.ts`
- `tests/e2e/workflows/p7-shell.spec.ts`
- `tests/e2e/workflows/t3-ui-05-workspaces.spec.ts`
- `tests/e2e/workflows/task-journey.spec.ts`
- `tests/e2e/workflows/tasks-layout.spec.ts`
- `tests/e2e/workflows/tasks-motion-combo.spec.ts`
- `tests/e2e/workflows/u03-home.spec.ts`
- `tests/e2e/workflows/ui09-touch-targets.spec.ts`
- `tests/e2e/workflows/ux-matrix.spec.ts`
- `tests/e2e/workflows/web-h5-loopback.spec.ts`
- `tests/e2e/workflows/web-terminal-widgets.spec.ts`
- `tests/e2e/workflows/workbench-pages.spec.ts`

## 未运行的验证

依 task04 只改不跑。未运行 Playwright、Vitest、typecheck、lint、构建、打包、截图或桌面验证。语法解析不覆盖类型、选择器运行时行为、焦点、时序或视觉结果。

Lead 请在本机资源及桌面隔离满足项目约定后串行运行 pnpm typecheck 和 pnpm lint，并按业务票执行以下四个命名用例。

```powershell
pnpm e2e tests/e2e/workflows/mail-ux10.spec.ts -g '邮件高级设置与失败发送保留输入'
pnpm e2e tests/e2e/workflows/ledger-ux10.spec.ts -g '报表展开对应数据并保留记账日'
pnpm e2e tests/e2e/workflows/gateway-availability.spec.ts -g '授权到期按库时间解释且不延长'
pnpm e2e tests/e2e/workflows/p7-knowledge.spec.ts -g '知识作业与文档折叠互不影响'
```

其余受影响规格按上方路径逐文件选择，建议优先验证以下用例或标题片段。取证规格保留原有专用运行条件。

| 路径（相对 tests/e2e） | 用例或标题片段 |
| --- | --- |
| workflows/mail.spec.ts、workflows/ledger.spec.ts、workflows/ledger-ux10.spec.ts | Web 邮件往来、Graph 发件箱、U07 Web 跨月快切、账本即时筛选 |
| ssh/u10-remote.spec.ts、ssh/prototype-workbench.spec.ts | U10 窄屏菜单、U10 从已连接恢复、P05 抽屉高度、SSH 未连接时 |
| ssh/shortcuts.spec.ts、ssh/remaining.spec.ts | 快捷文本排序持久化、键入只广播、交换、最大化和关闭 SSH 分栏、H5.3 回放、H5.2 终端工具栏 |
| ssh/management-grants.spec.ts、workflows/mcp-aggregation.spec.ts | SSH 网关按 MCP 凭据、UX14、U08、P2 |
| knowledge/wiki-first-build.spec.ts、knowledge/memory-maintenance.spec.ts | M09a、M7b、W08 第二批预算不足 |
| workflows/automations-ux09.spec.ts、workflows/ux-matrix.spec.ts、visual-audit.spec.ts | UX09、U11、自动化矩阵、ux-automation |
| agents/homecli-terminal-canvas.spec.ts、shell.spec.ts | #19 08 标签菜单、A6、A16、homecli 递归分栏、homecli 关窗等待、关于、能力网关 |
| workflows/task-journey.spec.ts、workflows/tasks-layout.spec.ts、workflows/web-h5-loopback.spec.ts | T7.2 AU13、T4.1、U05 中文长标题、U05 详细新建、T2 详情正文、P06 |

## 阻碍与接续

- 按派发约定排除了 tests/e2e/workflows/p7-sessions.spec.ts。静态扫描仍看到该文件约第 201、206、214、229、276 行沿用 SSH 的终端、文件 · SFTP、直接传输中心、主机概况页签和断开按钮。请 Lead 在该文件合并时对齐 Shell、SFTP、会话操作、连接信息和断开连接。其余路径的静态检查没有发现上述已删除入口。
- 受控 Codex 和真实 Core、不同系统与浏览器、宽窄屏和动效均未运行。不能据此认定全仓类型检查、lint 或运行验收通过。本票未创建 worktree、worker 或开发服务。

## Lead 验收

- 验收结论：accepted（2026-12-16）
- 核对：61 份 E2E 规格与助手文件均已同步至最新 UI 契约并通过静态语法与全目录陈旧选择器零命中扫描；按用户指令不运行 E2E，`p7-sessions.spec.ts` 遗留 5 处 SSH 按钮标签由 Lead 即刻对齐。

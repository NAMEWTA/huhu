# A13 登录时草稿枚举失败后的同页退出 · t1hd 第五轮复审

**APPROVE，限本轮六文件静态复审。** [上轮报告](report08.md)的原反例已关闭。登录时枚举失败、当前范围实际为空，存储恢复后可在原弹框确认，也可取消后重开。未发现应退回的直接回归。**同范围仍有归属不明的记录时，本页依然不能主动注销**，这符合本单不能把未知范围当空、不能接管别页版本的约束。

| 审查轴 | 裁定与依据 |
| --- | --- |
| 规格 | 通过。重试不必刷新或切换登录。恢复空范围后仍须核实本页末稿。故障持续、归属不明、端点或代次变化、检查点失败均不放行主动退出。服务端已失效时仍先隔离旧页。 |
| 项目规范 | 通过。复用既有范围、检查点与退出入口，未改引擎、身份协议或业务写入方式。保留已知范围的导出、保留、清除及旧断言。合成夹具调整在 Lead 交接授权内。 |

## 真实调用和保护边界

- **同页重试。** `apps/web/src/main.tsx:112–139,230–239,287–298,324–335` 在认证时建立范围，`packages/workbench/src/shell/AppShell.tsx:298,725` 的“退出登录”打开对话框。打开和确认都会调用带检查点的封存。父版一旦初始枚举抛错，后续即使无稿也会在封存时一直失败。目标版 `packages/workbench/src/state/browser-drafts.ts:97–105,127–142,164–187` 仅在索引未建立且有检查点时重枚举。长度变化、重复、空缺、任何本库及草稿身份前缀的键、旧端点或换代都不能通过。证明为空后才恢复索引，无需重新调用登录初始化。单独读取列表不能解除保护。
- **用户选择。** `apps/web/src/session-screen.tsx:176–227` 数量未知时提示检查其他页面，不给清除或导出选项。存储恢复后直接确认沿用默认保留。想看到恢复后的份数并选择导出或清除，可取消再开。确认前失败保留活动页，不发 DELETE。`main.tsx:73–96,249–286` 与 `web-host.ts:75–84` 在 204 或 401 确认后消费对应退出意图。提前失效也会在冻结范围、终止会话及撤树前再次采集，末次失败会提示并禁止导出或清除。
- **其他标签页。** 若 A 尚未核实空范围，B 已写 k2，A 不知道它是旧稿还是后写，继续拒绝，B 自行处理后 A 可再试。若 A 已证明为空但首次检查点失败，索引保持有效，后续不再全量收编。新 k2 不进入 A 的可清除集合。存储模块第 31–94、183–205 行仍按本页已知物理键和本次必要原值核对，清理时另查代次和原值。其他库或其他草稿身份的键不属于本范围。
- **本页未保存内容。** `packages/workbench-app/src/workbench.tsx:172–194` 按库与浏览器会话绑定退出范围。`state/flushers.ts:9–20,65–88` 只遍历当前范围，检查显式失败和本轮新增存储错误。空范围只说明可重新建立索引。随后仍走 `plugins/notes/src/ui/documents/useDocumentSession.ts:114–130` 与 `DocumentSession.ts:425–487,548–559,615–633`，按资格、正文、基线、在途或未知结果及提交匹配标志写入并回读，缺必要原值不能成功。退出未新增 notes.save。任务编辑器仍经 `plugins/tasks/src/ui/TaskEditor.tsx:665–704` 和 `task-drafts.ts:202–211,243–289`，草稿槽未就绪时有待保存内容会拒绝，读取失败的控件有独立重读入口。本轮没有新增实际任务编辑器跨登录故障的端到端证明。

## 测试判别力及证据

- `packages/workbench-app/test/web-logout.test.tsx:23–70,439–595` 新增 8 例。以无关条目确保调用 Storage.key，实际触发初始化错误。真实 BrowserRoot 和 WebLogout 配替身工作台，空稿可完全不登记编辑器。原按钮仍连接、恢复前零请求、恢复后一次 DELETE、204 后撤树和终止旧会话，能排除刷新或测试直接重设范围。独立模块共享存储检查 B 原值及自行移除后的重试。真实 DocumentSession 配受控传输核对脏稿、在途、丢回执、配额及保存次数。替身未接入整个工作台的退出范围绑定。
- `packages/workbench/test/browser-drafts.test.ts:75–149` 新增 8 例，覆盖枚举中换端点、同对象换代、冻结、缺项、重复、长度变化、异常前缀和检查点失败后 B 后写。除结果外还检查失败时未提前调用检查点。重入由测试注入，用于检查防护顺序。
- `tests/e2e/workflows/keepalive-web-drafts.spec.ts:12–143` 新增空范围、未保存稿、另一页后写 3 例。仅 A 注入枚举故障，同浏览器上下文打开 B，走真实编辑及退出，核对 DELETE、草稿原值、磁盘原文、零下载和零额外保存。三例都取消后重开。原弹框直接确认和 B 处理后再成功由单测覆盖。无 Chromium 或 Edge 时 Web 例会跳过。
- `keepalive-lru-settle.spec.ts:153–245` 仅虚拟入口夹具设 `optimizeDeps.entries = []`。本地 Vite 8.3.7 的 computeEntries 优先采用显式入口，React 预打包项、实际 AppShell、四槽、还焦及终端断言仍在。父版 `a13-r4-keepalive/err.log` 有编辑器别名扫描告警，`out.log` 为 11 通过。告警消除待复验。
- 已核主检出 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A13-r5/` 既有日志。实施者经共享槽逐文件执行 `pnpm --config.verify-deps-before-run=false exec vitest run <单文件>`。Web 退出首轮 30 过 8 败，存储首轮 11 过 8 败，分别保留数量仍未知、零请求及错误调用检查点等反例。末次 Web 退出 38、存储 19、Web 宿主 3、笔记会话 123、任务模块 116，合计 **299 通过、0 失败、0 跳过**。任务模块有既有 act 警告。以上为实施记录，本人未复跑。

## 范围、未验和风险

Windows / PowerShell，先查 `git status --short --branch`，主检出 main 领先 1，已有协调资料改动。核对 t1hd、[本单](task10.md)、[topic](../topic.md)、[manifest](../manifest.tsv) active、根 AGENTS、A13 原票与 K05、[实施单](../t1gx/task05.md)、[回执](../t1gx/report05.md)及 `a13-r5-write-ready.txt`。按 dev-review 两轴复审。zh-modern-web-guidance 已搜索表单重试、存储与离页，取回 full-session-analytics，仅用于区分离页通知与须等响应的退出。

`D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-2` 的 Git show、merge-base、diff、grep 核实 `dc39c7592d02148491ed586a62828e10ca68162b..0e0c38558637539727ebe4f70f45d737e9fdc91f`，起点为唯一父提交及合并基点，目标树 `55ef6ac086743d69dc1a431fb34027271cb03446`，6 文件 +350/−4。

Web Storage 不提供跨页事务，无法排除遍历中的等长替换。故障期间遗留的同范围旧稿或异常键若一直存在，仍会阻止恢复。已有索引的普通登录枚举、跨页原子性和整票其他路径不在此次裁定内。

本轮未派发、未运行验证或服务，无本人在途验证。**Lead 需确认产物来自本轮候选**。`apps/desktop/src/main/engine-supervisor.ts:230–232` 开发态读取 `apps/web/dist`，父提交保留产物不能证明本次修复。建议在独占名额下先按候选构建，再于隔离桌面或 CI 串行执行 `pnpm e2e tests/e2e/workflows/keepalive-web-drafts.spec.ts --workers=1` 和 `pnpm e2e tests/e2e/workflows/keepalive-lru-settle.spec.ts --workers=1`，共 9 + 5 例，检查真实跨页行为及扫描告警。未将父版 11 例计入本轮。

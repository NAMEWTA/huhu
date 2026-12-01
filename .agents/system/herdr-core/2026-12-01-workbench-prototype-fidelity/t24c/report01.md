# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity
- terminal_address — t24c
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24c/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24c/report01.md
- 业务验收报告 — 无（由 Lead 整合验收后统一更新 U01/U02/U04–U09）
- 执行结果 — done

## 成果与运行指针

分支为 `wave2/ux`，提交范围为 `1bef926b..00adbf94`，工作树干净。确认原型内容指纹为 `4f8bf7971f1b07b009635beadd80324887f6dcfc3e26d86778c0c74768c6b692`，已对照原型代码、已有原型渲染图和 Lead 的修复前截图。

| 提交 | 关键文件与结果 |
| --- | --- |
| `dea44e8b878668826e6c0101382130296cc21743` | `packages/ui/src/components/DateFields.tsx` 将日历挂到所属原生对话框的顶层 popover 容器，React Aria 负责以视口为边界的翻转、日历键盘操作和焦点恢复。单月显示一个带年月的月份选择器。区间为并排双月、独立快捷项、今天和清除。样式在 `view-etc.css` 和 `overlays.css`。共享输入样式排除原生选择控件，文本框和搜索框使用单层焦点提示。新增共享页面页头控件和数据表自定义表头内容。 |
| `17a6211f261ef355edf59ada3b2218bbe858596f` | `packages/contracts/src/home.ts` 概览默认和最小为一行，后续默认卡片上移。Dashboard 容器约束卡片高度，可变内容在卡片内滚动，底部操作贴底。设置滚动容器占满可用宽度。扩展发现的搜索与安装操作同行，卡片随网格对齐。网关表头全选、筛选标签、批量操作条和 SSH 主机授权独立卡片使用现有策略 API。关键文件为 `dashboard.css`、`SettingsModule.tsx`、`shell.css`、`DiscoverPanel.tsx`、`ToolPolicyCatalog.tsx` 和 `SshHostGrants.tsx`。 |
| `1bde25f1ca34417846a39951804da859e5056832` | `plugins/ledger/src/ui/index.tsx` 为九个导航项补图标。各页顶栏左侧统一为账本切换与新建，右侧为页面主操作，标题与筛选在下一行。创建、重命名、删除和恢复反馈用 toast。总览按币种显示总资产、本月收入、支出和净收入，收支柱图与支出分类并排，账户余额与最近流水并排。日历选择日期后在旁边预览记录，可打开完整流水。关键文件为 `LedgerLayout.tsx`、`Records.tsx`、`OverviewActivity.tsx`、`Reports.tsx`、`presentation.tsx` 和 `ledger.css`。 |
| `00adbf9497d5fe0eaf93f1e21e10c75011909d84` | 任务的搜索、状态、类型、项目与视图切换改为宽屏同排，列表保留 36px 行和折叠分组。自动化用共享数据表显示规则、日程、动作、上次运行和启用开关，全局暂停入口收进工具栏，规则保留两栏与高级设置。收件箱快速收集和待处理折叠条调齐内边距，区分聚焦、展开和列表项状态。邮件三栏占满主区，窄屏继续沿用账号抽屉和单栏返回流程。关键文件为 `TasksModule.tsx`、`PlanDirectory.tsx`、`AutomaticRunControl.tsx`、`RuleEditor.tsx`、`InboxModule.tsx`、`inbox.css` 和 `mail.css`。 |

### 已运行

所有定向 Vitest 用例逐文件用同一锁串行运行，8 个文件共 42 例通过。

| 命令 | 结果 |
| --- | --- |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/ui/test/date-fields.test.tsx` | 11 通过，核对单年月选择、Escape 后弹层卸载与焦点恢复、时区和重复时刻 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/ui/test/shared-layout.test.tsx` | 4 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/workbench/test/dashboard-layout.test.ts` | 5 通过，含单行概览和默认布局 schema |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/workbench/test/tool-directory.test.ts` | 3 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/tasks/test/ui-shared.test.ts` | 9 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/ledger/test/report-charts.test.ts` | 3 通过，含并排柱图与精确金额 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/ledger/test/reports-engine.test.ts` | 3 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/automations/test/plan-directory.test.ts` | 4 通过 |

改动文件的 Stylelint、Oxlint、Oxfmt 和 `git diff --check 1bef926b..HEAD` 通过。Vitest 提示 workspace 配置弃用，日期用例的表单验证路径输出 React `act` 提示。

### Lead 待验收

| E2E spec 或用例 | 目视与操作检查点 |
| --- | --- |
| `tests/e2e/workflows/workbench-baseline.spec.ts` 的 UX17、UX18、UX19，及 `acceptance.spec.ts` 的「首页看板」 | 概览一行贴合格子，编辑态控件下的卡片撑满。拖动、缩放、保存及重开。设置页滚动条位于最右，检查外观和插件设置。 |
| `tests/e2e/workflows/workbench-pages.spec.ts` 的 UX05、UX06、UX07 及 `tests/e2e/workflows/ux-matrix.spec.ts` 的任务、账本、邮件、自动化、扩展与网关场景 | 1280×800、800×600 和 UX05 的 460×640 窗口下，最右周日、今天和清除完整可点。Escape 关闭日历并回到触发按钮，外层对话框保持打开。区间的双月和快捷项都可操作。收件箱文字间距、单层环、36px 折叠列表和跳转。 |
| `tests/e2e/workflows/tasks-layout.spec.ts` 的 U04 及 `automation-forms.spec.ts` 的 U07，`automation-center.spec.ts` 的 AW2、AU15 | 1280 和 1440 宽屏工具栏同行，任务状态菜单、完成撤销、两栏任务和规则表单、时区与摘要。自动化表头和行内开关，以及全局暂停和恢复。 |
| `tests/e2e/workflows/ledger.spec.ts` 的 U05 | 九项导航图标和激活态，同高切换栏、四项汇总与图表。记一笔后业务日对应总览、流水、日历和报表。选择日期先显示当日概览，再通过「查看当日完整流水」打开明细。 |
| `tests/e2e/workflows/mail.spec.ts` 的「邮件空态保留三栏」与「邮箱账号行独立刷新与管理两个账号」 | 三栏齐高，长邮箱名称保持可读且无页面级横向溢出，拖动尺寸与窄窗返回焦点可用。 |
| `tests/e2e/workflows/mcp-aggregation.spec.ts` 的两项 U08，及 `gateway-package-boundaries.spec.ts` 的 G8.2 | 扩展卡片操作栏对齐，网关表头全选与筛选可组合。批量授权预览、陈旧策略拒绝及独立 SSH 分区。 |

### 未运行

Playwright E2E、整合后真实渲染截图、Windows/macOS 实测、构建、全量单测、整仓类型检查、全仓 lint、Knip 和打包。浏览器定位和弹层实际命中、各模块逐页视觉保真仍待 Lead 验收。业务验收报告留给 Lead 签收。

### Modern Web Guidance

- `dialog` 和 `viewport-aware-dropdowns`。按指南对顶层浮层与视口边缘回退的要求，日历的原生 `popover="manual"` 容器留在原生模态框内部。React Aria 使用 `bottom end`、`shouldFlip` 和 8px 视口边界，并处理 Escape 与焦点恢复。未实现原生 Popover API 的宿主使用同一视口定位容器。
- `forms` 和 `brand-consistent-forms`。按 “maintain a visible `:focus-visible` indicator on all controls” 与 “use `accent-color`” 保持可见焦点，原生单选与复选应用 15px 尺寸。复合搜索与快速收集由外层提供输入焦点环。
- `responsive-table`。保留带列标题的原生表格与各自的滚动区域。自动化和目录能随内容宽度压缩，目录全选位于表头。
- `css-layout`。按指南的容器查询与内在尺寸原则，使用 `minmax(0, 1fr)` 和容器断点调整卡片、工具栏和邮件三栏。
- `tabs`。保留任务现有共享分段控件的键盘交互，工具栏按工作区宽度调整视图切换的位置。

## 阻碍与接续

无实施阻碍。已按派发约定将 E2E 与实机截图交给 Lead。四个提交可按当前分支直接整合。

## Lead 验收

- 清单决定：`done`（2026-12-01 11:02，已双亲合入 `main`，已检查写入边界干净、4 提交结构清晰、8 定向测试 42 例通过；实机构建、Playwright E2E 与逐页原型目视对照将在全部 4 分支合入 `main` 后的统一整合候选上完成并写回业务验收报告）。
- 后续安排：已回收 `t24c` 与 `wave2-ux`，释放槽位给 `wave2-knowledge`。


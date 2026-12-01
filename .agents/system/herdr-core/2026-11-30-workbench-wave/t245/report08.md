# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t245
- task — task08.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task08.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report08.md
- 业务验收报告 — [U05](/home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U05-ledger.md) · [U07](/home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U07-automations.md) · [U08](/home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U08-extensions-gateway.md) · [#20 08](/home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/evidences/08-management-grants.md)
- 执行结果 — done

## 成果与运行指针

在 `wave/ux@7eff73d3` 修复 `main@283f71b9` 第四批报告的 13 项失败。验收记录提交 `5ea5535a1164f715c062fabca1b479afbdb919ee`。

### 每项结论与 Lead 复跑入口

**U05 · `208584ef19474b72dc8531c6e11f292465c3c185`**

- `tests/e2e/workflows/ledger.spec.ts` 原 L411 · **L5 独立 Web图表随主题重绘，画布与键盘下钻得到同一组流水**。产品。报表筛选的嵌套工具栏增加内边距，窄宽下日期范围与币种仍受内在宽度约束。按共享工具栏的可换行、可收缩布局调整，保留页面与账本区域两级无溢出检查。 [原失败 e2e-4-6](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-4-6.log)
- `tests/e2e/workflows/ledger.spec.ts` 原 L705 · **AW4 AU16 账本与中心双向改期同一计划且删除后插件重开不复活**。产品。Trace 中账本行内改期的保存按钮已经渲染，但点击命中根页面。共享表格在行操作含打开的模态对话框期间保持指针可达。用例将鼠标移出原行后保存，再验证计划身份、周期、删除及重开。 [原失败 e2e-4-6](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-4-6.log)
- `tests/e2e/workflows/ledger.spec.ts` 原 L1105 · **L10 财务笔记可关联、打开和修复，Notes 停用时仍可记账和预览复盘**。产品。已打开的预算财务笔记弹窗位于共用表格行操作中，点击关联按钮超时。使用同一共享修复，在原行以外点击关联，保留修复、删除关联、停用 Notes 后记账和期间复盘断言。 [原失败 e2e-4-6](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-4-6.log)
- `tests/e2e/workflows/ledger.spec.ts` 原 L1344 · **U05 账本九页共用页头，建立空账后按页面显示空态**。产品。建账后的页头几何断言失败。账本切换和新建按钮使用同一个控件高度，网格第一列可缩，右侧主操作留在页头末端。沿用同高、同线及九页空态断言。 [原失败 e2e-4-6](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-4-6.log)
- `tests/e2e/workflows/ledger.spec.ts` 原 L1422 · **U05 记账后总览、流水、日历和报表对应业务日，筛选无结果保留卡片与表头**。用例。账户表的操作单元格也含账户名，改用精确名称定位数据单元格，保留同一屏记账和业务日各视图核对。 [原失败 e2e-4-6](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-4-6.log)
- `tests/e2e/workflows/ledger.spec.ts` 原 L1506 · **U05 桌面与 Web 组合类型和账户多选，CSV 沿用当前筛选**。用例。Web 步骤使用未定义的变量，改用当前 Web 账本检查筛选汇总，CSV 和桌面/Web 对照断言保留。 [原失败 e2e-4-6](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-4-6.log)

**U07 · `4b4e4c7826f34cecac9b6bc2124d756350030912`**

- `tests/e2e/workflows/automation-forms.spec.ts` 原 L24 · **U07 四种规则动作在 1280×800、125% 下可一屏创建，预设摘要与保存计划一致**。产品。Trace 在任务扫描的双栏及正文高度断言处循环。缩减规则编辑器的纵向内边距及组间距，通过结构、正文溢出像素和逐动作名称报告结果。保留高级默认折叠、四动作保存、预设摘要与 Engine 写入值等要求。 [原失败 e2e-4-0](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-4-0.log)
- `tests/e2e/shell.spec.ts` 原 L3048 · **自动化运行：Agent 规则经 Tasks 派遣，运行页显示已完成和结果并可定位原会话**。验收环境。缺少固定 Codex 变量，桌面启动前即失败。已重算现有隔离夹具的 SHA-256，复跑时注入下文路径。原用例继续要求真实的锁定二进制和受控派遣验证。 [原失败 e2e-4-3](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-4-3.log)

Lead 复跑派遣用例时传入 `HUHU_CODEX_DISPATCH_BIN=/home/wta/projects/huhu/temp/dev/codex-0.170.0/codex-x86_64-unknown-linux-musl`。SHA-256 为 `880819aab735adcf16f36cd628940b9f1e652a36c01d10a5d32f83cc84902971`，匹配本仓库候选脚本锁定值。

**U08 · `e94f37d4e805fa3ba54b19791c4f86962e0b1ea9`**

- `tests/e2e/shell.spec.ts` 原 L3328 · **能力网关：开放/关闭能力开关、不可开放的能力无开关；创建令牌只显示一次并可撤销；MCP 开关**。用例。模糊标签同时命中搜索区域和输入框。按精确角色与名称使用实际文本输入，保留开关、令牌和 MCP 行为断言。 [原失败 e2e-4-3](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-4-3.log)
- `tests/e2e/workflows/mcp-aggregation.spec.ts` 原 L153 · **U08 统一目录多选来源与状态，开关失败回滚，混合批量与 CLI 和 MCP 结果一致**。用例。原命令对默认未开放的 mcp.catalog.list 发起 CLI 查询。补充默认拒绝断言，在隔离 Vault 开放目录读取，再核对 CLI 与 MCP 的策略结果和撤销。 [原失败 e2e-4-4](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-4-4.log)
- `tests/e2e/workflows/mcp-aggregation.spec.ts` 原 L275 · **U08 网关工具写入与独立 SSH 授权保留知识资源组**。用例。知识 Note 和 Scope ID 的后缀中有 schema 不接受的连字符。用生产 newId 建立夹具，保留 SSH、工具开关和知识组的逐次 CAS 检查。 [原失败 e2e-4-4](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-4-4.log)
- `tests/e2e/workflows/mcp-aggregation.spec.ts` 原 L633 · **P3 正式来源页面添加服务、预览发布并访问真实资源和提示**。用例。从来源详情应用「查看此来源的目录」，让发现的工具进入当前渲染范围。保留来源许可、发布、真实工具调用、资源、模板和提示断言。 [原失败 e2e-4-4](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-4-4.log)

**#20 08 · `aeea764c86e8fad1aa12f4ad3bd1d7fd67e84034`**

- `tests/e2e/ssh/management-grants.spec.ts` 原 L5 · **SSH 网关按 MCP 凭据授予到期管理权、拒绝过期草稿并支持撤销恢复**。用例。撤销在悬停或聚焦才显示的行操作中，原定位直接点击时命中表格单元格。显露操作后用鼠标撤销，保留过期草稿阻止、凭据到期、撤销和恢复断言。 [原失败 e2e-4-7](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-4-7.log)

### Linux 定向验证

逐项使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1` 前缀执行下列命令。

- `pnpm exec vitest run packages/ui/test/shared-layout.test.tsx` · 4 项通过 · [task08-ui.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-ui.log)
- `pnpm exec vitest run plugins/automations/test/use-draft-dismissal.test.tsx` · 7 项通过 · [task08-automation-draft.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-automation-draft.log)
- `pnpm exec vitest run plugins/automations/test/cron-presets.test.ts` · 13 项通过 · [task08-automation-cron.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-automation-cron.log)
- `pnpm exec vitest run plugins/ledger/test/report-charts.test.ts` · 3 项通过 · [task08-ledger-charts.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-ledger-charts.log)
- `pnpm --filter @huhu/ui run typecheck` · 0 错误 · [task08-type-ui.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-type-ui.log)
- `pnpm --filter @huhu/plugin-ledger run typecheck` · 0 错误 · [task08-type-ledger.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-type-ledger.log)
- `pnpm --filter @huhu/plugin-automations run typecheck` · 0 错误 · [task08-type-automations.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-type-automations.log)
- `pnpm exec vitest run plugins/ledger/test/recurring-engine.test.ts` · 2 项通过 · [task08-ledger-recurring.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-ledger-recurring.log)
- `pnpm exec vitest run plugins/ledger/test/references-engine.test.ts` · 2 项通过 · [task08-ledger-notes.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-ledger-notes.log)
- `pnpm exec vitest run packages/workbench/test/tool-directory.test.ts` · 3 项通过 · [task08-tools.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-tools.log)
- `pnpm exec vitest run packages/kernel/test/kernel-exposure.test.ts -t '管理能力|管理授权'` · 3 项通过 · [task08-exposure.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-exposure.log)
- `pnpm exec vitest run packages/kernel/test/mcp-sources.test.ts -t 'refreshing an enabled MCP source'` · 1 项通过 · [task08-mcp-catalog.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-mcp-catalog.log)

共 38 项通过。见 [Trace 摘录与 Codex 指纹](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-trace-findings.log)。 5 个改动过的 Playwright 文件通过 [TypeScript 语法检查](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-spec-syntax.log)。 `git diff --check` 通过。

### 未验证

Linux Playwright 与实际界面截图待 Lead 验收。Windows/macOS、真实 SSH 主机和密钥、真实远程机器及 release 打包未验证（用户自测）。

## 阻碍与接续

无实施阻碍。Lead 按上述用例验证实际渲染、指针操作和持久效果。

## Lead 验收

清单：t245 task08.md → done（派发层面）。Lead 在下一批整合复跑。后续：task09.md（第三轮审查）。

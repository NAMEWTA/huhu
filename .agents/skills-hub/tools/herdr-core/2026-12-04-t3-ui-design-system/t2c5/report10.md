# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c5
- task — task10.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task10.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report10.md
- 执行结果 — done，八例账本测试已更新，另核实 #737 的启动环境缺项

## 成果与运行指针

在集成分支 `t3/frame` 提交 `e696206673040e1d03975b820f7c05683137e137`，只改动 `tests/e2e/workflows/ledger.spec.ts`。三处共性分别是流水空态动作产生同名按钮、窄屏导航改走抽屉，以及 DataTable 将空态移到表格外。#772 在固定缩放下还进入了流水的窄版筛选。 [全量 E2E 日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/e2e.log) · [D3、D7](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/decisions.md) · [票 03](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/03-data-and-reading-tables.md) · [票 04](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/04-shell-and-navigation.md)

| 编号及用例 | 根因、证据及处理 | 提交 |
| --- | --- | --- |
| #755 · L2 收入、支出与转账得到 95/125，带凭证流水重开后可编辑 | 测试定位沿用原界面。trace 的严格模式失败同时命中页头和空态中的精确同名按钮「记一笔」。将录入入口限定到当前流水页的页头，保留余额、凭证和重开后编辑的断言。 [失败 trace](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/workflows-ledger-L2-收入、支出与转账得到-95-125，带凭证流水重开后可编辑/trace.zip) | `e6962066` |
| #756 · L4 跨账户平账保持资金余额，撤销后恢复统计并可预览合并重复流水 | 同一录入入口歧义。另核对了后续的筛选空态，DataTable 在表格旁显示提示，因此测试分别检查「金额」表头与「没有匹配的流水。」，保留平账、撤销余额和合并预览校核。 [失败 trace](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/workflows-ledger-L4-跨账户平账保持资金余额，撤销后恢复统计并可预览合并重复流水/trace.zip) | `e6962066` |
| #758 · L5 桌面图表随主题重绘，画布与键盘下钻得到同一组流水 | trace 已通过主题重绘、画布与键盘下钻、窄窗溢出检查，停在缩放后查找侧栏的预算入口。按 D3 从账本导航抽屉进入预算，核对关闭和焦点归还，保留预算下钻明细断言。 [失败 trace](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/workflows-ledger-L5-桌面图表随主题重绘，画布与键盘下钻得到同一组流水/trace.zip) | `e6962066` |
| #759 · L5 独立 Web 图表随主题重绘，画布与键盘下钻得到同一组流水 | 440 CSS px 下与桌面同样停在旧侧栏预算入口，采用同一抽屉路径并保留 Web 下钻与溢出断言。 [失败 trace](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/workflows-ledger-L5-独立-Web图表随主题重绘，画布与键盘下钻得到同一组流水/trace.zip) | `e6962066` |
| #768 · L6 预算页依同一筛选分页、批量编辑并显示逐月复制冲突 | trace 在 420px 的独立 Web 接收邀请后等待旧工作台栏「账本」。通过工作台导航抽屉进入账本，再打开账本导航选择预算，保留筛选、分页、批量编辑和逐月复制冲突断言。 [失败 trace](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/workflows-ledger-L6-预算页依同一筛选分页、批量编辑并显示逐月复制冲突/trace.zip) | `e6962066` |
| #771 · U05 账本九页共用页头，建立空账后按页面显示空态 | trace 显示流水表头仍在，旧断言在表格中等旧文案。分别校核「事项」表头和可见的新提示「尚无账本流水。」。按同一 DataTable 契约校核预算、固定收支和贷款的表格及各自空态，保留其他页面校核。 [失败 trace](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/workflows-ledger-U05-账本九页共用页头，建立空账后按页面显示空态/trace.zip) | `e6962066` |
| #772 · U05 记账后总览、流水、日历和报表对应业务日，筛选无结果保留卡片与表头 | trace 在桌面 1280px、125% 缩放下等待内联期间控件，当时流水区已显示「筛选」。基线已按内容宽度 760px 切换筛选形态。用例从「筛选流水」打开期间日历，保留「本月」及焦点归还校核，应用后同时检查空态和金额表头，再用空态动作清除筛选并核对原流水恢复。 [失败 trace](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/workflows-ledger-U05-记账后总览、流水、日历和报表对应业务日，筛选无结果保留卡片与表头/trace.zip) | `e6962066` |
| #773 · U05 桌面与 Web 组合类型和账户多选，CSV 沿用当前筛选 | trace 完成桌面与宽屏 Web 的筛选和 CSV 校核后，在 580px 等待「收起导航」。现校核窄窗账本导航入口和侧栏隐藏，保留内容宽度、取消及应用筛选草稿的断言。 [失败 trace](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/workflows-ledger-U05-桌面与-Web-组合类型和账户多选，CSV-沿用当前筛选/trace.zip) | `e6962066` |
| #737 · `automation-linux-approval-revoke.spec.ts` · Linux 桌面对话框在系统 sh 无法核对时仍可撤销原批准 | 与 #369 同属验收环境前置缺项。此例在启动应用前由 `linuxProtectedPtyEnvironment()` 报缺 Linux 原生 PTY helper。全量 Playwright 进程未设置 `HUHU_AGENT_PTY_HOST`，默认位置 `native/agent-pty/bin/huhu-agent-pty` 也没有可执行产物。基线 `23e6baf1` 有相同前置校验。 [失败 trace](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/workflows-automation-linux-b13ef-ux-桌面对话框在系统-sh-无法核对时仍可撤销原批准/trace.zip) · [CI 环境配置](../../../../../../temp/skills-hub/worktree/wave-t3-settings/.github/workflows/ci.yml) | 仅核对环境 |

### 已运行的验证

- 核对九份失败 trace、相关源码、基线与设计决定。
- 改动文件的 oxfmt、`oxlint -c oxlint.json` 与 `git diff --check` 均通过。已核对提交只包含账本 E2E 文件。

## 未运行的验证

- 全量运行占用共享验证锁。本轮未运行定向单测。锁释放后可逐个加锁校核 `plugins/ledger/test/motion-adoption.test.tsx` 的窄窗筛选和 `packages/ui/test/slide-drawer.test.tsx` 的导航抽屉归焦。
- 本轮未运行 E2E、构建、打包和全仓检查。

## 阻碍与接续

Lead 用更新后的测试源码定向复跑表内八例账本 E2E。#737 需把 `HUHU_AGENT_PTY_HOST` 指向候选版本已构建、可执行的 Linux 原生 PTY helper，再复跑 `tests/e2e/workflows/automation-linux-approval-revoke.spec.ts`。

## Lead 验收

- 2026-12-05 Lead 收到；待复跑。manifest 记 `done`，接 task11。

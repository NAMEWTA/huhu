# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c5
- task — task12.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task12.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report12.md
- 执行结果 — done，Home CLI 焦点回归和 Tasks 旅程测试定位均已修正

## 成果与运行指针

在 `t3/frame` 提交 `93baefc4` 和 `94459d23`。本轮处理 Lead 复跑后余下的两项派发失败。 [复跑日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/e2e-rerun2.log)

| 用例 | 根因、证据及处理 | 提交 |
| --- | --- | --- |
| `tests/e2e/agents/homecli-machines.spec.ts` · hc01 A16 同名远端菜单的键盘、右键、标题与取消焦点都指向原 Space | 产品回归。复跑通过了抽屉里的编辑、收起视图和机器管理归焦，在页头打开删除确认并按 Esc 后，预期的页头按钮仍未聚焦。基线 `23e6baf1` 传入原菜单触发点，票 05 的 `dbc4c49a` 改为窄窗一律传入「会话导航」。本地回归测试确认错误焦点确实落在「会话导航」。Home CLI 现在根据动作是否从打开的抽屉发起选择原触发点，供删除、编辑、收起视图和管理机器共用，沿用 Dialog 的归焦机制。原 E2E 的归焦断言保留。 [复跑 trace](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/rerun2-results/agents-homecli-machines-hc-987f7-端菜单的键盘、右键、标题与取消焦点都指向原-Space/trace.zip) · [设计决定 D3](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/decisions.md) | `93baefc4` |
| `tests/e2e/workflows/task-journey.spec.ts` · T7.2 AU13 Linux 定时与手动运行共享 Tasks 派遣，待处理可定位受阻子运行 | 测试沿用旧按钮结构。带固定 provider 的复跑已完成定时受理、受阻子运行及「待处理」筛选检查，点击标题时发生严格模式冲突。票 03 的 `1e13c089` 将激活记录接入带行尾操作的 DataTable，标题按钮和「查看 任务旅程定时规则」同时命中原部分匹配。改为在同一行精确匹配标题，保留打开详情后核对「无法派遣」及派遣身份附件的步骤。 [复跑 trace](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/rerun2-results/workflows-task-journey-T7--87473-手动运行共享-Tasks-派遣，待处理可定位受阻子运行/trace.zip) · [票 03](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/03-data-and-reading-tables.md) | `94459d23` |

## 已运行的验证

- 修复前定向执行新增 Home CLI 回归用例。抽屉归焦通过，页头归焦失败，实际焦点为「会话导航」。 [修复前日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/task12-unit/homecli-before.log)
- 修复后加锁运行 `plugins/homecli/test/workbench-motion.test.tsx`，41 例全部通过，含同一窄窗中两个入口的 Esc 取消和归焦检查。 [修复后日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/task12-unit/homecli-after.log)
- 加锁运行 `plugins/automations/test/task-scan-occurrences.test.ts` 中「待处理筛选找到较早发生的子运行」，1 例通过，其余 53 例按过滤跳过。 [定向日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/task12-unit/automation-attention.log)
- 三个改动文件的 oxfmt、`oxlint -c oxlint.json` 和 `git diff --check` 均通过。定向验证使用同一共享锁，每次一个文件。

## 未运行的验证

本轮未运行 E2E、构建、打包和全仓检查。Home CLI 的实际 Electron 焦点以及 Tasks 旅程打开激活详情的结果待 Lead 复验。

## 阻碍与接续

Lead 在含 `93baefc4` 的新构建上复跑 hc01 A16，并以 `94459d23` 的测试源码复跑 T7.2 AU13，沿用上轮的 `HUHU_CODEX_DISPATCH_BIN` 与 `HUHU_HOMECLI_HC_BIN`。两条可执行路径已核对。

## Lead 验收

- 2026-12-05 Lead 复跑两例通过（`final/e2e-rerun3.log`），manifest 记 `done`。

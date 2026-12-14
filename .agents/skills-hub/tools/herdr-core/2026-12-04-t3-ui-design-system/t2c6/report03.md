# 派发回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system`
- terminal_address — `t2c6`，本机默认 Core，Lead 为 `t2br`
- task — `task03.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/task03.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/report03.md`
- 执行结果 — done，六例测试调整已提交，两例核实为缺失验收启动环境。八例均待 Lead 复跑。

## 成果与运行指针

`t3/frame` 提交 `5ef6b909`，仅修改 `tests/e2e/workflows/acceptance.spec.ts` 与 `automation-center.spec.ts`。基线为 `23e6baf1`，前轮候选 `1cf89f5d` 和 `cccf8ef2` 的全量日志中八例均通过。 [本轮全量日志](../../../../../../temp/skills-hub/dev/2026-12-04-t3-ui-design-system/final/e2e.log) · [前轮候选日志](../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/runs/s3/cand/e2e.log) · [D3 和 D4](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/decisions.md)

| 序号与用例 | 类别、证据和修正 | 提交 |
| --- | --- | --- |
| #659 · `acceptance.spec.ts` · 首页看板：宽屏拖动与缩放预览保持草稿，退出拖动恢复原位置 | **新布局改变测试手势的起始位置。** 与基线相比，票 06（`541d6b8d`）在网格前加入欢迎区。网格手势逻辑保持一致。trace 中鼠标横向移一格，纵坐标为 945.984px，横向几何已通过但落点从第 5 行变成第 6 行。该纵坐标位于或接近看板底部，`react-grid-layout` 会在滚动容器边缘 50px 内逐帧滚动。测试改为在各次移动和缩放前将手柄滚到可视区内部，再读取指针坐标。保持原精确行列、尺寸、取消、草稿和落盘断言。trace 无逐帧滚动值，需复跑确认。 [失败轨迹](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/workflows-acceptance-首页看板：宽屏拖动与缩放预览保持草稿，退出拖动恢复原位置/trace.zip) | `5ef6b909` |
| #661 · `acceptance.spec.ts` · 首页看板：触摸中断回滚，下一次拖动可保存并在重载后保留位置 | **新布局暴露旧手势前置条件。** 第一轮触摸、预览和取消回滚均通过，第二次 `touchStart`／`touchMove` 后未出现预览。测试只在第一轮前滚入手柄，回滚新增的可见状态栏及下方间距会把网格再次下推。改为每次触摸开始前居中手柄并重读坐标，保留真实 CDP 触摸、取消、保存和重载断言。原次触点的实际命中待复跑确认。 [失败轨迹](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/workflows-acceptance-首页看板：触摸中断回滚，下一次拖动可保存并在重载后保留位置/trace.zip) | `5ef6b909` |
| #674 · `acceptance.spec.ts` · 工作流 W-A：收件箱想法进入 Agent 任务后，自动化在任务详情留下同一笔受控派遣 | **既有验收环境前置缺失。** trace 在 `task-codex.ts:46` 报缺 `HUHU_CODEX_DISPATCH_BIN`，耗时 2ms，尚未启动 Electron。基线的同一夹具也要求指定白名单里的固定版本。保留现行检查，复跑时补齐环境。 [失败轨迹](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/workflows-acceptance-工作流-W-a04cf-Agent-任务后，自动化在任务详情留下同一笔受控派遣/trace.zip) | 环境修正 |
| #718 · `automation-center.spec.ts` · AU13 重试原建任务效果，保留通知和任务身份 | **票 03 表格契约更新。** 基线发生记录只有原名称按钮。票 03 的 `OccurrenceHistory`（`1e13c089`）同时渲染原名称按钮与「查看 名称」动作，trace 严格模式命中二者。按发生名称精确点击，保留任务与通知数量及任务身份断言。 [失败轨迹](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/workflows-automation-center-AU13-重试原建任务效果，保留通知和任务身份/trace.zip) | `5ef6b909` |
| #723 · `automation-center.spec.ts` · AW3：独立 Web 窄容器保留编辑内容和返回焦点 | **D3 窄屏导航契约更新。** 390px Web 快照已显示工作台导航，trace 在旧图标栏自动化入口处超时。通过工作台抽屉的精确「自动化」按钮打开，保留编辑、无横向溢出、保存和返回同一行的焦点断言。 [失败轨迹](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/workflows-automation-center-AW3：独立-Web-窄容器保留编辑内容和返回焦点/trace.zip) | `5ef6b909` |
| #724 · `automation-center.spec.ts` · AW5：筛选原发生和逐项效果，重新读取不会再次发送通知 | **票 03 表格契约更新。** trace 已按筛选得到唯一行，行内原名称和「查看 名称」产生二义。精确点击原名称，继续验证回焦、原发生 ID 和重新读取不重复通知。 [失败轨迹](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/workflows-automation-center-AW5：筛选原发生和逐项效果，重新读取不会再次发送通知/trace.zip) | `5ef6b909` |
| #729 · `automation-center.spec.ts` · 旧提醒候选取消，评论效果中断后按原发生核实 | **票 03 表格契约更新。** trace 在已筛出的评论发生行命中两个同名子串按钮。桌面和 Web 都使用精确发生标题，保留对原发生 ID、唯一评论、旧候选撤销和通知副作用的断言。 [失败轨迹](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/workflows-automation-center-旧提醒候选取消，评论效果中断后按原发生核实/trace.zip) | `5ef6b909` |
| #731 · `automation-center.spec.ts` · 任务解锁至自动派发仅受理一次 | **同 #674 的验收环境前置缺失。** trace 在相同夹具的第 46 行退出，耗时 3ms。保留真实固定版本依赖与唯一受理断言。 [失败轨迹](../../../../../../temp/skills-hub/worktree/wave-t3-settings/test-results/workflows-automation-center-任务解锁至自动派发仅受理一次/trace.zip) | 环境修正 |

两个改动文件的 `oxfmt --check`、`oxlint -c oxlint.json` 和 `git diff --check 5ef6b909^ 5ef6b909` 已通过。按 Modern Web Guidance 核对了触摸拖动专用手柄、响应式表格及模态导航入口。本次未更动产品代码或现有断言的阈值。

## 未运行的验证

- 全量仍持有 `/home/wta/projects/huhu/temp/dev/verify.lock`，`flock -n` 退出码为 1。此次没有需单测覆盖的产品文件改动，未运行单测、E2E、构建、打包、全仓检查或截图验收。
- Lead 定向复跑表内八例。`acceptance.spec.ts` 可按「宽屏拖动与缩放预览」「触摸中断回滚」「工作流 W-A」匹配。`automation-center.spec.ts` 可按「AU13 重试」「AW3：独立 Web」「AW5：筛选原发生」「旧提醒候选取消」「任务解锁至自动派发」匹配。

## 阻碍与接续

- #674 与 #731 复跑沿用前轮启动变量。`HUHU_CODEX_DISPATCH_BIN=/home/wta/projects/huhu/temp/dev/codex-0.170.0/codex-x86_64-unknown-linux-musl`，已核对 SHA-256 为 `880819aab735adcf16f36cd628940b9f1e652a36c01d10a5d32f83cc84902971`，与仓库白名单相同。前轮亦显式指定 `HUHU_HOMECLI_HC_BIN=/home/wta/.local/bin/hc`，本轮这两个变量均未出现在 Playwright 启动环境，复跑两者都需配置。 [前轮运行脚本](../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/runs/s3/run.sh#L22)
- #369 位于另一 worker 的 `shell.spec.ts`，快照同样报缺少 `HUHU_CODEX_DISPATCH_BIN`，根因已回告 Lead。

## Lead 验收

- 2026-12-05 Lead 收到；待全量结束后复跑（#674/#731 用回执中的固定 Codex 与宿主 HC 环境）。manifest 记 `done`。

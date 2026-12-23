# t1hk · W1 共享控件首败核对

2026-12-23，Windows，终端 `t1hk`，整合树 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-integration`，分支 `feat/workbench-delivery-integration`。已按两类问题提交三份 E2E 测试。首败均有旧调用或旧预期的证据。产品行为未改，实跑结果待 Lead 补证。

## 基准与首败

- 产品基准 `3c2a178c8ac55a0e7ced74eb0b75f715f180ec4d`。接手时 HEAD 为 `52c33ed7ded9ab8afae3e8e83caaef0bc5ab5dcb`，其间仅有 `.agents` 资料提交。已核对身份、topic、manifest、根指令、A03/A07 票据与证据。A03 迁出 Git 历史和资料库时间逻辑，A07 处理任务编辑与草稿。下述控件变更可追溯至更早的 `0ab3f4b0561c5dcb68160c08942d1e4143b787f5`。
- 首跑为 Lead 在 Windows 隔离桌面使用 `w1-safe-r4-build` 对产品基准执行的单 worker 批次。原件在 `D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/w1-shared-graph-forms`。已读 `out.log`、`artifacts` 内全部三份 `error-context.md` 及一次性提醒 `trace.zip` 中的 `test.trace`。共 10 项，7 通过、3 失败、0 跳过，另有 1 个 worker 收尾超时。通过项为 hc10 两项 Vault、Shell 三项、U07 90 分钟间隔和 P02 切换时区。U01 未在该批运行。
- 分别核对暂存文件、`git diff --check -- <本组文件>`、`git diff --cached --check` 和提交后 `git diff --check HEAD^ HEAD`，均无差异格式错误。两提交累计仅下列三份测试，暂存区已空。其他人未暂存的 A01、A12、A13 证据保留。未改产品、B 或 A19，未调整超时、跳过用例或模拟控件。按任务单未运行任何验证套件、浏览器、构建、截图或服务，无本轮在跑验证。

## 图谱

`9f94b392449cac5e26a96b11d35d5fbb220e3cb3`，`tests/e2e/agents/hc10-change-graph.spec.ts` 与 `tests/e2e/agents/u01-commit-graph.spec.ts`。

- hc10 原第 71 行期待 324，首跑连续 14 次读到 310，下限 220、上限 560。核对 `plugins/homecli/src/ui/HomecliModule.tsx` 的工具宽度、恢复、布局和分隔条，以及 `packages/ui/src/components/AdjustableSeparator.tsx`。历史提交已去掉详情自动扩到 600 的独立宽度，右侧手柄的左方向键步长从 8 改为 16。图谱自身的列宽手柄另由 `CommitGraphTable.tsx` 控制，Home 为 132，右方向键加 11。
- hc10 从 310 按左键到 326，窄栏选择合并提交后仍为 326。用真实手柄按 End 到 560，核对分栏和选中，沿父提交查看二进制、改名与并排内容。返回保留 560、父节点选中与焦点，再核对引用过滤、列宽 132 → 143 和 828×650 窄窗返回原路径。保留 refs、状态、HEAD 和仅提交所选路径检查，补查审阅后工作树及提交后 `HEAD:pending.md` 的原始字节，含末尾 LF。沿用 `196bc2f31` 的测试仓库换行设置。
- U01 的工作区最大宽度与 End 结果同步到 560。按 `CommitGraph.tsx` 和 `MasterDetailPane.tsx` 的实际容器断点核对 560 分栏、559 堆叠和 324 窄栏。工作区按 End 后直接读真实宽度，再拖动分隔条缩窄。同步页没有该手柄，保留原有容器尺寸夹具。保留 43% 列宽、节点几何、九点命中、键盘、滚动、重开和 Git 指纹断言。

## 自动化表单

`11ca771c4ca96a551fc886a306fbeb6c85e1283d`，`tests/e2e/workflows/automation-forms.spec.ts`。

- U07 原第 78 行期待带时区后缀，失败快照中表达式为 `30 9 * * *`，实际段落为“每天 09:30”。`plugins/automations/src/shared/schedule-summary.ts` 和 `plugins/automations/test/cron-presets.test.ts` 明确摘要省略全局时区。新建表单与保存详情分别走 `describeCron` 和 `projectedScheduleSummary`。测试精确匹配每天与每个工作日摘要，重载后通过 `settings.get` 确认 `Asia/Taipei`。按 `PlanPreviewSave.tsx` 和 `engine/clock.ts` 核对三次预览均为工作日，当地 09:30 对应 UTC 01:30。
- 保留通用提醒、扫描、固定提示词、固定终端命令的真实操作、焦点、1280×800 / 125% 双栏无纵向滚动、预览、保存及目录和详情回读。`PlanDirectory.tsx` 在创建窗退出后自动选择新计划，`SlideDrawer.tsx` 以模态方式打开详情。每轮回读后点“关闭详情”再继续，避免下一次新建被挡。此为静态发现，首跑停在第一轮摘要。
- 一次性提醒的错误文件只报 60 秒超时。trace 显示任务选择完成后，Focus 在“执行时间”组等待年份分段 30 秒，随后进入 Close context，未见完成记录。`NewPlanDialog.tsx` 对任务提醒使用 `TaskReminderFields`，`TaskReminderEditor.tsx` 默认一次性，实际 `DateTimeField` 名为“提醒时间”。按 `DateFields.tsx` 及现有 `date-fields.ts` 用键盘填写并回读各分段，核对一次性规则、当地 2099-04-10 09:00、预览和保存的 `2099-04-10T01:00:00.000Z`、唯一计划、暂停状态、任务目标与来源。两条用例共用失败清理，按 Esc 并在确认出现时放弃测试草稿，再关闭应用。`useDraftDismissal.tsx` 有未保存退出保护，尚不能断定收尾超时仅由此引起。
- 已依 Modern Web Guidance 核对键盘焦点、容器尺寸、表单标签和时区语义。

## 交 Lead 复验

在上述两提交齐备的候选上，沿用隔离桌面、共享验证名额与单 worker。建议按下列范围复跑，保留原始失败批次。

```text
playwright test tests/e2e/agents/hc10-change-graph.spec.ts tests/e2e/agents/u01-commit-graph.spec.ts tests/e2e/workflows/automation-forms.spec.ts -g "hc10 |U01 |U07 |P02 设置变更" --workers=1
```

1. hc10 工作区审阅返回与提交、Vault 同步及文本冲突。U01 工作区和同步两入口均需核对，特别留意 Windows 拖动 1 px 跨断点、窄窗焦点和原始字节。
2. U07 四种动作一屏创建、90 分钟间隔、任务一次性提醒，P02 设置重排及发生项唯一。重点核对四轮详情退出、预览后的实际高度、日期分段、保存回读及 worker 正常退出。若时区、布局、交互或持久化实跑不符，请保留失败原件并按产品问题排查，当前静态结果不能证明这些场景通过。
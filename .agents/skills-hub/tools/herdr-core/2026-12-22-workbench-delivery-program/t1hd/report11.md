# A03 / A07 定向补验独立复核 · t1hd

**三份测试改动可接收。图谱产品验收 REQUEST_CHANGES，自动化表单定向验收 APPROVE。** 工作区 U01 在真实 324px 下左侧三点无法命中整行按钮，须修 HomeCLI 的分隔条命中区，保留现有九点断言。Lead 的表单复验已经结束，3 例全部通过。

| 组别 | 规格轴 | 规范轴 |
| --- | --- | --- |
| A03 关联图谱 | 测试改动通过。产品未通过，工作区行左缘与分隔条重叠。hc10 三例和 U01 同步通过。 | 测试未放宽。宿主命中区侵入相邻控件，不符合根 AGENTS 的键盘、触控可达和保留点击面积要求。 |
| A07 关联自动化表单 | 通过。改用实际提醒控件与现行摘要，同时验证时区、真实预览、保存和回读。 | 通过。未绕过控件，未删动作、松布局断言、加超时或跳过。 |

## 图谱 · 测试与产品分开裁定

**原预期已过时。** 历史提交 `0ab3f4b05` 已移除详情自动扩至 600 的独立宽度，默认 324 改为 310，步长 8 改为 16。目标版 `plugins/homecli/src/ui/HomecliModule.tsx:740–766,797–821,3770–3792` 读回保存宽度，非浮层上限为 `min(560, max(220, bodyWidth - 320))`。右侧分隔条按左键加宽，End 到当时上限，Home 或双击复位。图谱内列宽是另一支控件，`packages/ui/src/components/CommitGraphTable.tsx:44–105` 的 Home 为 132，方向键步长 11。

- `tests/e2e/agents/hc10-change-graph.spec.ts:49–130` 从 310 到 326，窄栏打开详情不改宽度，真实 End 到 560 才分栏。保留二进制、沿父提交、改名、并排差异、引用过滤、返回选中与焦点、828×650 堆叠及原路径。审阅前后比 refs、状态、HEAD，追加工作树和提交后 blob 的逐字节比较，仍只提交 pending.md。
- `tests/e2e/agents/u01-commit-graph.spec.ts:33–116` 原先两个入口都直接写图谱 inlineSize。现在工作区从真实手柄 End 到 560，再鼠标拖到 559 和 324，逐次核对手柄值及图谱实际 CSS 宽度。同步页无该手柄，沿用原容器夹具。560 分栏、主列 43%、行高、节点几何、改名内容、559 堆叠、搜索与滚动仍在。原九点及后续 117–156 行的键盘、差异、返回、滚动、重开与 Git 指纹断言保留。工作区本次止于 116 行，后半段不可记作通过。

### Major · 工作区图行左侧被调宽手柄占用

**实测。** `w1-graph-r2/out.log` 与失败上下文显示，工作区已通过 324px 宽度检查及滚动检查。第 108–116 行按横坐标在外层、纵坐标在内层取样，返回前三项 false、后六项 true。即距左边 2px 的上、中、下均失败。同步页同一算法通过。原件没有输出顶层元素名称，下面的归因来自固定源码。

**遮挡依据。** 以工具栏左界为 x=0，以下行为发生在横向并列的工作区。

1. `HomecliModule.tsx:3291–3298,3770–3793,3902–3933` 把 divider 和图谱置于同一 inspector。图谱显示时普通工具内容隐藏。`plugins/homecli/src/ui/workbench-tools.css:622–629,658–666,1227–1232,1307–1331` 让图谱占满该列，分隔条绝对定位、贯穿全高，起边 0、宽 9px、行内边距 −4px。本体范围约为 [−4, 5)，覆盖 x=2。透明背景仍命中。
2. `packages/ui/src/styles/index.css:4` 的 modules 层晚于 components。`components/content-controls.css:309–321,366–410` 给 divider 设 z-index 8。普通指针悬停、聚焦或拖动时还要检查向两边延展 3px 的 ::before。静止时宿主将可见线收为 1px，未缩小本体。`components/commit-graph.css:135–180,213–232` 行按钮在定位行内以 inset 0 覆盖全行，层级 1。`components/master-detail.css:1–12` 还隔离了内部层叠。行内按钮加层级不能解决两个控件争用同一位置。
3. **触控风险为静态推断。** `workbench-tools.css:1369–1382` 在主指针粗时取消负边距，`content-controls.css:383–391` 与 `tokens.css:37,188–204` 令最小宽度变为 44px。整条触控带从工具栏起边向内展开，可能同时占用图线和行按钮。混合设备按实际 pointer 媒体条件区分。不能用桌面三个 false 推算触控实测数。
4. **区分两种窄。** `CommitGraph.tsx:398–409` 与 `MasterDetailPane.tsx:135–158` 按容器 560 分栏，有选中项时主列为 `max(240px, 43%)`。图谱从 560 变到 559、324 只改变内部布局，外侧手柄仍在，宽端左缘也有风险。另当工作区主体宽度大于 0 且小于 600 时才走浮层，代码不挂外侧分隔条。同步页也无此手柄。三者不能混作同一场景。

**最小建议。** 只在 HomeCLI 非浮层工具栏边界给分隔条独占拖动带。让手柄整盒止于 inspector 起边，例如用行内末端定位到 100%、清掉原起边及负边距，在相邻工作区侧为它留出等宽空带。将 ::before 的命中限制在带内，装饰线可单独禁用指针。普通指针保留现有有效抓取范围，粗指针至少 44px。不能直接平移去遮住终端、滚动条或左侧控件。不要从图谱内容宽度扣留白，否则 560 会退成堆叠。保持宽度计算、拖动方向、指针捕获、取消、键盘和重置逻辑，见 `AdjustableSeparator.tsx:36–103`。不改共享图行，不禁用整个手柄，不移动采样点。

**最小复验。** 原路径 1440×900，打开工作区变更，End、图谱、父提交审阅并返回，拖至 559，搜索“主线”，拖至 324，滚动并聚焦主线行。保留原始 9/9，失败时附各点 elementFromPoint 的最近按钮或分隔条、两者边界和伪元素样式。另在 560、559 核对可见行左缘和整行，560 保持 43%，559 堆叠。两侧分别点选和拖动，核对终端边缘可用、手柄中心和边缘可抓、越界捕获、Esc / pointercancel 回滚、左键步长及 End。补粗指针触控、主体小于 600 的浮层和同步页对照。复跑原 hc10、U01 五例至结束。

## 自动化表单 · 三条 U07 复验通过

- `tests/e2e/workflows/automation-forms.spec.ts:15–138` 的时区设置沿用原路径，增加重载后 settings.get 回读。历史提交已移除摘要时区后缀。`plugins/automations/src/shared/schedule-summary.ts:36–61`、`test/cron-presets.test.ts:13–24`、`src/ui/NewPlanDialog.tsx:494–497`、`src/engine/plan-service.ts:400` 一致。精确匹配“每天 09:30”和“每个工作日 09:30”，再查三条预览均为工作日、当地 09:30、UTC 01:30。预览控件 `packages/workbench/src/PlanPreviewSave.tsx:37,94` 核对时区并格式化真实时刻。没有靠删除时区语义使测试通过。
- 提醒、扫描、固定提示词、固定终端命令四轮保留动作焦点、字段操作、1280×800 / 125% 下双栏无纵向溢出、保存可见、目录唯一、详情动作、暂停状态、表达式、摘要及提醒文本。关闭自动打开的详情后再开始下一轮。失败清理走 Esc 和放弃确认，未改变成功判据。
- 第 189–231 行经任务模板选真实任务。`NewPlanDialog.tsx:465` 使用 `TaskReminderEditor.tsx:20,62–66` 的“提醒时间”，默认 once。首败 trace 中任务已选中，随后在“执行时间”年段 focus 等待 30 秒。新用例通过 `tests/e2e/helpers/date-fields.ts` 键入并逐段回读，断言当地 2099-04-10 09:00 与 UTC 01:00、唯一计划、动作、暂停、目标、来源和保存时刻。90 分钟间隔用例未删改。台北本地一致性不单独证明跨时区切换，P02 在首批通过，未列入本次三例复验。

## 依据与未验

Windows，先查主检出 `git status --short --branch`，main 领先 2，已有清单与协调文件改动。已核 t1hd、[任务单](task11.md)、[topic](../topic.md)、[manifest](../manifest.tsv) active、根 AGENTS、原 A03 / A07、[实施单](../t1hk/task03.md)和[回执](../t1hk/report03.md)。按 dev-review 两轴审查。zh-modern-web-guidance 已检索触控、拖动、命中及表单校验，取回 drag、interactions-in-complex-layouts、form-factor-adaptation。

只读 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-integration`，用 Git log、diff、show、grep 核实 `52c33ed7ded9ab8afae3e8e83caaef0bc5ab5dcb` → `9f94b392449cac5e26a96b11d35d5fbb220e3cb3` → `11ca771c4ca96a551fc886a306fbeb6c85e1283d`。三份测试 +93/−36，未改产品。遮挡是现有宿主问题，本次真实拖动暴露了它。

Lead 原件在主检出 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/`。读取 out.log、相关失败上下文及 trace 内 test.trace。Windows 隔离桌面单 worker，`w1-shared-graph-forms` 首批 7 过 3 败，另有 worker 收尾超时，未证实唯一原因。U01 不在首批。`w1-graph-r2` 4 过 1 败，`w1-forms-r2` 3 过 0 败。未见跳过，两次复验均已结束。本人未派发、未运行验证或服务。触控、宽端九点、实际接收元素与修正后回归待 Lead 验证。仅裁定指定补验，不替代 A03、A07 全票验收。

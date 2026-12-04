# t29b 阶段一证据收口准备回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端 — `t29b`
- 任务 — [task01.md](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t29b/task01.md)
- 回执 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t29b/report01.md`
- 工作目录 — `/home/wta/projects/huhu-program-work`
- 执行结果 — **done**。本次交付供 Lead 验收。

## 成果与运行指针

- [第四轮视觉差异判定表](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/justification.md)。逐张核对 23 张 P1/P0，判定为 18 项规格认可、4 项夹具或截图状态差异、1 项真实缺陷。b4 三项 PASS。b3 的首页排序 P0 是误判，单列图上可见手柄和上／下移按钮，截图脚本验证实例已换序。
- [待最终候选复验项映射](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md)。覆盖 nx01–nx10 与 mo01–mo11，链接到完整用例名、当前源码和候选 3 日志，另列 27 项尚缺直接覆盖的实机或组合场景。
- 当前源码为候选 4 `dd60c31b29e9d275a887703e76d57061d099ea6b`。候选 3 `8a8df6185b36aa3be5a8dd34e38429ad2ca6d16a` 的 E2E 为 669 通过、2 失败、397 跳过。失败为大 Vault Electron 连切三标签记录 1 个超过 50ms 的长任务，以及图片查看器在减少动效下返回目录时缩略图未获焦点。候选 4 有对应改动，结果待 Lead 复验。[候选 3 运行汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/attempt4/summary.txt#L1) · [两个 E2E 失败](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/attempt4/e2e.log#L1137)

## 真实视觉缺陷

- **390px 的 Tasks 关系图添加目标不可清楚辨认。** 「网站改版」被显示为「工作 / 网…」。当前完整路径作为按钮可见文字，在窄版被截断且丢失可辨识的末级名。期望窄档优先显示实际目标夹名，继续通过可访问名称及选择器取得完整路径。用同父、同前缀的分类验证能区分提交目标，添加栏仍无横向溢出。[并排图](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/pairs/tasks-graph-narrow.pair.jpg) · [S4 快速添加](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md#L41) · [目标按钮](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskQuickAdd.tsx#L151) · [窄版 CSS](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/tasks.css#L1559)

## 缺少直接自动化覆盖的复验项

- **nx01**　旧枚举在各消费面的清除 [1](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-1)。
- **nx02**　自定义色与图标的实机样本 [2](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-2)。分类树实际拖动的浮起与让位 [3](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-3)。
- **nx04**　物理触摸左滑后取消、右滑后撤销及竖向滚动 [4](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-4)。
- **nx06**　生产工作台逐个落盘点崩溃的恢复矩阵 [5](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-5)。
- **nx07**　真实远端机器首发与送达、待核实回执终态 [6](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-6)。
- **nx08**　完成、删除、暂停、待核实后重开及实际递送的完整矩阵 [7](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-7)。
- **nx10**　同一 Vault 内 UI、CLI/MCP、Inbox、自动化发生和提醒中心对同一 ID 的完整旅程 [8](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-8)。
- **mo01**　真实中文输入法和关闭搜索所开的结果标签后返回来源 [9](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-9)。
- **mo02**　真实长列表第 30 条返回后恢复滚动 [10](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-10)。
- **mo03**　Inbox 实机触摸反向滑动和纵横手势仲裁 [11](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-11)。Inbox 批量部分成功后的重试、写入次数、失败行保留 [12](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-12)。
- **mo04**　独立 Web 的图片直开、Inbox 来源返回、超限和缺失的组合 [13](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-13)。图片说明与真反链关联区的采集和断言 [14](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-14)。
- **mo05**　首页布局短窗滚到底后末排与保存操作可达 [15](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-15)。
- **mo06**　导览真实触摸、缩放与浏览器原生 scrollend 的产品验证 [16](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-16)。
- **mo07**　邮箱三步向导关闭回焦、各步窄窗按钮可达 [17](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-17)。真实外部提供商和 OAuth 账户授权路径 [18](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-18)。
- **mo08**　两端技能、记忆、来源、创建文件/文件夹和档案分类的宽窄及焦点矩阵 [19](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-19)。真实 IME 跨分区、档案物理左滑与长按 [20](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-20)。
- **mo09**　普通自动化规则编辑重复保存只产生一次写入 [21](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-21)。保险箱实际回收站拒收、二次永久确认、对象保留与回执 [22](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-22)。
- **mo10**　多个真实 PTY 的输入、选区、尺寸、会话身份与释放的联合验证 [23](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-23)。SSH 监控面板调序读回及五类排序的双端物理触摸、减少动效矩阵 [24](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-24)。版本、插件中心、网关、设置及通知的宽窄、手势、键盘与真实写入组合 [25](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-25)。
- **mo11**　16 项动效在所有适用模块及两端的完整连续帧与 trace [26](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-26)。两端完整视口、主题、字号、物理触摸、真实读屏及中途偏好变更矩阵 [27](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r4/pending-map.md#gap-27)。

## 过期断言与文档记录

- **nx09 两处仍需更正。** 第 127 行还用 `small` 查询计数，生产标记是 `span.tasks-count`。第 149 行断言不存在「后续任务」标题，产品详情实际始终用「后续」标题。后一断言即使删边未刷新也可能通过。应核对具体后续按钮消失和权威图/任务读回。安装包联验在候选 3 被 `HUHU_EXTERNAL_TASK_WEB_ACCEPTANCE=1` 门控跳过。[计数断言](/home/wta/projects/huhu-program-work/tests/e2e/workflows/external-task-web.spec.ts#L127) · [计数标记](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TasksNav.tsx#L18) · [删边断言](/home/wta/projects/huhu-program-work/tests/e2e/workflows/external-task-web.spec.ts#L149) · [详情关系行](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskDependencyPanel.tsx#L79)
- **已更正。** nx08 月历文字、mo09 账本 L3 来源焦点、mo10 SSH 窄窗抽屉关闭都已采用当前定位，并在候选 3 通过。mo05 翻卡已改为核对来源、推荐尺寸及生产添加操作，包级复验受 `HUHU_DASHBOARD_APPEARANCE_ACCEPTANCE=1` 门控。[月历](/home/wta/projects/huhu-program-work/tests/e2e/workflows/automation-center.spec.ts#L990) · [账本](/home/wta/projects/huhu-program-work/tests/e2e/workflows/ledger.spec.ts#L169) · [SSH](/home/wta/projects/huhu-program-work/tests/e2e/ssh/lifecycle.spec.ts#L375) · [首页](/home/wta/projects/huhu-program-work/tests/e2e/workflows/dashboard-appearance-package.spec.ts#L143)
- **应刷新历史描述。** nx01 整例缺记录、nx04 的旧双栏结果、nx05 的 Pass 6 宽文本命中均有候选 3 新结果，分别为 #787、#805–806 和 #803 通过。nx10 票注明拟增的「CLI 创建到派发回执与人工完成」已经存在且通过（#801）。批次总纲第 12、24–25 行仍是实施前快照。mo11 整合票列的 perf.spec.ts 是常规入口，阶段一的专门量测用例位于 motion-perf.spec.ts:289。[候选 3 任务旅程与布局日志](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/attempt4/e2e.log#L839) · [批次总纲](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md#L12) · [动效用例](/home/wta/projects/huhu-program-work/tests/e2e/motion-perf.spec.ts#L289)

## 阻碍与接续

本票文档与证据索引已交齐。未执行测试、构建、打包、E2E 或补拍。现有实拍仅证明所列终态，且部分样本与原型的输入、滚动位置或反链数据不同。Lead 可按映射把同一最终候选的结果回填原票。

## Lead 验收

## Lead 验收

- 2026-12-03 Lead 验收通过，清单标 `done`。真实缺陷（窄栏目标按钮截断路径）已在 `d9b3eb9a` 修复并补单测；external-task-web 两处过期断言同提交更正。判定表与映射将由 Lead 回填阶段一各票验收报告与 nx10/mo11 证据。终端回收。

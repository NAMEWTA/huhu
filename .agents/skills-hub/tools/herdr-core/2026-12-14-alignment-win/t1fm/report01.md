# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1fm（Windows 本机默认 Core，HC_TERMINAL_ID、topic.md 和 manifest.tsv 的 active 行一致）
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1fm\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1fm\report01.md
- 业务验收报告 — 本轮无独立业务报告。沿用主树 2026-12-13-program-system-alignment 和 2026-12-12-workbench-ui-ux 原票，由 Lead 更新。
- 执行结果 — done（完成分工内实施和交回，三条均待 Lead 复验）

## 成果与运行指针

- 工作目录 — D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui
- 分支 — alignment/e2e-recheck
- 基准 — 0366159b6d0deede89ee5a9b2503ffe145e97ec6
- 提交 — 2e43e55686c59757e1fbee9674a26071207466ac。按九个明确路径 git -c core.symlinks=false commit --only，提交后同一配置 status --short 无输出。未推送、合并、派发或清理。
- 只读证据 — D:\Document\code\huhu\temp\skills-hub\dev\2026-12-13-program-system-alignment\integration\windows-1214 下 freeze-7eaf33526/11-native/run.log 第 136、141、146 行，results/workflows-t3-ui-06-modules-*、workflows-tasks-layout-U05-*、workflows-ui09-calendar-ta-23eac-* 中的 error-context.md 与 trace.zip。对照 freeze-f1f70fe92/11-all-e2e/results 同名用例和 t1ff/report01.md，未修改原件，无新增附件。
- 依据 — 主树工作台 spec.md J06、tasks/05-tasks.md、evidences/05-tasks.md 与 16-web.md，联合项目 program.md 记录 Electron 44.9.1 和 Chromium 152.0.7977.167。已按 Modern Web Guidance 搜索并获取滑动操作、键盘焦点与触控适配指南。

### 提交文件

- `packages/ui/src/components/SlideDrawer.tsx`
- `packages/ui/src/components/SwipeActionRow.tsx`
- `packages/ui/test/slide-drawer.test.tsx`
- `packages/ui/test/swipe-action-row.test.tsx`
- `plugins/tasks/src/ui/TaskDetail.tsx`
- `plugins/tasks/test/tasks-module.test.tsx`
- `tests/e2e/workflows/t3-ui-06-modules.spec.ts`
- `tests/e2e/workflows/tasks-layout.spec.ts`
- `tests/e2e/workflows/ui09-calendar-targets.spec.ts`

### 诊断与改动

1. T3 模块用例，基准第 46 行。两轮 trace 里均无主动左滑。复验已到 narrow 和 stack，第 44 行首次普通点击返回后仍未找到详情。上轮 0d3e87a38 只在按下时清空最近滚动时间，按下后送达的布局滚动仍会刷新 120ms 拦截窗口。共享行现区分鼠标按下、触摸按下时的横坐标和真实位移，保留滑动尾击拦截与已展开行先收起的语义。单测包含滚动迟到、滑后回弹、已展开行收起后再次按下。原用例新增全可见、可信命中、未取消与详情 ID 的检查，保留返回回焦、五秒延迟写入和收件、邮件全链路。
2. U05，基准第 175 行。F5 停在圆点居中，本轮已到保存后的 Escape。列表已显示新日期，原行仍为 aria-current=true 且未聚焦。保存时按钮禁用，编辑表单随后卸载，焦点丢到 body 后宽屏模块的键盘处理收不到 Escape。编辑结束且仅在焦点落回 body 时聚焦已有详情标题，保留用户在等待期间移走的焦点。单测和 E2E 都检查从标题按 Escape 回到任务行，E2E 还核对详情关闭，保留日历定位。
3. UI09 H5 320px，基准第 271 行，具体为 notes 第 134 行。日记全月附件中 12 月 7 日宽高均为 44px，前一列组末日 scrollLeft 为 41px，回到首列为 0。第 2 周首日右缘收到可信按下、抬起，目标没收到点击。抽屉原先也会从可横滚的日历内启动拖动并捕获指针，原用例仅等到末列位置即开始逐日滚动。现在溢出的周网格独占该次横滑，抽屉其他区域沿用原手势。单测覆盖横滑取消后点日期。E2E 保持横滑 108px，末段减速，等原生 scrollend 和原位置断言后再巡检。增加文档捕获阶段的落点，保留 2px 边缘、九点、44px、三个可信事件及业务结果检查。

## 阻碍与接续

- 现有 trace 只记录测试步骤和附件，无法直接认定 T3 的点击被哪一层取消，也不能证明日历缺少 click 的唯一原因。上述两处按可定位的代码问题实施，仍需原生复验。T3 新断言区分未命中、被取消与已命中但没有详情。日历 clickTarget 为 null 表示文档未观察到点击，其他日期或标签表示落点偏移，target 但目标无 click 时检查捕获阶段拦截。
- 只找到 0d3e87a38 针对这两处 Windows 首次点击失败做过一次修正。8044e66d8 处理九点几何取样，U05 上次改的是圆点居中。若本次同一点击问题仍复现，请先把两轮假设、结果和新增的命中证据交顾问诊断，暂停第三次实现。
- 邮件后段依赖本机不可用的受保护存储，须由 Lead 在支持该能力的隔离临时副本跑完整链路。未绕过存储检查，未访问用户数据或凭据。

### 未运行项

Lead 独占验证额度。本轮未运行任何单测、Playwright、类型检查、lint、knip、视觉取证、安装、构建、打包或全量验证。三条用例均未判通过。

### 待 Lead 串行验证命令

请按资源门槛在含该提交的整合版本准备产物，逐项执行，Playwright 保持单 worker。最后一项使用上述隔离副本。日历命令覆盖原文件中五个宿主和宽度组合。

```powershell
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm exec vitest run packages/ui/test/swipe-action-row.test.tsx
pnpm exec vitest run packages/ui/test/slide-drawer.test.tsx
pnpm exec vitest run plugins/tasks/test/tasks-module.test.tsx
pnpm e2e tests/e2e/workflows/tasks-layout.spec.ts -g 'U05 中文长标题、独立完成命中、撤销计数和日历定位'
pnpm e2e tests/e2e/workflows/ui09-calendar-targets.spec.ts -g '日记、日期字段和账本日历的触控区域与键盘操作'
pnpm e2e tests/e2e/workflows/t3-ui-06-modules.spec.ts -g 'T3 Tasks、Inbox、Mail 的列表操作、空态与窄屏回焦'
```

## Lead 验收

Lead 已核实交回范围、提交 2e43e55686c59757e1fbee9674a26071207466ac 和差异检查。定向验证与集中验收由 Lead 在整合时执行，见整体编排 Windows 第三十九轮起的记录及组合 04。

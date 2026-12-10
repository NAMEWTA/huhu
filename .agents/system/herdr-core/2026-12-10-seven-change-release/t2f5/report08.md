# UX12 Next 长组窗口化候选

候选分支 `batch/seven-next-virtual`，基线 `b674ee68e`，提交 `a84675505e2a29c3c1b34bc9b0fbe9b6dc9249ea`。提交后该检出工作区干净。未合入正式分支。

## 改动

- 保留原有 Next 稳定批次边界。超过三个批次的单个分组接入项目已锁定的 TanStack Virtual 3.13.12。用测得的批次高度计算组内位置和总高度，未访问批次用采样行高估算，进入窗口后以真实测量修正。各组共用原页面滚动区。
- 组首、组尾、视区及相邻预取批次保留真实业务行。通过原生焦点和指针入口定位操作批次；归焦、已展开依赖和进行中的收行动画各自保留所需批次。列表项标记其在完整分组内的位置和总数。原行标题、完成按钮、菜单、TaskRows 和详情的业务回调继续使用。
- 调整文件为 TaskPages.tsx、TaskRows.tsx、NextTaskWindow.tsx、tasks.css、Tasks 包 manifest 与锁文件，以及 tasks-module.test.tsx。搜索、深链入口、TasksModule 和长表 E2E 保留原实现。单测新增千行窗口、中段滚动、集合位置和离屏焦点保留。
- 已执行 Modern Web Guidance 的 search/retrieve，归焦目标移出视口时使用最近边缘滚动。

## 已检查

静态核对现有 DataTable、锁定的 TanStack 测量与滚动实现、TasksModule 返回规则和既有长表 E2E 的 Tab/AX 定位。受改 TSX 已格式化，暂存差异通过 git diff --cached --check。

## 未运行与采纳条件

尚未获定向单测时段，未运行 `pnpm exec vitest run plugins/tasks/test/tasks-module.test.tsx`。本票未运行构建、类型检查、E2E 或耗时测量。Lead 在整合候选的验证环境按更新的锁文件准备依赖，并串行运行上述单测、`tests/e2e/workflows/tasks-long-list.spec.ts` 三密度逐步 Tab/Shift+Tab、尾行归焦与 Chromium AX，再比较相同库和制品设置的 240 窗口。补查从搜索/深链打开详情、依赖展开越过窗口后返回、收行后相邻焦点、多组折叠与窄幅换行后的滚动位置。先前 48.5/17.7 ms 属于只渲染首批 24 行的诊断；本候选保留导航所需批次，实际开关耗时待测。

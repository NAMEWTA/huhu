# Task 03: mo11 大 Vault 动效性能预算未达标 —— 定位与修复

- **工作树**：`/home/wta/projects/huhu-program-work`（`feat/tasks-motion-efficiency`，Lead 已提交上一轮改动）。同一工作树另有 worker，**不得 commit、stash、reset、checkout，不改可写范围外的文件**。
- **报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report03.md`；写完后终端输出 `DONE t27n`。
- **约束同 task01**：不兼容旧实现；前端改动先走 zh-modern-web-guidance；不放宽断言换绿；单测加锁 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单文件>`；不跑 E2E/构建/lint/knip。
- **本轮实机证据（Lead 在构建后的同一候选上运行）**：`/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass4/<id>.log`，以及 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass4/r/<id>/**/{error-context.md,trace.zip}`（trace 可用 `unzip -p` 读取其中 `*.trace`/`*.network` JSON 行，或 `pnpm exec playwright show-trace --help` 了解格式；不要启动图形界面）。
- **上一轮 Lead 复验结果**：通过 —— W-A、U04 100%/125%、MO03 删除焦点、MO08 记忆详情、MO08 档案排序、添加邮箱三步、nx10、任务解锁自动派发。

- **可写范围**：`packages/ui/**`（`theme.ts`、`components/motion.tsx` 除外，t27p 正在改）、`packages/workbench/src/**`（`shell/AppShell.tsx` 除外）、`plugins/inbox/src/ui/**`、`plugins/notes/src/ui/**`、`apps/desktop/src/renderer/**`，以及对应单测。`tests/e2e/motion-perf.spec.ts` 只读（不得改预算或采样口径；若确认采样口径与 mo11 规格不符，写进报告由 Lead 决定）。

## 现象（Lead 在 Pass 5 候选上实测，`/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass5/motion-perf.log`，指标 `/home/wta/projects/huhu-program-work/temp/dev/stage1-motion-perf/metrics.json`，各旅程 trace `/home/wta/projects/huhu-program-work/temp/dev/stage1-motion-perf/*.trace.json`）
small Vault 的 Electron 与 Web 全部旅程通过；large Vault 失败：
- large-electron/inbox-three-records：>50ms 主线程长任务 60（预算 0）
- large-electron/three-workbench-tabs：慢帧 6.54%（<5%），长任务 61
- large-web/inbox-three-records：首次反馈 P95 827ms（≤100），慢帧 31.9%，长任务 224
- large-web/three-workbench-tabs：长任务 62

## 要求
1. 解析 trace（Chrome trace event JSON，可用 node 脚本统计 `RunTask`/`FunctionCall` 等 >50ms 事件的调用栈、URL、函数名与时间分布），区分：动效本身（布局抖动、强制同步布局、非合成属性动画）、大 Vault 下的列表渲染/数据重算（如 Inbox 每次切换重渲全部记录、未虚拟化、selector 全量重算）、与动效无关的后台工作（索引推送、轮询）在采样窗口内的干扰。
2. 对属于产品的热点做等价优化（不删减、不缩短动效，不降级渲染；按 mo 规格首反馈 ≤100ms P95、慢帧 <5%、动效期间长任务 0）。常见方向：列表虚拟化或 memo、把重计算移出交互关键路径、用 transform/opacity 合成动画、避免动画期间触发全量 React 渲染。
3. 若某类长任务确属与交互无关的后台工作而采样窗口把它算进来，给出 trace 证据和对规格条文的引用，写入报告，由 Lead 决定口径；不要自行改测试。
4. 可写 `/home/wta/projects/huhu-program-work/temp/dev/stage1-motion-perf-analysis/` 存放分析脚本与输出。单测照旧加锁单文件。

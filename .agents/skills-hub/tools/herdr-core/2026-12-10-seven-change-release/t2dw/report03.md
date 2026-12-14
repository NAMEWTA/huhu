# UX06 / UX12 千条任务列表渲染回执

候选提交 `b8ecef3053bf8d5a8c43dc47b75784544572185d`，分支 `batch/seven-task-list-motion`，父提交 `6055cbfd`，工作树干净。可用原始 1,000 条夹具复测。

## 证据与修改

- 旧实现 240 个匹配窗口的各主题各动作输入到呈现 P95 为 349.192–454.651 ms。浅色首行打开的样式树更新中位数为 220 ms，Layout 为 22 ms。临时 CSS A/B/A 每个条件预热一次、取四对样本。启用离屏行布局延迟后，打开的 rAF 首反馈从 353–412 ms 降至 117–127 ms，关闭从 314–337 ms 降至 88–91 ms。撤掉样式后，打开回到 343–354 ms，关闭回到 302–309 ms。[基线与复算](../../../../dev/archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/12-integrated-verification-gpt-review-and-release.md) · [A/B/A 原始记录](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/task-row-probe.log)
- 沿用 Inbox 的 `content-visibility: auto` 模式。分组从第 33 个直接子任务行起由浏览器按可见性跳过渲染，首次遇到离屏行按现有最小行高 57px 估算，显示后记忆真实高度。聚焦、操作已展开、右滑完成已触发阈值及删除收行中保持常规布局。依赖轨道继续按真实行高布局。浏览器不支持该属性时使用原布局。
- 详情选中和批选共用行壳的 `data-selected` 来着色，避免选中变化时跨后代匹配；标题继续提供 `aria-current`，批选继续使用原生复选框。沿用既有任务节点、交互原语和焦点入口。
- 当前证据直接指向样式与布局，局部 CSS 因此先落地供复测。仅做 React memo 仍须处理逐行状态、动作闭包和筛选后分类标签更新；现有 DataTable 虚拟化按表格组织行，会要求在 Tasks 新增离屏焦点和拖放管理、估算动态行高及桥接依赖轨道。保留原生列表结构的改动边界更小。

## 已验证

- `/tmp/huhu-seven-run 12 pnpm exec vitest run plugins/tasks/test/task-rows.test.tsx`，12/12。新增长组末行回归，覆盖原生焦点、真实任务点击、按 ID 标记详情选中、勾选与退出后的状态。已有用例覆盖分类路径、后续展开、触屏完成和删除入口。
- `/tmp/huhu-seven-run 12 pnpm exec vitest run plugins/tasks/test/tasks-module.test.tsx`，67/67。含窄栏详情返回焦点、批量操作、删除后焦点交接。
- `git diff --check` 通过。

## 待 Lead 在候选上验证

- 沿同一 UX12 harness、主题、夹具和时钟口径重跑 `HUHU_UX12_MOTION=1 pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts -g 'UX12 Electron baseline'`，报告首个实际呈现帧、慢帧和长任务。本票未跑候选性能或 E2E；上面的 117–127 ms 是临时样式的 rAF 诊断数据，不能记作候选达到 100 ms。
- 用真实长列表从首屏顺序键盘进入离屏行，快速滚动到末行并操作，核对末行也可按标题搜索、视口锚定、焦点返回、读屏顺序和 compact/默认/touch 三种密度的行高。真实浏览器拖放和滑动需复验。相关功能用例见 `tests/e2e/workflows/tasks-layout.spec.ts` 的「接下来、快速收集与完成历史」「P03 键盘完成与只读行」「父分类聚合与批选」及 `tests/e2e/workflows/tasks-motion-combo.spec.ts` 的「阶段一组合：Tasks 窄屏转场、筛选、跨夹删除收行与 Inbox 即时入列」。JSDOM 只验证节点状态与行为。
- 构建、全仓检查、120 Hz 测量和视觉截图均未执行。UI02 菜单接线及其余 UX06/UX08/UI03 切片待合入后由 Lead 安排。

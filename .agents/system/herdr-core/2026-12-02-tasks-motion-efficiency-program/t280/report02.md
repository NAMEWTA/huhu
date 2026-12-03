# t280 · Stage 1 E2E 失败返工

任务 `t280/task02.md`，接续 `report01.md`。改动留在 `/home/wta/projects/huhu-program-work` 的 `feat/tasks-motion-efficiency` 工作树，基线 `662f6b8f`，当前 HEAD `214c808b`。

Lead 使用 Electron 与独立 Web 复验 36 个用例，30 个通过。日志中 task01 所处理的 9 个用例已通过。本报告处理余下指派的 4 项。读取时 `test-results/` 中只有后续的 `.last-run.json`，复验日志指向的四个 error-context、UX08 的 JSON 附件及失败画面均无法在指定目录回读。结论依据保存的日志、基线源码和本轮定向验证。[复验日志](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/rerun1/e2e.log)

## 逐项结果

用例 | 分类 | 根因与改动 | 本轮验证
--- | --- | --- | ---
U1 | C，另有后续 A 断言 | 复验双端都到达日期选择。React Aria 当前版本的 `useCalendarGrid` 给 `thead` 加 `aria-hidden`，日期单元格自身带星期名称，故视觉列头不匹配 `getByRole("columnheader")`。`DateFields.tsx` 与基线相同。更新 `tests/e2e/workflows/workbench-baseline.spec.ts:296`，从有名称的日历和可访问网格定位实际星期列头。任务规格确认的新建会保留草稿，详细字段为单列，因此同时更新后续旧的「放弃修改」和双栏断言，检查重开保留分类、实际字段的单列几何和最终保存的分类、正文及清空后的截止值。保留 Automation 窄表单双栏重排及回焦。 | `packages/ui/test/date-fields.test.tsx` 15 通过，覆盖日期、取消及焦点。`plugins/tasks/test/tasks-module.test.tsx` 51 通过，覆盖当前任务表单结构与草稿。
UX16 | C | 历史测试从账号详情内容查「返回账号」，从摘要内容查「返回条目」。基线和候选的 `packages/ui/src/components/MasterDetailPane.tsx:271` 均将返回按钮放在详情内容容器前方，故两个查询均无匹配。更新 `tests/e2e/workflows/workbench-baseline.spec.ts:491`，从对应外层及内层 pane 定位按钮，并限制每次定位的等待时间。保留三栏几何、真实取密、逐级返回焦点、掩码、增删账号和锁定清除。 | `plugins/safe/test/personal-workspace.test.tsx` 14 通过。
UX08 | C，基线产品缺陷 | 复验 Electron 全路径通过，Web 分栏后末行被 pane body（底边 335px）及 leaf（336px）裁切。基线的 `plugins/homecli/src/ui/homecli.css:254` 只移除了直接子节点的 240px 最小高度，但 `plugins/homecli/src/ui/ScopedTerminal.tsx:87` 在带工作区信息的终端外有一层包装。修复将最小块尺寸约束应用到分栏内的终端 viewport，现有 FitAddon 按实际高度重新计算 PTY。同步更新 `tests/e2e/workflows/workbench-baseline.spec.ts:1047`，分宿主保存独立 stty 样本并记录 viewport 几何，保留真实 stty、末行、裁切和光标断言。 | DOM 探针核对基线规则只匹配直接子节点，修复后同时匹配直接和带包装的分栏终端，分栏外保持原有匹配结果。`plugins/homecli/test/workspace-canvas.test.tsx` 6 通过，`packages/ui/test/terminal-view.test.tsx` 2 通过。实际 Web 像素尺寸待 Lead 复跑。
UX09 | C | 基线与候选的 `plugins/homecli/src/ui/WorkbenchSpaces.tsx:238` 按机器折叠，实际按钮为「收起 本机」。旧用例等待不存在的「收起 UX09 第二工作区」。`plugins/homecli/src/ui/HomecliModule.tsx:194` 的获邀 Web Agents 又只读取当前 Space，测试不能直接跨 Space 找另一组会话。更新 `tests/e2e/workflows/workbench-baseline.spec.ts:1234`，先选实际 Space 再找其 Agents，使用真实折叠入口，并为两组分别校验标签 ID、两分栏和原会话，刷新后读回完整布局。每次定位设等待上限。 | HomeCLI 画布单测 6 通过。两端切换、折叠与刷新待复跑。

## 验证

用 Node 24.22.1 和指定 `verify.lock` 逐文件串行跑了以上五份单测，88 项通过。日期字段单测仍有 React `act` 警告。两份改动文件通过 `pnpm exec oxfmt --check`，定向 `git diff --check` 通过。本轮未运行 E2E、构建、打包、lint、类型检查或 knip。

## 需 Lead 运行的 E2E

```sh
pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g 'U1 Inbox、Task 和 Automation 在真实对话框中共享浮层与表单行为'
pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g 'UX16 Safe 三栏按账号取用明文，窄窗逐级返回并清理'
pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g 'UX08 实际 PTY 随分栏、视口和字号同步，末行完整可见'
pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g 'UX09 Space 树定位同一终端，标签按工作区分组且刷新保留布局'
```

## 待验证

UX16 和 UX09 的复验日志只记录了整项超时，无法从原附件确定当时卡住的具体动作。已校正源码证实的错误定位及 Web 数据范围，待新候选验证全程。

### Modern Web Guidance

- **`css-layout`** 我按指南的 “Do NOT use `overflow: hidden` to mask layout issues” 在分栏内修正终端可用块尺寸，让现有 FitAddon 按真实空间布置整行。


## Lead 验收

- 2026-12-03 Lead 在 `/home/wta/projects/huhu-program-work` 构建后串行复验（rerun1 36 项 30 通过；rerun2 余下 6 项全部通过，日志 `/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/rerun1/e2e.log`、`/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/rerun1/e2e2.log`）。task01、task02 均验收通过，manifest 标 done，终端回收。改动由 Lead 统一提交，进入下一次阶段一候选全量运行。

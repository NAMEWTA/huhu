# task03.md 集成修正第三轮：t3/frame 合入 05 后的 E2E 失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system；terminal_address — t2c5；Lead 为 `t2br`
- 当前任务 — task03.md；任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task03.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report03.md
- 前序 — task01/02 与回执（Lead 验收在各回执末尾）
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings（`t3/frame`，HEAD 已由 Lead 合入票 05 `dbc4c49a`）
- 回告 — 回执发布后终端最后输出一行 `DONE t2c5 task03` 并等待

## Lead 复跑结果（`frame-12345`，新构建，串行）

T3 专属 11 例 8 过 3 败；回归 16 例 14 过 2 败（3 例需打包目录跳过）。

1. t3-ui-01「粗指针命中」第 110 行附近 — 你的 `9efc4b73` 后 Electron 中 CDP 触摸「标签排列」仍不展开（aria-expanded=false）。请核对该触发器是否是 Radix DropdownMenu Trigger：Radix 的 Trigger 在 `onPointerDown` 中打开并对 `pointerType` 做区分，触摸可能只在 click 或要求 pointerdown/up 序列；同时检查 01 的 `[aria-haspopup]` 按压规则、`::before/::after` 与 `touch-action`。用 Electron 实际版本（Chromium 152）的事件序列推理，不要只依赖无头 158 探针。
2. t3-ui-02「三档密度」第 87 行 — 第一次方向键后「紧凑」已 checked 但**没有焦点**（还未到失败注入）。说明有东西在选中后把焦点移走。
5. 回归 `layout-tab-menu.spec.ts:211`「U01 窄容器数据表」第 233 行 — `region.focus()` 后区域没有焦点，同样像是焦点被异步夺走。
   → 第 2、5 例强烈怀疑**同一根因**：设置页/外壳中某个 effect 在重渲染（设置值变化、抽屉状态、页面切换）时把焦点移到页面标题（`tabindex="-1"` 的 h1/h2）或其他元素。请排查 04 的 AppShell 设置分类/抽屉归焦、02 的 SettingsModule、程序化标题聚焦的 effect 依赖数组，找到并修正产品根因；若确认如此，task02 的「密度组内手动处理四个方向键」可能只是掩盖，修正根因后请评估并删除不再需要的手动方向键处理（原生单选本身支持方向键）。
3. t3-ui-05「homecli 对齐、路径复制回执与真实终端保留」第 29 行 — 找不到按钮「展开 布局与复制验收 项目」（30s 超时）。判定是夹具/命名还是产品（如项目行展开按钮名称或在当前宽度下位于抽屉内）。
4. 回归 `agents/homecli-machines.spec.ts:721`「hc01 A14 窄窗的机器行…」第 739 行 — 520px 下找不到「机器管理」按钮。判断：按 D3 进入了左抽屉（测试入口需更新，保留用例意图），还是 05 在窄屏丢失了该入口（产品缺陷）。

证据：`/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/frame-12345-t3.log`、`/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/frame-12345-reg.log`，回放与快照 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/frame-12345-results/`。

## 要求、读写范围、提交、验证约束、回执格式

同 task01（根因优先；不放宽断言掩盖产品缺陷；只改修正所需文件；中文 conventional 提交，末行 `Refs: Issue #22 集成修正`；不跑 E2E/构建；单测加锁逐个；回执 .tmp 后 ln 发布，身份字段为 task03/report03）。

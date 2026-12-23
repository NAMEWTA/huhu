# Task 01 — 只读顾问升级评估（A11 离线清单校验 B2 两次返修后收敛方案）

- **角色**：只读顾问（严禁修改仓库文件、严禁运行测试或构建，GPT `gpt-6.3-astra` `xhigh`）
- **背景**：按团队升级规则（同一问题 B2 经两轮修复仍触发审查阻塞），请你只读复核以下材料，在 **3 分钟内给出最小、可闭合、无猫鼠循环的最终落地方案**，写入 `D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1gv/report01.md`。

## 核对材料
- 目标代码：`D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1/scripts/check-plugin-manifests.mjs`
- 关联测试：`D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1/apps/engine/test/plugin-manifests.test.mjs`
- 唯一真实工厂调用点：`D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1/plugins/ssh/src/engine/import/capability.ts`（第 210 行附近）与 `plugins/ssh/src/engine/index.ts`（第 615 行附近）
- 私有直接注册点：`plugins/tasks/src/engine/`（1 项）与 `plugins/homecli/src/engine/dispatch-capabilities.ts`（7 项）
- 前三轮审查报告：
  - `D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1gm/report14.md`
  - `D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1gm/report15.md`
  - `D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1gm/report16.md`

## 核心问题
`t1gm/report16.md` 指出：B1、B2.1、B3 均已通过，仅剩 B2.2 在工厂函数返回元组时的缺口：
1. 工厂内部通过局部数组变量 `const defs = [...] as const; defs[0].name = ...; return defs;` 或 `mutate(pair)` 改写元组成员时，`value()` 跳过数组稳定性检查，导致静默提取初始名称；
2. 工厂函数含条件提前 `return` 时，`factory.body.statements.filter(ts.isReturnStatement)` 只收集顶层 `return`，遗漏嵌套 `return`。

请判断并返回明确的最小收敛方案：
1. 在 `extractDirectCapabilities` 中，如何用最简单的 fail-closed 规则一次彻底封死工厂元组路径（例如：遍历整个函数体收集全部 `ReturnStatement` 要求数量严格为 1 且不得含嵌套/提前返回；只接受直接返回的 `ArrayLiteralExpression`（剥离透明包装），拒绝任何间接数组变量；并对该数组字面量中对应元素递归应用同一不可变/无逃逸 `value` 检查；此外是否还存在其他同类隐性静态分析漏洞会再触发第 4 轮打回？）。
2. 或者是否应该直接将这 8 项私有能力（或 SSH 双项绑定）改由代码显式导出/直联描述符 + 在检查脚本里用极简 fail-closed 语法守卫替代复杂数据流？
3. 给出精确修改点、应补充的最小正反例清单，以及为什么修订后不会再出现同类静默漏检。

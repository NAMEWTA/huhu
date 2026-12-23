# Task 17 — A11 第 4 轮独立只读复审（核验顾问方案 `064676183`）

- **角色**：独立 Diff 审查者（只读，GPT `gpt-6.3-astra` `high`）
- **审查目标**：工作树 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1`，新增提交 `63f0d8482ada03a5aca3ca7e4860ae4768f66fca..064676183e4079acd23d28c24144c683cad50163`（4 文件，+63 / −36）
- **顾问方案**：`D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1gv/report01.md`
- **返修回执**：`D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1gn/report17.md`
- **输出报告**：`D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1gm/report17.md`

请只读复核：
1. `plugins/ssh/src/engine/import/capability.ts` 与 `plugins/ssh/src/engine/index.ts` 是否完整保留预览/确认注册语义、闭包、授权与变更通知且零兼容残留；
2. `scripts/check-plugin-manifests.mjs` 是否彻底删除工厂元组追溯且在所有数组解构绑定和 getter/未知属性读取路径上 fail-closed 报注册行 `file:line`；
3. `apps/engine/test/plugin-manifests.test.mjs` 的正反例与 10 插件清单校验无回归。

给出明确结论 **`APPROVE`** 或 **`REQUEST_CHANGES`**。

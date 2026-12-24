# Task 17 — A11 按只读顾问方案收口 B2.2（删除工厂元组推断 + 封堵 getter 写入）

- **工作树**：`D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1`
- **分支**：`feat/a11-builtin-registry-and-boot-split`（当前 HEAD `63f0d8482ada03a5aca3ca7e4860ae4768f66fca`）
- **顾问方案**：`D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1gv/report01.md`
- **回执路径**：`D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1gn/report17.md`

请严格按只读顾问 `t1gv/report01.md` 执行最小收敛改动：

1. **移除唯一工厂元组返回（SSH）**：
   - 将 `plugins/ssh/src/engine/import/capability.ts`（第 142–210 行附近）重构为 `registerHostImport(api: HuhuApi, ...): void`，从 `api.vault` 取 `files`，保留同一闭包、两次 `bindCapability` 与变更回调，将末尾元组返回直接替换为依次调用 `api.defineCapability(previewCapability)` 与 `api.defineCapability(confirmCapability)`。
   - 同步更新 `plugins/ssh/src/engine/index.ts`（第 19、615–617 行附近）导入与单次调用 `registerHostImport(...)`，删除外层数组解构与两次重复注册（并检查是否有其他单测导入旧函数名，同步切换，遵守零兼容直接替换）。
2. **删除工厂元组推断 & 封堵 getter 属性读取风险**：
   - 删除 `scripts/check-plugin-manifests.mjs`（第 76–86 行附近）的整段数组解构 `BindingElement` 工厂元组追溯逻辑，让所有数组解构绑定在 `value()` 中直接返回 `undefined`，沿用注册点 `file:line` 报错失败。
   - 在 `stableDefinition` 中收紧属性读取：仅放行可证明为自有非访问器数据属性的读取（保留 `alias.name` 正例），拒绝访问器（`get x(){ this.name = ... }`）或无法证明的未知属性读取。
3. **测试验证**：
   - 在 `apps/engine/test/plugin-manifests.test.mjs` 补充表驱动负向用例：纯字面量工厂元组、返回前改写 `defs[0].name`、`mutate(defs)`、条件早退、解构后写入、以及 `get x(){ this.name = "changed" }; void cap.x;` 共 6 例，全部断言注册点 `file:line` 报错。
   - 经串行槽位逐项运行：`node scripts/check-plugin-manifests.mjs`、`apps/engine/test/plugin-manifests.test.mjs`、`plugins/ssh/test/directory.test.ts`（证明 SSH 预览与确认处理器仍正常挂接），以及对改动文件的 `oxfmt`/`oxlint`。
   - 严禁修改 `.oxfmtrc.json` 或跑全仓格式化/构建/typecheck。
   - 完整提交至 `feat/a11-builtin-registry-and-boot-split`，将新提交 SHA 与结果写入 `report17.md`。

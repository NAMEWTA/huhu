# Task 16 — A11 第 2 轮返修（仅 B2.1 与 B2.2）

- **工作树**：`D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1`
- **分支**：`feat/a11-builtin-registry-and-boot-split`（当前 HEAD `82e6c4320fbef02ee5abc9ac49836d8b9409b4e0`）
- **审查报告**：`D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1gm/report15.md`
- **回执路径**：`D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1gn/report16.md`

B1 与 B3 已审查通过，本轮仅收口 `scripts/check-plugin-manifests.mjs` 的两项 Blocking（fail-closed，绝不静默跳过）：

1. **B2.1 — 透明包装、局部别名与逃逸引用 fail-closed**：
   - 识别调用目标前递归剥离透明包装（括号 `ParenthesizedExpression`、`as`、`satisfies`、非空断言 `!`、尖括号断言）。
   - 同时跟踪可静态证明的 `const` / 解构别名（例如 `const register = api.defineCapability; register(...)`、`const { defineCapability: reg } = api; reg(...)`），对其每次调用执行同样的能力名提取；未知实参（如 `(api.defineCapability)(runtimeDefinition())`）必须抛出带精确 `file:line` 的错误。
   - 对源码中任何指向 `api.defineCapability`（含 `api["defineCapability"]`、解构出的 `defineCapability` 及其局部别名）的**非已核验直接调用**引用（如传入未知函数、赋值到 `let`、作为返回值或无法判定的引用），一律 fail-closed 报错并输出精确 `file:line`（排除纯类型位置及 `@huhu/kernel` 顶层导入的 `defineCapability` 辅助函数）。
2. **B2.2 — 禁止复用可能已被改写的局部定义对象初始 `name`**：
   - 当 `registration` / `value` 沿局部 `const` 变量追溯到对象字面量（如 `const cap = { ...definition, name: "homecli.original" }`）时，须核查该变量符号在同一作用域/文件中是否发生任何属性改写（如 `cap.name = ...`、`cap["name"] = ...`、`delete cap.name`）或被传入其他未知调用（如 `Object.assign(cap, ...)`、`mutate(cap)`）；一旦存在改写或逃逸可能，严禁沿用初始 `name`，必须以注册点 `file:line` 报错失败。
3. **测试覆盖（`apps/engine/test/plugin-manifests.test.mjs`）**：
   - 补充 B2.1 正反例：对真实 HomeCLI 源文件内存副本做 `(api.defineCapability)(...)`、`const register = api.defineCapability; register(...)` 与解构别名替换，均须提取全部 7 项（原清单通过，删去目标后失败）；将动态实参传给 `(api.defineCapability)(runtimeDefinition())` 或把 `api.defineCapability` 传入未分析函数，均须带 `file:line` 报错失败。
   - 补充 B2.2 反例：`const cap = { ...definition, name: "homecli.original" }; cap.name = chooseName(); api.defineCapability(cap);` 必须以注册点 `file:line` 报错失败，不得提取出 `"homecli.original"`。

## 验证与交付
- 经串行槽位运行：`node scripts/check-plugin-manifests.mjs`、`apps/engine/test/plugin-manifests.test.mjs`，并对修改文件运行 `oxfmt` 与 `oxlint`。
- 严禁修改 `.oxfmtrc.json` 或跑全仓格式化/构建/typecheck。
- 完整提交至 `feat/a11-builtin-registry-and-boot-split`，将新提交 SHA 与结果写入 `report16.md`。

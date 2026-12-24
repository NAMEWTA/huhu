# Task 15 — A11 返修独立审查 Blocking 项（B1 / B2 / B3）

- **工作树**：`D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1`
- **分支**：`feat/a11-builtin-registry-and-boot-split`（当前 HEAD `309eb5c355f487ba59404b94e3717aa80c6a3b32`）
- **审查报告**：`D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1gm/report14.md`
- **回执路径**：`D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1gn/report15.md`

请逐条彻底修复独立审查 `t1gm/report14.md` 的 3 项 Blocking：

1. **B1 — 补齐 `dependsOn` 硬依赖校验**：
   - 在 `packages/contracts/src/builtin-plugin-meta.ts` 中为内置插件元数据明确记录 `dependsOn`（当前 10 插件均为 `[]`），并在 `scripts/check-plugin-manifests.mjs` 中把 `dependsOn` 纳入校验：既核对与元数据声明一致（拒绝未声明的硬依赖），又显式拒绝指向未知插件、自依赖与循环依赖（保持 `optionalDeps` 独立语义不变）。
   - 在 `apps/engine/test/plugin-manifests.test.mjs` 补充 `dependsOn` 漂移（未知目标、自依赖、未声明硬依赖）负向夹具测试。
2. **B2 — 消除 AST 私有能力提取静默漏检**：
   - 修正 `scripts/check-plugin-manifests.mjs` 对 `api.defineCapability(...)` 私有能力的提取：按 AST 语义解析属性名（支持标识符、`StringLiteral`、无插值模板字面量），对于无法静态解析能力名的 `api.defineCapability` 调用直接报错并输出精确 `file:line`，严禁静默跳过；如相关私有能力本身已有常量或共享声明，优先准确解析。
   - 在 `apps/engine/test/plugin-manifests.test.mjs` 补充直接走源码提取层的正反例测试（例如把 `name:` 改写为 `"name":` 仍正确提取并识别清单缺失；构造不可解析的 `api.defineCapability` 立即报错并带文件位置）。
3. **B3 — `BuiltinUiRegistry` 显式表达并执行拓扑依赖激活与逆序清理**：
   - 在 `packages/workbench-app/src/builtin-ui-registry.ts` 中为条目支持 `dependsOn?: readonly string[]`，在激活时按依赖拓扑顺序（先依赖后依赖者）执行、停用/注销时严格按依赖逆序（先依赖者后被依赖者）释放，并对未知依赖或环依赖显式报错拒绝（勿把 `optionalDeps` 混作硬依赖图）。
   - 在 `packages/workbench-app/test/builtin-ui-lifecycle.test.tsx` 中，故意将依赖者 `dependent`（`dependsOn: ["homecli"]`）**注册在 `homecli` 之前**，证明：启动时 `homecli` 先于 `dependent` 激活，停用/切至 `"pending"` 时 `dependent` 严格先于 `homecli` 释放且所有监听清零（即使释放器抛错也不阻断后续清理），并补充环依赖/未知依赖拒绝用例。

## 验证与交付
- 经串行槽位逐文件运行受影响单测与脚本：`node scripts/check-plugin-manifests.mjs`、`node scripts/check-css-classes.mjs`、`apps/engine/test/plugin-manifests.test.mjs`、`packages/workbench-app/test/builtin-ui-lifecycle.test.tsx`、`packages/workbench-app/test/builtin-ui-registry.test.ts`、`packages/workbench-app/test/workbench-plugin-filter.test.tsx`。
- 严禁修改 `.oxfmtrc.json` 或跑全仓 `pnpm format` / `pnpm build` / `pnpm typecheck`。
- 全部改动完整提交到 `feat/a11-builtin-registry-and-boot-split`，将新提交 SHA 与逐项验证结果写入 `report15.md`。

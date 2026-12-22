# 03 前置最小共享 UI 原语、清零过时 CSS 基线与迁出 git-history

规格：[spec.md](../spec.md) 第二节样式/组件与内部架构直替边界、[decisions.md](../decisions.md) D-04、[design-system-v2.md](../design-system-v2.md) 第五节第 4 条（M11）、[architecture-and-code-audit.md](../architecture-and-code-audit.md) 第一、二节。
共享上下文：[plan.md](../plan.md) 共享上下文与 `zh-modern-web-guidance` 前端规范（实施前按需复查表单/对话框/无障碍指南）。
影响关系：为后续 `05`(Safe)、`07`(Tasks)、`09`(MCP)、`15`(DS v2)、`22`(Versioning) 提供稳定共享原语与单一导出映射；同批迁出 `@huhu/ui/git-history` 解除引擎反向依赖；清理过时样式豁免基线防止后续改造被旧基线掩盖。
交付：在 `@huhu/ui` 交付最小共享原语（`<PasswordInput>`、`<ConfirmDialog>`、`<ConflictResolver>`、`<KeyValueGrid>`、`<ShortcutKbd>`）并梳理 `@huhu/ui` 与 `@huhu/ui/controls` 调用映射收敛方向；将 `@huhu/ui/git-history` 迁出至引擎/共享算法层并一次切换全部调用方；清理 `css-duplicates-baseline.json` 中 61 条已过期基线项；补齐 `@huhu/ui/**` 边界 `oxlint` 规则防回退。
直接依赖：无（本票作为 Wave 1 共享底座优先落地，解除 `05`/`07`/`09`/`15`/`22` 阻塞）。
边界：写入覆盖 `packages/ui/**`、`packages/contracts` 或共享 git-history 落点、`plugins/versioning/**` 仅限切换 `git-history` 导入、`scripts/check-css-classes.mjs` 与 `css-duplicates-baseline.json`、根 `oxlint` 配置；**严禁**删除 `vendor-overrides.css`（Sonner 白名单）、破坏 `.ok-root` 作用域或改动现有 4 套主题 token 色值（主题 token 归 `15`）。
当前代码指针：`packages/ui/src/`（含 `git-history` 导出与 279/83 控件引用方）、`scripts/check-css-classes.mjs` 与其基线 JSON、`packages/ui/src/vendor-overrides.css`；拟新增共享原语组件文件及对应单测（实施前复核现有 `packages/ui/src/components/` 目录命名）。

## 实施要点
- 所有新增表单与弹窗原语严守原生 HTML 语义：保留原生文件选择、日期输入、密码自动填充、IME 组合态保护与 `<form>` 回车提交；`<ConfirmDialog>` 强制实现遮罩“内按外放不误关”与 Esc 精确还焦；`<ShortcutKbd>` 按平台渲染 `⌘`/`Ctrl`（绝不输出 `Mod+` 字面量）。
- 按零兼容直替规则一次迁出 `@huhu/ui/git-history` 并更新所有消费者，不留兼容重导出别名。
- 仅删除确认过期（31 项仅出现一次 + 30 项未命中）的 61 条 CSS 重复基线；剩余 27 条活重复留待 `16` 经 AST+渲染复核后逐条收敛。

## 验收
- [ ] `<PasswordInput>`（显隐+高熵生成）、`<ConfirmDialog>`（遮罩内按外放不误关+Esc 回焦）、`<ConflictResolver>`（字段级对比+复制抢救）、`<KeyValueGrid>`、`<ShortcutKbd>`（Win/Linux `Ctrl` vs macOS `⌘`）均有独立单测通过，且不破坏原生密码自动填充与 IME 输入。
- [ ] 全仓检索确认 `@huhu/ui/git-history` 零残留引用，`oxlint` 新增规则能拦截引擎层重新导入 `@huhu/ui/**`（附负向违规用例验证）。
- [ ] `css-duplicates-baseline.json` 61 条过期基线清零，运行现有 CSS 检查脚本（`scripts/check-css-classes.mjs`）通过，`vendor-overrides.css` 与七层 `@layer` 首行声明完好。

## 验证入口
- 实施者运行新增及受影响的 `@huhu/ui` 与 `versioning` 定向单测：`pnpm exec vitest run <测试文件>`（逐文件）；运行 `node scripts/check-css-classes.mjs`。
- Lead 核对跨包导出与 `oxlint` 边界规则。

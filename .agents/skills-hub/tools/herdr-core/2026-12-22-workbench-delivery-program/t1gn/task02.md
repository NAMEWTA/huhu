# task02.md A03 返修：处理独立审查 S1（Major）与 N1（Minor）

Lead 发布，发布后保留原文件。worker 按本文件修复审查发现并在 `feat/a03-shared-ui-primitives` 追加提交。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gn`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gn`，`codex-impl-1`（`gpt-6.3-astra` `xhigh` Standard）
- 当前任务 — `task02.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task02.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report02.md`
- 独立审查报告 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report01.md`
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`（当前分支 `feat/a03-shared-ui-primitives`，在 `9c14719d1981e93cc4c66a0ae7210668e8157e3a` 上继续）
- 接续依据 — 承接 `t1gn/report01.md` 与 `t1gm/report01.md`（`REQUEST_CHANGES`）。

## 目标与输入

读取 `t1gm/report01.md`，修复两项已核实问题：

1. **S1（Major）· 补齐 `oxlint` 对 `require("@huhu/ui...")` 与 TS 内联 `import("@huhu/ui...").X` 的拦截**：
   - 在现有 `oxlint` jsPlugin（可参考 `scripts/lint-homecli-terminal.mjs` 的 AST 节点访问方式，或在合适的自定义 lint 脚本并在 `oxlint.json` 的 `plugins/*/src/engine/**` 与 `plugins/*/src/shared/**` 中启用）补充拦截字面量 `require("@huhu/ui")` / `require("@huhu/ui/...")` 与 `TSImportType`（`import("@huhu/ui").X` / `import("@huhu/ui/...").X`）。
   - 同步在 `scripts/check-lint-rules.mjs` 补齐正负向夹具：
     - 违规：`plugins/*/src/engine/*.ts`、`plugins/*/src/engine/*.cjs`、`plugins/*/src/shared/*.ts` 中的 `require("@huhu/ui")`、`require("@huhu/ui/controls")`、`import("@huhu/ui").X`、`import("@huhu/ui/controls").ButtonProps` 均被拦截；
     - 允许：相同语法引用 `@huhu/contracts/vault-time` 与 `@huhu/contracts/git-history` 均放行。
   - **同时注意**：检查 `knip.json` 或仓库其他脚本，若新增 `scripts/lint-*.mjs`，确认与 `oxlint.json` 登记一致且不被 `knip` 误报未使用。
2. **N1（Minor）· 修复 `KeyValueGrid` 无操作截断长值的键盘查看路径**：
   - 当 `item.truncate` 为真且既无 `copyable` 也无 `action` 时，确保纯键盘用户能够通过 `Tab` 到达该长值并展开/查看全文（例如在无行内聚焦控件的截断值上设 `tabIndex={0}` 及清晰的展开样式或允许键盘聚焦解除截断，同时符合无障碍规范与 `shared-fields.css` 聚焦展开规则）。
   - 在 `packages/ui/test/key-value-grid.test.tsx` 补齐“无 `copyable`、无 `action` 的截断长值行”键盘可达性测试。

## 读写范围与产物

- 可写业务范围 — 仅限 `wt-slot-1` 内的 `oxlint.json`、`scripts/lint-*.mjs`（必要时新增或扩展）、`scripts/check-lint-rules.mjs`、`packages/ui/src/components/KeyValueGrid.tsx`、`packages/ui/src/styles/components/shared-fields.css`、`packages/ui/test/key-value-grid.test.tsx`。
- 禁止改动 — 不触碰其他文件、不改 `.agents/skills-hub/dev/changes/**`、不派发子 Agent。

## 验收与验证

- 通过 `with-verify-slot.mjs` 串行运行：
  - `node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- node scripts/check-lint-rules.mjs`
  - `node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run packages/ui/test/key-value-grid.test.tsx`
  - `node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- node scripts/check-css-classes.mjs`
  - `node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- node scripts/check-css-duplicates.mjs`
- 完成后在 `feat/a03-shared-ui-primitives` 追加干净提交，原子发布 `t1gn/report02.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。

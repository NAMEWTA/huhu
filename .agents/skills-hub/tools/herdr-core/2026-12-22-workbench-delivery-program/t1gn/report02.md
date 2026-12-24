# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gn`
- task — `task02.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task02.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report02.md`
- 业务验收报告 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\evidences\03-shared-ui-primitives-and-css-baseline.md`（Lead 独占维护）
- 执行结果 — done（S1、N1 已修复，待独立复审及 Lead 验收）

## 成果与运行指针

Windows，工作树 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`，分支 `feat/a03-shared-ui-primitives`。已核对 `HC_TERMINAL_ID=t1gn`、topic、manifest 中的 `task02.md active` 及起始工作区干净。承接[首次实施回执](report01.md)和[独立审查意见](../t1gm/report01.md)。

追加提交 `49ddd7f7f3af22f555f505014f20da2c78e89ad8`，直接父提交 `9c14719d1981e93cc4c66a0ae7210668e8157e3a`。仅下列 5 个文件变更，共新增 90 行、删除 9 行。提交前已核对暂存清单，`git diff --cached --check`、`git diff --check 9c14719d1981e93cc4c66a0ae7210668e8157e3a HEAD` 通过，提交后 `git status --short` 为空。命令输出保留在本终端。

| 文件 | 改动 |
| --- | --- |
| `oxlint.json` | 注册新插件，仅在插件 engine、shared 的既有联合目录规则中启用错误级检查。 |
| `scripts/lint-plugin-boundaries.mjs` | 新增 `huhu-plugin-boundaries/no-ui-dependency`，识别直接 require 的静态字符串、无插值模板和 TSImportType 的模块来源。 |
| `scripts/check-lint-rules.mjs` | 增加 30 个样例及单独移除新规则的反证。沙箱按生产配置的 jsPlugins 清单复制插件。 |
| `packages/ui/src/components/KeyValueGrid.tsx` | 仅在截断且没有复制按钮和行内操作时将值加入自然 Tab 顺序。 |
| `packages/ui/test/key-value-grid.test.tsx` | 新增长值聚焦和失焦断言，并验证其余行不增加停靠点。 |

### S1 · 插件导入限制

修复前先用新样例核对基线。初轮脚本退出 1，15 个预期的新规则诊断未出现，其中 `import ui = require("@huhu/ui")` 已由内置规则报错。将这项预期修正为 `eslint(no-restricted-imports)` 后，实际缺口为 14 项。静态导入、转出、运行时动态导入及 TS 导入赋值仍由原规则负责，避免重复诊断。

- 两层各覆盖 TS 和 CJS 的 require、TS 的内联类型引用。根入口 `@huhu/ui` 和子路径 `@huhu/ui/controls` 共 12 项应拦截，同样语法的 `@huhu/contracts/vault-time` 与 `@huhu/contracts/git-history` 共 12 项应放行。
- 其余 6 项含嵌套子路径的无插值模板和内联类型、内置规则的动态导入和 TS 导入赋值，以及允许的相似包名和插件 UI 层调用。移除新规则后仅上述 14 项新诊断消失。
- `knip.json` 根工作区已有 `scripts/*.mjs` 入口。`scripts/ui-author-fixtures.test.mjs` 也按 jsPlugins 清单复制插件。没有新增依赖或修改 Knip 配置。

### N1 · 键盘查看截断值

初次单测 2 项通过、1 项失败，无操作长值的 `tabIndex` 实测为 -1。修复后设为 0，聚焦时原有 `dd:focus-within` 条件使省略规则失效，完整值按原有规则换行，失焦后恢复。沿用 `core.css` 的可见焦点轮廓和 `shared-fields.css` 的展开规则，未修改 CSS。无截断、已有复制按钮或行内操作的值不增加 Tab 停靠点，原生 dl、完整文本、标题、复制和操作回调保留。已通过本机缓存执行 Modern Web Guidance 的 search 与 retrieve，核对长文本、键盘焦点和可访问性。

### 最终验证

全部经同一验证槽串行运行。每次启动前复测物理内存与 C、D 卷，最终复验可用内存约 34.4 GiB，C 盘可用 43.2 GiB、使用率 81.8%，D 盘可用 249.4 GiB、使用率 73.2%。NTFS 无 inode 使用率。TEMP 和 TMP 指向 `D:\Document\code\huhu\temp\win-tmp`。

```powershell
$slot = 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program'
$env:Path = "$slot\bin;$env:Path"
$env:TEMP = $env:TMP = 'D:\Document\code\huhu\temp\win-tmp'
node "$slot\with-verify-slot.mjs" -- node scripts/check-lint-rules.mjs
node "$slot\with-verify-slot.mjs" -- "$slot\bin\pnpm.cmd" --config.verify-deps-before-run=false exec vitest run packages/ui/test/key-value-grid.test.tsx
node "$slot\with-verify-slot.mjs" -- node scripts/check-css-classes.mjs
node "$slot\with-verify-slot.mjs" -- node scripts/check-css-duplicates.mjs
node "$slot\with-verify-slot.mjs" -- node node_modules/oxlint/bin/oxlint -c oxlint.json --format json scripts/lint-plugin-boundaries.mjs scripts/check-lint-rules.mjs packages/ui/src/components/KeyValueGrid.tsx packages/ui/test/key-value-grid.test.tsx plugins/versioning/src/engine/repo.ts plugins/automations/src/shared/schedule-summary.ts plugins/homecli/src/engine/agy-dispatch-helper.cjs
```

| 验证 | 最终结果 |
| --- | --- |
| lint 规则样例 | 91 项全部符合预期。UI 依赖、调度、终端规则删除反证通过。 |
| KeyValueGrid 定向单测 | 3/3 通过。验证完整复制、无操作长值的 Tab 顺序与焦点、零值及行内操作。 |
| CSS 类 | 通过，1,738 个类、55 个既有例外。 |
| CSS 重复基线 | 通过，实测和登记均为 27 项。 |
| 定向 Oxlint | 4 个改动的源码或测试脚本和 3 个审查涉及的实际插件文件，共 7 个文件，诊断为空。 |

最终失败 0，跳过 0，仍在执行 0。验证脚本的 Node DEP0190 和 Vitest 工作区配置弃用提示仍在。未运行全仓 lint、类型检查、Knip、构建、打包、E2E 或截图。当前检查覆盖题定的字面量引用，不解析运行时拼接出的模块名。

## 阻碍与接续

无实施阻碍。请按上述父子提交范围复审。jsdom 已验证自然 Tab 顺序所需的属性、实际焦点、行内焦点匹配和完整文本。真实宿主窄列下的 Tab 移动、换行与焦点轮廓留给 Lead 验收。本轮无遗留验证进程，指南临时文件已清理。

## Lead 验收

- 清单决定：`done`（独立复审 `t1gm/report03.md` 结论 APPROVE；已通过双亲合并合入整合分支 `feat/workbench-delivery-integration`，解除 A05/A07/A09/A15/A22 前置依赖）。

# 13 原子门禁切换、多入口闭环与全仓零债清零

- **规格**：[spec.md](../spec.md) S1、S2、S3、S4、S5、S6、S7、S8、S9、S10（AC01、AC03、AC04、AC05、AC06、AC07、AC08、AC09、AC10、AC13、AC15、AC18）；[decisions.md](../decisions.md) D09、D10、D12、D13；[lint-and-governance-blueprint.md](../lint-and-governance-blueprint.md) 第一、二部分
- **交付**：作为**单一原子门禁切换写者**（解决 R3 B4/B5/M2），一次性完成：
  1. 创建根强类型 **`oxlint.config.ts`**，同步删除 **`oxlint.json`**、全部 6 个旧 `scripts/lint-*.mjs`、5 个旧 `scripts/check-{ui-authors,css-*}.mjs`、`scripts/ui-author-policy.mjs`（先迁 `generatedOkStyles` 与 `surfaces/agent-brands/` 精确 4 SVG + 2 LICENSE 白名单至 `scripts/check-ui-colors.mjs`）；复核票 12 已删除旧 `packages/ui/test/author-button.type-tests.tsx` 且票 03 的 `primitive-props.type-tests.tsx` 通过；
  2. **原子退役旧 3 测试并一次切换根 `lint` 与 14 项显式 Node `test` 清单（解决 R3 M2）**：核实旧 `scripts/{check-css-layers,ui-author-fixtures,ui-author-vendor}.test.mjs` 全部有效断言均已由新替代测试覆盖后，同批删除该 3 件测试及 `scripts/fixtures/ui-author.mjs`，落地最小可运行 **`scripts/doc-examples.test.mjs`**（由票 14 用终态文档扩充），并一次切死根 `package.json` 的终态 `lint` 与 **14 项**显式 Node `test` 清单（绝不在 13–14 之间留下根 `test` 断链！）；
  3. 升级 **`scripts/check-lint-rules.mjs`**（仓库上下文真实 `oxlint.config.ts` 与 `createOxlintConfig()` 等价核对 + 纯配置与插件闭包沙箱 + **23 次独立单规则撤回反证** + 独立的禁用指令/`denyWarnings` CLI 测试 + 破环一条 override 的根与沙箱同败负测）；
  4. 落地 **`scripts/check-surface-parity.{mjs,test.mjs}`**（真加载双方注册表、命名空间命令对账、`SHORTCUTS` `handlerId`↔处理器映射、**仅源码 HTML** [`desktop.html`/`web.html`] + `layers.css` 9 层对账 [空 `out/` 目录可正常通过，构建产物 HTML 校验归票 12 `renderer-projection.mjs`，解决 R3 B5]、`--pr-body <file>` 直接读事件正文强校验 [不依赖桌面构建]），并**同批在 `.github/workflows/ci.yml` 接入 PR 作业**（保留 `check-ordinary-e2e-workflow.test.mjs:93–102` 串行约束）；
  5. 同步迁移 11 插件 `src/engine/` 全部 **14 处旧 `huhu-scheduling/*` 抑制注释**至 `huhu/*`，修复经票 02 干跑核定的有名后端/脚本真缺陷清单，运行**全仓无参 `scripts/check-import-graph.mjs`**（含不可自我屏蔽注释审计）并清零全仓所有剩余前端违规债务。
- **直接依赖**：
  - [12](12-host-entries-delete-legacy-and-build-wiring.md)：产品切换、旧包与旧 `author-button.type-tests.tsx` 删除及终态全仓无环已完成。
- **边界**：
  - 唯一写入范围：`oxlint.config.ts`、删除 `oxlint.json` 与 6 旧 Lint / 6 旧检查与策略脚本、删除旧 3 份脚本测试 `scripts/{check-css-layers,ui-author-fixtures,ui-author-vendor}.test.mjs` 及 `scripts/fixtures/ui-author.mjs`、根 `package.json`（同批收口终态 `lint` 与 **14 项**显式 Node `test` 清单）、`knip.json`（仅增 `oxlint.config.ts` 与 `packages/oxlint-plugin-huhu/src/index.ts` 及删注册/删测试根必败夹具）、`.github/workflows/ci.yml`（接入 PR 事件 `check-surface-parity.mjs --pr-body` 作业，附缺行/模板占位负测）、`scripts/{check-lint-rules,check-surface-parity,check-ui-colors,doc-examples}.{mjs,test.mjs}`、14 处引擎抑制文件（精确清单见下）与经票 02 干跑确认的有名修复文件、前端残留零债修复。
  - **14 处引擎抑制精确清单（8 插件 12 文件）**：`plugins/automations/src/engine/{plan-scheduler.ts:110, reminder-deliveries.ts:532}`、`plugins/homecli/src/engine/{index.ts:726, waiting.ts:80, waiting.ts:165, execution-receipts.ts:178}`、`plugins/mail/src/engine/message-cache.ts:217`、`plugins/mcp/src/engine/routing.ts:62`、`plugins/notes/src/engine/knowledge/lexical.ts:174`、`plugins/ssh/src/engine/manager.ts:823`、`plugins/tasks/src/engine/dispatch-runtime.ts:111`、`plugins/versioning/src/engine/{index.ts:112, pending-history.ts:175, pending-history.ts:228}`。
  - 本票仅跑本票定向门禁与受影响单测；全仓大套串行终验归票 15。

## 实施要点

1. **原子切换整套门禁、旧 3 测试与根 `lint`/`test`（零过渡开关、零中间断链 · 解决 R3 B4/M2）**：
   - 写入根 `oxlint.config.ts`（`defineConfig(createOxlintConfig())`），同步删尽 `oxlint.json`、6 个旧 `scripts/lint-*.mjs`、5 个旧 `scripts/check-{ui-authors,css-*}.mjs`、`scripts/ui-author-policy.mjs`（先向 `scripts/check-ui-colors.mjs` 移交 `generatedOkStyles` 与 `surfaces/agent-brands/` 精确 4 SVG + 2 LICENSE 白名单）；复核票 12 已删旧 `author-button.type-tests.tsx`；
   - 逐项核销原 `check-css-layers.test.mjs`、`ui-author-fixtures.test.mjs`、`ui-author-vendor.test.mjs` 的有效断言（确保已全部覆盖于 `check-css-governance.test.mjs`、`doc-examples.test.mjs`、`check-import-graph.test.mjs` 与 `check-surface-parity.test.mjs`），删除旧 3 测试与 `scripts/fixtures/ui-author.mjs`，落地最小可运行 `scripts/doc-examples.test.mjs`（含基线样例供票 14 扩充）；
   - 同步切换根 `package.json` 的终态 `lint`（蓝图 §2.1 流水线）与 **14 项**显式 Node `test` 清单（蓝图 §2.6：5 原地更新 + 5 保留 + 4 新增，`check-ordinary-e2e-workflow.test.mjs` 继续按 CI 单独运行）；更新 `knip.json` 工具包与 `oxlint.config.ts` 项；
   - 升级 `scripts/check-lint-rules.mjs`（解决 R2 RM01）：
     - 在仓库上下文加载真实 `oxlint.config.ts` default 与 `createOxlintConfig()` 校验标准化等价；
     - 沙箱写入纯序列化配置 + 递归复制 `packages/oxlint-plugin-huhu/src/**`（不把含裸包 import 的 `oxlint.config.ts` 孤立放到无 `node_modules` 的 `%TEMP%`），另在仓库上下文直接对真实 `oxlint.config.ts` 跑等价代表路径；
     - 从相同基线执行 **23 次独立单规则撤回反证**（核对多诊断差集，不分组不累积）；
     - 拆分独立的禁用指令（带理由/无理由/失效指令）与 `denyWarnings` CLI 测试，并配合全仓无参 `check-import-graph.mjs` 的不可自我屏蔽注释审计验证无理由整文件禁用与自屏蔽必败；
     - 附故意破坏一条 `override` 的负测，证明根命令与沙箱同时报错。
2. **落地 `scripts/check-surface-parity.{mjs,test.mjs}`（源码校验）并接入 CI PR 作业（解决 R3 B4/B5）**：
   - 复用 `check-plugin-manifests.mjs` 真注册表加载器，精确比对 11 模块、6 设置页、6 卡片、10 插件命名空间命令、690 能力声明（另计 3 `fileKinds`）与零 `plugins/*/src/ui`；
   - 校验 `@huhu/client-runtime/shortcuts` 每条稳定 `id`/`scope`/`when`/`priority`/`handlerId` 与处理器注册表无冲突无悬空、与设置页同源；
   - **仅校验源码 HTML（`desktop.html`、`web.html`）与 `layers.css` 首个有效 9 层 `@layer` 声明**（干净检出空 `out/` 目录必通过，不依赖先期构建；构建产出 HTML 校验由票 12 `renderer-projection.mjs` 在构建终点强制执行）；
   - 实现 `--pr-body <file>` 模式（直接读 PR 事件文本，不要求桌面构建；空文件、缺行、未填模板、填“下个 PR 补 / N/A”或无理由豁免必退出非零；非 PR 模式诚实声明仅本地矩阵通过，标明 Android C5 尚未交付），并同步在 `.github/workflows/ci.yml` 增加 PR 作业（保留 `check-ordinary-e2e-workflow.test.mjs:93–102` 串行约束）。
3. **14 处引擎抑制迁移 + 全仓零债清零 + S01 演算核对**：
   - 迁完 14 处 `huhu-scheduling/*` → `huhu/*` 与经票 02 干跑确认的有名修复清单；
   - 清零全部剩余违规：`huhu/no-native-title-tooltip` = 0、`huhu/no-static-inline-style` = 0、`huhu/no-raw-resize-observer` = 0、`huhu/no-bare-body-portal` = 0、`huhu/no-layout-leak-in-features` = 0、`huhu/no-ambiguous-detail-navigation` = 0、`huhu/no-unreasoned-state-sync` + `huhu/no-hookless-use-function` + `huhu/require-suppression-reason` = 0、`huhu/no-sparkles-icon` + `huhu/no-prose-em-dash` + `huhu/max-settings-description-length`（统一权重 160/161）+ `huhu/require-bidi-on-truncate` = 0；
   - 核对全仓所有 `oxlint-disable` 与 `stylelint-disable` 均为有效且带理由的最小范围禁用；与票 06 共用 S01 断线切库晚到通知演算与四维授权负测。

## 验收

- [ ] `oxlint.json`、6 旧 Lint、6 旧检查/策略脚本、旧 3 份脚本测试及 `scripts/fixtures/ui-author.mjs` 均已删除，且复核票 12 已删旧 `author-button.type-tests.tsx`；空 `out/` 目录下终态根 `pnpm lint`（含全仓无参 `check-import-graph.mjs` 与源码校验 `check-surface-parity.mjs`）退出码 0、0 警告、0 错误。
- [ ] `node scripts/check-lint-rules.mjs`（生产等价 + 23 次独立撤回反证 + 独立禁用/`denyWarnings` + 破环 override 负测）、`node --test scripts/check-surface-parity.test.mjs`、`node --test scripts/doc-examples.test.mjs` 及根 `package.json` 全部 **14 项**显式 Node 测试全绿。
- [ ] 受影响的 14 处引擎文件所属插件定向单测与 `check:source-size` 通过；全仓大套终验归票 15。

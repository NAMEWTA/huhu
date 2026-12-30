# 02 构建标准化 Oxlint 插件包、跨文件图检查与共享多跳 CSS 门禁引擎

- **规格**：[spec.md](../spec.md) S2、S4、S5、S6、S8、S9、S10（AC03、AC06、AC07、AC08、AC09、AC12、AC15）；[decisions.md](../decisions.md) D06、D12；[lint-and-governance-blueprint.md](../lint-and-governance-blueprint.md) 第一、二部分
- **交付**：
  1. 新建标准 TypeScript 工作区包 **`packages/oxlint-plugin-huhu/`**（`@huhu/oxlint-plugin-huhu`，严格 1 规则 = 1 `src/rules/<name>.ts` [<= 400 LF] + 1 共置 `src/rules/<name>.test.ts`、`allowImportingTsExtensions: true` + `erasableSyntaxOnly: true`、`index.ts` 默认导出短键名 23 条规则、`src/config.ts` 导出 `createOxlintConfig()`、Vitest 发现的 `test/sandbox-config.test.ts` 与 `test/rule-inventory.test.ts`）；
  2. 对现有后端/脚本/编辑器干跑 `categories: { correctness, suspicious, perf }` + 6 内置插件（精确使用 Schema 键 `no-new`/`no-unneeded-ternary`/`no-warning-comments`），沉淀明确的 `"off"` 注释清单与有名真缺陷清单（分别交票 05 与票 13 认领）；
  3. 新建共享多跳有效层解析器 **`scripts/lib/css-layer-graph.mjs`**，及消费该解析器的 **`scripts/check-import-graph.{mjs,test.mjs}`**（含不可自我屏蔽禁用注释审计与保留原 `oxlint.json` 后端深路径/跨插件/shared→engine 防护）与 **`scripts/check-css-governance.{mjs,test.mjs}`**（10 项检查）；
  4. 升级 `.stylelintrc.json` 开启 `reportNeedlessDisables: true` 与 `reportInvalidScopeDisables: true` 并附正反测试；定义随包文档样例（`doc-examples`）校验格式契约。
- **直接依赖**：无（可与票 01 并行；本票若新增 devDependencies 须在 Lead 于票 01 刷新锁文件前交付清单，并以 `node scripts/sync-version.mjs --check` 只读核验版本号一致性）。
- **边界**：
  - 唯一写入范围：`packages/oxlint-plugin-huhu/**`、`scripts/lib/css-layer-graph.mjs`、`scripts/check-import-graph.{mjs,test.mjs}`、`scripts/check-css-governance.{mjs,test.mjs}`、`.stylelintrc.json`。
  - **零过渡开关原则（解决 R2 RB03）**：本票**不修改**现有生产 `oxlint.json`、根 `package.json` 或 `scripts/check-lint-rules.mjs`，**不增加** `--candidate` 双入口开关！旧生产门禁原样保留至票 13 一次原子替换；票 03–11 通过新包与独立脚本仅对已建成的新目标子图和固定反例运行校验。
  - 所有规则实现 `src/rules/*.ts` 严格 `<= 400 LF`（由 `test/rule-inventory.test.ts` 直接断言，不依赖 `check-source-size.mjs` 500 LF 或忽略测试/脚本），其余 `.ts`/`.mjs` 严格 `<= 500 LF`。
- **当前代码指针**（观察于 `baee3560`）：
  - `oxlint.json`、`.stylelintrc.json`、`tsconfig.base.json`、`scripts/check-workspace-type-roots.mjs`、`scripts/sync-version.mjs`
  - `scripts/lint-{scheduling,shared-layout,date-inputs,homecli-terminal,plugin-boundaries,ui-authors}.mjs`、`scripts/check-{lint-rules,ui-authors,css-layers,css-classes,css-ownership,css-duplicates}.mjs`、`scripts/ui-author-policy.mjs`、`scripts/ui-author-fixtures.test.mjs`
  - 上游参考：`temp/sources/t3code/oxlint-plugin-t3code/{index.ts,rules/*.ts,test/utils.ts}`、`temp/sources/t3code/vite.config.ts:395–900`（`a0f0224f`）

## 实施要点

1. **标准化 `packages/oxlint-plugin-huhu/`（解决 R2 RM01/RM02/RN03）**：
   - `package.json` 声明 `"typecheck": "tsc --noEmit -p tsconfig.json"`（严格匹配 `check-workspace-type-roots.mjs`），绝不加入任何产品运行时依赖；
   - `tsconfig.json` 继承 `../../tsconfig.base.json`，`include: ["src", "test"]`，启用 `strict`、`noUncheckedIndexedAccess`、`exactOptionalPropertyTypes`、`noImplicitOverride`、`erasableSyntaxOnly: true` 与 **`allowImportingTsExtensions: true`**（显式 `.ts` 后缀 + `import type`，无运行时路径别名）；
   - `src/index.ts` 默认导出 `{ meta: { name: "huhu" }, rules: { "<short-name>": ... } }`（全部 23 条短键名与蓝图 §1.4 一一对应，绝不重复拼 `huhu/`）；每条规则正常 `context.report` 目标节点，交 Oxlint 消费禁用指令；
   - 精确实现每条规则细则：相对导入原语与包内转导追踪、按 CSS 生产者区分 `hu-layout-*`/`hu-pane-*` 与原语内部类、`max-settings-description-length` 统一权重口径（连续 ASCII 空白折 1、CJK/全角标点=2、组合附标=0、扩展字素簇 emoji=2、其余 ASCII=1，验 160/161 边界）；
   - `test/rule-tester.ts` 绑定 `oxlint/plugins-dev` `RuleTester` 到 Vitest（TSX 样例传真实 `.tsx` filename）；`test/sandbox-harness.ts` 由 Vitest 发现的 **`test/sandbox-config.test.ts`** 驱动，用 `process.execPath` + 绝对 `oxlint` bin + `--threads 1 --format json` + 固定 `cwd`，在仓库外纯序列化配置 + 完整 `src/**` 闭包沙箱中实测 23 条规则、overrides、`reportUnusedDisableDirectives`、`denyWarnings` 以及 Windows 跨盘/空格/中文/大小写路径与 `no-new`/`no-unneeded-ternary`/`no-warning-comments`（保留 `todo`/`fixme` `anywhere`）真实触发；`test/rule-inventory.test.ts` 验证 23 条注册完整与每条规则实现 `<= 400 LF`。
2. **干跑评估全仓内置规则集**：
   - 在不改动后端源码前提下，对 `plugins/*/src/{engine,shared}`、`apps/{engine,server,cli}`、`packages/editor/src/{host,rich,reading}` 与 `scripts/` 干跑 `createOxlintConfig()`；区分有意模式（写入 `src/config.ts` 注释 `"off"`）与有名真缺陷清单（分别交票 05 编辑器修复与票 13 后端/前端修复）。
3. **共享多跳层解析器 `scripts/lib/css-layer-graph.mjs` + 图/CSS 检查**：
   - `scripts/lib/css-layer-graph.mjs`：按规范绝对路径与有效层上下文解析 CSS 导入图（支持引号与 `url()`、`@import ... layer(...)`、多跳传递导入、嵌套层、子层含 `vendor.ok-properties`、同文件跨层上下文复用与循环去重）并构造 TS+TSX 类双索引，供 `check-css-governance.mjs` 与票 12 的 `check-ok-class-collisions.mjs` 共用；
   - `scripts/check-import-graph.mjs`：接受常规位置路径参数 `[paths...]`（默认无参扫全仓，开发期按 `AGENTS.md` 定向传入目标子目录，非过渡开关）；完整覆盖蓝图 §2.2 全部 6 项（含 `styles/` 与 `vendor/` 出边判定、`echarts-for-react/esm/core.js` 精确白名单、原 `oxlint.json` 后端深路径/跨插件相对 `src/`/`shared` 反引 `engine`/`kernel` 保护，以及**不可自我屏蔽的独立无理由禁用注释审计**，拦截 `// oxlint-disable-file huhu/require-suppression-reason` 等自屏蔽绕行）；
   - `scripts/check-css-governance.mjs`：将“样式族”定义为固定实际加载集合，实现蓝图 §2.4 全部 10 项正反检查；
   - `.stylelintrc.json` 增开 `reportNeedlessDisables: true` 与 `reportInvalidScopeDisables: true` 并配正反测试；定义 `doc-examples` 校验格式契约供票 14 使用。

## 验收

- [ ] `tsc --noEmit -p packages/oxlint-plugin-huhu/tsconfig.json` 0 错误通过；`packages/oxlint-plugin-huhu` 全套 23 份共置 `RuleTester` 单测、`test/sandbox-config.test.ts`（含 Windows 跨盘/空格/中文/大小写路径、真实 `defineConfig` 等价、3 条无前缀内置规则触发、`reportUnusedDisableDirectives`、`denyWarnings`）与 `test/rule-inventory.test.ts`（23 规则注册 + 每规则 `<= 400 LF`）全绿。
- [ ] `node --test scripts/check-import-graph.test.mjs`（含深层相对/包出口绕行、跨插件相对 `src/`、`shared→engine`、Orca 1 字节篡改/邻接文件、无理由自屏蔽注释反例）与 `node --test scripts/check-css-governance.test.mjs`（含多跳传递层导入、10 项正反例与 Stylelint 无效禁用正反例）全绿。
- [ ] 原生产 `oxlint.json` 与 `scripts/check-lint-rules.mjs` 未受破坏，零过渡开关。

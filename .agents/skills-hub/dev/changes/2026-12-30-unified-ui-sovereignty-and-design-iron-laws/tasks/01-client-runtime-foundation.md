# 01 建立无 React / 无 DOM 的 `packages/client-runtime` 基座、共享契约与集成测试项目

- **规格**：[spec.md](../spec.md) S1、S5、S6、S7（AC01、AC02、AC08、AC09、AC10、AC12、AC15）；[decisions.md](../decisions.md) D02、D05、D10、D17；[architecture.md](../architecture.md) §2
- **交付**：
  1. 创建无 React / 无 DOM 的工作区包 `@huhu/client-runtime`（可注入全部端口、对齐 `packages/editor` 固定线的 **`@tanstack/query-core@5.101.2`**、`zustand/vanilla`、双编译根 `tsconfig.json` + `tsconfig.test.json`、**仅公布本票真实基础子路径，无根导出、无虚设空占位**、提供供 07–11 消费的纯 Node 测试传输工厂）；
  2. 前置登记独立跨包集成测试项目 **`tests/integration/`**（同步 `vitest.workspace.ts`、`tests/integration/tsconfig.json` 与类型根发现，供票 07–11 承接真实引擎+客户端集成断言，解决 R3 M1）；
  3. 整理 `@huhu/contracts` 环境无关前端纯子路径（含迁出 `@huhu/contracts/desktop-host` 及纯解析/DTO，确保前端可达子图不拉入 `AbortSignal`/`URL`/`URLSearchParams`/`crypto`/`TextEncoder` 或 Node 专用出口）；
  4. 逐符号提取 7 插件 67 文件 / 85 条 UI→engine 类型边并展开全部 11 插件 `src/shared/index.ts` 缺失值导出（如 `notes/src/shared/wiki`）；补齐 5 插件 `./shared` 导出（将 `plugins/tools/src/shared.ts` 一次性转为 `plugins/tools/src/shared/index.ts` 目录，将 `shared.ts:34–37` 的 `URL` 使用改环境无关纯校验或端口，并同步全部 9 个源码与测试调用方，零转发文件）；
  5. 撤除 `plugins/tasks/src/shared/{index,references}.ts` 对 `@huhu/workbench/resources` 的转导并将候选搜索断言从 `plugins/tasks/test/ui-shared.test.ts:4` 拆入 `packages/client-runtime/test/resources/`（严禁 `tasks/shared → client-runtime` 逆向）；切断 `plugins/notes/src/shared/{wiki,wiki-generated}.ts` 对 `@huhu/vault/*` 的传递边；按值保留 `@huhu/plugin-mail/desktop-attachments` 与 `@huhu/plugin-tasks/home-widget`；
  6. Lead 串行锁定 01 与 02（接收 02 预交 devDependencies 清单）的工作区包清单、`pnpm-lock.yaml` 与链接，并核验 `node scripts/sync-version.mjs --check`。
- **直接依赖**：无（开工前 Lead 须先完成 [plan.md](../plan.md) 的文件级同版采样器冻结与迁移前基线检查点）。
- **边界**：
  - 唯一写入范围：`packages/client-runtime/{package.json,tsconfig.json,tsconfig.test.json,src/[!d]**,test/[!d]**}`、`tests/integration/{tsconfig.json,README.md}`、`vitest.workspace.ts`（仅增 `tests/integration`）、`packages/contracts/{package.json,src/desktop-host.ts,环境无关前端纯子路径与导出}`（**不改 `builtin-plugin-meta.ts`，其 `cssPrefix` 删除专属票 12**）、各插件用于 DTO/纯解析/共享导出展开的 `plugins/<id>/src/{shared,engine}/**` 及 `plugins/<id>/package.json`（仅增 `./shared`）、`plugins/tools/{src/ui/{index.tsx,requests.ts,results.tsx,use-tool-credential.ts},test/deepseek.test.ts}`（仅随 `shared.ts` 目录化同步导入路径，零转发文件）、`plugins/tasks/test/ui-shared.test.ts`、根 `pnpm-lock.yaml`（Lead 独占，同时纳入 02 的 devDependencies 清单）。
  - **单版本 Query 阶段口径（解决 R3 B1）**：本票不改 `packages/editor/package.json:83`（`5.101.2`）亦不改尚未退役的 `packages/workbench/package.json:38`（`^5.107.1`）；本票锁定 `@huhu/client-runtime` 依赖 `@tanstack/query-core@5.101.2` 并验证目标新子图（`client-runtime` + `editor`）解析为单一 `5.101.2` 版本，**全锁文件单版本唯一性在票 12 删除 `packages/workbench/` 后强制签收**。
  - 全部新增 `.ts` 文件 `<= 500 LF`。
- **当前代码指针**（观察于 `baee3560`）：
  - `packages/workbench/src/engine-client/{client,query,query-refresh,transfers,react}.ts(x)`、`packages/workbench/src/state/{ui-store,exit-participants,flushers,browser-drafts,open-request,automation-navigation,web-location}.ts`、`packages/workbench/src/{contributions,shortcuts,resources/candidates,settings/host,plugins/plugin-order}.ts`、`command-palette/{palette-model,palette-query,palette-recents}.ts`
  - 唯一权威时区入口：`packages/contracts/src/vault-time.ts`；需净化前端可达闭包的 `packages/contracts/src/{index,capability,mcp-routing,public-host,line-diff-review,git-history/read}.ts`
  - `plugins/tools/src/shared.ts:34–37`（含 `URL`）及全部调用方：`plugins/tools/test/deepseek.test.ts:7`、`plugins/tools/src/engine/{credentials.ts:10,descriptors.ts:3,index.ts:5,uploads.ts:2}`、`plugins/tools/src/ui/{index.tsx:6,requests.ts:3,results.tsx:6,use-tool-credential.ts:5}`
  - 跨域与共享补全：`plugins/notes/src/shared/{index.ts:1–2,wiki.ts:10,wiki-generated.ts:1}`、`plugins/tasks/src/shared/{index.ts:3,references.ts:2}`、`plugins/tasks/test/ui-shared.test.ts:4`、85 条 UI→engine 类型边与 5 插件缺失 `./shared`
  - 上游参考：`temp/sources/t3code/packages/shared/src/textDirection.ts`（`a0f0224f`）

## 实施要点

1. **宿主无关可注入端口、双编译根与 `tests/integration/` 登记**：
   - `packages/client-runtime/src/ports/` 定义 `HttpTransportPort`、`WebSocketTransportPort`、`AbortSignalLike`、`UploadBlobPort`、`ClockPort`、`StoragePort`、`HistoryLocationPort`、`DownloadIntentPort`、`FocusReturnRegistryPort`；
   - `tsconfig.json` 继承 `tsconfig.base.json`（含 `noUncheckedIndexedAccess`/`exactOptionalPropertyTypes`/`noImplicitOverride`），`include: ["src"]`、`lib: ["ES2023","ES2024.Promise"]`、`types: []`；`tsconfig.test.json` 覆盖 `test/`；提供 `test/fake-transport.ts` 供 07–11 改接 10 件引擎客户端测试；
   - 在 `vitest.workspace.ts` 增列 `tests/integration` 并建 `tests/integration/tsconfig.json`，使票 07–11 立即可写入并发现跨包引擎+客户端集成测试（不给后端插件生产包反加 UI 依赖）。
2. **前端纯契约子路径、85 条类型边与共享目录规范化（解决 R3 B2）**：
   - 明确分工：跨插件/宿主共用纯 DTO、Schema 与纯解析（`desktop-host`、`line-diff-review`、`git-history`、Tasks/HomeCLI 调度目标投影、从 `@huhu/vault` 抽离的 Notes 纯解析）发在 **`@huhu/contracts`** 环境无关纯子路径；单域共享模型留在各自 `plugins/<id>/src/shared/index.ts` 并逐符号展开全部前端所需值/类型（如 `notes/src/shared/wiki`）；
   - 将 `plugins/tools/src/shared.ts` 迁为 `src/shared/index.ts`，将第 34–37 行的 `URL` 改为纯字符串校验或端口，同批更新全部 9 个调用方（`deepseek.test.ts` + 4 engine + 4 过渡期 ui），零转发文件；
   - 直接删除 `plugins/tasks/src/shared/{index.ts:3,references.ts:2}` 的 `@huhu/workbench/resources` 转导，将候选搜索断言从 `plugins/tasks/test/ui-shared.test.ts:4` 迁入 `packages/client-runtime/test/resources/candidates.test.ts`（不让 `tasks/shared` 反引 `client-runtime`）；切断 `notes/src/shared/{wiki,wiki-generated}.ts` 的 vault 边；按值保留 `@huhu/plugin-mail/desktop-attachments` 与 `@huhu/plugin-tasks/home-widget`。
3. **能力位、纯贡献、命令、带 `handlerId` 快捷键与 BiDi**：
   - 完整落地 `capabilities/`、`contributions/`、`navigation/`（唯一逻辑 `RoutePreset` + `TabLayout` + `activeInspector`）、`commands/`、`shortcuts/`（含 `id`/`keys`/`scope`/`when`/`priority`/`handlerId`）与 `text/direction.ts`；
   - `packages/client-runtime/package.json` 仅导出本票真实基础子路径（无 `"."`，无空域占位）。

## 验收

- [ ] `tsc --noEmit -p packages/client-runtime/tsconfig.json`（含注入 `window`/`document`/`process` 与经 contracts 总入口带入平台类型必败负测）与 `tsc --noEmit -p packages/client-runtime/tsconfig.test.json` 0 错误；目标新子图（`client-runtime` + `editor`）解析为单一 `@tanstack/query-core@5.101.2`。
- [ ] **双口径无浏览器装载分别报告（解决 R3 B1）**：① 经仓库 TS 加载器（`tsx` / Vitest `environment: "node"`，零 jsdom）通过全部 `packages/client-runtime/test/` 单测；② 显式执行临时编译 `tsc -p packages/client-runtime/tsconfig.json --noEmit false --outDir <tmp>` 解析纯子路径及其 `.js`/JSON 值边，并在无浏览器的原生 `node` 进程中实际 `import()` 验证全部值导出通过。
- [ ] 85 条 UI→engine 类型边、`tools` 共享目录化（`deepseek.test.ts` 通过）、`notes/shared/wiki*` 去 vault、`tasks/test/ui-shared.test.ts` + `client-runtime/test/resources/candidates.test.ts`、`tests/integration/` 可被 Vitest 发现及 `node scripts/sync-version.mjs --check` 全部通过；全部新 `.ts` `<= 500 LF`。

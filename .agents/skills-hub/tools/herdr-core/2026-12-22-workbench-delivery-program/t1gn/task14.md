# Task 14 — A11 应用层内置插件统一登记契约、离线清单校验与 `boot.ts` 拆解（不含 120 列全仓重排）

- **工作树**：`D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1`
- **分支**：`feat/a11-builtin-registry-and-boot-split`（基线 `8087068201d5e5eab9fe4d6e467f7732ccc20293`）
- **角色**：实施者（GPT `gpt-6.3-astra` `xhigh`，严禁再派发子代理）
- **回执路径**：`D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1gn/report14.md`

## 权威规格（先读再动）
- `.agents/skills-hub/dev/changes/2026-12-22-product-perfection-overhaul/tasks/11-builtin-plugin-registry-and-format-baseline.md`
- `.agents/skills-hub/dev/changes/2026-12-22-product-perfection-overhaul/architecture-and-code-audit.md`（第二、三、四节：M09 / M14 / N04 / F31 / F48 / F60）
- 根 `AGENTS.md`（零兼容直接替换、保留现有能力、实施者单测与禁止事项）

## 严格边界与硬红线
1. **本任务只实施 A11 的逻辑部分**：**严禁修改 `.oxfmtrc.json` 或对全仓执行 `pnpm format`**！120 列纯格式提交由 Lead 在本分支合入整合分支后串行独立提交，切勿混入无关文件的格式重排。
2. **严守 K12 与零循环依赖（M09/N04）**：
   - `packages/contracts/src/builtin-plugin-meta.ts` 必须 **零 React、零 Node、零插件实现导入**。
   - 装配留在应用层（`apps/engine` 与 `packages/workbench-app`），**严禁把内置插件导入下沉到 `packages/kernel`**。
   - **严禁**改动 `packages/kernel/src/permissions.ts` 外部插件权限表或合并外部插件独立子进程隔离。
3. **不丢后台守卫（M09）**：严格区分 `defaultEnabled: false` 与已启用插件的后台守卫；按需激活仅适用于无主动后台守卫的模块，绝不漏掉已启用邮件通知、任务调度、自动化计划或恢复任务。

## 必交内容
1. **分层内置插件统一登记契约**：
   - 新增 `packages/contracts/src/builtin-plugin-meta.ts`（并从 `packages/contracts/src/index.ts` 及子路径导出，按需同步 `packages/contracts/package.json`）：定义 `PluginActivationMode`、`ModuleKeepAlivePolicy`、`BuiltinPluginMeta` 与全部 10 个内置插件的声明式元数据表（`tasks`、`notes`、`ledger`、`mail`、`safe`、`homecli`、`automations`、`versioning`、`ssh`、`mcp`，包含 `id`、`packageName`、`cssPrefix`、`defaultEnabled`、`activation`、`keepAlive`、`hasBackgroundGuards`）。
   - 新增 `apps/engine/src/builtin-engine-registry.ts`：定义 `BuiltinEnginePluginEntry` 并以单一声明式清单覆盖全部 10 个内置插件的描述符声明、插件注册、首页卡片定义、备份参与钩子与健康检查，取代 `apps/engine/src/boot.ts` 中的分散手工注册。
   - 新增 `packages/workbench-app/src/builtin-ui-registry.ts`：定义 `BuiltinUiModuleEntry`（复用 `@huhu/workbench` 真实 `ModuleProps`）与全部 10 个内置插件的声明式 UI 登记表，包含字面量 `import("@huhu/plugin-<id>/ui")` 懒加载器（读取具名 `contributions` / `create*Contributions` 导出，按 `id` 定位模块组件，缺项抛出明确错误以进入 `renderLoadError` 重试路径），以及可独立测试的生命周期/加载控制器；同步让 `packages/workbench-app/src/workbench.tsx` 消费统一登记表（保留现有同步启动行为不破坏已有工作台与 E2E 测试，A14 将再切双薄入口按需分包）。
   - **先单插件闭环验证（M09）**：编写专门单元测试，先以代表插件（覆盖命令、未读角标、首页卡片、设置页与后台连接）完整验证 **并发首次加载合并、加载失败重试、停用期间晚到加载结果丢弃、依赖顺序清理与注销彻底回收（零悬空监听器/零漏通知）**，并覆盖全部 10 个内置插件条目校验（含缺项进入错误重试路径）。
2. **离线清单零漂移校验脚本与自动同步**：
   - 新增纯离线只读脚本 `scripts/check-plugin-manifests.mjs`：逐一核对全部 10 个 `plugins/*/huhu-plugin.json` 的 `capabilities`、`commands`、`modules`、`settingsPages`、`homeWidgets`、`defaultEnabled`、`activation` 与源码声明一致；同时校验 `apps/desktop/electron.vite.config.ts` `externalizeDeps.exclude` 覆盖全部 10 个内置插件包、`scripts/check-css-classes.mjs` 覆盖全部 10 个插件前缀（并从共享列表或元数据自动同步，防人工漂移）。
   - 修正 `plugins/versioning/huhu-plugin.json` 补齐漏写的 `git.history` 与 `sync.preview.file`（同时核查其余 9 个清单，修正发现的真实漂移，确认 `plugins/safe/huhu-plugin.json` 与 `safe.lock` UI 命令一致）。
   - 同步 `apps/desktop/electron.vite.config.ts` `externalizeDeps.exclude` 补齐 `@huhu/plugin-mcp`（或基于内置插件元数据清单自动生成/核对）与 `scripts/check-css-classes.mjs` 补齐 `mail-`/`mcp-` 前缀（运行 `node scripts/check-css-classes.mjs` 确认通过）。
   - 新增负向夹具单元测试（例如 `scripts/check-plugin-manifests.test.mjs` 或 Vitest 下的 `apps/engine/test/plugin-manifests.test.ts`，放进现有 Vitest workspace 中能直接运行！）：构造缺失能力、多余能力、缺失命令、漏列 `mcp` 包或漏列 CSS 前缀的负向夹具，证明校验立即返回非零失败并指出准确项。
3. **拆解 `apps/engine/src/boot.ts`（当前 979 LF → 目标 < 450 LF）**：
   - 按职责清晰拆分为内聚模块（如 `builtin-engine-registry.ts`、`boot-package-hooks.ts`、`boot-home-summary.ts`、`boot-health.ts` 等），保留 100% 既有 `BootOptions` / `RunningEngine` 公共导出、A10 `defer`/`onStop` 回滚语义、`VaultWatcher` 先订阅缓冲再枚举补漏、`Vault.close()` 锁序与所有引擎行为不变。

## 测试与执行规范（严守）
- 运行任何 Vitest 单测或 Node 检查脚本前，**必须**通过串行槽位包装（Windows PowerShell）：
  - 每次只跑**单个**测试文件：`node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/bin/pnpm.cmd --config.verify-deps-before-run=false exec vitest run <单个测试文件>`
  - 脚本校验：`node scripts/check-plugin-manifests.mjs`、`node scripts/check-css-classes.mjs`
  - 请在 `wt-slot-1` 目录内执行命令，并设置 `TEMP`/`TMP` 到 `D:/Document/code/huhu/temp/win-tmp`。
- **禁止**运行 `pnpm build`、`pnpm typecheck`、`pnpm lint`、`pnpm knip`、全量 `pnpm test` 或 Playwright E2E（全部由 Lead 串行执行）。
- 完成后将全部改动**完整 commit 到分支 `feat/a11-builtin-registry-and-boot-split`**（确保 `git status --short` 干净），并在 `report14.md` 写明：最终提交 SHA、改动文件列表与 `boot.ts` 拆解前后 LF 行数、每个单测与脚本命令的真实通过结果（含负向夹具证明）、以及需由 Lead 执行的 E2E/门禁清单。

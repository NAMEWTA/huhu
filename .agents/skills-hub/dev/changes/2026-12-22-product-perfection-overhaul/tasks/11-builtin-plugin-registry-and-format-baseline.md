# 11 应用层内置插件统一登记契约、离线清单校验与 120 列格式基线

规格：[spec.md](../spec.md) 第二节、[architecture-and-code-audit.md](../architecture-and-code-audit.md) 第三、四、五节（M09/M14/N04/F31/F48/F60）、[roadmap-and-prototype-plan.md](../roadmap-and-prototype-plan.md) W2-A。
共享上下文：[plan.md](../plan.md) 共享上下文（严禁把 React/Node 类型污染进 `packages/contracts`；严禁放宽外部插件独立进程隔离或权限表，K12）。
影响关系：建立单一声明式内置插件登记表（取代 7 处手工分散注册），先以 1 个代表插件打通全生命周期闭环后再推广 10 插件；同时拆解 `apps/engine/src/boot.ts`（956 LF，28 个 >950 LF 文件首拆）；在所有 Wave 3–4 巨石文件拆解之前完成 `.oxfmtrc.json` `printWidth: 120` 统一格式化重排并重算全仓精确 LF 基线（M14），消除后续拆解与格式化交错冲突。
交付：新增分层契约 `packages/contracts/src/builtin-plugin-meta.ts`（零 React/Node 依赖）、`apps/engine/src/builtin-engine-registry.ts`、`packages/workbench-app/src/builtin-ui-registry.ts`（读取具名 `contributions` 导出，按字面量 `import()` 支持懒分包）；新增离线只读脚本 `scripts/check-plugin-manifests.mjs` 核对 10 插件 `huhu-plugin.json`（补齐 `versioning` 漏写的 `git.history`/`sync.preview.file` 及确认 `safe` UI `safe.lock` 一致）；自动同步 `electron.vite.config.ts` `externalizeDeps.exclude`（补齐 `mcp`）与 `check-css-classes.mjs` 前缀（补齐 `mail-`/`mcp-`）；拆解 `apps/engine/src/boot.ts`(956 LF)；完成 `.oxfmtrc.json` `printWidth: 120` 全仓格式重排并保存新 LF 基线表（纯格式提交独立成单一 commit，与逻辑改动分离）。
直接依赖：[04](04-mail-richtext-oversized-and-outbox-recovery.md)（`plugins/mail` 6 个游离文件归位）、[05](05-safe-master-pw-gc-and-legacy-removal.md)（`safe.lock` UI 命令就位）、[08](08-ledger-cross-page-undo-and-q8a-derived-index.md)（`plugins/ledger` 2 个游离文件归位）、[10](10-engine-vault-and-transport-hardening.md)（`boot.ts` 回滚加固完成）；且全仓 120 列纯格式提交须在 Wave 1（`02`–`10`）全部合入整合分支后由 Lead 串行落盘，彻底避免跨分支格式冲突。
边界：本票为跨仓契约与格式基线整合节点——**120 列全仓格式重排必须由 Lead 在单一整合分支串行执行并独立提交**，严禁与 Wave 1 其他开发分支并发编辑同一批文件导致大规模合并冲突；**严禁**改动 `packages/kernel/src/permissions.ts` 外部插件权限表或合并外部插件进程（K12）。
当前代码指针：`packages/workbench-app/src/workbench.tsx:6-16,67,88-98,231-264`、`packages/workbench/src/contributions.ts:11-23`、`plugins/safe/src/ui/index.tsx:8-27`、`apps/engine/src/boot.ts`、`plugins/*/huhu-plugin.json`、`.oxfmtrc.json`、`apps/desktop/electron.vite.config.ts`、`scripts/check-css-classes.mjs`；拟新增 `packages/contracts/src/builtin-plugin-meta.ts`、`apps/engine/src/builtin-engine-registry.ts`、`packages/workbench-app/src/builtin-ui-registry.ts`、`scripts/check-plugin-manifests.mjs`。

## 实施要点
- **先单插件闭环验证（M09）**：先用 1 个代表内置插件（含命令、角标、首页卡片、设置页与后台连接）跑通完整闭环——并发首次加载、加载失败重试、停用期间晚到加载丢弃、依赖顺序清理与注销彻底回收——确认零漏通知/零悬空监听器后再推广至全部 10 个内置插件。
- 严格区分新库默认关闭（`defaultEnabled: false`）与已启用插件的后台守卫：按需激活仅适用于无主动后台守卫的模块，绝不漏掉已启用邮件通知、任务调度或恢复任务。
- `builtin-ui-registry.ts` 读取插件具名导出 `contributions`，按 `id` 定位模块组件，缺项抛错进入 `renderLoadError` 重试路径。
- 120 列格式重排作为独立纯格式提交落盘后，立即生成口径 S 的新 LF 行数基线快照供 Wave 3–4 拆解与 `23` 门禁消费。

## 验收
- [x] `packages/contracts/src/builtin-plugin-meta.ts` 零 React/Node 导入；代表插件及 10 个内置插件统一经 `builtin-engine-registry.ts` 与 `builtin-ui-registry.ts` 注册，并发首载、失败重试、停用晚到丢弃与注销回收单测全绿。
- [x] 运行 `node scripts/check-plugin-manifests.mjs` 全绿，并附负向夹具测试证明清单漏写或漂移立即失败；`versioning` 清单已补齐 `git.history` 与 `sync.preview.file`，`mcp` 与 `mail-`/`mcp-` 前缀已自动同步。
- [x] `apps/engine/src/boot.ts` 已按职责清晰拆解且低于拟议维护阈值，原有引擎启动单测全绿；外部插件权限表与独立进程隔离零变更。
- [x] 独立 120 列纯格式提交通过 `pnpm format:check` 并产出全仓重算后的精确 LF 基线快照。

> 交付证据见 [evidences/11-builtin-plugin-registry-and-format-baseline.md](../evidences/11-builtin-plugin-registry-and-format-baseline.md)。

## 验证入口
- 实施者逐文件运行新增注册/生命周期单测与 `node scripts/check-plugin-manifests.mjs`。
- Lead 串行执行独立格式重排、`pnpm format:check` 与 `pnpm typecheck`（RAM ≥ 20 GiB）。

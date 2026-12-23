# 11 应用层内置插件统一登记契约、离线清单校验与 120 列格式基线 — 交付证据

- **票据**：[tasks/11-builtin-plugin-registry-and-format-baseline.md](../tasks/11-builtin-plugin-registry-and-format-baseline.md)
- **分支与提交**：
  - 实施分支：`feat/a11-builtin-registry-and-boot-split`（基线 `8087068201d5e5eab9fe4d6e467f7732ccc20293`，迭代 `309eb5c35` → `82e6c4320` → `63f0d8482` → 终提交 `064676183e4079acd23d28c24144c683cad50163`）
  - 只读顾问回执：[`t1gv/report01.md`](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gv/report01.md)（B2.2 SSH 能力直接注册与离线 AST 提取收敛方案）
  - 独立审查回执：[`t1gm/report14.md`](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gm/report14.md) → [`report15.md`](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gm/report15.md) → [`report16.md`](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gm/report16.md) → [`report17.md`](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gm/report17.md)（Round 4 `APPROVE`）
  - 双亲合并提交：`48f5a830c75279547f6d5261c0cb5d25e14bb65d`（零冲突双亲合入 `feat/workbench-delivery-integration`，父母提交 `8087068201d5e5eab9fe4d6e467f7732ccc20293` + `064676183e4079acd23d28c24144c683cad50163`）
  - 独立 120 列纯格式提交：`66549c7b007c241462b3145a461a84605f4911d0`（`style(a11): set printWidth to 120 and reformat repository baseline`，1,891 文件，+156,551 / -41,035，2 轮 `oxfmt .` 收敛 + `pnpm format:check` 通过）
  - 120 列后类型测试注释对齐提交：`2da8afae3151f79c0947f74278aa2ddb4a1daf36`（`packages/ui/test/author-button.type-tests.tsx` 1 处 `@ts-expect-error` 移至换行后的 `style` 属性正上方）
- **验证平台**：Windows 11 Pro x64（Node `v24.21.0`，pnpm `12.10.1`，独立桌面 `WinSta0\HuhuIso_*`）

## 核心交付核对

1. **分层内置插件统一登记契约（M09）**：
   - 新增零 React/Node 依赖的 `packages/contracts/src/builtin-plugin-meta.ts`（同时从 `@huhu/contracts` 根入口与 `@huhu/contracts/builtin-plugin-meta` 导出），统一声明全部 10 个内置插件元数据、`dependsOn` 与 `builtinDependencyOrder`。
   - 新增 `apps/engine/src/builtin-engine-registry.ts` 取代分散注册，按依赖拓扑装载全部 10 个内置引擎插件与首页卡片声明。
   - 新增 `packages/workbench-app/src/builtin-ui-registry.ts`（10 插件具名 `contributions` 静态可分析字面量 `import()` 入口、`keepAlive` 策略声明、并发首载去重、加载失败重试、停用期间晚到加载丢弃、依赖拓扑激活与严格逆序注销清理）。
   - 单插件闭环与全量注册单测：`packages/workbench-app/test/builtin-ui-lifecycle.test.tsx`（13/13）与 `packages/workbench-app/test/builtin-ui-registry.test.ts`（1/1）全部通过。
2. **离线只读清单校验脚本与自动同步（F31 / F48 / F60）**：
   - 新增纯离线只读 `scripts/check-plugin-manifests.mjs`（内存 Vite 解析 + fail-closed TS AST 提取，拒绝不确定属性/getter 绕过；同步重构 `plugins/ssh/src/engine/import/capability.ts` 直接调用 `api.defineCapability`）。
   - `node scripts/check-plugin-manifests.mjs`：**通过（`10 builtins, 659 capabilities, no drift`）**；`apps/engine/test/plugin-manifests.test.mjs` 含负向夹具测试（清单漏写、漂移、重复、`dependsOn` 漂移、不可确定定义）**75/75 通过**；`plugins/ssh/test/directory.test.ts` **3/3 通过**。
   - 已补齐 `versioning`（`git.history`、`sync.preview.file`）、`tasks`、`notes`、`homecli` 清单漂移，确认 `safe` UI `safe.lock` 一致；自动同步 `apps/desktop/electron.vite.config.ts` `externalizeDeps.exclude`（补齐 `@huhu/plugin-mcp`）与 `scripts/check-css-classes.mjs` 前缀（补齐 `mail-`、`mcp-`）。
3. **`apps/engine/src/boot.ts` 拆解与 K12 边界**：
   - `apps/engine/src/boot.ts` 按职责拆分为 `boot-gateway.ts`、`boot-health.ts`、`boot-home-summary.ts`、`boot-package-hooks.ts`、`boot-transport.ts`、`boot-vault.ts`，主文件从 979 LF 降至 **388 LF（120 列重排后 439 LF）**。
   - K09 持锁删 PID 与全阶段回滚、K12 外部插件独立进程隔离及 `packages/kernel/src/permissions.ts` 零放宽。
4. **独立 120 列纯格式提交与口径 S 全仓新 LF 基线（M14）**：
   - 独立提交 `66549c7b007c241462b3145a461a84605f4911d0` 仅含 `.oxfmtrc.json` `printWidth: 120` 纯格式重排；`pnpm format:check` 144ms 覆盖 2,270 文件全绿。
   - 口径 S 精确 LF 基线快照保存于 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/baselines/scope-s-120col-lf-baseline.json`：
     - `commit`: `66549c7b007c241462b3145a461a84605f4911d0`（`printWidth: 120`）
     - `totalFiles`: **1,273**，`totalLf`: **311,356**（其中 `cssFiles`: 79，`cssLf`: 24,142）
     - 超过拟议阈值的现状基线（供 Wave 3–4 拆解与 A23 门禁消费）：`>950 LF`: **47**，`.tsx >450 LF`: **82**，`.css >400 LF`: **17**，`.ts >500 LF`: **79**，`boot.ts`: **439 LF**。

## Lead 串行门禁验证结果（`2da8afae3`）

- `pnpm format:check`：**通过（2,270 文件，144ms）**
- `node scripts/check-plugin-manifests.mjs`：**通过（10 builtins, 659 capabilities, no drift）**
- `node scripts/check-css-classes.mjs`：**通过（1,742 类，55 历史例外）**
- `pnpm typecheck`（27 工作区项目，`--workspace-concurrency=1`）：**通过（0 错误）**
- `pnpm knip`：**通过（0 冗余）**
- `pnpm build` + `pnpm check:ok-css`：**通过（8.86s，`build-info.json: 0.0.23 2da8afa`，桌面全部 CSS 分块 A 0 / B 0 / C 0）**
- 隔离桌面 Playwright E2E（`--workers=1`，`WinSta0\HuhuIso_*`）：
  - `tests/e2e/workflows/plugin-cold-start.spec.ts`（`旅程 1`）：**1/1 通过（35.9s）**
  - `tests/e2e/workflows/plugin-center-layout.spec.ts`（`插件选择同步更新功能栏与快捷操作`）：**1/1 通过（13.7s）**
  - `tests/e2e/workflows/gateway-availability.spec.ts`：**5/5 通过（53.0s）**

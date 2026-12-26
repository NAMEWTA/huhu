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

## 2026-12-23 补审与来源校验

- [独立补审](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gz/report03.md) 指出，格式化的 1,890 个非配置文件包含受来源摘要保护的 8 个 ORCA PDF 文件。Lead 从 `48f5a830c` 向 `66549c7b0` 逐 Git blob 重放 oxfmt，1,849 个首轮相等、41 个第二轮相等、0 个不符；另 1 项只改宽度。但 `node scripts/ok-patches.mjs --check-vendor-directories` 在 `e4ea3132a` 确实报 8 项不符。纯格式可重放不等于供应商来源校验通过。
- `cfcd785d1` 将 `plugins/notes/src/vendor/orca/pdf/` 恢复至 `48f5a830c` 字节并精确排除该目录，不改来源登记或校验器。`git diff --exit-code 48f5a830c -- plugins/notes/src/vendor/orca/pdf` 零差异，重跑来源校验通过。首次 `pnpm format:check` 在自动核依赖阶段超时，未取得结果；确认进程结束后用既有 `pnpm --config.verify-deps-before-run=false format:check` 通过（2,260 文件）。口径 S 排除 vendor，基线不变。A23 要分别跟踪原 28 路径和重排后 47 项，二者交集 27，不能替换其一。
- Windows 日志：主检出 `temp/skills-hub/dev/2026-12-22-workbench-delivery-program/{vendor-pre,vendor-post,vendor-format,vendor-format-02}.log`，另见 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/replay-format-01/out.log`。未在此步重跑完整 vendor 套件。

- Windows 整合线 `a9b99ddd4336aa48c5e1a9257b77fdc0a808abcb`（另有本批未提交资料），12:26–12:42 单槽串行。`pnpm --config.verify-deps-before-run=false build` 含样式核对 A/B/C 全零，`pnpm --config.verify-deps-before-run=false typecheck` 两阶段 3/27 与 26/27 工作区项目，`node scripts/check-css-classes.mjs` 共 1,742 类和 55 项已登记历史例外，命令均退出 0。原件在主检出 A 临时目录 `w1-repair-build-01`、`w1-repair-types-01`、`w1-repair-css-01`。中间运行的三份定向 E2E 见 A05、06、09，非终版全套。

## 2026-12-26 · Windows 目录规模、跨页撤销和入口回归

[登记及启动](../../2026-12-22-workbench-delivery-program/source/windows-unit-067bc9379.json) 内置 UI 四文件 18/18，插件清单 75/75，启动回滚 9/9、真实启动 6/6。node scripts/check-plugin-manifests.mjs 实测 10 个内置插件和 684 项能力，无漂移。未代替整仓类型及格式终验。

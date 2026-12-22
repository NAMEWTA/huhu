# 代码规范、目录架构、内置插件登记与工程治理宪章（Architecture & Code Audit）

> 严格依据对抗性审查（K11、K12、M09、M11、M14、F47–F48、F52–F54、F59–F60、N03–N04）全面校准统计口径、依赖方向、外部插件隔离红线与脚本清理边界。

---

## 一、全仓规模与健康度基线（统一口径 S）

**口径 S**：Git 跟踪的 `apps/`、`packages/`、`plugins/` 下各工作区 `src/**` 中的 `.ts` / `.tsx` / `.css`，排除路径段 `vendor`、`ok-globals.css`、`themes.generated.css`；行数按 LF 计。

| 指标 | 实测数值（`81ed9dc1d`） | 关键架构发现 |
| --- | --- | --- |
| 口径 S 源码总量 | **1,237 文件 / 246,531 LF**（含 **78 份 / 23,799 LF CSS**） | 10 个内置插件占绝大多数业务代码，单文件膨胀集中于插件 UI 与引擎服务 |
| 超大文件实数分布 | **> 950 LF 共 28 个文件**；按拟议红线统计：**59 个 TSX > 450 LF、17 个 CSS > 400 LF、51 个 TS > 500 LF**（含非 Engine 工具模块） | 仅拆 26 个文件无法满足全仓硬红线；须先确立完整归属与 120 列重排基线后再锁门禁（M14） |
| 同步调用文本分布 | 口径 S 内 TS/TSX 匹配 `\b\w+Sync\(` 共 **1,160 处**（含 `lstatSync` 167、`readFileSync` 119 等） | 文本命中包含冷路径、启动初始化、类型声明与非 I/O 同名项；优化须按调用图与实际频次分启动/后台/交互治理（F59） |
| 样式与边界债务 | `css-duplicates-baseline.json` 88 项（27 活、31 仅一次、30 未命中）；55 类名豁免；33 跨包豁免；7 个 `*-etc.css`（1,059 LF）；`@huhu/ui/git-history` 反向依赖；8 个插件游离文件逃逸三层 lint | `plugins/mcp` 实际有 28 个受控文件（`mcp-gateway.md:20` 已过时，N03） |

---

## 二、目录边界与反向依赖清算（严防循环依赖，解决 M09 / F47–F48）

1. **【P0】彻底解除 `@huhu/ui/git-history` 反向依赖（F47）**：
   - 现状：`packages/ui/package.json:10` 导出 `git-history`，被 `plugins/versioning/src/engine/{sync,repo,descriptors}.ts` 依赖（另有 `SyncPage.tsx:3` 类型消费）。
   - 重构：迁出至纯无 UI 依赖包 `packages/git-history`（引擎消费实现、UI 消费纯类型），`oxlint.json` 将 `"@huhu/ui"` 收紧为禁止 `"@huhu/ui"` 与 `"@huhu/ui/**"` 导入 `plugins/*/src/engine/**`。
2. **【P0】归位 8 个逃逸三层 lint 的插件文件（F48）**：
   - 将 `plugins/mail/src/*.ts`（6 个）与 `plugins/ledger/src/domain/*.ts`（2 个）归位至 `src/engine/`、`src/shared/` 或 `src/ui/`，并收紧 `oxlint.json` 禁止在插件 `src/` 下出现三层以外的代码文件；逐步收紧 `plugins/*/src/ui/**` 对 `../engine` 的 `allowTypeImports` 至零。
3. **【P1】保持装配位于应用层，绝不下沉进 `@huhu/kernel`（M09）**：
   - 现状 `plugins/mcp/src/engine/store.ts:1` 已依赖 `@huhu/kernel`。若把导入 10 个内置插件的装配逻辑下沉至 `@huhu/kernel` 将立刻形成循环依赖回边！
   - **正确分层 DAG**：
     - `@huhu/contracts`（按子路径拆解，合并 `idempotency.ts:16-27` 与 `execution-receipt-engine.ts:13-29` 的 `canonicalJson` 为固定向量验证的单一纯函数，F52）
     - → `@huhu/vault` & `packages/git-history`
     - → `@huhu/kernel`（纯内核接口、Dispatcher、PluginManager、HTTP/WS 宿主原语，**零插件实现导入**）
     - → `plugins/*`（各自 `shared` / `engine` / `ui` 严格隔离）
     - → **应用装配层**（`apps/engine` 装配引擎插件；`packages/workbench-app` 装配 UI 插件与双宿主入口）
4. **【P1】保留外部插件严格隔离与权限边界（解决 K12）**：
   - **本 Change 明确不放宽** `packages/kernel/src/permissions.ts:7-47` 外部插件权限表、**不合批**多外部插件进共享 Worker 进程、**不更改**外部插件 `command-descriptors.ts` 协议与摘要信任机制。保持每外部插件独立子进程隔离、摘要变更重信、默认不开放、不可触及 HomeCLI 终端/系统评论/任务内部回执与 Task MCP 精确委派约束。

---

## 三、应用层内置插件统一登记契约（分层接口示意，解决 M09 / F60 / N04）

充分利用内核已具备的按需激活与作用域生命周期能力（`packages/kernel/src/plugin-manager.ts:133-137,241-252,286-317,444-471`、`dispatcher.ts:493,523`、`boot.ts:746-748` 已接通按需激活，F60），重点解决**内置插件入口签名不统一、静态清单 646 项手工重复漂移与 `workbench.tsx`/`AppShell.tsx` 硬编码耦合**：

> 注：必须严格区分“新库默认关闭（`defaultEnabled: false`）”与“用户显式启用后需要后台响应（如邮件通知、任务调度、恢复）”；按需激活仅适用于无主动后台守卫的纯交互/被动调用模块，绝不能漏掉已启用插件的后台通知或恢复任务（M09）！

> 注：下方为**示意分层接口契约（非直接拷贝的最终文件）**，严格遵守零 React/Node 跨层污染原则（解决 M09 / N04）：① 纯元数据留在 `packages/contracts`；② 引擎运行钩子留在 `apps/engine`；③ UI 加载、错误渲染与现有 `ModuleProps`（`packages/workbench/src/contributions.ts:11-23`）留在 `packages/workbench-app`！

```ts
// 1) packages/contracts/src/builtin-plugin-meta.ts（纯元数据，零 React / Node / 插件实现依赖）
export type PluginActivationMode = "vault-open" | "on-demand";
export type ModuleKeepAlivePolicy = "lru" | "while-tab-open" | "on-demand";
export interface BuiltinPluginMeta {
  readonly id: string;
  readonly activation: PluginActivationMode;
  readonly keepAlive?: ModuleKeepAlivePolicy;
}

// 2) apps/engine/src/builtin-engine-registry.ts（仅引擎应用层，引用 Cordis / CapabilityDescriptor）
export interface BuiltinEnginePluginEntry<TApi> {
  readonly meta: BuiltinPluginMeta;
  readonly capabilities: readonly CapabilityDescriptor[];
  readonly backupParticipant?: BackupParticipantHooks;
  readonly optionalSyncCategories?: readonly SyncCategoryDescriptor[]; // 仅作显式勾选预览，不扩默认 Git（K02）
  readonly healthChecks?: (api: TApi) => Promise<readonly HealthCheck[]>;
  readonly apply: (ctx: CordisContext, api: TApi) => void | Promise<void>;
}

// 3) packages/workbench-app/src/builtin-ui-registry.ts（仅 UI 装配层，复用真实 ModuleProps）
import type { ComponentType, ReactNode } from "react";
import type { ModuleProps } from "@huhu/workbench"; // packages/workbench/src/contributions.ts:11-23
export interface BuiltinUiModuleEntry {
  readonly id: string;
  readonly title: string;
  readonly keepAlive: ModuleKeepAlivePolicy;
  readonly dirtyCheck?: () => Promise<readonly { readonly label: string }[]>;
  /** 静态可分析字面量 import()，确保 Vite 稳定分包且渲染器零磁盘扫描 */
  readonly loadComponent: () => Promise<{ readonly default: ComponentType<ModuleProps> }>;
  readonly renderLoadError?: (error: unknown, retry: () => void) => ReactNode;
}
// 实例示意（plugins/safe/src/ui/index.tsx:8-27 具名导出 contributions，非 default 导出）：
// {
//   id: "safe",
//   title: "保险箱",
//   keepAlive: "on-demand",
//   loadComponent: async () => {
//     const { contributions } = await import("@huhu/plugin-safe/ui");
//     const entry = contributions.modules?.find((m) => m.id === "safe");
//     if (!entry) throw new Error("Builtin module 'safe' missing in @huhu/plugin-safe/ui");
//     return { default: entry.component };
//   },
// }
```

- **离线清单零漂移检查**：`scripts/check-plugin-manifests.mjs` 纯离线只读核对每个 `plugins/*/huhu-plugin.json` 的 `capabilities`、`commands`、`optionalDeps` 与源码声明一致（立即修复 `versioning` 漏写 `git.history`/`sync.preview.file` 及 `safe` 缺 UI 全局 `safe.lock` 命令注册，F31）。
- **静态可分析注册表**：在 `apps/engine/src/builtin-engine-registry.ts` 与 `packages/workbench-app/src/builtin-ui-registry.ts` 维护单一声明式清单，替代 7 处手工分散修改，并使 `electron.vite.config.ts` 的 `externalizeDeps.exclude` 与 `check-css-classes.mjs` 自动同步全部工作区插件（修复当前漏列 `mcp` 与 `mail-`/`mcp-` 前缀，F48）。
- **单插件闭环先验（M09）**：先以 1 个代表插件打通全闭环，覆盖命令、未读角标、首页卡片、设置页与后台连接（参 `workbench.tsx:67,88-98,231-264`）的**并发首次加载、加载失败重试、停用期间晚到加载丢弃、依赖顺序清理与注销彻底回收**，再推广至全部 10 插件。

---

## 四、全仓超大文件清单与分批拆解原则（精确 LF 口径 S，解决 M14 / F53）

**先在 Wave 1 末 / Wave 2 首拆前完成 `.oxfmtrc.json` `printWidth: 120` 格式重排并重算全仓行数基线**（Wave 5 仅收口门禁），再按状态所有权、公共接口、依赖方向与测试归属拆分（绝不只为压行数做机械切片）。全仓口径 S 下 **28 个 > 950 LF 文件（精确分桶：7 / 15 / 6）**全部列出如下：

1. **> 1,500 LF（7 个，Wave 3–4 首拆）**：`plugins/homecli/src/ui/HomecliModule.tsx`(3,019)、`packages/workbench/src/shell/shell.css`(2,785)、`plugins/notes/src/ui/notes.css`(2,083)、`plugins/ssh/src/engine/manager.ts`(1,848)、`plugins/mail/src/ui/MailModule.tsx`(1,804)、`plugins/tasks/src/engine/dispatch.ts`(1,649)、`plugins/homecli/src/engine/sessions.ts`(1,583)。
2. **1,100–1,500 LF（15 个，Wave 4 拆解）**：`plugins/tasks/src/engine/index.ts`(1,445)、`plugins/notes/src/ui/KnowledgeMemory.tsx`(1,389)、`plugins/homecli/src/ui/workbench-tools.css`(1,373)、`plugins/notes/src/ui/documents/DocumentSession.ts`(1,370)、`plugins/ssh/src/ui/SshModule.tsx`(1,359)、`plugins/mail/src/engine/message-cache.ts`(1,345)、`plugins/notes/src/ui/NotesModule.tsx`(1,317)、`plugins/ssh/src/engine/capabilities.ts`(1,317)、`plugins/tasks/src/ui/tasks.css`(1,271)、`plugins/tasks/src/ui/TasksModule.tsx`(1,268)、`plugins/ssh/src/engine/index.ts`(1,254)、`plugins/tasks/src/ui/TaskEditor.tsx`(1,200)、`plugins/homecli/src/engine/index.ts`(1,176)、`plugins/notes/src/engine/knowledge/recall.ts`(1,115)、`plugins/ssh/src/ui/workbench.css`(1,112)。
3. **951–1,099 LF（6 个，Wave 4 收尾）**：`plugins/ssh/src/ui/FilesPanel.tsx`(1,037)、`plugins/automations/src/engine/plan-service.ts`(1,033)、`plugins/versioning/src/engine/sync.ts`(1,025)、`plugins/mail/src/ui/mail.css`(995)、`apps/engine/src/boot.ts`(956)、`plugins/safe/src/ui/PersonalWorkspace.tsx`(951)；其余超过 450 LF TSX / 400 LF CSS / 500 LF TS 的文件按 120 列重排后新基线建只降不升的 ratchet 门禁，直至全仓归零。

---

## 五、构建、TypeScript、守护脚本与 CI 精准升级（解决 M14 / F54）

1. **构建与依赖**：
   - `scripts/workbench-vite-options.ts:19` 为 `babel({ plugins: [linguiMacro] })` 加精确 `include` 仅命中 `packages/editor/src/vendor/open-knowledge/`；
   - 统一 `packages/editor` 的 `lucide-react` 版本与移除误置 runtime 依赖 `shadcn@4.13.0`；合并重复 diff 实现为统一 Myers 核心；
   - `scripts/check-asar-contents.mjs` 纳入 `release.yml` 与 `preview-platforms.yml`，并**补充校验 `extraResources` 与共享块哈希**（K11）。
2. **TypeScript 全覆与端隔离**：
   - `tsconfig.base.json` 评估启用 `composite` / `incremental`；补齐根 `tsconfig.json` 覆盖 `tests/**`、`scripts/*.ts`、`playwright*.config.ts`、`vitest*.config.ts`；修正 `apps/desktop/tsconfig.json` 纳入 `test/`；为 `apps/server` 补 `typecheck`；各插件拆分 `tsconfig.engine.json`（纯 Node）与 `tsconfig.ui.json`（纯 DOM）。
3. **脚本审计与守护合并（绝不误删有用脚本，M14）**：
   - 严禁仅凭“未在 `package.json` 登记”删除脚本！须逐一核查工作流、文档与基准探针引用：**保留** `measure-notes-startup.mjs`、`trace-notes-startup.mjs`、`ssh-workbench-perf-probe.mjs`、`measure-homecli-workbench.mjs`、`measure-ssh-workbench.mjs`、`check-asar-contents.mjs` 等有效工具（按用途归类），仅删除经全仓与文档核实确无任何引用的过时草稿脚本。
   - 若合并 CSS/作者检查脚本提速 `pnpm lint`，**必须附带等价正反违规夹具测试**，证明对 stylelint、三层边界、OK 碰撞、颜色、生成漂移与 `scripts/check-homecli-terminal-boundary.mjs:35-52` 的拦截能力 100% 等价无漏检！
   - 针对性守护随对应波次前置落地（不在 Wave 5 末尾才拦跨层回归）。
4. **CI 矩阵精准优化（修正 F54）**：
   - 核实 `ci.yml:17-20,50-57` 中 `330 min` 为 Windows 超时上限，`knip` 与 `format` 已限定仅在 Linux 运行；
   - 进一步将 `pnpm lint` 与 `pnpm typecheck` 审慎评估单跑/跨平台差异保留，对齐 `ci.yml` 的 `macos-15` 至 `macos-26`（与 `release.yml` 一致）与统一三平台 Codex 夹具版本，并在独立 CI Runner 上按 E2E 域做 4 分片并行（每个 Runner 仍严格 `workers: 1`，并验收分片用例并集与失败汇总，完整保留三平台安装包与 Linux server 产物）。

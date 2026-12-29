# 04 跨插件统一 AI 执行契约与路由

直接依赖为 [C1.01](../../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/01-herdr-client-protocol-and-snapshot-projection.md)。界面对应[走查记录](../prototype-review.md)中的 C1，确认后再实现可见变化。

本票只交付有界单轮服务。现有定时提示词会打开交互会话，统一由 05 切换调用方与提供方。只在已确定未提交且允许重试时走备选，超时先 inspect，同键异参拒绝。取消沿用 signal，保留受控进程回收。

拟增定向入口 `pnpm exec vitest run plugins/homecli/test/ai-service.test.ts`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

规格：[spec.md](../spec.md#场景-1插件通过-homecliai-执行结构化提示词) · [design.md](../design.md#用法-1业务插件执行一次性结构化-ai-提示词如-pluginsmemory-提取记忆--睡眠综合)
共享上下文：[plan.md](../plan.md) · 本票产出直接解除 C3（`plugins/memory`）的全部 AI 调用上游阻塞。
交付：在 `@huhu/contracts` 冻结 `HomecliAiService` 契约，在 `plugins/homecli` 实现 `homecli.ai` 服务（无头受控执行、宽容 JSON + Zod 校验、幂等对账、主备兜底、统一 AI 路由设置）。随 05 一次替换现有交互接口，禁止建立临时别名。
边界：写入 `packages/contracts/src/homecli-ai.ts`、`packages/contracts/src/index.ts`、`plugins/homecli/src/engine/ai/*`、`plugins/homecli/src/engine/index.ts`；不删除 `plugins/notes` 旧代码（留给 C3 T01）。
当前代码指针：
- 已有：`plugins/homecli/src/engine/index.ts`（`homecli.promptSessions` L379–L423）、`plugins/homecli/src/engine/settings.ts`、`plugins/automations/src/engine/` 中引用 `homecli.promptSessions` 的计划执行器（观察于 `8a90cb28b`，2026-12-27）
- 拟新增：`packages/contracts/src/homecli-ai.ts`、`plugins/homecli/src/engine/ai/{ai-service,ai-routing,json-repair}.ts`

## 实施要点
- `packages/contracts/src/homecli-ai.ts` 定义：
  - `AiProfile = "fast" | "utility" | "primary"`、`AiCliTargetSelection = { machineId?: string; provider: AgentId; model?: string; effort?: string }`（与 HomeCLI 设置页共用同一套选择器结构，供各插件设置页复选默认 AI CLI）；
  - `HomecliAiService`：`completeText(req)`、`completeStructured<T>(req)`（强制传入 `workingDirectory` 并校验落于 Vault `.huhu/<plugin-id>/` 合法持久化目录内，支持可选 `targetOverride` 覆盖默认 AI CLI）、`inspect(operationRef)`、`health()`、`getRouting()`、`updateRouting(patch)`、`listAvailableTargets()`；
  - 结构化失败枚举：`unavailable | timeout | cancelled | schema | provider_error | budget` 及 `retryable: boolean`。
- `ai-service.ts`：
  - **严格仅通过 AI CLI + `herdr-core` 受控驱动执行**（Claude Code / Codex / Pi / AGY 无头隔离模式，只读沙箱、禁止工具写文件，**绝不引入直连外部 LLM HTTP API 旁路**）；对 `profile: "fast" / "utility"` 支持温热隔离只读会话复用压低冷启动延迟，并支持 `operationRef` 幂等回执缓存与结果对账；
  - 当 `profile: "utility"` 未配置或已确认未提交、可重试且 `fallbackToPrimary: true` 时，自动记录故障健康态并用 `primary` 目标重试一次；
  - `json-repair.ts` 宽容剥离 Markdown 代码围栏与前后闲聊后解析 JSON，强制通过调用方 Zod `schema` 校验，并扫描脱敏防止凭据泄漏；
  - `AbortSignal` 或 `timeoutMs` 触发时立即请求取消，核对终止与原操作结果。未知先查，禁止切主目标或换键。单轮不注入协作模式，不登记主题，不采集自身输出。
- 对照 `workbench-plans.ts` 的既有动作，只读文本或结构化结果属于单轮能力，不能用其替换“在所选工作区启动 Agent”的交付结果。

## 验收

- [ ] 在[统一调用路径](../design.md#统一调用路径)记录所有档位的目标与执行次数。每个真实请求都由同一适配层经官方 `hc` 交给 Core。缺少 hc 时不直接创建 AI CLI，也不切换 HTTP 提供方。
- [ ] `completeStructured` 对包含 Markdown 围栏的合法 JSON 返回强类型 `ok: true`；对缺字段或脏输出返回 `{ ok: false, reason: "schema", retryable: false }`。
- [ ] 以相同 `operationRef` 重发请求时复用已完成的原回执，底层执行次数严格等于 1。
- [ ] `utility` 未配置或已证未提交且允许重试时，显式启用兜底才可换 `primary` 一次。模拟 403、取消或未知结果时禁止换目标，`health()` 给出脱敏原因，C3 不推进游标。
- [ ] `timeoutMs` 或 `AbortSignal` 触发后，能终止的受控夹具 500ms 内退出并返回原因。另验失联、无法证实终止和完成回执迟到，按同一 `operationRef` 核对且无第二次执行。
- [ ] 单轮不创建分栏会话、共享主题或下派 worker。停用、切库和回收后不能取错上一次输出。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run plugins/homecli/test/ai-service.test.ts`、`pnpm exec vitest run plugins/homecli/test/json-repair.test.ts`。

# 03 Alma 级长期记忆形成管线（经 `homecli.ai`）

直接依赖为 [C3.02](../../2026-12-27-standalone-long-term-memory-plugin/tasks/02-memory-plugin-layered-storage-and-vectorless-search.md)、[C1.02](../../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/02-transcript-linesback-status-arbitration-and-reliable-submit.md)、[C1.04](../../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/04-unified-ai-execution-service-contract.md)。

C1.02 提供授权历史，C1.04 提供结构化执行。回执和来源游标绑定，403 不跳过，恢复仅补一次，不把未确认的 Agent 文本记成用户偏好。

拟新增定向入口 `pnpm exec vitest run plugins/memory/test/formation.test.ts`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

规格：[spec.md](../spec.md#场景-2长期记忆形成闭环经-homecliai-提取去重时间锚点与零静默失忆) · [design.md](../design.md#用法-2pluginsmemory-内部调用-c1-homecliai零自建-llm-http)
共享上下文：[plan.md](../plan.md) · 参考源码 `D:\Document\code\alma` (`df7b74cbd`) `server-go/internal/memories/{extract,extracthealth}.go`、`electron/memory-chronology.ts`
交付：实现完全通过 C1 `homecli.ai` 驱动的长期记忆形成闭环（多源增量采集、语种锁定、单次提取、两阶段去重、删除二次审核、人物档案分流、临时记忆清理、时间锚点与主权防污染、零静默失忆游标与故障健康态）。
边界：独占写入 `plugins/memory/src/engine/formation.ts`、`plugins/memory/src/engine/extract-health.ts` 及相关单测；严禁引入任何独立 HTTP LLM 客户端。
当前代码指针：
- 依赖契约：`packages/contracts/src/homecli-ai.ts`（由 C1 T04 提供）、`plugins/memory/src/shared/chronology.ts`（由本 Change T02 提供）
- 拟新增：`plugins/memory/src/engine/{formation,language-lock,extract-health}.ts`

## 实施要点
- **多源增量采集**：统一读取 HomeCLI 原生会话增量轮次（基于 `memory_extract_cursors` 的 `last_offset` + 256B 指纹）、Tasks 结案交付摘要以及 `huhu memory ingest` 显式输入；按[来源规则](../spec.md#协作来源与人工结案)在截取、语言判断与模型调用前过滤，再对会话默认截取最近 4 条有效消息（至少 2 条，剔除 compaction summary 假用户消息）。
- **语种锁定（`language-lock.ts`）**：剥离三重反引号代码块与含 `/ \ . _ ~ = $ @ { } < > [ ] | #` 的路径/URL/标识符后按 `cjk >= 4 && cjk * 4 >= latin` 判定；本轮无自然语言词时三级回退「整段会话用户消息 → 存量记忆多数语种」，在 Prompt 末尾用明确语种名硬锁定。
- **提取、分流、去重与审核**：
  - 全部 AI 推理调用 `homecli.ai.completeStructured(..., { workingDirectory: "<vault>/.huhu/memory", targetOverride: settings.defaultAiCli, profile: "utility", fallbackToPrimary: true })`（严格走 AI CLI / `herdr-core`，工作目录隔离在 `.huhu/memory/`）；
  - `PERSON:<name>: <fact>` 直接路由追加至 `.huhu/memory/people/<name>.md`；
  - `DELETE` 先搜 Top-10 候选（`threshold=0`），再由 `homecli.ai` 精确返回待删 1-based 序号并软归档；
  - `ADD` 先查 `memory_tombstones` 防复活，再走两阶段去重（Top-5 宽阈值 `0.3` 或 `words-rank` → `homecli.ai` 判同义/子集/噪声复述），写入时固化 `originAnchors`；
  - 每次提取后捞取 Top-20 相关 `temporary` 记忆交 `homecli.ai` 结合当前本地时间保守清理过期项；
  - 后台派发/转述内容强制带 `WRITTEN_BY_AGENT` 主权防污染提示，禁止将代理自定措辞存为用户偏好。
- **零静默失忆铁律（`extract-health.ts`）**：`homecli.ai` 失败绝不推进 `memory_extract_cursors`；不可重试错误（如 401/403/配置缺失）立即在 `memory_extract_health` 告警，可重试错误连败 3 次告警，URL 中的查询参数强制脱敏；恢复成功后自动清零告警。

## 验收
- [ ] `plugins/memory` 内零 `fetch` LLM 聊天端点代码，全部 AI 提取、判重、删审与临时清理均通过 `homecli.ai` 契约调用。
- [ ] 纯英文报错堆栈 + 文件路径夹杂中文历史会话时，语种锁定仍稳定输出中文记忆；`PERSON:` 事实写入 `people/<name>.md` 而非 `memories` 表；命中 `memory_tombstones` 的已遗忘事实被拦截。
- [ ] 模拟 `homecli.ai` 连续报错 403 时，游标保持原偏移、`extract_health` 立即上报脱敏故障（不含 `?key=...`）；恢复后重跑成功提取并推进游标、清除告警（PM-474/549 回归）。
- [ ] 两阶段去重测试验证“语义相同但措辞不同”和“已有记忆子集”被准确判重跳过，而“同文不同日期锚点”不被误去重。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run plugins/memory/test/formation.test.ts`、`plugins/memory/test/language-lock.test.ts`、`plugins/memory/test/extract-health.test.ts`。

## 协作污染反例

- [ ] 用 AGY 把回告记作 `USER_INPUT`、Codex 把派发记作 user 的样本，以及旧摘要、自动注入 Skill、审批内容、内置提取会话和真实用户同句对照。核对 AI 请求、落库、索引和导出，不能靠生成后清理。
- [ ] 自建事件样本覆盖 worker 完成、Lead 验收、人工完成后 7 秒撤销、同事件重放、重启后过窗再读及提取失败补跑。只有最终仍有效且授权的结案摘要消费一次。真实订阅由 C4.05 验收。扩展拟增的 `plugins/memory/test/formation.test.ts`。

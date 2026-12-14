# M7a 知识计划与有界模型调用验收

未验证。2026-11-30 按 Issue 新正文重排后的票据，尚未实施。实施后在此记录候选版本、输入、实际结果与未运行项。[实施票](../tasks/M07a-knowledge-plans.md)

## 实施记录

状态 — 实施完成，待 Lead 验收。

- 实现提交 — `825f51e8fc4a3c1a23a5b96af3934e111cbc7421`。
- 复用 Automations 的来源服务、周期计划、修订 CAS、发生日志及关闭流程。知识提取、整理、Wiki 和索引是同一目录中的计划。首次配置模型或显式运行知识任务时登记默认暂停计划。Notes 和自动化中心共用 `planId/revision`。暂停中的手动运行记录 `manual` 发生，相同意图只受理一次。计划变化、显式取消、Notes 停用和 Vault 关闭由发生信号取消在途工作。删除状态持久，重启不会补建。
- 来源登记及追踪到的修改先保存工作意图，再唤醒可用的已启用计划。Notes 沿现有调度服务串行处理。关闭 Automations 时，`knowledge.jobs.run` 返回 `blocked` / `scheduler-unavailable`，手动记忆照常工作。模型未配置时返回 `blocked` / `model-unconfigured`。只处理已接纳且明确允许对应阶段和模型用途的材料，提交时再校验计划、配置和文件修订。
- 邮件与 Notes 共用 Huhu 模型端点和传输。生成和嵌入各自校验请求及结果，限定阶段与单次期限、输入和输出 token、尝试次数及响应体积。拒绝重定向、截断、异常结束、用量不符和无效 schema。配置和密钥复用 `ModuleCredentials`。M6 使用 `registerKnowledgeJobs(...).model.embeddingConfig()` 取得模型名、维度和配置修订，再通过 `model.run()` 使用同一个有界适配器。
- Notes 设置及手动运行使用已确认的知识整理入口，计划详情进入同一自动化中心。模型产出经过原句校验后进入暂存，M7b 接续整理接纳，M9a 接续 Wiki 发布。[复用台账](../../../../../../../../docs/upstream/ledger.md)

以下命令均持 `/home/wta/projects/huhu/temp/dev/verify.lock` 串行运行。日志在主检出 `temp/dev/2026-11-29-issue-18-knowledge-memory/M04-unified-read-memory/`。

- `volta run --node 24.22.1 pnpm exec vitest run plugins/notes/test/knowledge-jobs.engine.test.ts` — 2 通过，使用真实 Engine 和回环假模型。覆盖同一暂停计划的改期与手动幂等、取消、运行中暂停及删除、Vault 切换、重启防复活、停用降级，以及丢失唤醒后只追补启用的索引计划。
- `volta run --node 24.22.1 pnpm exec vitest run plugins/notes/test/knowledge-model.test.ts` — 10 通过，覆盖独立生成和嵌入请求、截断、用量、响应限额、重定向、阶段期限、重试及信号释放。
- `volta run --node 24.22.1 pnpm exec vitest run plugins/automations/test/periodic-plans.test.ts` — 1 通过。
- `volta run --node 24.22.1 pnpm exec vitest run plugins/mail/test/ai-settings-engine.test.ts` — 1 通过，覆盖邮件共享传输、凭据、重启和恢复。
- `volta run --node 24.22.1 pnpm --filter <包名> run typecheck` — `@huhu/contracts`、`@huhu/kernel`、`@huhu/engine`、`@huhu/workbench`、`@huhu/plugin-automations`、`@huhu/plugin-mail`、`@huhu/plugin-notes` 均通过。
- Lead 运行 [knowledge-plans.spec.ts](../../../../../../../../tests/e2e/knowledge/knowledge-plans.spec.ts) 的 `M07a 暂停的知识整理从知识库运行一次并在自动化中心删除`。实际模型服务、Windows/macOS、release、真实 SSH/密钥及远程 HC 未验证（用户自测）。

### 第二轮审查补充

`b2e932d6` 将唯一合规材料超出默认预算的发生记录为 `blocked / MATERIAL_BUDGET`。记忆面板显示预算原因，超预算时不调用模型，也不推进来源断点。在 Linux 持锁运行 `pnpm exec vitest run plugins/notes/test/knowledge-jobs.engine.test.ts`，3 例通过。9 KiB 量级的来源默认受阻，显式提高预算后模型收到材料并正常提交无候选结果。 [审查记录](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/review/t245-review02.md#L66) · [M8 运行记录](M08-time-forget-restore.md)

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：计划与适配器单测在全量 Vitest（`c12-vitest.log`）通过，`tests/e2e/knowledge/knowledge-plans.spec.ts`（`c2-e2e-knowledge-3.log`）与 `tests/e2e/workflows/automation-center.spec.ts`（`c2-e2e-workflows-1.log`）通过，Notes 无私有定时器（`pnpm lint` 调度规则门禁 0 错误，`c12-static.log`）。真实外部模型服务为未验证（用户自测）。

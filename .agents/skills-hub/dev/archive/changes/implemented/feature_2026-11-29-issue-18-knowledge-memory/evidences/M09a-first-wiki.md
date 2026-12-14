# M9a 首条 Wiki 闭环验收

未验证。2026-11-30 按 Issue 新正文重排后的票据，尚未实施。实施后在此记录候选版本、输入、实际结果与未运行项。[实施票](../tasks/M09a-first-wiki.md)

## 实施记录

状态 — 实施完成，待 Lead 验收。

- 实现提交 — `03dcd98c837e4e7bfba6b597b5f200fd8bbfe30f`。本次同时修正 M4 的对账失败新鲜度和 Markdown 小节分页，M3 首页 MCP 主体修复另见对应报告。
- Wiki 使用既有 Notes 来源、知识模型、Automations 发生及发布器。冻结 scope、许可、修订、文本字节和集合成员。分批提取各自的候选并核对原句，再通过有界 Resolver、Analyzer 和单一 Organizer 整理。明确展示最近尝试、最后成功和覆盖计数。生成区与人工区分开，目标文件受版本比较和发布 fence 保护。
- 原文与三个知识阶段共享同一 Vault 内容根。Wiki 按确切修订和字节定位原句，撤权与删除代次在读取时复核。源改动和新文件使旧集合待重核，按允许的修订回退原文。已验证相同材料的副本不替代撤回的原始根。
- 知识库加入 Wiki 首页、页面、构建状态和来源侧栏。来源侧栏复用 U03 只读顶部属性面板。正文继续走 Notes 编辑器与已有草稿会话。版本比较呈现共同底稿、人工改动和最新生成内容。
- 固定上游来源为 Knowledge Wiki `4a4224bdf0e9cfb3332167b69c90457403813625`，保留 M0 冻结文本和常量。工作台实现依据 Huhu `9779354c80abc791e6908f9213cff149252d6a40`，已确认原型指纹 `a6d49fdd799b6f52ae6e5ebfcbd456c99830b9ce77d8377ffb90d84b483a327a`。[复用台账](../../../../../../../../docs/upstream/ledger.md)

### 已运行的验证

所有命令使用 `/home/wta/projects/huhu/temp/dev/verify.lock` 串行执行，原始日志在主检出 `temp/dev/2026-11-29-issue-18-knowledge-memory/M09a-first-wiki/`。

- `volta run --node 24.22.1 pnpm exec vitest run plugins/notes/test/knowledge-wiki.engine.test.ts` — 2 例通过。真实 Engine 与回环假模型覆盖首次三份 md/txt、原句和属性、覆盖计算、无模型原文、过期和增量、撤回单根、原始来源副本、新旧主题、不可用修订、构建取消，以及新增来源、人工保存、移动来源范围、撤权和遗忘的并发校验。结构和引文校验与人工语义复核分开。
- `volta run --node 24.22.1 pnpm exec vitest run plugins/notes/test/knowledge-recall.engine.test.ts` — 4 例通过，含对账失败返回 unknown/partial、按小节读取和小节游标绑定。
- `volta run --node 24.22.1 pnpm exec vitest run plugins/notes/test/knowledge-authorization.engine.test.ts` — 2 例通过，含真实 MCP 凭据下两处首页代理及撤权。
- `volta run --node 24.22.1 pnpm exec vitest run packages/kernel/test/knowledge-access.test.ts` — 3 例通过，覆盖受管资源读取和撤权。
- `volta run --node 24.22.1 pnpm --filter <包名> run typecheck` — `@huhu/contracts`、`@huhu/kernel`、`@huhu/editor`、`@huhu/plugin-notes`、`@huhu/engine` 通过。

### 未运行的验证

- Lead 运行 [wiki-first-build.spec.ts](../../../../../../../../tests/e2e/knowledge/wiki-first-build.spec.ts) 的 `M09a Wiki 构建可查看准确来源并保留并发编辑草稿`。该用例验证真实 Linux Electron 的页面交互和未保存草稿。
- 模型实际输出的事实准确度留待独立复核。全量套件、构建、包内行为、Windows/macOS、release、真实 SSH/密钥与远程 HC 未验证（用户自测）。Wiki 全库规模、回滚与同步按 M9b 验收。

### Modern Web Guidance

- 构建进度使用有名称的原生 `progress`。有已知输入数时显示实际处理量，准备中使用不确定进度，状态通过 `role="status"` 更新。
- 来源选择与引用列表使用原生 `details` / `summary`，导航与撤回使用可键盘操作的按钮，目录复用已具语义的 `DataTable`。

### 第五批整合复查

- 状态 — 实施完成，待 Lead 复跑。修复提交 `493ad33a`。
- `main@7eff73d3` 的 `e2e-5-22.log` 在 `wiki-first-build.spec.ts:56` 记录 `notes.save` 返回 `NOT_FOUND`。M9b 后仍能用真实 Engine 复现，定向探针 `task07-wiki-red.log` 同样在保存已登记原件时返回 `NOT_FOUND`。
- Vault 原件登记后的路径规则现在允许本机桌面所有者精确保存该文件。通用目录写入继续受控。保存后本机可读新文件版本，来源的知识许可仍绑定已获准的 hash。引擎回归确认旧引用失效，重新授权后正确编译新主题。保存触发的后台对账结束后，lint 仍报告相同的修订不可用原因。Kernel 回归确认已有授权的 Web 主体在 hash 不符时仍无法读通用 Vault 正文。
- 复用现有 Wiki 单文件编辑、来源规则与 Notes CAS 保存。此次无新增上游移植。
- 在共享验证锁内以 `volta run --node 24.22.1 pnpm exec vitest run <文件>` 逐一验证 `plugins/notes/test/knowledge-wiki.engine.test.ts`、`packages/kernel/test/knowledge-access.test.ts` 和 `plugins/notes/test/knowledge-authorization.engine.test.ts`。依次通过 6、3、2 例。`volta run --node 24.22.1 pnpm --filter <包名> run typecheck` 核对 `@huhu/kernel`、`@huhu/plugin-notes`，均退出 0。原始日志在本票既有目录下的 `task07-*.log`。
- 待 Lead 复跑 `tests/e2e/knowledge/wiki-first-build.spec.ts`「M09a Wiki 构建可查看准确来源并保留并发编辑草稿」。原有三份来源覆盖、侧栏引用和草稿断言均保留。本轮 worker 未运行 Electron E2E、全量验证、构建或发布打包。Windows/macOS、真实 SSH/密钥和远程 HC 未验证（用户自测）。

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：Wiki 首次构建单测在全量 Vitest（`c12-vitest.log`）通过；`tests/e2e/knowledge/wiki-first-build.spec.ts`（`c2-e2e-knowledge-4.log`）、`tests/e2e/knowledge/editor-s3-properties.spec.ts`（`c2-e2e-knowledge-2.log`）与 `ux-matrix` 知识库 18/18（`c12-e2e-u09-1.log`）通过。真实外部模型编译质量与 Windows/macOS 为未验证（用户自测）。

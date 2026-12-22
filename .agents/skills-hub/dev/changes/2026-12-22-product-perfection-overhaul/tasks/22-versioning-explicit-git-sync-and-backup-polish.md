# 22 版本与备份：K02 显式 Git 同步预览勾选、受控历史还原与文件拆解

规格：[spec.md](../spec.md) 第一、二节、[decisions.md](../decisions.md) D-02（K02 明确剥离默认扩权）、[plugin-experience-blueprint.md](../plugin-experience-blueprint.md) 第一节 B5 与第二节第 11 条（K02/M08/F31）、[architecture-and-code-audit.md](../architecture-and-code-audit.md) 第四节。
共享上下文：[plan.md](../plan.md) 共享上下文（**K02 绝对安全红线：维持默认不自动上传 `.huhu/ledger/` 与 `.huhu/mcp/`，老用户升级绝不静默外发财务或服务配置**）。
影响关系：在零扩大默认外发前提下，交付用户显式预览与逐项勾选的扩展 Git 同步能力，补齐受控文件历史还原、遗忘墓碑拦截、数据包导出/导入交互与 `sync.ts`（1,025 LF）拆解。
交付：
1. **显式 Git 同步范围预览与勾选（K02/B5）**：默认维持 `includeLedgerRecords=false`、`includeLedgerAttachments=false`、`includeMcpPortable=false`；同步预览清晰展示目标远端、即将推送的文件清单与明确跳过原因；账本正文与账本附件分开勾选；MCP 同步消费 [09](09-mcp-redacted-stderr-policy-and-reauth.md) 的可移植脱敏导出接口，严格剔除 `cwd`、本机命令路径、含秘密参数、本机授权、密钥、令牌和工具开放决定（换机必须重新授权）；始终排除 `.huhu/local/`、`.huhu/runtime/`、`.huhu/cache/`；取消同步完整复原先前范围与未勾选状态。
2. **受控文件历史还原与冲突合并（M08）**：严守 `VersioningModule.tsx:195-278` 与 `engine/index.ts:42-66` 权限与范围边界（`vault.indexEntries` 可见性不自动授予恢复权限、不覆盖运行态日志、保留目标版本校验、任务关系保护、二进制不可合并、冲突取消后重读原版本、遗忘墓碑显式拒绝还原）；Git 工作区补“放弃未暂存更改”与多行提交说明；冲突合并页升级为行号 + 词级差异 + 批处理视图；消除重复 `buildDiffRows`、优化 Shadow Git 分页（`--max-count=50`）与统一线性 Myers diff3。
3. **数据包导出/导入 UI 与拆解**：换用 `@huhu/ui` `PageHead`/`PageLayout`，清理 `.version-v9` 与误用 `.hu-overdue`；接入 `dot-progress` 真实字节进度（消费 `10` 流式 `importPackage` 与 `18` 动效原语），明确导出排除 `PlanDatabase` 且导入遇同名目标拒绝覆盖；按所有权拆解 `sync.ts`(1,025 LF) 与 `VersioningModule.tsx`(916 LF)。
直接依赖：[03](03-shared-ui-primitives-and-css-baseline.md) 的 `git-history` 迁出；[09](09-mcp-redacted-stderr-policy-and-reauth.md) 的 MCP 可移植字段脱敏导出契约；[10](10-engine-vault-and-transport-hardening.md) 的流式 `importPackage`；[11](11-builtin-plugin-registry-and-format-baseline.md) 的清单修复与 120 列基线；[15](15-design-system-v2-themes-and-typography.md) 的 Design System v2；[18](18-command-palette-q2a-dynamic-island-and-motion.md) 的 `dot-progress` 原语。**体验放行前提**：须待用户最终确认本 Change 与固定原型版本。
边界：唯一写入者覆盖 `plugins/versioning/**` 与合并后的统一 Myers diff 核心模块；严禁把账本或 MCP 默认加入 `HUHU_INCLUDE` 或绕过 `tombstone` 遗忘检查。
体验依据：离线确认原型 SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`——Versioning & Backup（`views-ops.js` `renderVersioningView`、`app.js` `ver-*`，见 [prototype-review.md](../prototype-review.md)）。
当前代码指针：`plugins/versioning/src/engine/sync.ts:78-97,117-127,628-677`（1,025 LF）、`plugins/versioning/src/engine/index.ts:42-66`、`plugins/versioning/src/ui/VersioningModule.tsx:195-278`（916 LF）、`plugins/versioning/huhu-plugin.json`。

## 实施要点
- 任何老资料库在未显式勾选前执行 Git 同步，断言推送范围 100% 不包含 `.huhu/ledger/` 与 `.huhu/mcp/`；勾选 MCP 后断言推送内容绝不含 `cwd`/命令路径/秘密/本地授权。
- 历史还原遇到并发修改冲突后点击取消，必须回读验证工作区原版本字节未变化。

## 验收
- [ ] 默认配置下执行 Git 同步绝不纳入账本与 MCP；显式勾选账本正文/附件与 MCP 后，预览准确展示目标远端、纳入项与跳过的本机字段/秘密，取消后复原原范围；由 `plugins/versioning` 单测及拟新增 Playwright spec 验证。
- [ ] 受控历史还原拦截遗忘墓碑、拒绝覆盖运行日志与二进制误合并、冲突取消后回读原版本不变；数据包导出排除 `PlanDatabase` 且导入遇同名目录拒绝覆盖（带 `dot-progress` 真实字节进度）；由单测与 E2E spec 验证。
- [ ] `sync.ts`(1,025 LF) 与 `VersioningModule.tsx`(916 LF) 拆解完成，重复 `buildDiffRows` 与历史错类清除，Shadow Git 分页单测全绿。

## 验证入口
- 实施者逐文件运行 `pnpm exec vitest run plugins/versioning/test/<文件>`；提交 E2E spec 名单交 Lead 串行执行。

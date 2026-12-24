# 派发任务（A09 第 2 轮精准收口）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gn`
- task — `task12.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report12.md`
- 复审报告 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report02.md`（请逐条完整阅读）
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`（分支 `feat/a09-mcp-stderr-policy-reauth`，当前 HEAD `2ca3e02b45a9b2d5e3434ef624379726a544f8ee`）

## 目标

一次性精准关闭 `t1gs/report02.md` 仅剩的 **2 处行为缺陷 + 1 处测试补强**，不改动已核实通过的其他路径（B1、M2、M4、M5、m1、A22 可移植导出、`workbench.tsx` 与 E2E 等）。

## 严格写入范围

仅限于 `plugins/mcp/src/engine/{store.ts,credentials.ts,runtime.ts,index.ts}`（按需最小改动）及 `plugins/mcp/test/**`。严禁改动插件外文件、锁文件或 Change 文档。

## 三项精准修复要求

1. **Blocker — 隔离行存在时的凭据安全保护（M3 收口）**：
   - 在 `store.ts` 与 `credentials.ts`：
     - 隔离行提取 ID 时严禁将空字符串/空白串视为有效 ID；
     - 只要存在任何无法确认完整归属的隔离行（包括空 ID、缺失 ID 或与已有凭据定义归属不一致），或直接更稳妥地：**凡存在隔离行（`rejectedCount > 0`）即暂停删除孤立凭据定义/回收材料（同时保留有效来源的正常恢复流程与可写操作）**，并把隔离行上仍可提取的凭据引用纳入保护集合，防止外部误编辑把来源 ID 损坏为空串/缺失/错值后重开库误删用户绑定凭据。
   - 在 `plugins/mcp/test/mcp-sources.test.ts` 使用真实测试凭据宿主（credential host）补齐回归：覆盖已绑定凭据的来源 `id` 损坏为空字符串、缺失、以及与凭据定义不一致三种情况，重开插件/库后验证原凭据未被删除、其他正常来源仍可正常写入、手工修复坏行后原绑定完整读回。
2. **Major — 精确资源与模板重叠时的发现期撤权一致性（M1 收口）**：
   - 在 `plugins/mcp/src/engine/runtime.ts`：让冷发现等待期间的撤权检查与最终路由（`724–729`）使用完全一致的条目身份和**精确资源优先**规则（不能用 `some(...)` 让仍开放的模板掩盖已撤下的精确资源）。
   - 在 `plugins/mcp/test/mcp-sources.test.ts` 使用已有的精确资源 + 模板重叠夹具（`fixture://note/1` 与 `fixture://note/{id}`）：挂起冷发现、仅撤下精确项而保留模板、再恢复精确项开放，断言在释放发现前原请求已按 `not-exposed` 结束，释放后原 URI 的实际 read 日志次数为 0，且同源另一请求仍可正常完成。
3. **Windows 批处理特殊字符实测补强（N2 收口）**：
   - 在 `plugins/mcp/test/mcp-sources.test.ts` 或 `stdio.test.ts` 增加只记录实收 `argv` 的 `.cmd` 夹具测试，核对含空格、`&`、引号、`%`、`^` 的独立参数原值无损透传且无命令注入。

## 验证与提交

- 在互斥锁内串行逐文件运行全部改动涉及的 `plugins/mcp/test/<文件>`，并运行定向 `oxfmt --write`、`oxlint -c oxlint.json`（0 诊断）。
- 严禁运行 E2E、全量测试、构建、typecheck、knip。
- 在 `wt-slot-1` 追加新 commit（不 amend/rebase），确保工作区干净、`git diff --check` 通过。
- 原子写入回执到 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report12.md`，末尾保留空的 `## Lead 验收`。

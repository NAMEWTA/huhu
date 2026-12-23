# Task 14 — A11 独立只读差异审查（`feat/a11-builtin-registry-and-boot-split`）

- **角色**：独立 Diff 审查者（只读，严禁修改任何仓库文件或运行构建/全量测试，GPT `gpt-6.3-astra` `high`）
- **审查目标**：工作树 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1`，提交范围 `8087068201d5e5eab9fe4d6e467f7732ccc20293..309eb5c355f487ba59404b94e3717aa80c6a3b32`（共 24 文件）
- **实施回执参考**：`D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1gn/report14.md`
- **规格对照**：`.agents/skills-hub/dev/changes/2026-12-22-product-perfection-overhaul/tasks/11-builtin-plugin-registry-and-format-baseline.md` 与 `architecture-and-code-audit.md` 第 2–4 节
- **审查报告路径**：`D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1gm/report14.md`

## 重点核查清单
1. **分层边界与 K12**：
   - `packages/contracts/src/builtin-plugin-meta.ts` 是否严格零 React、零 Node、零插件实现导入？`package.json` 导出与 `packages/contracts/src/index.ts` 是否干净一致？
   - `packages/kernel`（尤其 `permissions.ts` 与外部插件独立进程隔离/摘要信任）是否零改动且无循环依赖？
2. **Engine `boot.ts` 拆解与启动/回滚/锁序不变量（K09/A10）**：
   - 核查 `boot.ts` 及全部 7 个新拆分文件（`builtin-engine-registry.ts`, `boot-gateway.ts`, `boot-health.ts`, `boot-home-summary.ts`, `boot-package-hooks.ts`, `boot-transport.ts`, `boot-vault.ts`）：
     - `onStop` / `defer` 倒序回滚顺序、异常聚合与 `Vault.close()` 锁序是否 100% 保留？
     - 内置插件启动顺序、首页卡片顺序、备份嵌套锁序（Ledger → Safe → Mail）、`validateStaging` 顺序与 `health` 检查是否零漂移？
     - 外部插件是否在私有监听就绪后才启动？`safeRef` / `planRuntime` 是否绑定单次 `boot` 实例无跨实例串扰？
     - `apps/engine/test/engine.test.ts` 对 `ACC-SY-08` 的修改是否合理且未削弱断言？
3. **UI 登记表与单插件闭环（M09）**：
   - `packages/workbench-app/src/builtin-ui-registry.ts` 与 `workbench.tsx`：10 个字面量 `import()` 是否静态可分析（满足 A14 懒分包前提）？缺项是否抛明确错进入 `renderLoadError` 重试？
   - `builtin-ui-lifecycle.test.tsx` 是否真实验证并发首载合并、失败重试、停用后迟到结果（含成功与失败）丢弃、依赖逆序清理与注销回收（零悬空监听/通知）？
   - `workbench.tsx` 改造是否保持现有命令离场检查、未读角标、SSH 停用时可撤销授权与 `TaskQuickDraftConnection`/`LedgerDeletionConnection` 行为？
4. **离线清单与自动同步脚本（F31/F48）**：
   - `scripts/check-plugin-manifests.mjs` 是否纯离线只读且不会产生副作用、不漏检能力/命令/模块/设置页/卡片/依赖/默认启用/激活模式？
   - 4 个 `huhu-plugin.json` 的增删改动（尤其 `notes` 移除 `notes.openDaily` 命令、`versioning` 补 `git.history`/`sync.preview.file`）是否准确？
   - `apps/desktop/electron.vite.config.ts` 与 `scripts/check-css-classes.mjs` 是否从共享元数据派生且无构建/类型隐患（注意 `electron.vite.config.ts` 加载 TS/JS 路径与 `pnpm typecheck` 兼容性！）？
   - `apps/engine/test/plugin-manifests.test.mjs` 的 12 组负向夹具是否确实会经真实校验逻辑返回非零错误而非自测假通过？
5. **非目标项与零兼容**：未改动 `.oxfmtrc.json`，无多余格式重排，无兼容垫片或冗余代码。

## 输出要求
在 `report14.md` 给出明确结论：**`APPROVE`** 或 **`REQUEST_CHANGES`**，将问题分为 **Blocking**（阻塞合并，附精确文件:行号与复现/推理证据）与 **Non-blocking**（改进建议），并在报告末尾注明只读核查范围与真实执行的只读命令。

# Task 02 · 修复 mo10 独立审查缺陷（t26b/report01 第三节第 1–6、8 项）

- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端：`t26c`（`codex-mo08-shell-fix`，继续在 `wave-motion` 工作）
- 工作区：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`（分支 `feat/wave-motion`，当前提交 `874ccde9`）
- 派发单：`t26c/task02.md`
- 回执：`t26c/report02.md`（完成后原子写入）

## 任务目标

修复 `t26b/report01.md` 第三节（`mo10`）中除第 7 项（通知清已读 `CollapsibleRow`，待 `feat/wave-motion-adopt` 合入后接共享原语）外的全部 **1 项 P1 + 6 项 P2（第 1、2、3、4、5、6、8 项）**，在 `feat/wave-motion` 上提交一次干净修复。

> **重要隔离边界**：**不要修改 `packages/ui/*`**（`feat/wave-motion-adopt` 正同步收尾共享原语），所有修复仅在 `plugins/ssh/*`、`plugins/homecli/*`、`plugins/versioning/*`、`packages/workbench/*` 及对应 `tests/e2e/*` 内完成。

## 逐项必须修复清单（详见 `t26b/report01.md` 第三节）

1. **[P1 · 1 · Versioning `GitAuthPanel` 清除认证确认固定打开时的 `remote` 与 `revision`]**
   - 位置参考：`plugins/versioning/src/ui/sync/GitAuthPanel.tsx:14,17,19,65,86`、`plugins/versioning/src/ui/useCall.ts:9,15`。
   - 要求：打开「清除认证」确认弹窗时把状态从布尔值改为快照 `{ remote, revision }`，提交必须传打开确认时冻结的 `remote` 和 `expectedRevision`（绝不读取刷新后的 `current.revision`）；若目标凭据已变化或提交返回版本冲突，停留在明确提示并禁用继续复用旧确认提交，引导用户关闭弹窗重新核对后再确认。补齐回归单测。

2. **[P2 · 2 · 05 居中表单草稿保留与遮罩关闭 `dismissOnBackdrop`]**
   - 位置参考：`plugins/ssh/src/ui/SshModule.tsx:941`、`HostEditorDialog.tsx:689`、`ForwardingPanel.tsx:78,105,404`；`plugins/homecli/src/ui/HomecliModule.tsx:1118,1575,1599`、`HcMachinesDialog.tsx:319,379`、`AgentEnvironmentSettings.tsx:103,140`；`packages/workbench/src/gateway/ToolPolicyCatalog.tsx:55,65`。
   - 要求：
     - 将上述 05 新建入口的非敏感新建草稿保存在弹窗组件生命周期之外（关闭、Esc 或点遮罩收起后再重开恢复原草稿，成功提交后清空草稿，不保留密码/密钥等敏感凭据字段）；
     - 为上述 05 新建与网关工具筛选弹窗开启 `dismissOnBackdrop`（复用共享 `Dialog`/`FormDialog` 既有属性，确认危险确认 07 不误开）；网关筛选仍只在点「应用」后提交。补齐回归单测。

3. **[P2 · 3 · 09 `SwipeCategoryBar` 栏与内容区共用滑动进度，修复 SSH 传输批次筛选一致性]**
   - 位置参考：`plugins/ssh/src/ui/TransferCenter.tsx:105,113,127,136`、`plugins/homecli/src/ui/history/HistoryFilters.tsx:12`、`HistoryPanel.tsx:58`、`packages/workbench/src/plugins/PluginCenterModule.tsx:254`。
   - 要求：
     - 按 `SwipeCategoryBar` 既有受控/面板插槽 API（先读 `packages/ui/src/components/SwipeCategoryBar.tsx` 确认现有 props，不改 `packages/ui`）接入共享滑动进度，使 SSH 传输、HomeCLI 历史、插件状态在拖动分类时下划线与结果内容联动并保持既有查询边界；
     - 修复 `TransferCenter.tsx` 批次过滤：按当前分类筛选批次与子任务，选择「失败」分类时不显示已完成的无关批次/子项，点击批次项必能定位到可见明细行。补齐回归单测。

4. **[P2 · 4 · Versioning `ConflictView` 错误状态按冲突会话 ID 绑定]**
   - 位置参考：`plugins/versioning/src/ui/VersioningModule.tsx:63`、`plugins/versioning/src/ui/conflicts/ConflictView.tsx:44,92,104,170,182`。
   - 要求：将 `stale` / 提交错误与发起请求时的冲突会话 ID 一起保存，切到新会话 B 时绝不残留会话 A 的过期错误提示或禁用 B 的删除提交。补齐回归单测。

5. **[P2 · 5 · SSH 主机目录与插件发现页窄屏对象消失时的 `resolveReturnFocus` 相邻项回焦]**
   - 位置参考：`plugins/ssh/src/ui/SshModule.tsx:547,551`、`packages/workbench/src/plugins/DiscoverPanel.tsx:184,224`。
   - 要求：向 `MasterDetailPane` 传入 `resolveReturnFocus`，当已选主机或发现卡片被外部/远端刷新移除时，优先将焦点移交同组相邻项，无相邻项时移交对应新建/搜索入口（而非落回容器顶部无关控件）。补齐回归单测。

6. **[P2 · 6 · 插件中心卸载确认 07 忙碌防重入]**
   - 位置参考：`packages/workbench/src/plugins/PluginCenterModule.tsx:400,408,414,421,437`。
   - 要求：卸载请求进行中设置 `busy`/pending 状态：禁止重复提交卸载、冻结「擦除数据」复选框、阻止中途取消关闭；请求失败留在弹窗显示错误并恢复可重试。补齐回归单测。

7. **[P2 · 8 · 同步 4 处旧 E2E 交互断言（只写不跑）]**
   - 位置参考：`tests/e2e/ssh/shortcuts.spec.ts:281`、`tests/e2e/agents/homecli-machines.spec.ts:224`、`tests/e2e/workflows/mcp-aggregation.spec.ts:189,878`、`tests/e2e/ssh/workbench.ts:16`（同时核查是否有同类 Web 邀请即时显示链接的旧断言）。
   - 要求：将这 4 处旧 E2E 断言更新为对齐新交互契约（SSH 快捷文本独立居中确认 Dialog、HomeCLI 历史 `tablist/tab`、MCP 工具筛选点「应用」后生效、Web 邀请在居中确认后再读取链接）；仅做 TypeScript 语法校验，**不运行** Playwright E2E。

## 验证与交付要求

- **定向单测（共享锁串行逐文件运行）**：
  `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件>`
  跑通修改涉及的 Versioning、SSH、HomeCLI、Workbench 测试文件，覆盖上述 1–6 全部回归场景。
- **单包 typecheck 与静态检查（共享锁串行）**：对改动涉及的包逐一跑 typecheck，改动文件跑 `oxfmt --check`、`oxlint -c oxlint.json`、`stylelint`（如有 CSS 改动）及 `git diff --check`。
- **不要运行**：全仓单测、Playwright E2E、全仓 typecheck/lint、`pnpm build`、`pnpm knip` 或打包。
- **提交与报告**：在 `feat/wave-motion` 提交，完成后原子写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26c/report02.md`。

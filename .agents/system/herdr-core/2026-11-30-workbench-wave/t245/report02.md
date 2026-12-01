# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t245
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report02.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U08-extensions-gateway.md
- 执行结果 — done

## 成果与运行指针

- `4ead08f5d7a43529c35dd2fb52fb9374315fab2d` 实现扩展卡片、统一工具目录、即时开关与失败回滚、批量预览和重试、SSH 面板插槽，更新对应测试和复用台账。修改范围为 `packages/workbench/src/gateway/`、`packages/workbench/src/plugins/`、对应单测和 Playwright spec。
- `45ad22320ed46c0478252d2f90ac07eb5c468c87` 写入本票实施、运行与验收记录。
- MCPHub 固定版本 `f4aad3de1857385b234887bb46f81fbc2fbf8816` 的三个源文件已登记。使用 U01 的 Card、DataTable 和 Dialog 等现有原语。全选匹配项在表格上方的工具栏。
- 内置工具使用 M3 的策略与目录 CAS，只提交变动的工具选择。外部 MCP 使用已有的发布 CAS。混合批次分两处保存，保留成功范围，剩余范围可刷新预览后重试。SshHostGrants 在独立插槽内，按 `ssh.hosts` 组补丁保存，现有能力选择和知识资源组保留。
- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run packages/workbench/test/tool-directory.test.ts` — 3 项通过。
- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run packages/kernel/test/kernel-exposure.test.ts` — 100 项通过。
- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm --filter @huhu/workbench run typecheck` — 最终检查退出码 0。
- 原始日志 — `/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U08-extensions-gateway/` 中的 `tool-directory-vitest.log`、`kernel-exposure-vitest.log` 和 `typecheck-final.log`。

### Lead 运行的 Playwright 用例

- `tests/e2e/workflows/mcp-aggregation.spec.ts` — U08 统一目录多选来源与状态，开关失败回滚，混合批量与 CLI 和 MCP 结果一致。
- 同一 spec — U08 网关工具写入与独立 SSH 授权保留知识资源组。
- 同一 spec — UX14 工具授权区分可用操作，撤销后同一 MCP 会话拒绝缓存工具名；P3 正式来源页面添加服务、预览发布并访问真实资源和提示。
- `tests/e2e/workflows/acceptance.spec.ts` — 能力网关：逐项即时保存，批量预览遇版本冲突可刷新后保存。
- `tests/e2e/shell.spec.ts` — 外部扩展（ACC-PL-03/04）：发现页安装快速剪藏，权限确认后运行命令写入收件箱；卸载保留数据。
- 同一 spec — 能力网关：开放/关闭能力开关、不可开放的能力无开关；创建令牌只显示一次并可撤销；MCP 开关。
- `tests/e2e/workflows/gateway-package-boundaries.spec.ts` — G8.2 同包批量授权拒绝陈旧策略，Web 缺资源和缺入口返回明确错误。使用隔离候选包包装器。

### 未验证

- Linux Playwright、CLI/MCP 联验及画面对照待 Lead 验收。
- Windows/macOS、真实 SSH 主机与密钥、真实远程 HC、发布包为未验证（用户自测）。

### Modern Web Guidance

- `responsive-table` — 复用共享表格语义和具名可键盘滚动区（“Add a `tabindex="0"` attribute to the container”）。
- `forms` — 来源与状态使用具名字段组和原生复选框（“use `<fieldset>` and `<legend>`”）。
- `dialog` — 批量预览复用原生对话框，首先聚焦取消（“put `autofocus` on the safe action”）。

## 阻碍与接续

无实施阻碍。Lead 从上述 Linux 用例接续。#20 08 可在工具目录后的 `resourcePanels` 插槽提供专用 SSH 授权面板。

## Lead 验收

清单：t245 task02.md → done（派发层面）。U08 E2E 由 Lead 在整合后运行。后续：task03.md（#20 08，在 wave-remote 检出）。

# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- terminal_address — `t1g2`
- task — `task01.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g2\task01.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g2\report01.md`
- 业务验收报告 — [13-machines.md](../../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/evidences/13-machines.md)（待 Lead 建立）
- 执行结果 — blocked（已完成授权文件内的改动，活动 Space 和派遣候选的调用方接入受写范围限制）

## 成果与运行指针

- 工作目录 `D:\Document\code\huhu`，`main` 基线 `93ad02760`。Windows 全局 hc 0.1.23，`hc get t1g2` 与本地 `HC_TERMINAL_ID`、topic、manifest 的 active 指针一致。工作区交回，未提交，未操作真实登记或 SSH 主机。
- [业务票](../../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/13-machines.md)对应改动在 `plugins/homecli/`。界面见 `src/ui/HcMachinesDialog.tsx` 和 `src/ui/homecli.css`。远端行含失败行直接显示删除，保护本机和权限受限场景，确认默认取消，按真实列表恢复入口与焦点，两处原生 details 已替换。按 Modern Web Guidance 核对确认和披露的键盘行为。
- 引擎见 `src/engine/hc-machines.ts` 的 `change`、`reconcileRemoval`、`list`。复核身份、防重入、撤销中继、按 Core 登记核对结果、重试待清理项，保留远端进程和运行记录。测试见 `test/hc-machines.test.ts`、`test/workbench-motion.test.tsx`。
- 终端交回，无运行附件。五个改动文件已用仓库 oxfmt 格式化，`git diff --check` 无输出。四个 TS/TSX 文件用 TypeScript `createSourceFile` 检查语法，解析诊断均为 0。

### 未运行的验证

- 按派发限制未运行 Vitest、pnpm test、类型检查、lint、构建或 E2E。未做视觉、键盘实机或远端实机验证。请 Lead 逐项运行 `pnpm exec vitest run plugins/homecli/test/hc-machines.test.ts` 和 `pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx -t '机器管理|侧栏仅显示机器状态|连接失败行直接删除|删除报错后重查|限制管理'`。
- E2E 入口为 `pnpm e2e tests/e2e/agents/homecli-machines.spec.ts -g '删除已登记的测试机器并保护本机'`。当前 spec 尚无此用例，需先在获准范围内补齐，只使用隔离测试机。

## 阻碍与接续

1. 派发单明令禁止修改 `plugins/homecli/src/ui/HomecliModule.tsx`。弹窗已把删除后的有效本机 Space 写入已有定位记录（查询缓存可核对时），向 `onChanged(removedMachineId)` 传出已确认移除的 ID，并同步机器缓存。当前父组件约 2260 行只重读 hosts 和 remoteSpaces，不消费 ID，挂载中的 remoteId 不会立即切换。请在 Wave 2 票 08 接收该 ID，在当前远端 Space 或活动附着属于该机器时调用已有 `selectSpace(visibleSpaces.find(spaceCanLaunch)?.id ?? "")`，覆盖无可用本机 Space 和从设置页删除的场景。
2. 弹窗已触发派遣目标、会话及状态查询刷新。范围外 `plugins/tasks/src/ui/TaskEditor.tsx` 约 173、714 行只按绑定状态过滤已保存 Space，`target-workspaces.ts` 的 `list` 会保留解绑后的项目。需由调用方按当前机器登记过滤派遣候选，保留项目和已有任务记录。
3. 严格写范围未覆盖 `tests/e2e/agents/homecli-machines.spec.ts`（83、94、139、848、1576 等行仍查 summary，旧的二次维护展开步骤也需更新）、`plugins/homecli/src/ui/workbench-tools.css`（764、862–879 行旧 details 与直系操作样式）、领域说明与导航。请 Lead 同批安排清理并补充验收。

## Lead 验收

- 验收结论：本派发授权范围内工作已完成，衔接项转入后续票（`manifest.tsv` 推进至 `task02.md`）。
- 复核内容：核对 `HcMachinesDialog.tsx`、`hc-machines.ts`、`homecli.css`、`hc-machines.test.ts` 与 `workbench-motion.test.tsx`，确认远端行直接展示删除按钮、保护本机、确认框默认取消、两处原生 `<details>` 已替换；三项跨文件衔接（`HomecliModule.tsx` 消费 `onChanged(removedMachineId)`、`TaskEditor.tsx` 过滤已移除机器、`workbench-tools.css`/`homecli-machines.spec.ts` 旧选择器清理）由 Lead 分别纳入 Wave 2 票 08 与票 06。

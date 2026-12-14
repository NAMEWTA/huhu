# Task 01 · 复审 feat/wave-motion 全部修复（mo08 修复 + mo10 外壳与审查修复）

- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端：`t26k`（`codex-review-motion-final`）
- 派发单：`t26k/task01.md`
- 回执：`t26k/report01.md`（完成后原子写入）

## 审查目标

严格基于 Git 固定提交对象（`git diff` / `git show`）只读复审 `feat/wave-motion` 的两个修复提交：
`825cd5eb9d08b047e283057e827a021991746632..8367b52c90939b8d0ca62ceb7b672c4616602ea9`（含 `874ccde9` 与 `8367b52c`，回执见 `t26c/report01.md`、`t26c/report02.md`）。

## 复核清单

1. **前置 `mo08` 3 项审查缺陷（`t261/report03.md` 第 1–3 项）**：
   - P1 档案列表与详情删除确认绑定对象身份与 `deletionRevision`（防路径调包误删）；
   - P2 档案删除事件先刷新列表时保留快照完成 `SwipeActionRow` 收缩并移交邻行焦点；
   - P2 知识检索文档类视图（Raw/Wiki/记忆等）使用真实查询视图键触发 200ms 渐变。
2. **`mo10` 外壳收尾 2 项（`t264/report01.md`）**：
   - `AppShell.tsx` 保持已打开的 SSH/HomeCLI 标签跨设置/同级切页存活，关闭标签或切换 Vault 立即卸载，Safe 绝不常驻；
   - `shell.css` 清理旧 `.shell-notification-popover` 规则。
3. **前置 `mo10` 审查第 1–6、8 项（`t26b/report01.md` 第三节）**：
   - P1 `GitAuthPanel` 清除认证固定 `remote` + `revision`；
   - P2 05 表单非敏感草稿保留与 `dismissOnBackdrop`（敏感凭据不留草稿）；
   - P2 09 `SwipeCategoryBar.renderPanel` 共享进度与 SSH 传输批次筛选一致性；
   - P2 `ConflictView` 过期/错误按会话 ID 绑定；
   - P2 SSH/发现页 `resolveReturnFocus` 邻项回焦；
   - P2 插件卸载 `Dialog.busy` 防重入；
   - P2 8 份旧 E2E 断言同步。
   （注：第 7 项通知清已读 `CollapsibleRow` 正在随后提交处理，不计入本次遗漏。）

## 纪律

- 只读审查，不修改任何代码，不运行单测/E2E/构建/lint，不派发子 Agent。
- 逐项给出「已闭环 / 仍存缺口」与文件路径行号证据；如有新发现按 P0/P1/P2 分级。
- 完成后原子写入 `t26k/report01.md`。

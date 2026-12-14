# Task 02 · 复审 Tasks 打磨第二批（nx06-UI 与 nx08 10 项修复，`afd5118b..02673811`）

- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端：`t26n`（`codex-review-tasks-p1`）
- 派发单：`t26n/task02.md`
- 回执：`t26n/report02.md`（完成后原子写入）

## 审查目标

严格基于 Git 固定提交对象（`git diff` / `git show`）只读复审 `feat/wave-tasks` 的第二批修复提交：
`afd5118b2d826fc74f64822aa300e9f2f274d72c..026738115d57b844ea1f514a440bc8b8b9e1e6ff`（回执见 `t26j/report02.md`，前置审查见 `t26f/report01.md`）。

## 复核清单

1. P1 #1：分类删除冻结首次可显示的 `deletePreview` 快照，背景刷新不替换待提交预览；
2. P1 #2：`confirmedEarlyTaskIds` 替换布尔确认，新增等待项整组拒绝并返回最新待确认清单，`startAt` 按全局时区保留具体时刻；
3. P1 #3 + 规范 #2：提醒创建复用共享未知写入/意图恢复逻辑，取消/Esc/关闭弹窗后重开仍核对原意图不建第二计划；
4. P2 #1：删除恢复树版本冲突跳过删空夹时显式反馈分类冲突原因、保留恢复条及重新预览入口；
5. P2 #2：`tasks.batch.reorder` 原子校验完整夹内未完成任务读集与版本、走图队列与 Vault 操作日志，不发布半批；检查 T2/T3 与权限边界；
6. P2 #3：详情创建启用提醒严格校验未来时刻；
7. P2 #4：分类复制显示新名并打开副本；批量移动按提交顺序追加到目标夹末尾；
8. 规范 #1：新组织弹窗、复制回执与详情提醒均走受控 `open` + `onClosed` 144ms 离场；
9. 月历完成日标记使用 `--success-text` 不误命中截止警告色；
10. E2E 脚本 `automation-center.spec.ts` 与 `task-journey.spec.ts` 修正 + `target-preflight-incomplete` 中文文案。

## 纪律

- 只读审查，不修改任何仓库文件，不运行单测/E2E/构建/lint，不派发子 Agent。
- 逐项给出「已闭环 / 仍存缺口」及行号证据；如有新发现按 P0/P1/P2 分级。
- 完成后原子写入 `t26n/report02.md`。

# Task 04 · 复审 Tasks 后端修复提交 `2e5576cb`

- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端：`t261`（`codex-review-p1b`）
- 派发单：`t261/task04.md`
- 回执：`t261/report04.md`（完成后原子写入）

## 审查目标

只读审查 `main` 分支的固定提交范围 `b355660ae1cc5c434ef3710a56b41db90bde48d2..2e5576cb45f734c942f6a1bbaeb319a1bce51a18`（工作区 `/home/wta/projects/huhu`），逐项复核你此前在 `t261/report01.md` 提出的第 1–7 项审查缺陷（5 项 P1 + 2 项 P2）是否已经完整、无回归地闭环，并检查修复本身是否引入新的边界缺陷或破坏既有不变量（T2/T3/只读隔离/桌面写入边界/跨重启恢复）。

注意：
- `report01.md` 第 8 项（`useTaskToday.ts` 浏览器时钟漂移）已显式延后到 `wave-tasks` 前端分支统一修复，不计入本次遗漏。
- 分类删除 UI 尚未合入，只需确认服务端契约（`expectedTreeVersion`、`expectedGraphVersion`、`tasks: [{ id, expectedVersion }]`）与测试完备一致。
- 同时顺手核对 `plugins/automations/test/task-scan-occurrences.test.ts:1756`（`AW6 AU17` 只读库 `INVALID_INPUT` vs `READ_ONLY_VAULT`）是既有断言漂移还是近期改动引入。

## 纪律

- 只读审查，不修改任何仓库代码，不运行构建/E2E/全仓测试，不派发子 Agent。
- 报告写入 `t261/report04.md`：按 1–7 逐项给出「已闭环 / 仍存缺口」及代码行号证据，若有新发现按 P0/P1/P2 分级并给出具体位置。
- 写完 `t261/report04.md` 后直接结束并在终端简短回复即可。

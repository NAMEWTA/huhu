# 10 首页、Web 与编辑器首次交互的验收记录

已移除 Notes 文件树旧偏好读取和隐式迁移，当前格式和默认空规则有 P8 分析与实际回归。首帧分包、首次激活、IME 和全编辑器长会话的优化仍待验证。

[实施票](../tasks/10-workbench-editor.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

`pnpm exec vitest run plugins/notes/test/service.test.ts` 共 48/48 通过，包含当前偏好文件、内部移动及外部改名。最终候选在 `tests/e2e/knowledge/journey.spec.ts` 定向运行“隐藏后原标签、双链和搜索仍可访问，重启后从管理恢复”通过。实际写入的 Markdown、偏好 JSON、目录外部改名及重启后的恢复均有断言。与收件转换一起串行执行，2/2 通过。

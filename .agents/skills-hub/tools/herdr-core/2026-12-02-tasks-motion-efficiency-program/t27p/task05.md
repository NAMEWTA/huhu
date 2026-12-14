# Task 05: 邮箱 E2E 收口新空态与三步向导
- 工作树/约束同 task04。报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report05.md`，完成输出 `DONE t27p`。
- **可写范围**：`tests/e2e/workflows/mail.spec.ts`、`tests/e2e/workflows/workbench-pages.spec.ts`（仅 Mail 相关）、`tests/e2e/visual-stage1.spec.ts` 中 SSH 抽屉状态。
1. 按你在 report04 中的结论更新 `mail.spec.ts:606`（无账户单一空态）与 `:686`（三步向导从第三步关闭的方式），保留真实 IMAP、输入保留、验证失效与防重入断言。顺带检查 mail.spec.ts 其余用例是否依赖旧向导宽布局/额外取消按钮或旧空态，同批更新。
2. `visual-stage1.spec.ts` 中 motion-ssh-drawer：改为 SSH 模块宽度 ≤900px 并激活「面板」后的窄窗抽屉终态（与原型通用抽屉对照）；如需宽屏并排状态，新增 `motion-ssh-panel-wide` 状态并同步 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/states.md`（原型侧可标 Prototype reference，引用 v001 SSH 原型路径）。
3. 列出其他可能受你 task04 改动影响的 E2E 用例名（tour、命令面板、删除确认、首页目录、账本导入、保险箱新建、SSH 文件面板），供 Lead 复验。

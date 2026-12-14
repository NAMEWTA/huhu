# Task 02: 关系图连线模式点击节点超时
- **工作树**：`/home/wta/projects/huhu-program-work`。同一工作树另有 worker，**不得 commit、stash、reset、checkout，不改可写范围外文件**。
- **报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27q/report02.md`；写完后终端输出 `DONE t27q`。
- **约束**：不兼容旧实现；前端改动先走 zh-modern-web-guidance；不放宽断言换绿；单测 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单文件>`；不跑 E2E/构建/lint/knip。
- **可写范围**：`plugins/tasks/src/ui/TaskGraph*`、`plugins/tasks/src/ui/task-graph*`（及关系图相关 CSS）、`plugins/tasks/test/task-graph*`、`tests/e2e/workflows/tasks-layout.spec.ts`。

## 现象
`tests/e2e/workflows/tasks-layout.spec.ts:105`「分类轨道与关系图共用依赖」：资源观测段已通过；进入连线模式后 `node(extra).click()`（241 行）30s 超时。证据：`/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass5/tl-graph.log`、`/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass5/r/tl-graph/**/error-context.md` 与 `trace.zip`（`unzip -p` 读取 `*.trace` 中的 action 日志，常见原因写在 `intercepts pointer events`、`element is not stable`、`not visible` 等行）。
按 tasks-nexttodo 规格与原型 v2 的关系图连线交互（先点前置、再点后续，成环给出路径不写入，Esc 退出）查明是连线横幅/遮罩拦截指针、节点在 ELK 重排时不稳定、还是节点不在视口内需要 fitView，修产品或用例并给依据。

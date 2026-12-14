# Task: Stage 1 E2E 失败返工 · t280

- **终端**：`t280`；**报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t280/report02.md`。前序：`task01.md` / `report01.md`。约束与 task01 完全相同（同一工作目录 /home/wta/projects/huhu-program-work，不 commit，不跑 E2E/构建/lint/全仓类型检查，定向单测加 verify.lock）。
- 复验（Lead，构建后在 /home/wta/projects/huhu-program-work 当前工作树运行，1 worker，xvfb/X11，环境与候选相同）：日志 /home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/rerun1/e2e.log（list reporter，失败详情在文件后部的编号块），附件在 /home/wta/projects/huhu-program-work/test-results/。36 项中 30 项通过。

## 仍失败、需你继续处理的用例
- U1 Inbox、Task 和 Automation 在真实对话框中共享浮层与表单行为（workbench-baseline.spec.ts:245）
- UX16 Safe 三栏按账号取用明文，窄窗逐级返回并清理（:434）
- UX08 实际 PTY 随分栏、视口和字号同步，末行完整可见（:959）
- UX09 Space 树定位同一终端，标签按工作区分组且刷新保留布局（:1188）

逐项读复验日志中的失败块与 test-results 附件（error-context.md、截图、trace），定位根因（A/B/C 同 task01 定义），修复后在报告中列出改动、验证与需 Lead 复跑的 spec 与 -g 用例名。完成后终端输出 `DONE t280`。

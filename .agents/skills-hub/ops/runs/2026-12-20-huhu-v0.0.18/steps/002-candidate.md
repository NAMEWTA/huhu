---
format: ops-step-v1
run_id: 2026-12-20-huhu-v0.0.18
step_id: 002-candidate
recorded_at: 2026-12-20T13:46:26.090Z
writer: codex
---

# 标签和发行首轮

2026-12-20 将 [c50f8c540](https://github.com/NAMEWTA/huhu/commit/c50f8c5409ecf1aa09fab060e28e7b8982d9da51) 和附注标签 v0.0.18 一起推送。远端 main 和标签解析的提交同为 `c50f8c5409ecf1aa09fab060e28e7b8982d9da51`，标签对象为 `8da2d674f7f3caa38c1befe38cf66fd653d7333e`。2 个 Change 已归档。归档后检查 30 处引用及全仓 676 对票据和报告。使用无头浏览器在新路径打开原型，在隔离 Windows 桌面用 0.0.18 工作区构建检查日月图标、连点与重新加载，均通过。

[首次发行](https://github.com/NAMEWTA/huhu/actions/runs/50630239116/attempts/1)的 Windows、macOS、Linux 服务器作业成功。[Linux 桌面作业](https://github.com/NAMEWTA/huhu/actions/runs/50630239116/job/156227156116)单测 4540 项通过、48 项跳过、1 项失败。任务跟进等待原轮结束、重开资料库后沿用原会话的用例在 plugins/tasks/test/automation-task-chain.test.ts 第 476 行读到 session 为空，期望 shared-session，草稿步骤跳过。

同一 SHA 的[标签 Linux 常规检查](https://github.com/NAMEWTA/huhu/actions/runs/50630239136/job/156227156320)单测成功。相对 v0.0.17，tasks、automations 和 kernel 的差异仅为版本。Windows 下 `pnpm exec vitest run plugins/tasks/test/automation-task-chain.test.ts -t "已运行的任务跟进等待原轮结束"` 选中 1 项通过，未选中 11 项。去掉筛选后 12 项均通过。尚未确定首次失败根因。

已核对工作流、SHA、标签和首次失败状态，执行 `gh run rerun 50630239116 --failed`。第二次运行保留同一标签和提交，未修改代码或测试。

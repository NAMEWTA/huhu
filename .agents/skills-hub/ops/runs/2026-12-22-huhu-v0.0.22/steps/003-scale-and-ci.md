---
format: ops-step-v1
run_id: 2026-12-22-huhu-v0.0.22
step_id: 003-scale-and-ci
recorded_at: 2026-12-22T04:03:28.030Z
writer: codex
---

## 补充验收与首次失败

在发行等待期间，用同一产品树的本地 Windows 构建，独立桌面开启 `HUHU_E2E_HUGE_VAULT=1`，运行 `pnpm e2e tests/e2e/knowledge/huge-vault.spec.ts --workers=1`，1 项通过。固定样本 100 × 800 份文件和一个 25,000 份文件的目录，另建一篇引用笔记。普通分区为 800，读取到 20,000 条上限时显示 20000+，可在引用菜单选择第 25,000 份文件并从正文回读。生成资料库、运行与清理合计 4.4 分钟，0 失败、0 跳过。没有用这个时间推断冷启动、单次操作或版本间速度。临时资料库与本任务独立浏览器资料均已回收。

[主线 Linux 常规 CI](https://github.com/NAMEWTA/huhu/actions/runs/50965623861/job/157338433995) 第一次运行有 4,555 项通过，40 项跳过，1 项失败。常驻引擎用例 `apps/cli/test/engine-lifecycle.test.ts:139` 在重启后给计划改期，超时前期待一次已送达通知，实际为错过。该提交只同步 CLI 版本，未改调度或测试。此用例依赖 POSIX，Windows 跳过。12:02（台北）请求恢复单个作业时 GitHub 返回 403，原工作流仍在运行。单独核对相同提交的发行与标签结果，不覆盖主线首次结论。

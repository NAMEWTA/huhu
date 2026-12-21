---
format: ops-step-v1
run_id: 2026-12-21-huhu-v0.0.21
step_id: 001-validation
recorded_at: 2026-12-21T06:26:33.804Z
writer: codex
---

## 候选版本

2026-12-21，NAMEWTA/huhu。起点 main 与远端同为 `e0cb4502e583ea77dfa7af793a43db33aa236f9a`，最新正式版 v0.0.20，未发现 v0.0.21 标签。用户授权提交、推送及公开补丁版本，不包含替换本机已装应用。

Windows 独立桌面、测试资料库，基线加 2026-12-21-workbench-ledger-polish 的提交前差异。同步 0.0.21 后运行 `node scripts/sync-version.mjs --check`。定向 Vitest 共 8 个文件、110 项通过，逐文件执行。最终 Playwright 定向 39 项全过，1 个 worker；前期另验证千笔流水的 UX12 和明暗主题。两轮实际帧检查各切换 12 次，无叠印异常帧。首轮组件类型约束、旧 CSS 类引用检查未过，修正后 `pnpm typecheck`、`pnpm build`、`pnpm format:check`、`pnpm lint` 与 `pnpm knip` 通过。构建层叠冲突 A、B、C 均为零。

本机未跑全仓单测、全量端到端或跨平台打包。由远端常规 CI 与 release 分别验收。推送前按父提交和树比对，公开前审阅草稿、下载校验清单并与 GitHub 的五个制品摘要逐一对照。

# 补齐 Windows/macOS 预览版
Lead t3p，本机默认 Core，工作区 /home/wta/projects/huhu。用户明确要求 GitHub Actions 构建并发布到现有 v0.0.2-rc.1。沿用 main，无新 worktree。完整原 CI 失败保留；补包 workflow 明确仅构建与打包后冒烟验证。不要本地编译。所有 worker 不带权限绕过参数。

## 资料交接

2026-12-14，项目负责人确认原任务均已停止。原共享根的仓库相对路径为 `.agents/system/herdr-core/2026-11-23-platform-release/`，现由 `.agents/skills-hub/tools/herdr-core/2026-11-23-platform-release/` 保存。原连接和地址按本主题及[派发清单](manifest.tsv)查阅，派发单、回执沿用原编号和状态。业务验收仍以所属 Change 为准。

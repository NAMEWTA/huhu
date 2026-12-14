# 四个 Issue 的补丁交付

唯一 Lead 在本机 Herdr Core 终端 t2cw。共享根是 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery，代码在 /home/wta/projects/huhu。Lead 读取回执、检查实物并统一提交。采用[全 GPT 团队](../../../dev/context/team/huhu-development-gpt.md)和[批次既有票据](../../../dev/archive/changes/implemented/process_2026-12-05-program-issues-21-24-25/program.md)。起点 main@1a02b18e6fd98f59c9db23369a3e3cb8bea6487c，GitHub API 已核对。

实现者为 Codex gpt-6.2-sol xhigh。每项派发只写派发单授权的文件，Lead 负责共享入口、交接提交与全局验证名额。初始并行任务共用现有检出和已安装依赖。只有 Lead 操作 Git 索引和分支。定向单测需经过本批串行入口，其余验证交 Lead。业务原件位于主检出 temp/dev/2026-12-05-program-issues-21-24-25/runs/。

初始复核时可用内存约 26 GiB，各级 memory.high 和 memory.max 无有限值。同一卷可用约 117 GiB，磁盘用量 59%，inode 用量 16%。原型目录和离线包与规格指纹一致。用户已授权实施和发布，产品选项及五处 UI 确认另行征求。发布、归档和关闭 Issue 以实际验收及公开资产为前提。

## 资料交接

2026-12-14，项目负责人确认原任务均已停止。原共享根的仓库相对路径为 `.agents/system/herdr-core/2026-12-05-four-issue-delivery/`，现由 `.agents/skills-hub/tools/herdr-core/2026-12-05-four-issue-delivery/` 保存。原连接和地址按本主题及[派发清单](manifest.tsv)查阅，派发单、回执沿用原编号和状态。业务验收仍以所属 Change 为准。

`t2d6/task05.md`、`t2d5/task04.md`、`t2d4/task05.md` 在本检出未找到同号回执，保留清单原状态。

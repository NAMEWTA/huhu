---
format: ops-summary-v1
run_id: 2026-12-22-huhu-v0.0.22
recorded_at: 2026-12-22T04:16:54.535Z
writer: codex
index_targets: NAMEWTA/huhu v0.0.22
index_result: 五份制品已公开并核验，主线 Linux 一项定时提醒单测失败
---

# HUHU v0.0.22 已发布

[最新正式版](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.22) 于 2026-12-22T04:14:54Z 公开。产品提交 [fa4d6edd0](https://github.com/NAMEWTA/huhu/commit/fa4d6edd0a20cc4e29c2ef953ed5fe4354adf56a)。附件工具栏合并，笔记属性随正文滚动，文件树支持手动收起当前目录和累计文件数。见[知识库验收](../../../dev/archive/changes/implemented/bug-fix_2026-12-22-knowledge-document-space/evidence.md)。

[发行工作流](https://github.com/NAMEWTA/huhu/actions/runs/50965624673) 五个作业均成功，五份程序包在公开前后通过摘要核验。常规主线与标签 CI 另计。主线 Linux 一项定时提醒测试失败，发行和标签 Linux 在同一提交通过了该单测。其余常规检查截至 12:16 仍在执行。本机继续使用 v0.0.21。

[本机验收](steps/001-candidate.md) · [提交和推送](steps/002-push.md) · [大资料库与失败记录](steps/003-scale-and-ci.md) · [制品和校验值](steps/004-release.md)

# HUHU 正式补丁发布

最近发布记录为 [v0.0.10](../../../runs/2026-12-19-huhu-v0.0.10/summary.md)。

适用于 NAMEWTA/huhu 的 [release 工作流](../../../../../../.github/workflows/release.yml)。[v0.0.7 定向发布](../../../runs/2026-12-15-huhu-v0.0.7/summary.md) · [v0.0.6 记录](../../../runs/2026-12-15-huhu-v0.0.6/run.md) · [交付结果](../../../runs/2026-12-15-huhu-v0.0.6/summary.md) · [以往版本及补包](../../../../dev/deploy/github/runbook.md)

1. 先查已发布版本、草稿、远端 main 和目标标签。版本从根 package.json 修改，运行 `node scripts/sync-version.mjs` 和 `node scripts/sync-version.mjs --check`。明确本机与 CI 的验收分工。
2. 保留首轮失败，修复后按影响复验。在工作区与远端基线一致时，用同一产品提交推送 main 和新标签。附注标签的对象 ID 与产品提交不同，比较时使用 `git rev-parse 'vX.Y.Z^{}'`。保留已有标签，发布前如需调整已推送标签须先取得明确授权。
3. 按标签、提交和工作流名核对 Actions。普通 CI 和 release 的检查范围、耗时不同。发行独立运行 Windows x64、macOS arm64、Linux x64 桌面作业和 Linux amd64 服务器作业，最后创建草稿。单个作业成功不能代表正式发布。
4. 人工审阅草稿标题、版本、说明、预发布状态、安装包格式和大小。下载 SHA256SUMS.txt，确认唯一的 5 个文件名与其余 5 个已上传附件一一对应。逐个对比 GitHub 提供的 SHA-256，缺失时下载相应附件直接计算。清单不符、附件不全时保留草稿。
5. 已获发布授权且审阅通过后发布。再查公开版、最新正式版和远端引用，复核摘要。记录实际产品 SHA、运行编号、时间、附件与未执行项。如果归档另有提交，分别记录归档和产品提交，避免把文档提交当作实测包。

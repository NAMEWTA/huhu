# 剧本

使用 `tools-playbook` 按 ID 或名称选取。指定剧本处理具体任务时默认完整执行，工作从最新主线的独立检出开始，交付到 `main` 并清理本次资源。明确要求只查、先审或接续时，按指定阶段处理。

| ID | 名称 | 适用场景 | 相对路径 | 状态 |
| --- | --- | --- | --- | --- |
| new-feature | 新功能开发剧本 | 新功能、新插件、扩展现有插件。需求与必要确认就绪后自动实施 | new-feature.md | 启用 |
| debug | Debug 剧本 | 逐项核实故障，定位原因后立项、修复并复验 | debug.md | 启用 |

直接打开[新功能开发剧本](new-feature.md)或 [Debug 剧本](debug.md)。两者按阶段引用[共用规则](common/AGENTS.md)。

## 调用示例

- `$tools-playbook 完整执行 new-feature，给任务插件增加按标签导出。提交、推送、合入 main 并清理本次分支和工作树。`
- `$tools-playbook 完整执行 debug，定位当前文件后方向键从错误行开始。证实后修复、提交、推送、合入 main 并清理。`
- `$tools-playbook 用 debug 只调查这个现象，给出证据和原因，先不修复。`
- `$tools-playbook 继续 new-feature，接续 <Change ID>，按已确认的原型版本推进。`

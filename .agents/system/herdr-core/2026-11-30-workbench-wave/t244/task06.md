# task06.md #19 10 名称、权限与消费者切换

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/topic.md
- 通用约定 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/rules.md（必须先读并遵守）
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/manifest.tsv
- terminal_address — t244
- 身份核对 — 本机默认 Core，worker 进程 HC_TERMINAL_ID 应为 t244
- 当前任务 — task06.md，须与 manifest 一致
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/task06.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/report06.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/tasks/10-cutover.md（验收报告 /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/10-cutover.md，你写“实施记录”部分）
- Lead 回告方式 — hc send t23z "<回执绝对路径>"
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote（分支 wave/remote）
- 接续依据 — report05.md（#19 09 已交回）

## 目标与输入

实现 #19 10（见票据）：agent-cli → homecli 一次切换全部调用方（插件目录与 ID、能力名、manifest、Engine 注册、CLI/MCP、Desktop/Web、Tasks、Automations、#18 M5/M10 对原名的引用、测试、文档），不留别名或兼容；保全外部历史（用户全局 HC、原生历史）；验证冷导出与撤权。
前置：t243 正在把 main@7eff73d3 合入 wave-remote 并解决 SSH 冲突。在 t243 回告合并完成（Lead 会通知你，或 `git log --oneline | grep -m1 "Merge branch 'main'"` 晚于 7eff73d3）之前，只做只读盘点（rg 全仓调用点清单写入 10 的报告），不要开始改名。改名开始后尽快完成并提交，因为它会触及很多文件；提交后立即回告 Lead，以便 Lead 合入 main 并让 wave-knowledge 的 #18 票改用新名。

## 读写范围与产物

- 可读范围 — 整个仓库、主检出 /home/wta/projects/huhu/temp/sources/、批次与各 Change 文档。
- 可写业务范围 — 本检出中实现上述票所需的源代码、单测、Playwright spec、`docs/upstream/ledger.md` 条目，以及本票同名验收报告的“实施记录”。
- 禁止改动 — 其他检出；票据勾选；其他 Change 的票据与报告；与本票无关的共享接口。
- 预期产物 — 分支上的提交；验收报告实施记录；回执。

## 验收与验证

按票据“验收”清单逐项实现并自证；能在 Linux 本机以单测或夹具证明的写明命令与结果；需要 E2E 的写 spec 交 Lead；属于用户授权免测（Windows/macOS、真实 SSH/密钥、真实远程机器、release 打包）的写“未验证（用户自测）”。

- 运行附件 — 原始日志、探针输出放 /home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/10-cutover/，不提交。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t244
- task — task06.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/task06.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/report06.md
- 业务验收报告 — <路径>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动范围、单测/类型检查命令与结果、需 Lead 运行的 E2E spec 与用例名、未验证项>

## 阻碍与接续

<无则写无>

## Lead 验收

（worker 留空）
```

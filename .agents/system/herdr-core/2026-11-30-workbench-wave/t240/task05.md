# task05.md #18 M5 历史与异步准入（切换到 wave-knowledge 检出）

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/topic.md
- 通用约定 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/rules.md（必须先读并遵守）
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/manifest.tsv
- terminal_address — t240
- 身份核对 — 本机默认 Core，worker 进程 HC_TERMINAL_ID 应为 t240
- 当前任务 — task05.md，须与 manifest 一致
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t240/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t240/report05.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/tasks/M05-evidence-ingestion.md（验收报告 /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/evidences/M05-evidence-ingestion.md，你写“实施记录”部分）
- Lead 回告方式 — hc send t23z "<回执绝对路径>"
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge（分支 wave/knowledge）
- 接续依据 — report04.md（U05 已交回）

## 目标与输入

本任务工作目录改为 /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge（分支 wave/knowledge），先 cd 过去，所有 git 与测试命令都在那里执行，不再改 wave-ux。
实现 #18 M5（见票据与 spec）：历史证据与异步准入（A11、A13–A15、A19、A20、A27、A63、K22）。原生历史分页端口由 #19 05 提供（t244 正在 wave-remote 实现，合同将放在 packages/contracts，按 machine/Core、provider/profile、原生 session 与来源修订分页）。按 program.md：M5 先用相同合同样例实现，真实双机联调等 #19 05 合入。所以你先在本分支定义/使用与该合同一致的夹具（若需先落合同类型，放在 packages/contracts 的 history 相关新文件，并在回执写明，Lead 会在整合时与 #19 05 对齐，避免两边各定义一份——如发现 t244 已提交合同，请直接对齐它）。
同检出 t242（M7a 知识计划）与 t241（M6 混合检索）在工作，写入范围以 M5 的历史摄取、准入队列为准，避免同时改同一文件；冲突时在回执说明。

## 读写范围与产物

- 可读范围 — 整个仓库、主检出 /home/wta/projects/huhu/temp/sources/、批次与各 Change 文档。
- 可写业务范围 — 本检出中实现上述票所需的源代码、单测、Playwright spec、`docs/upstream/ledger.md` 条目，以及本票同名验收报告的“实施记录”。
- 禁止改动 — 其他检出；票据勾选；其他 Change 的票据与报告；与本票无关的共享接口。
- 预期产物 — 分支上的提交；验收报告实施记录；回执。

## 验收与验证

按票据“验收”清单逐项实现并自证；能在 Linux 本机以单测或夹具证明的写明命令与结果；需要 E2E 的写 spec 交 Lead；属于用户授权免测（Windows/macOS、真实 SSH/密钥、真实远程机器、release 打包）的写“未验证（用户自测）”。

- 运行附件 — 原始日志、探针输出放 /home/wta/projects/huhu/temp/dev/2026-11-29-issue-18-knowledge-memory/M05-evidence-ingestion/，不提交。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t240
- task — task05.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t240/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t240/report05.md
- 业务验收报告 — <路径>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动范围、单测/类型检查命令与结果、需 Lead 运行的 E2E spec 与用例名、未验证项>

## 阻碍与接续

<无则写无>

## Lead 验收

（worker 留空）
```

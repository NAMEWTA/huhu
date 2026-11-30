# task09.md 修复第七批知识库 E2E 失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/topic.md
- 通用约定 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/rules.md（必须先读并遵守）
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/manifest.tsv
- terminal_address — t242
- 身份核对 — 本机默认 Core，worker 进程 HC_TERMINAL_ID 应为 t242
- 当前任务 — task09.md，须与 manifest 一致
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/task09.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/report09.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/tasks/M11-workbench-release.md（验收报告 /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/evidences/M11-workbench-release.md，你写“实施记录”部分）
- Lead 回告方式 — hc send t23z "<回执绝对路径>"
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge（分支 wave/knowledge）
- 接续依据 — report08.md

## 目标与输入

先 git merge --no-edit main。Lead 在 main@06922041 运行第七批（日志 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-7a-N.log，输出 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/results/e2e-7a-N/）。M8、M10、M11 原句高亮已通过。失败：
- e2e-7a-5 tests/e2e/knowledge/vault-purpose.spec.ts:12「M11 目录用途继承和撤回同时约束桌面、邀请 Web、CLI 与 MCP」：:81 TypeError result.ok is not a function（mcpRequest 返回值形态与 spec 假设不符）。
- e2e-7a-6 tests/e2e/knowledge/knowledge-combined.spec.ts:41「M11 组合 2 同名双机历史撤权后，MCP 与 CLI 仍按同一准确版本读取 Wiki」与 :166「M11 组合 3 系统回收站还原后墓碑继续约束查询、Wiki 与导出」：:206 点击 notes-resource-tree 的 Memories 项超时（结合 M10 修复，记忆可能已移到「记忆」视图；查看两例各自日志与 trace）。
t240 已空闲，如需分担可协调，但同一检出提交只能串行。修复并在 M11 报告追加，回执列出复跑用例。

## 读写范围与产物

- 可读范围 — 整个仓库、主检出 /home/wta/projects/huhu/temp/sources/、批次与各 Change 文档。
- 可写业务范围 — 本检出中实现上述票所需的源代码、单测、Playwright spec、`docs/upstream/ledger.md` 条目，以及本票同名验收报告的“实施记录”。
- 禁止改动 — 其他检出；票据勾选；其他 Change 的票据与报告；与本票无关的共享接口。
- 预期产物 — 分支上的提交；验收报告实施记录；回执。

## 验收与验证

按票据“验收”清单逐项实现并自证；能在 Linux 本机以单测或夹具证明的写明命令与结果；需要 E2E 的写 spec 交 Lead；属于用户授权免测（Windows/macOS、真实 SSH/密钥、真实远程机器、release 打包）的写“未验证（用户自测）”。

- 运行附件 — 原始日志、探针输出放 /home/wta/projects/huhu/temp/dev/2026-11-29-issue-18-knowledge-memory/M11-workbench-release/，不提交。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t242
- task — task09.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/task09.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/report09.md
- 业务验收报告 — <路径>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动范围、单测/类型检查命令与结果、需 Lead 运行的 E2E spec 与用例名、未验证项>

## 阻碍与接续

<无则写无>

## Lead 验收

（worker 留空）
```

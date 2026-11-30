# task10.md 修复全量 Vitest 知识域失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/topic.md
- 通用约定 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/rules.md（必须先读并遵守）
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/manifest.tsv
- terminal_address — t242
- 身份核对 — 本机默认 Core，worker 进程 HC_TERMINAL_ID 应为 t242
- 当前任务 — task10.md，须与 manifest 一致
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/task10.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/report10.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/tasks/M11-workbench-release.md（验收报告 /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/evidences/M11-workbench-release.md，你写“实施记录”部分）
- Lead 回告方式 — hc send t23z "<回执绝对路径>"
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge（分支 wave/knowledge）
- 接续依据 — report09.md

## 目标与输入

Lead 在 main@6c19d729 跑全量 Vitest（maxWorkers 3，日志 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/final-vitest.log，51 例失败/14 文件）。先 git merge --no-edit main，再用 flock 单文件 vitest 复现；单独复现不出时检查是否依赖时序或测试间共享状态，按真实根因修复（测试过期则按现行合同更新测试，产品缺陷则修产品），不放宽断言。修复后在相关票据报告追加，回执列出每个文件的单跑结果。
你负责：
- packages/contracts/test/knowledge.test.ts「converts every request and response schema …」：期望 33 个能力，实际 43。
- packages/vault/test/vault-index.test.ts 5 例：标签查询返回 []（树、检索、反链、标签；applyChanges 两例；refreshPaths 大小写改名两例）。
- plugins/versioning/test/knowledge-history-probe.test.ts「purges aliases, old revisions and pending bytes … (shadow-git)」。
- apps/desktop/test/engine-supervisor.test.ts 6 例：TypeError app.getAppPath is not a function（main.ts:198 HUHU_KNOWLEDGE_VECTOR_RESOURCES 一行新增调用，测试的 electron app mock 未覆盖）。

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
- task — task10.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/task10.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/report10.md
- 业务验收报告 — <路径>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动范围、单测/类型检查命令与结果、需 Lead 运行的 E2E spec 与用例名、未验证项>

## 阻碍与接续

<无则写无>

## Lead 验收

（worker 留空）
```

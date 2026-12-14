# task14.md 修复 U08 夹具 scopeId 格式

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/topic.md
- 通用约定 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/rules.md（必须先读并遵守）
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/manifest.tsv
- terminal_address — t245
- 身份核对 — 本机默认 Core，worker 进程 HC_TERMINAL_ID 应为 t245
- 当前任务 — task14.md，须与 manifest 一致
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task14.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report14.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/tasks/U08-extensions-gateway.md（验收报告 /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U08-extensions-gateway.md，你写“实施记录”部分）
- Lead 回告方式 — hc send t23z "<回执绝对路径>"
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux（分支 wave/ux）
- 接续依据 — report13.md

## 目标与输入

先 git merge --no-edit main。Lead 在 main@6c19d729 复跑：tasks-layout 5 例全部通过；mcp-aggregation 10 通过 1 跳过，仅 U08 仍失败（e2e-7e-2，日志 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-7e-2.log）：
mcp-aggregation.spec.ts:286 knowledge.policy.update 返回 INVALID_INPUT：grants[0].scope.scopeId 与 vaultRule.scope.scopeId 须匹配 /^[a-z]+-[a-z0-9]{5,64}$/。夹具传的 scopeId 不合规。请按现行合同用正确的 scope ID（例如先从知识域读取或创建的真实 scope）修正，再自查同 spec 其他调用。只改 spec 时说明不涉及产品代码。修复并在 U08 报告追加。

## 读写范围与产物

- 可读范围 — 整个仓库、主检出 /home/wta/projects/huhu/temp/sources/、批次与各 Change 文档。
- 可写业务范围 — 本检出中实现上述票所需的源代码、单测、Playwright spec、`docs/upstream/ledger.md` 条目，以及本票同名验收报告的“实施记录”。
- 禁止改动 — 其他检出；票据勾选；其他 Change 的票据与报告；与本票无关的共享接口。
- 预期产物 — 分支上的提交；验收报告实施记录；回执。

## 验收与验证

按票据“验收”清单逐项实现并自证；能在 Linux 本机以单测或夹具证明的写明命令与结果；需要 E2E 的写 spec 交 Lead；属于用户授权免测（Windows/macOS、真实 SSH/密钥、真实远程机器、release 打包）的写“未验证（用户自测）”。

- 运行附件 — 原始日志、探针输出放 /home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U08-extensions-gateway/，不提交。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t245
- task — task14.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task14.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report14.md
- 业务验收报告 — <路径>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动范围、单测/类型检查命令与结果、需 Lead 运行的 E2E spec 与用例名、未验证项>

## 阻碍与接续

<无则写无>

## Lead 验收

（worker 留空）
```

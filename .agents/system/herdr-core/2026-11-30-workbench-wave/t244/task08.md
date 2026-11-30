# task08.md 修复第六批 homecli E2E 失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/topic.md
- 通用约定 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/rules.md（必须先读并遵守）
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/manifest.tsv
- terminal_address — t244
- 身份核对 — 本机默认 Core，worker 进程 HC_TERMINAL_ID 应为 t244
- 当前任务 — task08.md，须与 manifest 一致
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/task08.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/report08.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/tasks/11-candidate.md（验收报告 /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/11-candidate.md，你写“实施记录”部分）
- Lead 回告方式 — hc send t23z "<回执绝对路径>"
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote（分支 wave/remote）
- 接续依据 — report07.md

## 目标与输入

先 git merge --no-edit main。Lead 在 main@ba5104c0 运行第六批（日志 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-6-N.log，输出 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/results/e2e-6-N/；运行时注入 HUHU_HOMECLI_HC_BIN=/home/wta/.local/bin/hc）：
- e2e-6-22 homecli-machines.spec.ts 6 例全部失败：homecli.workspaces.launch 返回 INVALID_INPUT（baseVersion、target invalid_type）——#19 08（t241，已离场）改了 launch 合同，E2E 夹具未随之更新；请按现行合同修正所有调用方/夹具（产品若漏传也修）。
- e2e-6-21 homecli-workbench-tools.spec.ts:7 与 :50（#19 09）。
- e2e-6-23 homecli-candidate.spec.ts:50（#19 11）。
- e2e-6-24 web-share.spec.ts:86（#19 10）：NAME_CONFLICT「这个目录已有 Space」，夹具重复创建或清理不足。
修复并在对应报告追加，回执列出复跑用例。t241 已回收，#19 08/09 的后续修复归你。

## 读写范围与产物

- 可读范围 — 整个仓库、主检出 /home/wta/projects/huhu/temp/sources/、批次与各 Change 文档。
- 可写业务范围 — 本检出中实现上述票所需的源代码、单测、Playwright spec、`docs/upstream/ledger.md` 条目，以及本票同名验收报告的“实施记录”。
- 禁止改动 — 其他检出；票据勾选；其他 Change 的票据与报告；与本票无关的共享接口。
- 预期产物 — 分支上的提交；验收报告实施记录；回执。

## 验收与验证

按票据“验收”清单逐项实现并自证；能在 Linux 本机以单测或夹具证明的写明命令与结果；需要 E2E 的写 spec 交 Lead；属于用户授权免测（Windows/macOS、真实 SSH/密钥、真实远程机器、release 打包）的写“未验证（用户自测）”。

- 运行附件 — 原始日志、探针输出放 /home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/11-candidate/，不提交。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t244
- task — task08.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/task08.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/report08.md
- 业务验收报告 — <路径>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动范围、单测/类型检查命令与结果、需 Lead 运行的 E2E spec 与用例名、未验证项>

## 阻碍与接续

<无则写无>

## Lead 验收

（worker 留空）
```

# task10.md 修复全量 Vitest 自动化与 homecli 失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/topic.md
- 通用约定 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/rules.md（必须先读并遵守）
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/manifest.tsv
- terminal_address — t244
- 身份核对 — 本机默认 Core，worker 进程 HC_TERMINAL_ID 应为 t244
- 当前任务 — task10.md，须与 manifest 一致
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/task10.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/report10.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/tasks/11-candidate.md（验收报告 /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/11-candidate.md，你写“实施记录”部分）
- Lead 回告方式 — hc send t23z "<回执绝对路径>"
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote（分支 wave/remote）
- 接续依据 — report09.md

## 目标与输入

Lead 在 main@6c19d729 跑全量 Vitest（maxWorkers 3，日志 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/final-vitest.log，51 例失败/14 文件）。先 git merge --no-edit main，再用 flock 单文件 vitest 复现；单独复现不出时检查是否依赖时序或测试间共享状态，按真实根因修复（测试过期则按现行合同更新测试，产品缺陷则修产品），不放宽断言。修复后在相关票据报告追加，回执列出每个文件的单跑结果。
你负责：
- plugins/automations/test/service.test.ts 25 例：terminal/agent 动作 state 'failed'/'unknown' 代替 succeeded、Cannot set properties of undefined (setting 'requestId')、重启对账等——疑为 homecli launch 合同（#19 08 baseVersion/target）与 NATIVE_HISTORY_SERVICE 改名后自动化侧夹具或调用未随之更新。
- apps/engine/test/dashboard-recovery.test.ts「原 v1 业务卡备份保留实例 ID…」：expected 'unknown' to be 'succeeded'，可能同源。
t246（新 SSH worker）同在 wave-remote 处理 SSH/Mail/Versioning 失败；提交前 git add 仅限自己的路径，与其协调提交顺序。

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
- task — task10.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/task10.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/report10.md
- 业务验收报告 — <路径>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动范围、单测/类型检查命令与结果、需 Lead 运行的 E2E spec 与用例名、未验证项>

## 阻碍与接续

<无则写无>

## Lead 验收

（worker 留空）
```

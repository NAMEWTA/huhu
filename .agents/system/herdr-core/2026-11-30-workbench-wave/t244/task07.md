# task07.md #19 11 同一候选实机验收（实施部分）

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/topic.md
- 通用约定 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/rules.md（必须先读并遵守）
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/manifest.tsv
- terminal_address — t244
- 身份核对 — 本机默认 Core，worker 进程 HC_TERMINAL_ID 应为 t244
- 当前任务 — task07.md，须与 manifest 一致
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/task07.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/report07.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/tasks/11-candidate.md（验收报告 /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/11-candidate.md，你写“实施记录”部分）
- Lead 回告方式 — hc send t23z "<回执绝对路径>"
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote（分支 wave/remote）
- 接续依据 — report06.md（#19 10 已交回）

## 目标与输入

#19 11 最终签收由 Lead 在同一候选执行。你负责其中的实施：
1) 按 #19 01 冻结的测量口径，实现可重复的性能/资源脚本（1/4/8 pane、冷热进入、持续输出、资源回收），放 scripts/ 下，并在本机小规模试跑一次（持锁）验证可用；正式数据 Lead 采集。
2) 汇总 Issue §13.1–13.4 全部判据（7/9/9/6 项）与 §13.5–6 到 11 报告：每项列出证据所在票/单测/待 Lead 运行的 E2E，或“未验证（用户自测）”（真实远程 HC machine、真实 SSH/密钥、Windows/macOS、安装包）。
3) 补齐缺失的 Linux E2E（只写不跑），覆盖 program.md 组合场景 1 中 homecli 一侧（停用 SSH 后添加两台 HC machine——本机两个隔离 Core 代替、开 Agent、断线重挂、查历史）。
同检出 t243（#20 修复）、t241（#19 08/09 修复）在工作，避免同时改同一文件。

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
- task — task07.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/task07.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/report07.md
- 业务验收报告 — <路径>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动范围、单测/类型检查命令与结果、需 Lead 运行的 E2E spec 与用例名、未验证项>

## 阻碍与接续

<无则写无>

## Lead 验收

（worker 留空）
```

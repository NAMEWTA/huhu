# task01.md 修复最终候选全量 E2E 的 SSH 失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/topic.md
- 通用约定 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/rules.md（必须先读并遵守）
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/manifest.tsv
- terminal_address — t247
- 身份核对 — 本机默认 Core，worker 进程 HC_TERMINAL_ID 应为 t247
- 当前任务 — task01.md，须与 manifest 一致
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t247/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t247/report01.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/tasks/10-candidate.md（验收报告 /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/evidences/10-candidate.md，你写“实施记录”部分）
- Lead 回告方式 — hc send t23z "<回执绝对路径>"
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote（分支 wave/remote）
- 接续依据 — 无

## 目标与输入

先 git merge --no-edit main。Lead 在最终候选 main@cc6b4b6f 跑全量 E2E（1 worker，共 112 spec，36 例失败；静态门禁、typecheck、Vitest、test:vendor 已全部通过）。你负责的失败清单：/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/c2-e2e-fails-ssh.txt（每行：批次标签 | spec:行 › 用例 ⇒ 首个错误）。日志 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/<批次标签>.log，trace 与 error-context 在 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/results/<批次标签>/。这些多为本波改动（homecli 重写、SSH 信息架构、YAML 标签、共享 TabStrip、编辑器工具栏等）后未同步的旧 spec，也可能是真实回归：逐例读 error-context/trace 判定，测试过期则按现行规格更新 spec 并保持原验收意图（不删断言凑通过，确需删改写明理由与规格依据），产品回归则修产品并补单测。完成后回执列出每例的判定（spec 过期/产品缺陷）与改动；E2E 由 Lead 复跑。 你是新的 SSH worker（前任 t246 已回收，回执见 /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t246/）。t244 同在 wave-remote，git add 仅限自己的路径并协调提交顺序。

## 读写范围与产物

- 可读范围 — 整个仓库、主检出 /home/wta/projects/huhu/temp/sources/、批次与各 Change 文档。
- 可写业务范围 — 本检出中实现上述票所需的源代码、单测、Playwright spec、`docs/upstream/ledger.md` 条目，以及本票同名验收报告的“实施记录”。
- 禁止改动 — 其他检出；票据勾选；其他 Change 的票据与报告；与本票无关的共享接口。
- 预期产物 — 分支上的提交；验收报告实施记录；回执。

## 验收与验证

按票据“验收”清单逐项实现并自证；能在 Linux 本机以单测或夹具证明的写明命令与结果；需要 E2E 的写 spec 交 Lead；属于用户授权免测（Windows/macOS、真实 SSH/密钥、真实远程机器、release 打包）的写“未验证（用户自测）”。

- 运行附件 — 原始日志、探针输出放 /home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/，不提交。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t247
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t247/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t247/report01.md
- 业务验收报告 — <路径>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动范围、单测/类型检查命令与结果、需 Lead 运行的 E2E spec 与用例名、未验证项>

## 阻碍与接续

<无则写无>

## Lead 验收

（worker 留空）
```

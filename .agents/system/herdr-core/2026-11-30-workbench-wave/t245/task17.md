# task17.md 修复 U09 Linux 矩阵失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/topic.md
- 通用约定 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/rules.md（必须先读并遵守）
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/manifest.tsv
- terminal_address — t245
- 身份核对 — 本机默认 Core，worker 进程 HC_TERMINAL_ID 应为 t245
- 当前任务 — task17.md，须与 manifest 一致
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task17.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report17.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/tasks/U09-windows-candidate.md（验收报告 /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U09-windows-candidate.md，你写“实施记录”部分）
- Lead 回告方式 — hc send t23z "<回执绝对路径>"
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux（分支 wave/ux）
- 接续依据 — report16.md

## 目标与输入

先 git merge --no-edit main。Lead 在 main@ee2be0d7 的桌面开发构建上按 U09 分组运行 ux-matrix.spec（HUHU_U09_DESKTOP_APP=/home/wta/projects/huhu/apps/desktop，xvfb 2880x1620）。1–6 组结果：知识库、任务与日期、账本、邮件四组 18/18 失败，自动化表单 4 失败（800×600 超时 120s），扩展网关 4 失败。清单 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/u09-fails-1-6.txt（每行：批次 | 用例 › 检查点 ⇒ 首错），日志 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/u09-N.log，截图/trace/error-context 在 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/results/u09-N/。7、8 组（homecli、SSH）跑完后追加。
主要类型：800×600 时 #root 横向滚动（如 K1-explorer scroll 367）、W1-notes-multiline 文档标签焦点、T 组 task-save 焦点、L1 记一笔对话框日期输入数量、M1 回复表单/添加邮箱按钮视口、横向边界。逐例判定：布局/焦点产品缺陷则修产品（这正是 U09 要抓的），矩阵 spec 假设过期则更新 spec 并保留验收意图。按 zh-modern-web-guidance 处理前端改动。回执列出每类根因与改动，E2E 由 Lead 复跑。

## 读写范围与产物

- 可读范围 — 整个仓库、主检出 /home/wta/projects/huhu/temp/sources/、批次与各 Change 文档。
- 可写业务范围 — 本检出中实现上述票所需的源代码、单测、Playwright spec、`docs/upstream/ledger.md` 条目，以及本票同名验收报告的“实施记录”。
- 禁止改动 — 其他检出；票据勾选；其他 Change 的票据与报告；与本票无关的共享接口。
- 预期产物 — 分支上的提交；验收报告实施记录；回执。

## 验收与验证

按票据“验收”清单逐项实现并自证；能在 Linux 本机以单测或夹具证明的写明命令与结果；需要 E2E 的写 spec 交 Lead；属于用户授权免测（Windows/macOS、真实 SSH/密钥、真实远程机器、release 打包）的写“未验证（用户自测）”。

- 运行附件 — 原始日志、探针输出放 /home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/，不提交。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t245
- task — task17.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task17.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report17.md
- 业务验收报告 — <路径>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动范围、单测/类型检查命令与结果、需 Lead 运行的 E2E spec 与用例名、未验证项>

## 阻碍与接续

<无则写无>

## Lead 验收

（worker 留空）
```

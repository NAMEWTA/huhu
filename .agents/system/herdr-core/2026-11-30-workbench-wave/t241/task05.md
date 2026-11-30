# task05.md #19 08 终端画布与生命周期（切换到 wave-remote 检出）

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/topic.md
- 通用约定 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/rules.md（必须先读并遵守）
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/manifest.tsv
- terminal_address — t241
- 身份核对 — 本机默认 Core，worker 进程 HC_TERMINAL_ID 应为 t241
- 当前任务 — task05.md，须与 manifest 一致
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t241/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t241/report05.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/tasks/08-terminal-canvas.md（验收报告 /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/08-terminal-canvas.md，你写“实施记录”部分）
- Lead 回告方式 — hc send t23z "<回执绝对路径>"
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote（分支 wave/remote）
- 接续依据 — report04.md（M6 已交回）

## 目标与输入

本任务工作目录改为 /home/wta/projects/huhu/.agents/dev/worktree/wave-remote（分支 wave/remote），先 cd 过去，所有 git 与测试命令都在那里执行。
前置：本票需要 main 上 U01 的最新共享标签栏（含修复 2febaf03）。wave-remote 目前因 t244 的未提交改动无法合并 main；t244 已被要求提交后执行 `git merge --no-edit main`。你先阅读与设计（#19 spec §4 herdr-app 对照表、已确认原型 4a87fc9c、prototype-review.md、07 票及 /home/wta/projects/huhu/temp/sources/herdr-app 固定版本的 mods/tabs、mods/pane、src/window.rs），确认 `git log --oneline | grep 2febaf03` 有结果后再改 UI 代码。
实现 #19 08（见票据）：四向分栏、焦点/尺寸恢复、观察与控制、准确的关闭后果（关闭 pane/Tab/工作区时列出受影响集合、安全初始焦点与取消后焦点），接入 U01 生产标签栏并删除 homecli 旧私有菜单。你是 packages/ui 公共 TerminalView 的维护者：#20 05（def1a3c1）已用它接 SSH 并加了输出 ACK，你的公共改动必须保持 SSH 终端回归通过（运行 plugins/ssh 相关终端单测）。同检出 t243（#20 09）与 t244（#19 06，plugins/agent-cli engine、tasks、automations）在工作，你的写入范围是 plugins/agent-cli/src/ui 的画布/标签/布局与 packages/ui TerminalView。

## 读写范围与产物

- 可读范围 — 整个仓库、主检出 /home/wta/projects/huhu/temp/sources/、批次与各 Change 文档。
- 可写业务范围 — 本检出中实现上述票所需的源代码、单测、Playwright spec、`docs/upstream/ledger.md` 条目，以及本票同名验收报告的“实施记录”。
- 禁止改动 — 其他检出；票据勾选；其他 Change 的票据与报告；与本票无关的共享接口。
- 预期产物 — 分支上的提交；验收报告实施记录；回执。

## 验收与验证

按票据“验收”清单逐项实现并自证；能在 Linux 本机以单测或夹具证明的写明命令与结果；需要 E2E 的写 spec 交 Lead；属于用户授权免测（Windows/macOS、真实 SSH/密钥、真实远程机器、release 打包）的写“未验证（用户自测）”。

- 运行附件 — 原始日志、探针输出放 /home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/08-terminal-canvas/，不提交。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t241
- task — task05.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t241/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t241/report05.md
- 业务验收报告 — <路径>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动范围、单测/类型检查命令与结果、需 Lead 运行的 E2E spec 与用例名、未验证项>

## 阻碍与接续

<无则写无>

## Lead 验收

（worker 留空）
```

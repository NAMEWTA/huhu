# task05.md #19 09 Agents、历史与工作区工具

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/topic.md
- 通用约定 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/rules.md（必须先读并遵守）
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/manifest.tsv
- terminal_address — t244
- 身份核对 — 本机默认 Core，worker 进程 HC_TERMINAL_ID 应为 t244
- 当前任务 — task05.md，须与 manifest 一致
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/report05.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/tasks/09-workbench-tools.md（验收报告 /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/09-workbench-tools.md，你写“实施记录”部分）
- Lead 回告方式 — hc send t23z "<回执绝对路径>"
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote（分支 wave/remote）
- 接续依据 — report04.md（#19 05–06 与审查修复已交回）

## 目标与输入

实现 #19 09（见票据）：Agent 树（父子、pin/已读、运行/等待/需处理/结束/未知）与 Peek、历史抽屉（用 05 的历史端口）、Files、Changes、Worktree、模板、命令与设置，按已确认原型 4a87fc9c 与 #19 spec §4 herdr-app 对照（/home/wta/projects/huhu/temp/sources/herdr-app 固定版本 mods/agents、mods/peek、mods/files 等）。去掉截图 12 中的自创件（常驻会话历史栏、Spaces 标题旁三图标、虚线新建 Space）。
#19 08（终端画布、TabStrip 接入、pane 生命周期、关闭后果、keep/park 入口）由 t241 在同检出实现，写入 WorkspaceCanvas、布局、target-workspaces*、terminal-bridge 的只读控制查询等。你负责侧栏与辅助栏面板及其 Engine 能力；需要 08 的视图动作（如 Peek→keep 到 pane、park 回树）时，先 hc send t241 约定接口，避免同时改同一文件。日期等使用 U01/U02 原语。

## 读写范围与产物

- 可读范围 — 整个仓库、主检出 /home/wta/projects/huhu/temp/sources/、批次与各 Change 文档。
- 可写业务范围 — 本检出中实现上述票所需的源代码、单测、Playwright spec、`docs/upstream/ledger.md` 条目，以及本票同名验收报告的“实施记录”。
- 禁止改动 — 其他检出；票据勾选；其他 Change 的票据与报告；与本票无关的共享接口。
- 预期产物 — 分支上的提交；验收报告实施记录；回执。

## 验收与验证

按票据“验收”清单逐项实现并自证；能在 Linux 本机以单测或夹具证明的写明命令与结果；需要 E2E 的写 spec 交 Lead；属于用户授权免测（Windows/macOS、真实 SSH/密钥、真实远程机器、release 打包）的写“未验证（用户自测）”。

- 运行附件 — 原始日志、探针输出放 /home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/09-workbench-tools/，不提交。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t244
- task — task05.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/report05.md
- 业务验收报告 — <路径>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动范围、单测/类型检查命令与结果、需 Lead 运行的 E2E spec 与用例名、未验证项>

## 阻碍与接续

<无则写无>

## Lead 验收

（worker 留空）
```

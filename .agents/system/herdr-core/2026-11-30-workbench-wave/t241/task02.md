# task02.md U03 知识库：系统回收站、顶部属性、YAML 标签、侧栏精简

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/topic.md
- 通用约定 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/rules.md（必须先读并遵守）
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/manifest.tsv
- terminal_address — t241
- 身份核对 — 本机默认 Core，worker 进程 HC_TERMINAL_ID 应为 t241
- 当前任务 — task02.md，须与 manifest 一致
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t241/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t241/report02.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/tasks/U03-knowledge.md（验收报告 /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U03-knowledge.md，你写“实施记录”部分）
- Lead 回告方式 — hc send t23z "<回执绝对路径>"
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux（分支 wave/ux）
- 接续依据 — U02 已交回：report01.md

## 目标与输入

实现界面修复 U03（见票据）。先做不依赖 U01 的部分：Notes/Tasks/Inbox 共用的系统删除通道（经宿主接口 `window.huhuHost` 送系统回收站，Web 端有对应宿主实现或明确能力降级）、生产 YAML 标签解析与索引（字符串或字符串数组可作标签，受管字段只读）、顶部属性面板的数据层。界面部分使用 U01 的共享骨架/表单原语：t240 正在同一检出实现 U01，组件以其已提交或已写入的 `packages/ui` 导出为准；若 U01 尚未提供所需原语，先实现其余部分并在回执说明。注意 #18 M8/M9a/M11 会消费你的属性面板与系统还原通道（见 program.md 跨 Change 归属表），接口要稳定、可被 #18 复用。
不改 U01 的写入范围（共享骨架/表单/表格/标签栏组件、workbench shell、notes tabs）。E2E 只写不跑。

## 读写范围与产物

- 可读范围 — 整个仓库、主检出 /home/wta/projects/huhu/temp/sources/、批次与各 Change 文档。
- 可写业务范围 — 本检出中实现上述票所需的源代码、单测、Playwright spec、`docs/upstream/ledger.md` 条目，以及本票同名验收报告的“实施记录”。
- 禁止改动 — 其他检出；票据勾选；其他 Change 的票据与报告；与本票无关的共享接口。
- 预期产物 — 分支上的提交；验收报告实施记录；回执。

## 验收与验证

按票据“验收”清单逐项实现并自证；能在 Linux 本机以单测或夹具证明的写明命令与结果；需要 E2E 的写 spec 交 Lead；属于用户授权免测（Windows/macOS、真实 SSH/密钥、真实远程机器、release 打包）的写“未验证（用户自测）”。

- 运行附件 — 原始日志、探针输出放 /home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U03-knowledge/，不提交。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t241
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t241/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t241/report02.md
- 业务验收报告 — <路径>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动范围、单测/类型检查命令与结果、需 Lead 运行的 E2E spec 与用例名、未验证项>

## 阻碍与接续

<无则写无>

## Lead 验收

（worker 留空）
```

# task11.md 修复最终候选的 CSS 前缀与 Knip 问题

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/topic.md
- 通用约定 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/rules.md（必须先读并遵守）
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/manifest.tsv
- terminal_address — t242
- 身份核对 — 本机默认 Core，worker 进程 HC_TERMINAL_ID 应为 t242
- 当前任务 — task11.md，须与 manifest 一致
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/task11.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/report11.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/tasks/M11-workbench-release.md（验收报告 /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/evidences/M11-workbench-release.md，你写“实施记录”部分）
- Lead 回告方式 — hc send t23z "<回执绝对路径>"
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge（分支 wave/knowledge）
- 接续依据 — report10.md

## 目标与输入

先 git merge --no-edit main（main 已含全部分支、oxfmt 格式化提交 90936598 和 notices 重生成）。Lead 在最终候选 main@90936598 跑全套：typecheck、Vitest 2778 通过、test:vendor 9146 通过、format、开发证据、ok-patches、sync-version 均通过。剩余：
- pnpm lint 的 check-css-classes：plugins/notes/src/ui/notes.css 35 处 .knowledge-* / .wiki-* 类名不符合前缀规则（notes 插件须用 notes- 前缀；不要登记为历史遗留，这些是本波新增）。同步改 TSX 引用与 E2E/单测选择器。清单 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/final-lint-classes.txt。
- pnpm knip：Unused devDependencies — tsx plugins/notes/package.json:37（上一轮为满足 Unlisted 加入，现又判未用；查明测试实际如何引用 tsx，二者择一使 knip 通过，锁文件随之同步）。
自证：node scripts/check-css-classes.mjs、相关单测、notes typecheck、对改动文件 oxlint；改依赖后 pnpm install --frozen-lockfile 能通过。全仓 lint/knip 由 Lead 复跑。注意：提交前先 git merge main，避免与格式化提交冲突。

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
- task — task11.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/task11.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/report11.md
- 业务验收报告 — <路径>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动范围、单测/类型检查命令与结果、需 Lead 运行的 E2E spec 与用例名、未验证项>

## 阻碍与接续

<无则写无>

## Lead 验收

（worker 留空）
```

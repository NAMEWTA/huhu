# task15.md 修复全量 Vitest 界面与内核失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/topic.md
- 通用约定 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/rules.md（必须先读并遵守）
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/manifest.tsv
- terminal_address — t245
- 身份核对 — 本机默认 Core，worker 进程 HC_TERMINAL_ID 应为 t245
- 当前任务 — task15.md，须与 manifest 一致
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task15.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report15.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/tasks/U08-extensions-gateway.md（验收报告 /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U08-extensions-gateway.md，你写“实施记录”部分）
- Lead 回告方式 — hc send t23z "<回执绝对路径>"
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux（分支 wave/ux）
- 接续依据 — report14.md

## 目标与输入

Lead 在 main@6c19d729 跑全量 Vitest（maxWorkers 3，日志 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/final-vitest.log，51 例失败/14 文件）。先 git merge --no-edit main，再用 flock 单文件 vitest 复现；单独复现不出时检查是否依赖时序或测试间共享状态，按真实根因修复（测试过期则按现行合同更新测试，产品缺陷则修产品），不放宽断言。修复后在相关票据报告追加，回执列出每个文件的单跑结果。
你负责：
- apps/desktop/test/mcp-sources-panel.test.ts「renders visible loading and empty states for sources」：空态后仍有 role=status 骨架（hu-data-table-skeleton）。
- packages/kernel/test/server.test.ts 2 例：WS 事件「撤销工作台凭据仅关闭该凭据的事件流」（收到 hello 而非 entity.changed）、「断线重连按 lastSeq 补发；超出缓冲 resync」（[0] vs [2,3]）。
- apps/engine/test/engine.test.ts「AR-15 档案及类型工具默认关闭，可逐项开放」：actual value must be number or bigint, received undefined。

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
- task — task15.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task15.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report15.md
- 业务验收报告 — <路径>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动范围、单测/类型检查命令与结果、需 Lead 运行的 E2E spec 与用例名、未验证项>

## 阻碍与接续

<无则写无>

## Lead 验收

（worker 留空）
```

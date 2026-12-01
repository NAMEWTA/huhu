# task03.md 修复 U02 的两个 E2E 失败，然后实现 U07 自动化与提醒表单

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/topic.md
- 通用约定 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/rules.md（必须先读并遵守）
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/manifest.tsv
- terminal_address — t241
- 身份核对 — 本机默认 Core，worker 进程 HC_TERMINAL_ID 应为 t241
- 当前任务 — task03.md，须与 manifest 一致
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t241/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t241/report03.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/tasks/U07-automations.md（验收报告 /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U07-automations.md，你写“实施记录”部分）
- Lead 回告方式 — hc send t23z "<回执绝对路径>"
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux（分支 wave/ux）
- 接续依据 — report02.md（U03 已交回）

## 目标与输入

第一步（回归修复，优先）：Lead 在 main（6ac07fe2，含 U01+U02）运行下列 E2E 失败：
(1) `tests/e2e/workflows/task-journey.spec.ts` 「T4.1 与 T5.5 在工作台处理 DST 回拨与缺口…」：spec:605 期待 `editor.getByRole("alert")` 含“此时区没有这个时间”，未出现。日志 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-1-3.log。
(2) `tests/e2e/workflows/acceptance.spec.ts` 「任务详情的一次性跟进可辨别时钟回拨、改期和取消」：spec:1450 打开“一次性跟进”对话框后期望 group“跟进时间”获得焦点，实际未聚焦（"inactive"）。日志 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-1-4.log。
trace 在 /home/wta/projects/huhu/test-results/。分析是新日期组件的产品缺陷还是测试需按新组件语义更新（缺口时刻必须给出提示、对话框初始焦点要落到首个字段，这是规格要求，不得删断言规避），修复并提交（fix(ui): ... (U02)），在 U02 报告实施记录追加。
第二步：实现界面修复 U07 自动化与提醒表单（见票据）：三区表单与摘要，使用 U01/U02 原语。写入范围 plugins/automations 及任务提醒/定时表单（与 U04 的 TaskEditor 分工见 plan.md：U04 负责 TaskEditor 和列表，U07 负责任务提醒与定时表单；与 t240 协调，避免同时改同一文件）。

## 读写范围与产物

- 可读范围 — 整个仓库、主检出 /home/wta/projects/huhu/temp/sources/、批次与各 Change 文档。
- 可写业务范围 — 本检出中实现上述票所需的源代码、单测、Playwright spec、`docs/upstream/ledger.md` 条目，以及本票同名验收报告的“实施记录”。
- 禁止改动 — 其他检出；票据勾选；其他 Change 的票据与报告；与本票无关的共享接口。
- 预期产物 — 分支上的提交；验收报告实施记录；回执。

## 验收与验证

按票据“验收”清单逐项实现并自证；能在 Linux 本机以单测或夹具证明的写明命令与结果；需要 E2E 的写 spec 交 Lead；属于用户授权免测（Windows/macOS、真实 SSH/密钥、真实远程机器、release 打包）的写“未验证（用户自测）”。

- 运行附件 — 原始日志、探针输出放 /home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U07-automations/，不提交。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t241
- task — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t241/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t241/report03.md
- 业务验收报告 — <路径>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动范围、单测/类型检查命令与结果、需 Lead 运行的 E2E spec 与用例名、未验证项>

## 阻碍与接续

<无则写无>

## Lead 验收

（worker 留空）
```

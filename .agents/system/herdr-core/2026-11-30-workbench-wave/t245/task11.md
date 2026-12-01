# task11.md 修复第五批整合 E2E 的任务与工作台失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/topic.md
- 通用约定 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/rules.md（必须先读并遵守）
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/manifest.tsv
- terminal_address — t245
- 身份核对 — 本机默认 Core，worker 进程 HC_TERMINAL_ID 应为 t245
- 当前任务 — task11.md，须与 manifest 一致
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task11.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report11.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/tasks/U04-tasks.md（验收报告 /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U04-tasks.md，你写“实施记录”部分）
- Lead 回告方式 — hc send t23z "<回执绝对路径>"
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux（分支 wave/ux）
- 接续依据 — report10.md

## 目标与输入

Lead 在 main@7eff73d3 运行第五批 E2E（含你 task05 的修复），仍失败（日志 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-5-N.log，输出 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/results/e2e-5-N/）：
- e2e-5-0 task-journey.spec.ts:590 T4.1/T5.5 DST：toBeVisible 元素未找到（第三次失败，请彻底查清日期组件“较早/较晚”选择器与提示的真实 DOM）。
- e2e-5-3 shell.spec.ts:3212 任务界面：getByTestId('detail-title') 命中 2 个元素（strict）。
- e2e-5-4 tasks-layout.spec.ts:93 U04 1280×800 125% 双栏键盘创建（toBe 不符）。
- e2e-5-5 workbench-pages.spec.ts:219 UX06 / TW8 AT-A14 转换身份、待处理跳转与通知清除。
先在 wave-ux 执行 git merge --no-edit main 取最新；判断产品缺陷还是测试问题，修复并在对应报告追加。按团队约定：同一问题两次修复仍失败，第三次动手前先把复现、两次假设与改动、结果写清楚并回告 Lead（Lead 会请顾问分析）——T4.1 已属这种情况，请先写分析再动手。

## 读写范围与产物

- 可读范围 — 整个仓库、主检出 /home/wta/projects/huhu/temp/sources/、批次与各 Change 文档。
- 可写业务范围 — 本检出中实现上述票所需的源代码、单测、Playwright spec、`docs/upstream/ledger.md` 条目，以及本票同名验收报告的“实施记录”。
- 禁止改动 — 其他检出；票据勾选；其他 Change 的票据与报告；与本票无关的共享接口。
- 预期产物 — 分支上的提交；验收报告实施记录；回执。

## 验收与验证

按票据“验收”清单逐项实现并自证；能在 Linux 本机以单测或夹具证明的写明命令与结果；需要 E2E 的写 spec 交 Lead；属于用户授权免测（Windows/macOS、真实 SSH/密钥、真实远程机器、release 打包）的写“未验证（用户自测）”。

- 运行附件 — 原始日志、探针输出放 /home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U04-tasks/，不提交。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t245
- task — task11.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task11.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report11.md
- 业务验收报告 — <路径>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动范围、单测/类型检查命令与结果、需 Lead 运行的 E2E spec 与用例名、未验证项>

## 阻碍与接续

<无则写无>

## Lead 验收

（worker 留空）
```

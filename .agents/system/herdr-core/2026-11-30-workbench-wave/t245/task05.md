# task05.md 修复整合检出上的界面修复 E2E 失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/topic.md
- 通用约定 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/rules.md（必须先读并遵守）
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/manifest.tsv
- terminal_address — t245
- 身份核对 — 本机默认 Core，worker 进程 HC_TERMINAL_ID 应为 t245
- 当前任务 — task05.md，须与 manifest 一致
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report05.md
- 业务票据和验收 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/tasks/U09-windows-candidate.md（验收报告 /home/wta/projects/huhu/.agents/dev/worktree/wave-ux/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/evidences/U09-windows-candidate.md，你写“实施记录”部分）
- Lead 回告方式 — hc send t23z "<回执绝对路径>"
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-ux（分支 wave/ux）
- 接续依据 — report04.md

## 目标与输入

Lead 在 main@ae25366e（Linux，xvfb）运行第三批 E2E，下列失败归界面修复（U02/U03/U04/U06/U01）。原 U02/U03/U04 实施者现忙于 #18，由你统一修复（wave-ux 已含全部相关代码）。每项日志在 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-3-N.log，Playwright 输出（error-context.md、trace.zip）在 /home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/results/e2e-3-N/：
1) e2e-3-1 task-journey.spec.ts:590 T4.1/T5.5：选择“较晚 UTC-05:00”radio 时 <label class="react-aria-Radio"> 拦截指针，check 超时（U02 重复时刻选择器）。
2) e2e-3-2 acceptance.spec.ts:1430 一次性跟进：同上的 radio 拦截问题。
3) e2e-3-5 explorer-keyboard.spec.ts:176 A07 非 Markdown 副本送系统回收站、外部还原（元素不可见，U03）。
4) e2e-3-6 shell.spec.ts:3202 任务界面：分类计数/搜索/新建/列表看板月历/详情/编辑删除（toContainText 失败，U04）。
5) e2e-3-7 tasks-layout.spec.ts:93 U04 1280×800 100% 与 125% 双栏键盘创建（toBeInViewport 失败）。
6) e2e-3-8 workbench-pages.spec.ts:60 UX05 窄窗日期字段；:347 UX07 邮件（getByRole button /部分送达的邮件/ 命中 2 个元素，strict 冲突）。
7) e2e-3-9 a11y.spec.ts:29 axe 每个模块主页面无 serious/critical；:102 知识库两篇笔记后的 axe。
8) e2e-3-10 mail.spec.ts:286 Graph 降权、:1149 桌面原生选择导入附件、:1202 窄屏 Web 9 MiB 附件（toHaveAccessibleDescription 失败）。
逐一判断是产品缺陷还是测试需随新设计更新（保持规格与无障碍要求，不得删断言规避；radio 拦截应修组件让 label/input 行为正确或测试按用户方式点击 label）。修复后逐条在对应 U 报告“实施记录”追加，提交 fix(...): ...。完成后回执列出每条处理结论，Lead 统一重跑。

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
- task — task05.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t245/report05.md
- 业务验收报告 — <路径>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<提交 SHA 列表、改动范围、单测/类型检查命令与结果、需 Lead 运行的 E2E spec 与用例名、未验证项>

## 阻碍与接续

<无则写无>

## Lead 验收

（worker 留空）
```

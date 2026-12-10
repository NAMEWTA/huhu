# UX12 跨域视觉审计与窄窗基线回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release
- 执行者 — t2f6，Lead t2dd，[task01.md](task01.md)
- 实施状态 — done，运行验收待 Lead
- 检出 — /home/wta/projects/huhu/.agents/dev/worktree/seven-visual-matrix，batch/seven-visual-matrix
- 基线 — 497044045；交付 HEAD — 9bad8b8ed10ddb2c96241439fa68e5c6e22848fa
- 从基线起按顺序提交 — 905cf92e2、ef472b610、d37daedfa、734f4173d、9bad8b8ed

## 实施

只改 tests/e2e/visual-audit.spec.ts 与 tests/e2e/workflows/workbench-baseline.spec.ts。截图 Vault 保留 notes、tasks、automations 的开启默认值，并显式启用 inbox、ledger、mail、homecli、safe、ssh、versioning。原采集标识、视口、主题及输出格式保留。

四个自动化构图分别走真实计划目录、计划编辑器、Cron 和内置任务提醒模板。每日提醒需要预览后保存。窄窗用例保留时刻预览、焦点、放弃草稿与双宿主断言，按宿主核对固定终端动作权限。知识检索范围用独立 Chromium 和真实 Web Key 进入主壳，核对有权与无权的两条记忆。插件发现、网关批量关闭、任务执行目标、笔记窄窗和 HomeCLI 分栏按现行控件操作。Shell 启动用例显式指定程序。

## 已核对

- 两份 TypeScript 源码经 TypeScript 5.9.3 createSourceFile 解析，语法诊断均为零。
- 相对 497044045 的 git diff --check 通过。AST 对比两文件分别 81、14 处用例声明及其标识表达式逐项一致，包含循环注册入口。
- Lead 首轮反馈 E2E 收集到 visual-audit 时无法解析根目录 @huhu/contracts，整组未运行。d37daedfa 已切换为同级 spec 使用的合约源码相对路径。
- 执行了项目 Modern Web Guidance 的 search 和 retrieve，窄表单核对覆盖列布局、真实控件和焦点恢复。

## 未运行与接续

未运行单测、E2E、构建、类型检查或截图采集。Lead 负责在同一整合候选串行复验。建议分别选取以下定向入口，目录变量采用候选实际路径。

```sh
HUHU_SHOTS_DIR="$(mktemp -d)" pnpm e2e tests/e2e/visual-audit.spec.ts -g 'ux-automation-template$'
HUHU_U0_DESKTOP_APP="$PWD/apps/desktop" pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g 'U1 Inbox'
```

额外定向标识为 ux-automation-list、ux-gateway-policy、k18-restricted，以及基线 UX08 和 UX10（终端路径需设置现有官方 HC）。视觉用例沿用既有失败取图约定，验收逐项核对目标 .app.png、FAILED 图与 Playwright 附件。尚无修复后运行或签图结果。

## Lead 验收

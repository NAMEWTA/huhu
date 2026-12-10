# UI09 AC5 · 十插件双宿主贡献矩阵

- 执行者 t2f6，Lead t2dd，[task04.md](task04.md)。
- 从整合提交 `16da5788a` 建立分支 `batch/ui09-contributions`。交付提交 `4aed544d1e4e802037e48a645774ec5f1bfb2411`，仅新增 [ui09-contributions.spec.ts](/home/wta/projects/huhu/.agents/dev/worktree/seven-visual-matrix/tests/e2e/workflows/ui09-contributions.spec.ts)。
- 本票已交付用例。第三轮原生 IME 的 1/1 属于 AC3。AC5 完整同库矩阵尚待 Lead 在整合候选实跑。

## 现有实跑覆盖

- 桌面 Tasks、Inbox、Mail 的操作与窄屏回焦，历史差异和 Safe 锁定、复制反馈，2/2。[desktop-module-checks2.log](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/desktop-module-checks2.log)
- Notes 选区与菜单回焦、Safe 与普通终端、Versioning 历史和 Git 选择均有桌面通过记录。Ledger 的九页和报表下钻亦有独立通过记录。[ui05-core-desktop.log](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/ui05-core-desktop.log) · [ui06-ledger-native.log](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/ui06-ledger-native.log)
- 自动化表单、HomeCLI、邮件、扩展和网关有桌面矩阵分项；SSH 工作台另有通过记录。[matrix-optional.log](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/matrix-optional.log) · [matrix-ssh.log](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/matrix-ssh.log)
- H5 套件 6/6，包括 1280px 各模块深链、手机 320/390/819/820px 主从导航断点及 HomeCLI 终端控制。断点用例和深链用例分别取证。上述记录均不能确认同一 Vault 在四个视口逐项打开所有设置页和首页卡片。[h5-layout.log](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/h5-layout.log)

## 贡献清点与矩阵入口

按 `plugins/<id>/src/ui/index.tsx` 及其引用组件核对模块、全局设置与首页卡片。表内“无”表示该插件未注册这一类贡献。每行均由新用例在 Electron 1280、独立 Chromium 1280 和触屏 Chromium 390/320 依次进入。以下为断言范围，实测状态随候选产物登记。

| 插件 | 模块 | 全局设置 | 首页卡片 | 核心控件或专业入口 |
| --- | --- | --- | --- | --- |
| tasks | 任务 | 无 | 我的任务 | 快捷输入、完成按钮与任务关系图 |
| notes | 知识库 | 无 | 最近笔记 | 资源树与菜单、Open Knowledge 编辑器 |
| automations | 自动化 | 自动化 | 自动化摘要 | 自动运行控件、计划表单与编辑弹窗 |
| inbox | 收件箱 | 无 | 收件箱 | 主从分栏、收集记录与批选 |
| mail | 邮件 | 无，账号设置在模块内 | 无 | 邮件设置、账号与往来分栏、搜索命令 |
| ledger | 账本 | 无，账本设置为模块分区 | 无 | 业务表格、ECharts、记一笔命令 |
| safe | 保险箱 | 保险箱 | 无 | 主密码表单及凭据显隐 |
| versioning | 版本历史 | 版本与同步 | 版本与同步 | 历史差异、Git 同步与提交图 |
| ssh | 远程连接 | SSH 设置 | SSH 主机 | xterm、文件/工具/终端/工作区辅助界面 |
| homecli | HomeCLI | 智能体 | HomeCLI | xterm、会话与工作台命令 |

同一新 Vault 核对自然默认值，仅 tasks、notes、automations 为 active；从桌面生产能力逐个显式启用其余七个插件。桌面保存五张新增卡片并创建一条可识别的共享任务。三个浏览器上下文通过同一 Host 打开这个 Vault，分别观察真实视口、触摸能力、十个模块正文、五个设置组件和七张实际卡片。四端读回同一任务标题和同一版本卡片实例 ID。停用 Versioning 后核对模块、设置入口撤下及原卡片位置显示停用原因；重新启用后核对原实例、设置及导航入口恢复。手机另核对关闭导航抽屉后焦点回到触发器。各贡献截图检查根页面无横向溢出。业务图表、编辑器、终端的深入操作仍由对应专项用例取证。

Lead 从含交付提交、桌面与独立 Web 均已构建的 Linux 候选根目录，按整机资源门槛独占运行。需要可用的图形显示、Playwright Chromium 和仓库既有 Electron 环境。

```bash
pnpm exec playwright test tests/e2e/workflows/ui09-contributions.spec.ts --workers=1 --reporter=list --output="$PWD/temp/dev/2026-12-10-seven-release/ui09-ac5-contributions"
```

JSON 原件 `ui09-contributions.json` 含实际构建标识、启停回执、各视口与主题密度、完成的步骤和 PNG 文件名，按路径附加。每个视口预期有 10 张模块、5 张设置、7 张卡片截图。运行中断时以日志和已完成步骤为准。

## 辅助窗口及验证缺口

SSH 的四个辅助目标由 `packages/workbench-app/src/workbench.tsx` 依宿主装配。文件会话有独立 Web 路径，工具、终端与工作区原生窗口沿桌面入口。已有对应 E2E，复用以下路径与筛选词，Lead 可逐项在同候选串行运行：

| 入口 | 用例筛选词 |
| --- | --- |
| tests/e2e/ssh/file-properties.spec.ts | A07 外置原生文件窗口；A07 独立 Web 文件会话 |
| tests/e2e/ssh/remaining.spec.ts | H4.3 原生窗口接管；H4.3 整工作区换窗 |
| tests/e2e/ssh/monitoring.spec.ts | H9.3 原生服务器工具 |
| tests/e2e/workflows/ops-ux11.spec.ts | UX11 独立手机 Web 从右缘打开 SSH 面板 |

现存 P05 独立文件页签日志记录一次失败，不能据此签收辅助窗口。本票按派发约定未运行新矩阵、上述专项、构建或其他验证，也未生成实测截图。仅完成源码、既有运行日志及导航指南的查阅；本票手机范围为触屏仿真。[P05 日志](/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/ui06-ssh-portal.log)

# Stage 1 · 邮箱 E2E 与 SSH 窄窗截图状态

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program
- terminal_address — t27p
- task — task05.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report05.md
- 执行结果 — done。已更新派发范围内的脚本，复验和截图待 Lead。
- 工作区 — /home/wta/projects/huhu-program-work，feat/tasks-motion-efficiency，基线 58fcab16c41c1c77f9c1cf7bed2fefe1d0919cb6。改动留在共享工作树。
- 业务验收报告 — Lead 汇入工作台交互动效 Change 的现有验收记录和阶段一视觉复审。

## 改动与检查

- tests/e2e/workflows/mail.spec.ts:606 改为断言唯一邮箱账户空态区域、可操作的首个添加入口，以及无账户时缺少账号栏、联系人栏和阅读占位。保存后确认空态退出、账号和 INBOX 出现。保留回环 IMAP、首次认证失败、退回后输入与焦点保留、实际同步和搜索定位原件。
- tests/e2e/workflows/mail.spec.ts:691 对应三步向导各步的两项底部操作。第三步点对话框「关闭」，确认空态仍在、焦点返回添加入口、账号未创建。保留必填校验、连接信息修改后验证失效、未到达步骤 inert、双击保存只新增一个账号的断言。检查同文件其余测试，Graph 投递、修复认证和删除确认中的「取消」仍对应各自的真实对话框。其余用例的分栏场景已有邮箱。
- tests/e2e/workflows/workbench-pages.spec.ts:362 的 UX07 在 480px 视口从单一空态打开向导，断言「下一步」完整处于视口内，保留 Esc 回焦、邮件设置、已有邮箱后的三栏与窄窗往返信件和逐收件人结果。
- tests/e2e/visual-stage1.spec.ts:539 将 SSH 模块限宽到 840px，等待窄窗状态，连接回环主机后点收起态的「面板」。截图前确认 SSH 面板是打开的原生模态且位于左侧，文件页签已选中，路径为 /home/test，合成 README.md 已显示。保留 1280×800 总画布和现有 motion-ssh-drawer ID。宽屏并排已有 P05 的 1280×800 文件操作与几何验收，本轮没有新增 motion-ssh-panel-wide。

## 验证

三个改动文件的 oxfmt 和 git diff --check 通过。以下为 Playwright 的发现检查，列出 3 个文件的 4 个目标用例，退出码 0。

    pnpm exec playwright test --list tests/e2e/workflows/mail.spec.ts tests/e2e/workflows/workbench-pages.spec.ts tests/e2e/visual-stage1.spec.ts --grep '邮件无账户时|添加邮箱三步流程|UX07|motion-ssh-drawer$'

本轮只改 E2E 脚本。没有执行 E2E 用例、单测、截图、构建、打包、全仓类型检查、lint 或 knip。实际 Electron/Web 状态待 Lead 验收。

## Lead 复验入口

先运行发现检查中列出的三个邮箱功能用例。重采 motion-ssh-drawer 时，沿用阶段一的截图目录和候选入口。以下为 task04 其余受影响用例的定位。§末所列三处既有断言与实际 UI 已有差异，位于本次可写范围之外。

| 功能 | 文件与用例 |
| --- | --- |
| 导览和导航抽屉 | tests/e2e/shell.spec.ts:96「MO06 启动页导览」、:167「MO06 工作台抽屉导览」、:3783「06 工作台导航抽屉」。核对键盘、圆点、目的地及回焦。 |
| 命令面板 | tests/e2e/shell.spec.ts:3549「命令面板：Ctrl+K 打开，搜索并跳转模块，Esc 关闭；内容搜索命中笔记」、:3575「08 展开搜索」、:3650「08 Notes 编辑态」。另跑 tests/e2e/workflows/acceptance.spec.ts:2057「命令面板：搜索结果按来源分组」、:2078「命令面板：桌面和 Web 按命中身份打开任务、收件项与带井号的笔记」、:2141「命令面板：清空或关闭后丢弃迟到结果，取消离场不残留目标请求」。 |
| 删除确认 | tests/e2e/knowledge/system-deletion.spec.ts:62、:110、:148 的 MO03 三条，以及 :186、:238 的 MO08 两条。覆盖初始焦点、遮罩、Esc、永久确认、错误和回执。 |
| 首页目录 | tests/e2e/workflows/dashboard-appearance-package.spec.ts:109「候选看板：卡片目录翻卡与单列长按排序、取消、保存失败重试和重开读回」，以及 tests/e2e/workflows/acceptance.spec.ts:2547「首页看板通过可信目录添加 Git 和 SSH 卡片，停用后保留 SSH 实例」。重采 motion-12-flip 时，另核对短视口末排按钮可滚入视口。 |
| 账本导入 | tests/e2e/workflows/ledger.spec.ts:116「L3 独立 Web 导入四种账单、保留真实重复消费并导出筛选结果」、:1696「P02 两本账切区跨月与导入来源」。 |
| 保险箱新建 | tests/e2e/shell.spec.ts:801「保险箱：多账号创建、编辑、显隐与锁定清除」、:1072「保险箱：窄窗创建三账号，保存回执丢失与编辑冲突」，及 tests/e2e/workflows/safe-tags.spec.ts:52「保险箱标签：复用、随条目保存、改名变色、冲突和解除关联」。 |
| SSH 文件面板 | tests/e2e/ssh/prototype-workbench.spec.ts:73「P05 抽屉高度、菜单回焦与独立文件页签」覆盖宽屏并排。tests/e2e/ssh/lifecycle.spec.ts:336「mo10 SSH 窄窗目录返回恢复焦点，工具切换和通知抽屉保留原终端」覆盖窄窗。 |

### Lead 复跑前须更新的既有断言

- tests/e2e/ssh/lifecycle.spec.ts:378 在窄屏面板的 aside 内查找「收起面板」。现在关闭键位于名为「SSH 面板」的 modal 标题栏，标签为「关闭」。可继续用原 aside 查找四个文件工具页签，用 dialog 的关闭按钮收起并检查焦点返回「面板」。
- tests/e2e/workflows/dashboard-appearance-package.spec.ts:145 仍要求专注卡背面含「当前可用」。v2 背面显示标题、推荐尺寸与来源。后续已有添加操作断言可证明该卡可用。
- tests/e2e/workflows/ledger.spec.ts:169 仍要求回到来源步后标题「选择账单」获焦。紧凑向导由分步条呈现当前步骤，回到此步应断言「账单来源」选择框获焦。

## Lead 验收

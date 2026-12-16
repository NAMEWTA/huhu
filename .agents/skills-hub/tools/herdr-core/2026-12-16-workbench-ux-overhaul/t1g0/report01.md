# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-workbench-ux-overhaul
- terminal_address — t1g0
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-workbench-ux-overhaul\t1g0\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-workbench-ux-overhaul\t1g0\report01.md
- 业务验收报告 — 无
- 执行结果 — done

## 成果与运行指针

2026-12-16 于 D:\Document\code\huhu 完成本地设计交付。Windows 全局 hc 0.1.23，终端 t1g0（codex-ux-overhaul）。Huhu v0.0.7，main @ `47cd17f9e0f7c8dd5b6519fcf945cfa38918b79e`。参考仓库 temp/sources/orca @ `f4cacbba06cf64c1c922c9570756f008156562b0`。无提交、推送或生产开发。Lead 终审与用户确认均待进行。

- Change 目录为 `D:\Document\code\huhu\.agents\skills-hub\dev\archive\changes\implemented\feature_2026-12-16-workbench-ux-overhaul`。从[简报](../../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/brief.md)进入[审计](../../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/audit.md)、[决策](../../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/decisions.md)、[设计](../../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/design.md)、[行为规格](../../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/spec.md)、[实施计划](../../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/plan.md)及 19 张独立票据。未预建 evidences/。
- [双击离线原型](../../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/prototype/index.html)或查看[操作说明](../../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/prototype/README.md)和[原型评审](../../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/prototype-review.md)。默认 Claude 浅色，评审栏可折叠、直达 S00–S18、切换四主题明暗、画布宽度和异常。建议先走 S03 编辑与提醒，再走 S08 派发、问答、结果和停止，最后核对 S11 关最后一个标签、S14 排期与 S18 全局新建。切场景会重置样例，联动请用工作台内导航。
- 原型目录 **22 个文件**，SHA-256 为 `5c97de78cc65ba1598f32e75da538d96b2f596d2261ac5caf87b4f69d649a490`。用户确认栏为**待用户走查确认**。如 Lead 修改资源，请重测相关交互、重新计算指纹并同步引用，不沿用本版确认范围。

### 关键发现与建议

1. 本机执行列表按已安装与 headless 推断，实际受控派遣还受配置、生产适配器注册、隔离与协议证明限制。Windows Codex 0.171.0 的摘要差异本身不足以解释普通新建失败。已有 Core 启动与回执链，但成功实例不会自动保证唯一标签和定向导航。S08 方案统一目标探测、首写、受理、输入租约、问答与可见会话。截图不足以锁定当时命中的分支。AGY 等缺少真实协议证明的组合必须单列未通过。
2. Pi 的旧 × 只改选中和焦点，未终止进程，存在重选入口。现有关闭流程可能先持久化布局再终止。建议受权会话打开真实唯一标签，核实进程结束才移除，失败保留重查，任务走停止链，外部无权对象只读观察。机器管理已有移除与 machine.rm，入口前移即可，未操作本机真实登记。
3. 审计逐项列明 53 个披露位置、时区/标题调用点、Inbox 全链和 startAt 的消费者。建议保留正文折叠和业务日期。Home CLI、SSH 局部头合计 70px。用户需走查 Q1–Q6，涵盖临时目录、任务关闭、外部观察、重复提醒、快捷键和受理不足的处理。

### 执行与验证

- 已直接查看全部 19 张原图。核对 `Get-FileHash` 前后 20 份输入一致。以 `rg`、`Get-Content` 和 `git -C temp/sources/orca rev-parse HEAD` 校验源码，查 `hc machine --help`、`hc machine rm --help` 及 remove 帮助，未执行删除。Modern Web Guidance 已按 search → retrieve 检索并用于焦点、表单、浮层、动效与窄屏回退。
- 逐一 `node --check` 检查 6 个 JS 文件。仓库根以 PowerShell 通过 `node -` 送入本地 Playwright 自检，单个无头 Chromium 158.0.8127.18 串行打开 file URL。提醒、任务、合成组合输入、失败与冲突、四家模拟派发与停止、问答回链、会话关闭和调宽、机器、SSH、自动化、速记、健康与跨模块新建均已检查。四档宽度共 76 组未检出受检容器横向越界。四主题浅深切换有效，最终各组 0 控制台或页面错误、0 外部请求。1366×850 下终端高度实测 645px，收起评审栏后 680px。
- `node .agents/skills/dev-prototype/scripts/fingerprint.mjs .agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/prototype --expect 5c97de78cc65ba1598f32e75da538d96b2f596d2261ac5caf87b4f69d649a490` 指纹匹配。五份映射文档各 19/19。回读 19 张票，17 条直接依赖无环，各票引用的既有测试文件存在，新增用例尚未实施。核验 27 个本次 Markdown 中 755 处链接目标，含 38 处 Orca 固定提交引用，未发现缺失。`git status -s` 仅本次 Change 和 Herdr 协作目录，`git diff --stat` 和暂存区均无业务改动。
- 临时 PNG 共 14 张，位于 `D:\Document\code\huhu\temp\skills-hub\dev\2026-12-16-workbench-ux-overhaul\`，已忽略。保留 home.png、s0.png、s8.png、running.png、s9.png、s13.png、s14.png、s18.png、mini13.png 等供 Lead 复核。自动审批策略拒绝清理此目录下的 browser-cache，仅余空目录，无缓存文件。
- 浏览器、仓库、依赖和临时缓存取 D 盘，可用约 234.68 GiB，使用约 74.8%，可用物理内存约 40 GiB。C 盘仅约 20.5 GiB，本次未将其作为验证工作卷。NTFS 无独立 inode 指标。`git worktree list --porcelain` 只见主检出，`hc ls --all` 核对本机当前执行者。无本次残留浏览器或额外 worker。

### 未运行

按先不开发的约定，未运行产品单测、E2E、全仓检查、构建或打包。原型只改内存数据，不连接真实 Vault、远端机器、SSH 或 Provider。真实系统输入法、权限、Electron 窗控、跨端恢复、三系统四家 CLI 的实际派发与进程终止均留待实施验证，未记为通过。

## 阻碍与接续

本次设计交付无阻碍。请 Lead 终审原型与方案，之后由用户确认对应版本与开放取舍。当前不开始开发，不改 manifest。

## Lead 验收

- 验收结论：清单状态更新为 `done`（2026-12-16）。
- 复核内容：完整核对 `brief.md`、`audit.md`、`decisions.md`、`design.md`、`spec.md`、`plan.md`、19 张独立切片票据（`tasks/01-surface.md`–`19-knowledge.md`）、`prototype-review.md` 与 `prototype/` 全部 22 份资源；确认 19 张实机截图（S00–S18）与 53 处全仓 `<details>` 披露逐一闭环、Orca `f4cacbba06cf64c1c922c9570756f008156562b0` 固定引用真实准确、业务代码零改动。
- Lead 终审调整：基于逐屏无头浏览器视觉走查完成 10 项 UI/UX 精修（统一 Agent 执行目标卡片与下拉箭头、健康中心 5×2 对称网格、修复已完成任务删除线泄漏、Home CLI 标签待命/运行状态点区分、计划抽屉贴边与固定底栏、机器弹窗单按钮、SSH 非破坏清屏图标、任务顶部更多操作、浮层静息态去冗余焦点框并保留完整键盘方向键/Esc 闭环），复跑 76 组视口溢出与全流程交互 0 报错/0 外网请求，已将最新原型指纹 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c` 同步至 `prototype-review.md`、`plan.md` 与全部 19 张票据。
- 后续安排：回收临时 worker `t1g0`，向用户交付完整 Change 等待走查与 Q1–Q6 确认后再进入开发。

# 08 自动化中心与来源往返

Linux Electron 开发构建 `535cf6c3` 通过两条来源旅程。819px 下由键盘进入 Tasks 来源、修改排期，再从中心返回原任务。Mail 从草稿进入同一计划，修改发送窗口后返回原草稿，草稿版本保持原值。[桌面日志](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/tasks-center-e2e.log)

`fcea3813` 接入按原计划和发生刷新、单效果恢复及来源启停。`9efd14de` 将首页汇总接入真实计划库，按可见范围返回启用数、受阻数以及最早计划。全局暂停保留计数并清空下次时间。真实引擎验证停用 Tasks 后暂停原用户计划，再启用时原修订的暂停意图得到保留。四文件 33 项通过。`122a7440` 的首页组件接入同一 Dispatcher，1 项通过。17 条中心旅程已改用统一计划契约，双端和全批联验仍待进行。[引擎回执](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dj/report05.md) · [旅程清单](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dr/report01.md)

## 中心与来源的第二轮桌面验证

Linux Electron `5026efe8` 的 11 项定向用例中 6 项通过，覆盖全局暂停、单效果重试、断线核实、发生历史重读、任务解锁与来源停用。其余五例分别在筛选可访问名、专注来源入口、公开 Host、在途退出的动作选择和日历提醒时间断言处失败。`79bc4620` 复验模板筛选、专注往返、保存请求在途退出、月历和一次性跟进的改期/取消，五条通过。扫描预览可见真实跳过项，但冲突后保存未写回本人补充指令。GitHub 跟进首次在默认关闭的 HomeCLI 上失败，`4340980b` 已为受控派遣样本显式开启所需插件，待复跑。[首次桌面结果](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/center-5026-e2e.log) · [第二轮桌面结果](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/center-79bc-e2e.log) · [组件与领域回执](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2df/report04.md)

同一开发构建另实跑全固定与混合字段修改，1/1 通过。拒绝的变更保留原修订和原字段值。[固定与混合字段复验](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/fields-79bc-e2e.log)

`dc81584e` 的 GitHub 跟进用例通过，范围含一次性本地 provider、真实 Codex 派遣、按来源身份接纳回答并将结果回传至夹具的原 Issue。`7b227b70` 修复其他触发方式的必填字段后，桌面仍有两个可选时刻被原生表单当作必填。开发提交 `267ce1c6` 改为按字段声明设置必填。单文件 10/10，构建信息标记 `e25ca356` 的 Linux Electron AW3 1/1，最终同时读回本地指令和另一端保存的并发上限 2。[GitHub 旅程](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/desktop-dc8158-e2e.log) · [AW3 复验](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/aw3-267c.log)

`2e35ce53` 删除无生产调用者的旧 RuleDraftDialog、RuleEditor、CronScheduleFields 及其样式。统一动作声明表单、原有时区及当前计划的日程摘要继续使用。15 项定向用例通过，覆盖间隔、工作日、指定星期、自定义日程和夏令时边界。[日程摘要复验](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/retired-rule-form.log)

Linux Electron 实跑 90 分钟间隔，三次预览、保存后目录和重开详情读值一致。随后 `1d04ae3d` 从收件箱保存每日 09:00 的暂停提醒，从同一表单模板为实际任务保存一次性提醒，核对 Asia/Taipei 本地时刻、UTC 回执及原任务标识。两项各 1/1。[90 分钟间隔](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/plan-frequency-page.log) · [收件箱和任务模板](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/plan-templates.log)

四动作创建在实窗 1280×800、缩放 125% 的 Linux Electron 上通过，打开双栏后逐项预览三次日程，在正文无纵向溢出的同一屏保存提醒、扫描、固定提示词、固定终端，并从统一目录核对各自的修订与时区摘要。服务端排期投影 4/4，Cron 15/15，小规模 SQLite 读链路通过。任务观察和账户同步的中心改期、暂停与按原对象回读两例通过。[四动作实测](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux04-82.log) · [账户与任务实测](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/wave5-bc.log) · [投影单测](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/c39-plan-presentation.log)

`0e3dada7` 使来源任务按同一索引查询一次性和关联的周期提醒。F28 在桌面真实创建每周计划、预览、保存，回读关联任务、正文和 Cron，从任务详情核对与中心一致的计划 ID 与修订。改绑到第二个未完成任务后的原来源移除亦经真实 Dispatcher 验证。[桌面 F28](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux08-integrated.log) · [改绑复验](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/f28-active-task.log)

中心迁移后的五条桌面旅程在 `6b75e363` 复验通过，覆盖单效果重试、筛选后的计划身份、并发修订保留本地草稿、回执核对及专注来源返回。构建 `84ae889e` 在 1280×800、DPR 1 通过真实键盘填写起始日期和每天 09:30，核对台北时区连续三日预览、预览零写入及提交后的 planId、revision、nextAt。[中心五条](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui07-plan-native.log) · [日历计划](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/plan-clock-matrix.log) · [字段回归](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/plan-clock-unit.log)

同一构建补验桌面最小内容窗口 820×600 的整条日历键盘链，三日 09:30 与原计划读回通过。该轮也实测邮件、普通 HomeCLI 和扩展目录；账本倒向 Tab 及 SSH 目录入口各自复跑通过。[820px 开始与保存](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/matrix-optional.log) · [账本键盘选择](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/matrix-keyboard.log) · [SSH 普通工作区](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/matrix-ssh.log)

## Linux 桌面与公开 Web 交叉复验

桌面与浏览器收到同一笔通知和发生。窄屏草稿返回焦点、停用任务来源后的计划状态、同资料库跨端目录及修订同步、独立 Web 资源加载五项全部通过。[五项实际结果](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/public-plan-domain.log)

构建 `b7012ba39` 的 T4.1/T5.5 在纽约 DST 缺口拒绝保存，秋季折叠可选较晚时刻。计划草稿读取伦敦时区失败时保留输入并停止保存，重试后在台北时区显示三个与 Engine 一致的 UTC 预览。提交后保持启用，并发修订保留两个值用于比较。[Linux Electron 实跑](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/t4-zone-integrated.log)

开发桌面已核对时区回拨与缺口、三次 UTC 预览、计划冲突及原启用状态。另两条壳层旅程确认扫描预览零写入、真实通知到原发生，以及固定提示词从每日改为工作日后保留原工作区、Agent 和暂停状态。任务扫描派遣通过实际 Codex 执行，并从运行页打开同一 HC 会话。[时区](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/t4-zone-integrated.log) · [计划编辑](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/shell-plan-edits.log) · [派遣结果](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/shell-plan-session.log)

12 月 11 日，U1 在 Electron 与独立 Web 上走完收件箱、任务和自动化三套真实浮层。修复日历在退场时重开所遗留的选中月份后，共享日期组件 18/18，双宿主组合 1/1。自动化模板另行生成实屏截图，选择栏显示「一次性任务提醒」，触发方式显示「一次」。[日期组件](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/calendar-reopen-unit.log) · [双宿主 U1](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/calendar-reopen.log) · [自动化模板实屏](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/visual-template-second/ux-automation-template.app.png)

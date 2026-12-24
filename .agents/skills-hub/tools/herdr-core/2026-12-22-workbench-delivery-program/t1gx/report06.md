# t1gx · task06 · A13 首页长流程

已提交 `eed244da0a2af09efc97d5152aa196acbee66446`，父提交 `0e0c38558637539727ebe4f70f45d737e9fdc91f`。Windows 原机 `wt-slot-2`，分支 `feat/a13-ws-subscribe-first-and-keepalive`。仅改 `tests/e2e/shell.spec.ts:2703` 起的 ACC-WB-06，新增 11 行。暂存清单仅该文件，`git diff --check` 与 `git diff --cached --check` 均通过，提交后工作区干净。未改产品、合并或推送。

## 失败依据与处理

- Lead 在基准版隔离桌面跑 9 项，8 过 1 失败。主检出 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/a13-r5-dashboard/out.log` 和对应 `artifacts/shell-首页：专注计时到点（ACC-WB-06）、习惯勾选持久化、自定义隐藏卡片；停用任务插件后任务卡片隐藏/error-context.md` 显示，原 2746 行的“添加”可见、可用且稳定，右下角可关闭的 Sonner info 拦截指针 30 秒。日志未展开消息标题。
- 追溯 `focus-plan.ts:120` 和 `reminder-deliveries.ts:533`，专注到点投递带 occurrence 的“专注完成”。`NotificationStore.create` 先落盘，`apps/engine/src/boot.ts:264` 发布 `notification.created`。`ReminderToasts.tsx:25–34` 对此类事件设置无限时长，工作台右下角显示提醒，“知道了”只移除浮层。该递送和展示逻辑在 A13 前的 `a4a190e3e` 已存在。布局成功提示由看板内的 status 显示。现有证据支持补齐正常用户操作，未发现需改产品的依据。
- 沿用 `tests/e2e/workflows/acceptance.spec.ts:2149` 的确认方式。核对到点状态后，要求标题精确为“专注完成”的 info 可见，只点其内部的“知道了”，等该条移除后再打开铃铛核对记录。缺失或重复会失败，其他消息不处理。界面行为已按 Modern Web Guidance 核对。
- 保留开始、暂停及 `focus.json` 回读，原样填写“喝水”、鼠标点“添加”、勾选、同库重启回读习惯与专注次数。已核对 `HabitsCard` 的提交和切换走 `home.habits.update`，同日从 `habits.json` 读取。保留隐藏专注、布局保存反馈与 `widgets.json` 回读。布局段原有范围为保存后读盘，未增加第二次重启。
- 保留插件中心开关、回工作台和原有 `card-open`、`card-today` 断言。当前“今天”是 `HomeWidget.tsx` 中 `card-tasks` 的筛选项，单看 `card-today` 不足以证明停用。补查真实任务卡停用前可见、停用后消失，且 `HomeModule.tsx` 的 `card-open-status` 可见并显示“已停用”。

## 交 Lead 复验

按单未运行单测、E2E、服务、截图、构建或其他项目验证。新提交的实际点击与整条流程待验。建议 Lead 按资源门槛和全机单验证名额，在 Windows 隔离桌面沿用 `a13-r5-dashboard.json` 的工作目录和 Electron 环境，另存产物，先跑 `pnpm e2e tests/e2e/shell.spec.ts -g "ACC-WB-06" --workers=1`。确认关闭后铃铛仍有记录、正常点击可达、重启回读及布局和插件断言通过，再按原筛选串行复跑 9 项。若消息标题或入口不符，保留现场并交 Lead 排查实际发出者。

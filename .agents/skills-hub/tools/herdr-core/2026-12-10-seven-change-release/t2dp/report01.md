# #25 四条 E2E 失败修复回执

t2dp 已完成 task01.md 实施，交 t2dd 复验。提交为 `042a24573e45ab061a62618feffea0ed3eb5adeb`，仅含 `tests/e2e/shell.spec.ts` 与 `tests/e2e/helpers/task-reminder-lifecycle.ts`。

## 故障与修改

- P38 的 trace 记录了撤销路由后仍有请求执行 continue。改为在渲染器启动前安装 fetch 等待逻辑，只延迟 plugins.list。测试等到列表查询确实发起后检查首屏、固定卡片、插件中心与设置，放行后请求使用真实 Engine。保留两库默认值与全关后重新启用的断言。
- P39 和 P36 的共同失败点是 scanPlans 收到 INVALID_INPUT。按 PlanListInputSchema 为内置扫描和用户提醒两处列表调用补 limit 10，可检出超过预期的一条扫描或两条提醒。发生历史、通知次数、停用期间零投递、恢复和暂停意图等断言均保留。
- P42 的 trace 显示第一次可写重开与文件字节检查通过，第二次只读 open 返回成功后页面仍为启动页。沿用现有桌面只读夹具，在宿主调用返回后 reload，再等待工作台并断言 vault.info 的实际读写模式。继续核对清单默认值、旧偏好与受保护文件原始字节、显式修改与恢复默认。

## 已核对

已读取 plugin-shell.log、plugin-reminder.log、四份 Playwright trace 和 P42 启动页快照，核对计划输入 schema、EngineClient 请求格式及现有只读重开实现。两份修改文件的 git diff --check 通过。Modern Web Guidance 的 JS 指南用于等待与放行的 Promise 协调。

## 未运行与 Lead 复跑入口

本次仅改 Playwright 测试及其夹具，无对应单元用例。按任务分工未运行 E2E、类型检查或构建。四条回归的运行结果待 Lead 在同一候选版本串行确认。

```sh
pnpm e2e tests/e2e/shell.spec.ts -g 'P38 全关|P39 插件开关|P42 旧 Vault' --workers=1
pnpm e2e tests/e2e/workflows/automation-center.spec.ts -g 'P36 来源停用期间零投递' --workers=1
```

Lead 在 e500985e 桌面上复跑，P38 和 P42 通过，P39 已越过此前 limit 错误，实际在命令面板查找新建任务失败，须继续定位 P39。

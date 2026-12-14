# #24 06 工作台动作后端交付

执行者 t2dh，接收方 t2dd。工作检出 seven-mail，分支 batch/seven-actions。开发交付已提交，真实 Electron 验收交 Lead。

## 合入顺序

| 提交 | 内容 |
| --- | --- |
| 4f19c47d32aa2762d4497f582f3602abf44efb1b | 公共校验契约明确 create、preview、update、restoreDefaults、resume，发生回执可携带独立领域效果。 |
| 27e5a63b875ef27126668fb839334c08f07a901e | HomeCLI 观察和固定提示词会话端口，已独立交给 #28。 |
| 79a789ef0c590af2d82c72a2cb3d5f14c126a540 | t2dj 的 Ledger 来源校验已进入集成，本检出采用等价的 1ec1ba11。 |
| 9a7f94afc8e4c28b2e3d1f722c97c17add488b09 | 工作台读取 automations.plans.actions，使用已认证的动作注册和当前调用者权限，返回 ActionDirectorySchema。08 可直接使用。 |
| b79ec255b32806335021f80aaa7a04bdb59a8adb | 接入通用提醒、专注、固定提示词、Tasks 和 HomeCLI 观察，删除旧观察存储与独立领取，新增领域及 Electron 用例。 |
| 2c4788450a83e7d6f3d89d3b2a8bc4ddfdb9f689 | 确认未创建会话的启动拒绝记录为失败。专注重启测试等待同一发生写完回执再断言。 |

## 可观察行为

- 通用提醒支持通知、建任务、两者及可选关联任务。分别保存效果并按原效果 ID 恢复。任务来源的 activationId 和通知链接均指向统一发生。工作台用 automations.plans.recoverEffect 传 planId、occurrenceId、effectId，读取 OccurrenceDetail。
- 首页专注复用 FocusDeadlinePort 的 planId/revision。计划来源为 kernel/focus-session，只能由首页建立。工作台暂停、恢复、改期、删除回到同一领域对象。中断重启后仍只结算一次，并记录结算和通知各自的结果。
- 固定提示词限定桌面，按原 Space 和稳定 requestId 启动 HomeCLI，宽限 30 分钟内合并最近槽。Web 和外部工具无写入资格。可确认 Agent 未安装的结果保留 failed，不能核实的启动交原请求检查。
- Tasks 和 HomeCLI 按间隔比较状态，分别保留任务或会话/机器的来源。任务支持原任务评论。观察可设条件、持续秒数、重复及结束时停止。HC 会话目标核验原 Core、机器及进程世代。固定提示词与 HomeCLI 观察采用本机 owner。
- 真实动作目录输入 {}，输出 {actions: ActionDescriptor[]}。停用的来源从目录撤下。Web 读取桌面限定动作时 userCreationAllowed 为 false。目录不作为 CLI/MCP/HTTP 管理工具开放。
- #24 08 需要将旧工作台及 automation-center.spec.ts 中的 createObservation 等旧调用和 planReminderOccurrenceId 导入迁到新计划/历史接口，已回告 Lead。终端服务仍由 #28 负责。

## 本检出已运行

通过 /tmp/huhu-seven-run 12 串行运行单文件 Vitest。7 个文件最后一次运行均通过，共 82 个用例。

| 文件 | 通过 |
| --- | ---: |
| plugins/automations/test/registry-plan-store.test.ts | 6 |
| plugins/automations/test/workbench-plans.test.ts | 1 |
| plugins/automations/test/hc-observation-plans.test.ts | 2 |
| plugins/automations/test/rule-operations.test.ts | 5 |
| plugins/automations/test/service.test.ts | 45 |
| plugins/automations/test/plan-journal-recovery.test.ts | 22 |
| apps/engine/test/automation-cost.test.ts | 1 |

workbench-plans 使用真实 Engine 和 Vault，对专注注入结算后、通知前的写入中断，重开 Engine 核对同一发生。提醒用例分别验证自动恢复中断和手动重试失败任务，两次均检查通知未重复。HC 用例验证世代替换、固定提示词调用边界及按原会话回执。AU18 使用隔离的本地真实 HC 和 SQLite 历史，在 0、1000、10000 条历史及不同订阅人数下运行。

git diff --check f82d6756..HEAD 通过，提交后工作区干净。

## 未运行的验证

Lead 在整合候选运行 tests/e2e/workflows/automation-workbench-actions.spec.ts 的两个用例：

- 固定提示词只启动原工作区的一次 HomeCLI 会话，历史链接同一回执。POSIX 夹具使用临时本地 provider 记录实际收到的参数。
- 首页专注与中心共享修订，双效果提醒建立的任务可以观察。

实施者未运行 Electron E2E、全仓类型检查、全量套件、构建或打包。

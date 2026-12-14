# Task02 四域消费者回执

t2dj 在 batch/seven-consumers 完成四域消费者切片，最终 HEAD 为 d9e5595139da9b62375adac0d88d281cdf9d8b38，工作树干净。以 2b14550575c6361e4a79b50829a8911863f9a386 双亲合并共享契约 4f19c47d32aa2762d4497f582f3602abf44efb1b。Lead 可按分支历史整合。

## 交付

- Versioning（094ce1fa、d9e55951）独立读取仓库配置判定远端，消除可用性查询递归，清理原周期监听。实测本地 Git 裸远端、拉取、推送、模式切换与暂停持久化。
- Notes（04ab48eb、41cafac4）知识任务读取和取消使用发生 UUID，进行中的任务可终止原请求。Wiki 单测核验同一意图重放、实际发布与原发生关联。
- 共享来源契约（79a789ef、01704a2c）预览、创建、更新、恢复等操作向 validator 标明阶段。受信注册来源、原动作、owner、expectedTarget、revision，以及动作专属确认字段共同约束来源更新。中心请求不能提交 confirmedFields。action-registry.ts 原有 callback 转交覆盖新签名。plan-service.ts 已交 t2dh 继续其专注适配。
- Ledger（d9bd57f3）从原账本固定收支条目编辑日历，频率和锚点进入同一计划修订，仍可在条目启用、暂停或删除。中心无法改动固定字段。列表与备份反映新日历。已到期尚未领取的旧期次会暂阻改期，旧期次结算后可用同一请求重试；单测覆盖该取舍、月末、切时区、暂停区间、业务重试及 periodId/recordId。
- SSH（5e805fa4）保存的面板读新计划摘要。已知单主机采样失败或部分主机失败会返回确定回执，解决发生长期未知导致后续时隙持续跳过的问题。真实 SSH/TCP fixture 核验原连接复用、间隔修改、暂停、重试、重启与中断隧道恢复。
- Electron 旅程（094ce1fa、04ab48eb、7c96e883）在 tests/e2e/workflows/automation-consumers.spec.ts 覆盖四组实际引擎入口。账本条目按钮另由组件单测操作。

## 已运行

以下各文件单独通过共享锁调用 /tmp/huhu-seven-run 12 pnpm exec vitest run，最终定向结果共 52 项通过。各轮结果按文件取得。

| 测试文件 | 结果 | 日志 |
| --- | --- | --- |
| plugins/versioning/test/periodic-sync.engine.test.ts | 1/1 | /tmp/t2dj-git3.log |
| plugins/versioning/test/auto-sync.test.ts | 4/4 | /tmp/t2dj-auto.log |
| plugins/notes/test/knowledge-wiki.engine.test.ts | 6/6 | /tmp/t2dj-notes4.log |
| plugins/ledger/test/recurring-engine.test.ts | 2/2 | /tmp/t2dj-ledger3.log |
| plugins/ledger/test/motion-adoption.test.tsx | 13/13 | /tmp/t2dj-ledgerui2.log |
| plugins/ledger/test/backup-engine.test.ts | 3/3 | /tmp/t2dj-backup.log |
| plugins/automations/test/registry-plan-store.test.ts | 6/6 | /tmp/t2dj-registry.log |
| plugins/ssh/test/monitor.engine.test.ts | 9/9 | /tmp/t2dj-ssh5.log |
| plugins/ssh/test/forwarding.engine.test.ts | 8/8 | /tmp/t2dj-forward2.log |

## 留给 Lead 的验收

在集成候选串行运行 tests/e2e/workflows/automation-consumers.spec.ts，四项完整名称如下。

- 同步与知识运行 · Git 同步设置和中心共用两个内置计划
- 同步与知识运行 · 索引阶段手动运行保留发生，Wiki 保持模型阻塞
- 固定收支与 SSH 唤醒 · 账本条目拥有独立日历计划
- 固定收支与 SSH 唤醒 · 同一面板复用连接并记录统一采样发生

实施检出未运行 E2E、截图、全仓类型检查、lint、knip、构建、打包或全量套件。中心跳回来源和共享 UI 属 #24 08，交该票联验；SSH MonitorDashboard.tsx 中旧 periodic-plan 事件条件亦请 08 的 UI 写者同步核对。收件后由 Lead 回收或复用 worker 和检出。

Lead 已合入 d9e55951 并排入 Linux Electron 四消费者旅程，单文件通过计入开发证据。此处不代表 #24 06 整票通过。

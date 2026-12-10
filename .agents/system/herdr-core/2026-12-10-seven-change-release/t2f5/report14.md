# Task14 · 提示词计划可用性与知识作业撤销

t2f5 沿用 batch/seven-plan-test-consumers，从 task13 的 33b19ca3b 开始。三个提交已分别回告 t2dd，工作树干净。

| 提交 | 变更 |
| --- | --- |
| 0fea4a0ff46291040552daf67a0d660edb56d8b0 | AW6 的计划可用性和预检同时核对工作区与所选 provider。HomeCLI 通过既有启动检测快照提供布尔结果，设置更新会刷新快照。读取不启动 CLI，也不写计划修订或排期。 |
| 6943fa17b95604ab2a5f910576ed1e01b9c4ee37 | 知识作业收到本计划的已提交变更后重验原发生的派遣资格，失效时通知队列和在途请求。连接源生命周期、调度信号和用户撤销信号。知识执行回执区分取消和正常跳过，通过已有操作检查点保存，发生日志据此投影 cancelled。新增关闭调度时中断请求、重新启用后核对原发生且模型调用数不增加的断言。 |
| ced25d92a8f20b2aafa9a5583b0fe3aeef854ac5 | 材料预算测试等待真实调度与执行，轮询窗口放宽至 8 秒。保留首次阻塞原因、零模型调用和提高预算后的结果及调用数。 |

## 依据及验证状态

主检出修复前的真实日志位于 temp/dev/2026-12-10-seven-release/。04-plan-apps-engine-test-engine.test.ts.log 记录 AW6 在 provider 停用时仍返回 ready。04-plan-plugins-notes-test-knowledge-jobs.engine.test.ts.log 记录 3 个测试里 1 个通过、2 个失败。取消路径已观察到 HTTP 连接关闭，但读回 no-op；材料预算的轮询在 running 状态结束。生产调度器心跳为 1 秒。材料预算用例超时的确切原因需由复验区分。

本检出对 7 个变更文件逐一做 TypeScript 语法解析，git diff --check 33b19ca3b..HEAD 通过。没有本机测试时段，未运行单测、类型检查、构建或 E2E，交付时尚无上述三个提交的运行通过记录。请 Lead 在含三笔提交的候选上串行重验 engine.test.ts 的 AW6 和 knowledge-jobs.engine.test.ts 整文件。重点检查暂停、删除和停用后关闭原请求、重开后原发生结算为 cancelled、重复执行计数及材料预算的两次结果。

单列给 Lead 的其他修复前失败：CLI 生命周期用例在停机跨过到期时间后缺少任务提醒；Engine 文件还报告 versioning 历史恢复与 Automations/ 路径写入断言。这些结果未计入上述两项修复。

# 07 识别自排队的超时回调

提交 `fac478cf` 为箭头函数及函数表达式建立同模块词法调用和同类方法的调用关系。直接递归、经模块函数间接递归和经同类方法间接递归，在改动前均漏报。改动后生产配置命中全部三例。一次性超时、局部重名、不同类的同名方法与带用途说明的回执重试通过。移除调度规则后，违规样本失去这些诊断。检查使用 `node scripts/check-lint-rules.mjs`。跨模块动态调用超出静态分析范围。[改动前](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/scheduling-gate-before.log) · [固定样本与移除门禁反证](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/scheduling-gate.log)

以 oxlint 的生产配置检查引擎及共享目录中含 `setTimeout(` 的 30 个文件，初次识别六处。Tasks 派遣回执、HomeCLI 事件订阅与投递、Versioning 已保存历史重试和 SSH 有限次数重连均有实际停止条件，已逐行注明用途。SSH 监控采样由注册计划负责。复验仍报告旧规则 Scheduler 的真实业务循环，其删除依赖终端动作完成交权。L1–L11 与新旧 Vault 的整体验收待完成。[首次检查](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/scheduling-callers.log) · [注明技术用途后的检查](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/scheduling-callers-after.log)

## 旧周期来源退役与事务后通知

`5821a5ef` 删除周期来源注册、导入与读库路径。真实 Engine 两次打开带三种旧样本的临时 Vault，旧数据保持原字节，新建提醒可读到两项效果。计划和发生变更在数据库提交后按身份通知，回滚与同操作重放产生零条多余事件。五个文件共 32 项通过，覆盖两个桌面连接、Web 重读、插件来源授权以及撤权。受保护终端的旧规则、L6–L8 和对应调度仍在用，boot.ts 最终交接待 C01 完成。[退役清单与单文件结果](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dj/report04.md)

## 计划任务选择与故障恢复

`d6ab1b2b` 将任务分类、图锁外目标探测、版本复核和面向不同调用者的预览移至生产 TaskScanSelector。Tasks 的统一动作和 T3 使用相同的 scan 接口。45 项定向服务测试通过。形式验证复跑了 36 种准入场景、11 个派遣和回执中断点、4 个扫描中断点、撤权、任务故障变体以及发生日志的 5 个故障变体，原实现复验通过。[服务回归](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-selector-service.log) · [故障变体及复验](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-selector-formal.log)

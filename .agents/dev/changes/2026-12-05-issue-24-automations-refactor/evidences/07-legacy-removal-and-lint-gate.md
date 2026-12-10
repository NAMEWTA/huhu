# 07 识别自排队的超时回调

提交 `fac478cf` 为箭头函数及函数表达式建立同模块词法调用和同类方法的调用关系。直接递归、经模块函数间接递归和经同类方法间接递归，在改动前均漏报。改动后生产配置命中全部三例。一次性超时、局部重名、不同类的同名方法与带用途说明的回执重试通过。移除调度规则后，违规样本失去这些诊断。检查使用 `node scripts/check-lint-rules.mjs`。跨模块动态调用超出静态分析范围。[改动前](../../../../../temp/dev/2026-12-10-seven-release/scheduling-gate-before.log) · [固定样本与移除门禁反证](../../../../../temp/dev/2026-12-10-seven-release/scheduling-gate.log)

以 oxlint 的生产配置检查引擎及共享目录中含 `setTimeout(` 的 30 个文件，初次识别六处。Tasks 派遣回执、HomeCLI 事件订阅与投递、Versioning 已保存历史重试和 SSH 有限次数重连均有实际停止条件，已逐行注明用途。SSH 监控采样由注册计划负责。复验仍报告旧规则 Scheduler 的真实业务循环，其删除依赖终端动作完成交权。L1–L11 与新旧 Vault 的整体验收待完成。[首次检查](../../../../../temp/dev/2026-12-10-seven-release/scheduling-callers.log) · [注明技术用途后的检查](../../../../../temp/dev/2026-12-10-seven-release/scheduling-callers-after.log)

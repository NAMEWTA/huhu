# 07 · 外部审计

[原票](../tasks/07-external-audit.md)

2026-12-14，Windows。原件 temp/skills-hub/dev/2026-12-08-whole-system-performance/tasks/07-external-audit/win-audit/。85bc805502105213697e3846643e85b95e02637b 执行 pnpm exec vitest run packages/kernel/test/dispatcher.test.ts -t '审计' --reporter=verbose，命中 3 项均通过，其余 28 项未选。覆盖外部入口不记输入、最近 500 条和写入失败告警、重开排除未持久化条目。后续主线分派器有变动，仍需最终复测。

P02 包含跨 500 条和混合入口的分派器计时。真实客户端等待、工作台读回、物理写入和长时收益没有由上述 3 项证明，目前不更换持久化实现。

### 截断后的下一条

2026-12-14。win-tail-red 在 7151df64c 叠加三个回归样例，3/3 失败。残行与下一条拼接、完整但无换行的末行与下一条拼接，以及 JSON 为 null 导致审计形状错误。沿用内核 EventLog 的换行处理和 GatewayToken 的同目录临时文件替换做法。装载时核对公开记录结构，写入前为异常末行补分隔，满 500 条替换时不再就地截断整个文件。保留每次写入、500 条顺序和失败时的告警语义。内核路径计时夹具相应记录替换前的暂存写入。

win-tail-r1 运行 pnpm exec vitest run packages/kernel/test/dispatcher.test.ts -t '审计' --reporter=verbose，所选 6 项通过，另 28 项未选。修改在 620535ef8ac48eb6741ecaa9ae49c281fba916ff 提交。此处没有证明系统断电耐久性。早先分派器计时不用于断言这次替换的耗时。

### 原子替换后分段复测

eded7bca8，Windows。tasks/02-scoped-search/win-atomic-stages 和同级 stages-G33MWl。HUHU_RESTRICTED_PERF=stages 的单文件测试通过 1/1，日志以 completed=true 收口，含 500 条后压缩边界。混合校准另有提醒未交付，未作为整机验收成功。

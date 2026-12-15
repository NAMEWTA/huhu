# W09 词法表复用

[Windows 联合结论](../evidence.md) · 下文按实施和复验顺序保留各轮结果。

[原票](../tasks/09-lexical-reuse.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report06.md)

2026-12-14。已核对派遣、提交范围和 git show --check。64fc62c93、719e6cc62 按可见集合和修订限定复用，补充授权和排序差异测试。 仍须整合工作台、复验授权和 E2E，并独立审查。未签收。

### Windows 首轮验证

原件在 temp/skills-hub/dev/2026-12-12-markdown-wiki-memory/tasks/09-lexical-reuse/。0dbb5fae0 的 win-search 5/5、win-lexical 23/23、win-lexical-reuse 5/5。实际引擎覆盖读回校验、打分期间换字节、过期和建表失败、切库重开，以及交付前撤权。普通 Vault 全文与知识库短导航仍分开。

win-search 对同一批 320 篇可见文档交替比较。冷查询 P50 从 15.88 到 16.50 ms，热查询从 17.20 到 3.62 ms，单页修改从 14.09 到 1.35 ms。对应 P95 从 18.38 到 17.73、20.55 到 4.24、21.19 到 1.55 ms。样本峰值索引字节 472630，进程 RSS 276176896，关闭句柄 24。冷查询中位上升，不能将微测量折算为全系统容量。长时压力、候选 E2E 与 P09 待验。

2026-12-14。[第二批复核交回](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1db/report01.md)，见 W04 同名报告，遗忘草稿、授权链和进度一致性待验证。

### Windows 整合回查 · 2026-12-15

knowledge-lexical-reuse.engine 7/7、knowledge-lexical 23/23、knowledge-benchmark 1/1。保留 win-search 的冷查负向结果。重复查询与单页失效的收益限定于相同输入和可见集合，跨主体重新判定。

按[联合异常账](../../process_2026-12-13-seven-integrated-verification/evidences/03-acceptance.md)追到 integration/windows-1214/freeze-92ea5b2a9/08-audit/results.json 的文件和 refs，以及 mapping/rows.json 的完整标题、首次结果与复测。跨构建只沿用未受后续改动影响的断言。

### 2026-12-15 · 复核检索计数

一般 CI 152269683403 在更正时记到 2 种含“铜湾”的页面头。日志里 documentFields 解析 1 次、FTS 删除 1 次及新建 1 次。目录通知触发的独立扫描可同时解析页面，进程级监视器会把后台解析算入查询。本例启动时隔离原生监听，其余外部改写、撤权与 Wiki 删除场景保留原监听。Windows ci-9f9164945/lexical 7/7，按调用顺序解析与索引新增都是 2、0、0、1、0、0，热查页面头为 0，当前字节读取与哈希断言仍执行。此复验独立于上文性能样本。

# 性能优化验收协议

本文件规定后续候选怎样验收。立项时可核验的是原始提交 `822c3fadb5665b83e06721da020d02dcaa35c6e0` 的组件样本，以及历史候选的整机记录。产品性能结果要等实施票在当时的真实入口重测后填写。比较版本、数据集、命令和失败样本须能追溯到具体票。[基线提交][head] · [历史整机验收][past] · [基线 CI][ci]

## 一、先确定同一件工作

1. **冻结成对输入。** 记录 A（对照）与 B（候选）的完整 SHA、制品散列及启动方式，固定 OS、Node/Electron/浏览器/HC、插件启停、授权状态、数据集与随机种子、冷热状态、并发、外部服务响应及网络形态。复测时登记旧基线到当前代码的差异。两版均使用当轮已确定的产品契约。新进程、空 profile、冷文件系统缓存分别标识。
2. **约定可验真的终点。** 每条任务规定开始时刻、完成信号及独立正确性断言。记录预定发起、真实发起、首次反馈、最终成功或失败、持久写入与副作用。首屏出现后才会执行的下载、建索引或恢复工作，计入首次真正使用该功能的旅程；后台积压计到排空。相同数据、结果顺序、数据范围、持久化、授权、超时、取消及恢复均须可对照。
3. **固定资源与完成量。** 同批请求，测正确完成数、截止时完成数、错误/超时/取消/未完成数及停发后的排空时间。将浏览器、Renderer、Engine、HC、插件子进程及外部委托放入同一个成本边界。不得扩大资源配置、额外派送计算、缩小语料或减少调用次数来产生性能成绩。候选允许删除能以等价对照证明多余的内部工作。
4. **按库内约束排队执行。** 复用既有测试和当前所有者的功能验收。重型测试、安装、构建、打包及长期采样遵守根目录资源限制与串行条件。无足够资源时，仍可完成静态审查、确定性输出比对和证据整理。记录该提交既有的失败，避免把历史 CI 或其他候选的通过回填成本票的通过。[项目资源与工程约束][agents]

## 二、验收矩阵

| 用户操作与完成信号 | 等价断言与可否决输入 | 既有测试或生产入口 |
|---|---|---|
| 从已授权 CLI/MCP/工作台发起 Vault 搜索，到最后一个正确结果可用 | 比对路径、实体 ID、种类、标题、分数、同分排序、条数和错误。两主体同时访问，同一主体发生撤权、改名、删除、重插、同大小修改。更改不可见语料后，可见结果与分数保持相同。分别覆盖 0/1/10/50/100% 可见、稀有词/宽词/无命中；高可见率纳入退化对照。Notes 的知识检索另按它自己的召回、片段与融合契约检验。 | [搜索实现][search] · [权限测试][acl] · [已有全文测试][search-test] · [知识检索旅程][hybrid] |
| 外部工具写入/替换附件，到消费者收到正确事件、索引状态正确 | 空回执、命中、过期、同路径不同内容、两次自写夹外部修改、删除重建、跨批改名、退出/重开。核对事件序列、最多应抑制的回声数及最终文件散列；外部修改不可被吞。分别记录散列调用、文件逻辑读取、物理 I/O、用户旅程时延。 | [监听与回声][watch] · [回执表][receipts] · [监听测试][watch-test] |
| 选中任务到正确高亮入帧；点击任务到详情可交互、编辑可落盘 | 先逐项比较当前可见子图的键、邻居顺序、上下游集合，覆盖星/链/菱形/环/孤点和跨分类。再核对分类聚合、标签、评论、排序、只读/损坏文档、重复 ID、跨目录依赖及离开时未保存修改。外部编辑后重读、并发保存冲突、刷新后恢复要符合相同契约。 | [图算法][graph] · [图场景测试][graph-test] · [任务服务][tasks] · [任务端到端旅程][tasks-e2e] |
| Web/H5/桌面首访、已有会话直达和打开首个模块；多人接收同一事件 | 分开记录首次有效反馈、可交互、可保存、再进入另一模块。比对深链、键盘/触摸、输入法、焦点、可访问性、窄屏布局和减少动态效果设置。事件逐项核对身份、投影内容、顺序和次数；断线重连、回放游标失效、epoch 变更、权限撤销和慢消费者都要有预期结果。关闭连接后确认相应资源释放与有效回放保留。 | [Web 入口][web] · [按凭证分发][ws] · [公开工作台测试][public-test] · [Web 分享旅程][web-e2e] |
| 外部能力调用到确认，并在重开后读取审计 | 499/500/501 条边界、变长记录、不同调用者、并发/重开/清空、适用的中断与错误语义。核对最后 500 条及顺序，计入写入、整理和峰值临时空间。客户端计时要覆盖审计同步写。 | [审计保留][audit] · [分派与计时][dispatcher] |
| 计划到期到实际副作用和持久回执；同一操作的重试/追赶 | 休眠跨期、时区/时钟变化、停用或撤权、并发领取、崩溃后重开。按当前账本区分未执行、已确认和结果未知；不能把未知登记为成功，亦不能盲目重复外部副作用。统一使用 Automations 业务时钟，核对到期偏差、积压、观察面板与计划事实。 | [统一心跳][tick] · [计划时钟测试][clock] · [恢复测试][journal] |
| HC 终端输入至可见输出、慢读、断线/关闭及信用归还；SSH 多跳与传输到 EOF | 对真实帧分布和人为拆帧分别测；普通 16 KiB DATA、跨帧头、同块多帧、关闭和流控覆盖。比对通道、逐字节载荷、输入所有权、顺序和退出码。SSH 核对流控、取消清理、独立 EOF 校验及同属性改写。持守已有 HC 终端边界。 | [HC 帧测试][frames] · [HomeCLI 桥接][bridge] · [SSH 传输测试][transfer] |
| 被改动共享能力所波及的其他插件旅程 | 针对影响面至少回放关联旅程：Inbox 转换丢响应再提交，只生成一个目标；Mail 同步/发件与附件；Ledger 余额精度、业务时区与恢复；Versioning 回退/恢复；Safe 锁定、隔离与解锁强度；外部 CLI/MCP 能力与桌面端授权一致。关闭插件、切 Vault 和重启后重验必要状态。 | [Inbox][inbox] · [Mail][mail] · [Ledger][ledger] · [写入与恢复][restore] · [Safe][safe] · [MCP 聚合][mcp] |

取证阶段按改动的影响面选择用例。例如仅调整当前图内邻接建立，应先核对两种建表输入输出与浏览器入帧；触及共享宿主、权限、监听或持久化时，将其消费者纳入。同一冻结成品的最终回归应覆盖桌面、Web/H5、CLI、MCP 的已交付入口，以及产品与父 Change 所要求的平台/实包。移动设备仿真与 Android/iOS 真机结果分别登记；仓库既有的平台例外由其所属流程处理。[统一 Web/H5 与平台范围][program]

## 三、收益与资源如何测

- **先写判据再看候选结果。** 每张实施票登记欲改善的旅程、主指标、方向、受影响的次指标、已有 SLO/资源上限、可改变取舍的最小差异、实验次序与中止条件。严格资源约束逐项判断，不能用少写磁盘抵消新增常驻内存。如暂无实际用户权重，分别报告各旅程，不拟造一组综合分。
- **估计波动。** 在同一机器、相同电源/热状态及数据输入上做 A/A，随后对 A/B 交错或近似均衡随机排序。冷启动每次新建同等 profile；暖态固定预热和样本区间。保留原始轮次、异常、失效条件、排除理由及敏感性复算。相同安装目录副本、缓存、构建方式若可影响数据，照旧仓的 A/A′ 方法排查。只有定向方法改善且真实旅程无结论时，报告定向结果。[历史 A/B 与安装副本控制][past] · [已有性能旅程][perf]
- **解释区间。** 报中位、P95、样本数、范围及成对差。样本和方法足够时，给成对差或倍数的置信区间，可用配对重采样；同一轮里的多个事件不作为独立整机样本。P99 只有在尾部有足够独立观测时发布。对于有预先声明、符合产品契约的非劣效界限，报告改差方向的单侧区间是否在界内。单纯“差异不显著”无法证明资源或稳定性没有退化；精度不足时标注未定并增加样本或收窄声明。统计容差不改变功能判定、配置和产品硬预算。
- **记录压力拐点。** 对检索、Web 分发等共享瓶颈，同时运行闭环成功吞吐和预定到达率回放。从低负载、膝点附近至过载，分别报服务耗时和包含排队的响应，明确压测驱动是否独立于服务进程。把短突发和长期稳态区别报告。复用“1 万篇、50% 可见、8/24 次每秒”作为历史可比点，另用同预算 Engine/HTTP 和真实授权跑对应场景。方法级容量不能直接写为服务端容量。
- **增加混合旅程。** 同一 Vault 中一端编辑或打开任务，另一端持续受限搜索，并穿插文件写入和事件订阅；自动化启用时同时核对到期结果。基线/候选使用相同的节奏、数据、预算与可观测终点。既量主动工作的正确吞吐，也量交互 P95、落盘延迟、空闲恢复和队列排空。后台提升若让交互饿死，该组合不能算获益。
- **看整树和生命周期。** 比较 CPU 秒/正确操作、整树稳态及峰值 PSS（其他平台登记相应口径）、原生/SQLite 逻辑页、FD/句柄、线程/进程数、逻辑读写与物理 I/O、常驻与临时磁盘峰值、网络字节、空闲唤醒；前端记录传输、解析/执行、长任务、慢帧和输入到呈现。JSON 体积、逻辑槽位、SQLite 逻辑页与磁盘/实际堆各自保留单位。开关窗口/插件、切库/切标签、退出/重开后对照资源回落，代表性长会话检验增长趋势。运行时长按暴露问题所需的周期记录；任何短时样本不得外推全天稳定。
- **审查可维护性。** 记录新增/删除的状态所有者、数据副本、失效触发、恢复分支、依赖及诊断入口。凡跨模块引入第二事实源、重复调度器或双写，须有替代现有职责的设计、同预算证明与失败恢复验证。候选撤回使用可复现提交/制品；避免为回退在正式系统长期保留旧实现和双通道。

## 四、放行、拒绝与归档

| 判定 | 要求与动作 |
|---|---|
| 候选可以纳入产品 | 指定功能不变量及适用的故障恢复全部通过；真实入口有重复可见的收益；受影响旅程、平台和各资源逐项通过预定条件；共享面在同一冻结候选完成回归。登记哪一类用户、在哪个规模得到何种收益。 |
| 候选需要补测 | A/A 波动覆盖收益、资源不足以判定、真实入口/平台尚缺、P95 改善但积压未排空等。保留缺口、可复查步骤和责任票；已证实的确定性工作量可独立报告。 |
| 拒绝或撤回候选 | 可重现的数据丢失、越权、重复副作用、事件遗漏、错误恢复、资源硬预算超限或取消功能换性能，立即拒绝。记录失败输入、错误断言与最后一份正确数据；撤回时验证原路径恢复。无可兑现实惠或维护成本超出边界，可结案保留现行实现。 |

各票保存 A/B SHA、命令、输入散列、环境、原始样本位置、正确性结果、失败案例、资源与统计表和最终裁决。源 Issue、稳定结论和复现清单随 Change 持久保存；高体积过程转储按仓库证据规则放临时目录，给出可重生成步骤，不依赖仅在个人机器可访问的链接。立项来源、历史验收和本轮产品终验分别标明日期及提交。全局结果只计独立验收过的真实旅程。局部工作量倍数不相乘；未达 1,000 倍如实结算。最终报告列明保留、拒绝和未验证项，以及平台、稳态和混合负载的证据范围。

[head]: https://github.com/NAMEWTA/huhu/commit/822c3fadb5665b83e06721da020d02dcaa35c6e0
[ci]: https://github.com/NAMEWTA/huhu/actions/runs/47760771067
[agents]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/AGENTS.md
[past]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/.agents/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/evidences/21-integration.md
[program]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/.agents/dev/changes/2026-12-05-program-issues-21-24-25/program.md
[search]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/vault/src/index/search.ts#L114-L145
[acl]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/kernel/test/knowledge-access.test.ts
[search-test]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/vault/test/search.test.ts
[hybrid]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/tests/e2e/knowledge/hybrid-search.spec.ts
[watch]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/vault/src/watch/watcher.ts#L190-L245
[receipts]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/vault/src/receipts.ts
[watch-test]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/vault/test/watcher.test.ts
[graph]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/plugins/tasks/src/ui/graph-scene.ts#L13-L41
[graph-test]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/plugins/tasks/test/task-graph-scene.test.ts
[tasks]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/plugins/tasks/src/engine/service.ts#L297-L327
[tasks-e2e]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/tests/e2e/workflows/task-journey.spec.ts
[web]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/apps/web/src/main.tsx
[ws]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/kernel/src/server/ws-workbench.ts#L71-L94
[public-test]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/kernel/test/public-workbench.test.ts
[web-e2e]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/tests/e2e/workflows/web-share.spec.ts
[audit]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/kernel/src/gateway-audit.ts#L48-L69
[dispatcher]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/kernel/src/dispatcher.ts#L154-L177
[tick]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/plugins/automations/src/engine/index.ts#L421-L445
[clock]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/plugins/automations/test/plan-clock.test.ts
[journal]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/plugins/automations/test/plan-journal-recovery.test.ts
[frames]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/herdr-client/test/frames.test.ts
[bridge]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/plugins/homecli/test/terminal-bridge.test.ts
[transfer]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/plugins/ssh/test/transfer-publication.test.ts
[inbox]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/tests/e2e/knowledge/compact-inbox.spec.ts
[mail]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/tests/e2e/workflows/mail.spec.ts
[ledger]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/tests/e2e/workflows/ledger.spec.ts
[restore]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/tests/e2e/workflows/write-and-restore.spec.ts
[safe]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/tests/e2e/workflows/safe-tags.spec.ts
[mcp]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/tests/e2e/workflows/mcp-aggregation.spec.ts
[perf]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/tests/e2e/perf.spec.ts

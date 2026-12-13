# 全系统性能上限与下一笔投入

**2026-12-12 · 研究更新 · #30 尚未实施**　[当日样本与复算](research/2026-12-12.md) · [验收协议](validation.md) · [九张票](plan.md) · [12 月 8 日评估原件](source/assessment.md)

## 决策摘要

**先定位万篇资料库的首次打开，再决定是否改启动路径。** 同一 Linux 候选一次用了 **8,815 ms**，定向复跑 **4,688 ms**，跨过已有的 6,000 ms 门槛。失败轨迹中 4,671 ms 落在“等待并点击文件夹”这一步。先查目标行何时可点、请求排了多久、界面何时画对。现有记录无法把这四秒归给某个函数。复现不了或只是驱动等待，就停止这条候选，优先测真实受限搜索。

**容量研究仍首选受限检索。** 在原单核夹具上，要把每秒 16.34 次提高到持续 24 次，平均服务成本至少要削去约 32%。只少搬一半字段未必够。应先量真实判权、可见语料构建、同步审计各占多少。独立的小改动中，无自写回执时省掉一次整附件读取最容易验证。

**没有证据支持同资源整机提升 1,000 倍。** 新增的数字来自已有候选的实际旅程和历史样本重算。#30 没有 A/B 成品，整机倍数、能稳定承载的混合负载及已兑现净收益均未知。4,000 边星图的 1,000.75× 仅指建表时写入引用槽位的次数。

## 比较口径与现状

用户要的是打开正确的资料、看到有权限的结果、保存后能在另一端确认，后台工作也能按约兑现。沿用[原始委托](source/request.md)的 **1,000×**。主指标为固定组合、固定期限和资源内，**每分钟按时且正确完成的混合旅程组数**，越高越好。一组内搜索、任务保存、外部写入可见与到期回执必须全部合格。单项数量、延迟、错误和积压分别公布。没有真实业务权重，组合是可复现的压力模型，不能替全体用户加权。首次打开另计毫秒和超限次数，作为全局收益的硬约束。[输入、重复与放行规则](validation.md)

| 证据层 | 最新可用观察 | 对排序的影响 |
|---|---|---|
| 真实桌面 | `665e7fff0` 万篇打开超限，复跑通过。2k 首页 1,670 ms，1 MiB 编辑器 444 ms。千项任务已窗口化，滚动时 DOM 25 行 | 首次打开存在真实失败。既有短路径仍要守住，无法从行数判断图高亮或保存成本 |
| 真实浏览器 | `a22cb78b2` 独立 LAN Chromium 登录前收 4,854,533 B，任务保存到 Web 行更新 168.2 ms，恢复联网到回放和界面更新 864.0 ms。各一轮 | Host 已接线，首访与恢复有可复用旅程。首访成本与事件分组分别裁决 |
| 单组件 | 立项包 14 个对象中 12 个沿用。1 万篇半可见、前缀判权、单核闭环 90/90 正确。每秒 24 次，4 秒内完成 67/96，最终 96/96 | 证明旧查询核在该负载会排队。真实授权、入口开销与多人争用均待测 |
| 反例 | [旧索引验收](../../archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/evidences/06-vault-index.md)中纯树物化中位从 8.888 降到 3.170 ms，整机索引可查只快 1.026×。[UX12 试验](../../archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/evidences/12-integrated-verification-gpt-review-and-release.md)中编辑器属性全扫从 20 次减到 2 次，首次反馈中位从 66.05 升到 90.60 ms | 省去操作和缩短用户等待要分别证明。旧 10k 文件对照和本轮含任务、档案的混合夹具不能互除 |

资源同时算前台、后台、预热、回收和故障恢复。CPU 秒/正确操作、全进程树稳态与峰值内存、SQLite 页、读写、临时盘峰值、网络、唤醒、句柄、子进程及外部请求和 token 分别受限。可维护性看谁写入、如何失效、谁恢复、改权限或加插件时要改几处。任何确定的功能回归或资源上涨均否决。[行为契约](spec.md)

## 沿真实入口还原必要工作

### 01 → 03 / 06　启动到正确文件行

1. [桌面入口](../../../../apps/desktop/src/renderer/main.tsx)经 `window.huhuHost` 取得 Engine 和 Vault 状态。[boot](../../../../apps/engine/src/boot.ts) 启动 `index.build()`，装配插件、服务和监听，做对账后完成宿主启动。[VaultIndex](../../../../packages/vault/src/index/vault-index.ts) 先同步取不含散列的快照建路径树，正文循环每逢第 50 项让出事件循环，完成才交换索引，并补处理构建期间的脏路径。后台索引仍能与前台争用同一 Engine。
2. [监听器](../../../../packages/vault/src/watch/watcher.ts)在订阅前另取基线，[快照](../../../../packages/vault/src/watch/snapshot.ts)对不超过 1 MiB 的文件求散列。订阅后 `index.reconcile()` 再取无散列快照，弥补时间差。正常成功分支因此有三次显式遍历，三次的内容、时点与责任不同。删除后两次会危及启动中写入、改名与缺口恢复。无回执优化针对变更事件，不会省掉启动快照。
3. [NotesModule](../../../../plugins/notes/src/ui/NotesModule.tsx) 订阅列表、标签、整库 `vault.indexSnapshot` 并预载编辑器。默认 `all` 下两处 `notes.list` 的[查询键](../../../../packages/workbench/src/engine-client/react.tsx)相同，实际发包次数须从时间线读取。[ResourceTree](../../../../plugins/notes/src/ui/explorer/ResourceTree.tsx) 懒加载浏览器组件，收到实体、目录或文件事件会清掉已列目录记录、更新刷新标记。树经 [createFilesDeps.list](../../../../plugins/notes/src/ui/explorer/filesDeps.ts) 分页取 `vault.list`，[listDir](../../../../packages/vault/src/list.ts)直接列真实目录，包含空目录、链接和受保护标记。索引不能代替这份目录事实。
4. [失败轨迹](research/2026-12-12.md)从启动至引擎状态断言结束约 3.80 s，知识库点击约 258 ms，文件夹点击跨度约 4.67 s，再过约 76 ms 文件行断言完成。行出现之前可能在等根目录、全库投影、加载模块、布局稳定或测试轮询。文件夹请求也可能发生在点击返回之后。先以行可用、输入派发、能力往返和正确子行入帧拆开这几种解释。

**数量级设想。** 若仅需眼前一个目录，首次交付按该目录大小 `D` 而非全库文件数 `N` 做投影，其他用户首次需要全部结果时仍交付同一份正确数据。夹具中“文件夹0”有 200 篇笔记，全库笔记与该目录的篇数比为 50∶1。当前树已按目录列举，机会只可能在阻塞它的整库投影、重复刷新或索引批次。把所有工作转到第一次搜索、编辑或者关窗后会在后续旅程和排空账上暴露。没有未变化证明的冷库仍须读取与验证必要内容。

### 02 + 07　一次授权查询到最后一个正确结果

[CLI](../../../../apps/cli/src/commands/call.ts)走能力 HTTP。[MCP](../../../../packages/kernel/src/mcp.ts) 解析工具后经[会话分派](../../../../packages/kernel/src/server/mcp-http.ts)调用 [Dispatcher](../../../../packages/kernel/src/dispatcher.ts)。[vault.search](../../../../packages/kernel/src/capabilities/vault.ts)默认不对外开放。先用实际身份验证发现、授权和调用，区分入口拒绝、无命中、可见集为空、全可见但仍需逐路径判权，以及根本不走受限分支。

- 仅在上下文有活动知识守卫且 `deniesBulk` 为真时传入 `allowPath`。[授权](../../../../packages/kernel/src/knowledge-access.ts)涉及真实路径、别名、硬链接、目录范围与规则匹配。[Notes 规则](../../../../plugins/notes/src/engine/knowledge/access.ts)的 `current` 还可能读文件核对内容散列。路径数 N 和规则数 R 同时增加时，逐候选 `rules.filter` 可出现 N×R 级比较。不能用前缀谓词的计时证明这里很便宜。
- **能改变投入顺序的反例。** [路径别名与规则扫描](../../../../packages/kernel/src/knowledge-access.ts#L147-L181)会返回规范化输入和实际路径两个键。即使二者相同，第一项通过后仍可能再扫描一次。假设 10,000 条路径、每次 1,000 条规则、全部进入两遍 `filter`，单次查询就有 2,000 万次规则回调。这个数是条件推算，线上规则数和短路率未知。先数真实回调、别名数和 [内容版本核验](../../../../plugins/notes/src/engine/knowledge/access.ts#L40-L46)读取量。若规则主导，比较在当次请求中复用规则匹配结果，版本与权限仍按原时点重验。高频外写、别名不同及撤权是优先反例。
- [SearchIndex.query](../../../../packages/vault/src/index/search.ts) 扫八列，逐路径判权，单事务插入可见语料再按原 BM25 排名。最后重验授权并投影结果。[审计](../../../../packages/kernel/src/gateway-audit.ts) 的 `ms` 在实际追加之前取值，外部客户端仍要等同步写和响应。普通桌面/Web 工作台与插件调用不走同一审计分支。单测内核要与外部调用成对看。
- **更大胆的替代**是复用现有倒排数据，按当次可见集合计算文档数、总长度、每个前缀短语的文档频率和命中词频，消掉逐请求重建全文表。仍须精确判权，保留分词、四列权重、同分顺序、kind 过滤位置、limit 和撤权复核。常见宽词会触及接近整库的 posting，现有 Node 接口能否等价、低成本取得统计未证实。先用稀有词和宽词交叉检验，禁止全库打分后截断或只过滤前 K 条。

### 04 / 05　任务详情与图是两条不同路径

[TasksModule](../../../../plugins/tasks/src/ui/TasksModule.tsx) 先找列表里的任务。命中时直接选中，外部定位请求先于列表且找不到目标时才启用补读。[TaskDetail](../../../../plugins/tasks/src/ui/TaskDetail.tsx) 还按场景取提醒、设置、源码、运行信息等。显式 [read/list](../../../../plugins/tasks/src/engine/service.ts) 的确构造[全类依赖快照](../../../../plugins/tasks/src/engine/task-dependencies.ts)，包括问题文件、版本和恢复投影。只优化 read 对不发该请求的点击直接收益为零。列表已复用解析结果，不过[列表投影](../../../../plugins/tasks/src/engine/service.ts#L297-L319)仍先处理全体实体，再按文件夹等条件过滤。若叶分类仅有 m 项、全库有 N 项，先应用等价的目录谓词至多省 N−m 次投影，全局建图成本仍在。切到包含全部后代的根目录即可反证普遍提速。保存、失效刷新和冲突重读需要另追。

[TaskGraphView](../../../../plugins/tasks/src/ui/TaskGraphView.tsx) 在有高亮目标时才调用 [lineage](../../../../plugins/tasks/src/ui/graph-scene.ts)。输入是过滤、约简后的 `scene.edges`，不能直接数原始文件里的依赖。两方向显式重抄总量为 `Σ d入(d入−1)/2 + Σ d出(d出−1)/2`，必需新增 `2E`。星形 4,000 边可省 7,998,000 个引用重抄，链形相同边数可省 0。选中到布局和绘制结束的耗时仍未知。

### 06 / 08　公开宿主、事件与后台

[Web 入口](../../../../apps/web/src/main.tsx) 静态引用 WorkbenchApp，浏览器用 Web Key 登录或恢复会话。断线暂时保留编辑器，代次、会话或 Vault 身份失效要冻结并按范围处理草稿。[公开 Host](../../../../apps/engine/src/public-host.ts) 已与私有入口共用 Vault、Dispatcher 和 MCP 资源限制。会话策略为每 Key 16、总数 256、TTL 24 h。分别清点连接数、Key 数和授权组数。一个会话可以有多个连接。

[公开事件投影](../../../../packages/kernel/src/server/public-workbench.ts)还会判断 Automations 可见性和当前知识权限。[分发器](../../../../packages/kernel/src/server/ws-workbench.ts) 按会话信号分组，桌面共用一个日志。断线不等于撤权，离线组仍要能回放。现有 `credentials.clients` 也含终端，直接拿来广播会串流。可以只重组在线事件连接，保留每组投影、策略变更时重置、回放前重验和[字节限额](../../../../packages/kernel/src/server/ws-events.ts)。

[Automations 入口](../../../../plugins/automations/src/engine/index.ts) 等调度就绪后启动并 tick，停用要清理。[PlanScheduler](../../../../plugins/automations/src/engine/plan-scheduler.ts) 默认 1 秒心跳，按到期、暂停和两个时区范围取候选，再受归属、并发与账本约束。[#24 的 1,000 计划、100,000 发生记录](../../archive/changes/implemented/feature_2026-12-05-issue-24-automations-refactor/evidences/09-registration-scale-e2e.md)已把一次查询的四分支访问数降至 1/0/0/0。固定 `79bc46206`，已落盘副本冷/暖恢复各 20 次，P95 为 157.34/19.55 ms。准备及落盘另 40 次 P95 为 5,948.91 ms。副本成本和恢复成本要分别计，旧空查询不再用于评估当前实现。

[HC 帧解码](../../../../packages/herdr-client/src/frames.ts) 只在有残余前缀时拼接。普通帧与极细分片要分层。终端沿用 [#28 普通环境及同代回读](../../archive/changes/implemented/refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/evidences/08-integrated-verification-packaged-evidence-and-closeout.md)。[SFTP 末页](../../../../plugins/ssh/src/engine/sftp.ts#L240-L261)携带整文件摘要，[下载端](../../../../plugins/ssh/src/engine/workbench-downloads.ts#L130-L138)在 EOF 比对实际收到的内容。取消与释放也在验收内，最后一次写入返回不足以证明完成。

## 候选路线与收益依据

| 路线与优先级 | 可删的工作及收益边界 | 代价、反证与退出条件 |
|---|---|---|
| 01 先诊断，命中后归 03 或 06 | 优先可见目录，减少失效引起的重复取数，或在不可见的新索引内按批提交。按失败样本，只优化第二次点击跨度 的极限约 **2.13×**。三次同步快照若只合掉一次，只能省那一趟的实际时间 | 复用已有查询键、dirty 集与索引交换点。先确认哪段阻塞。若改善只来自预加载后移、驱动改变、漏掉构建中写入或增加峰值，退出。中等成本，跨所有者修改需交接 |
| 02 容量首选 | 沿已有 path→rowid 逐条授权，再仅取可见行，仍建同一临时 FTS。独立夹具 1% 可见，八列 UTF-8 从 4,014,960 B 缩到理论 40,128 B，50% 最多省一半，100% 省 0。仍有 10,000 次判权 | 小范围改动。点查次数增加，别名或内容验证可能主导。若字段阶段占比 `p`、可见字节比例 `v`、点取额外成本占比 `h`，线性假设下净省 `p(1−v)−h`。半可见要跨旧容量缺口，即使 h 为零也需 p 超过约 64%。达不到就先查授权或建库 |
| 02 结构备选 | 复用倒排统计，按可见集评分，消去建库。旧预建实验只量出独立索引暖查 P50 比 388.14×，未证明这一备选的耗时 | 高维护成本，需逐项复核分数、同分、前缀和更新。直接常驻额外索引多 2,093,056 B 逻辑页，排除。若不能替换现有结构且等资源，或需复制排名实现而无法校验，保留现状 |
| 03 独立首选 | 由回执表决定是否惰性求版本。空回执的 32 MiB 外写，回声判定目标 0 B，旧中位 44.19 ms，11 次范围 34.64–129.64 ms | 低成本，不新增映射。有记录仍核对精确版本和消费次数。批处理、改名暂扣、索引及消费者仍耗时，缺失事件即撤回 |
| 04 / 05 分别验证 | 04 先查列表刷新、保存与补读，单请求内复用。05 对当前边按项追加，星形建表 8,006,000→8,000 个逻辑槽位，旧函数 P50/P95 15.90/26.90 ms | 04 全局冲突、父子关系和时间边界不可局部化时，保留快照。05 为小改动，内存扩容与绘制仍在。无实际入帧改善只记计数 |
| 06 首访 / 广播 | 首访以实测可移除资源和有效带宽估界。广播在全部可见时，可将每事件成员遍历从 G×C 降到约 G+C，仍需 G 次投影和 C 次发送。旧 100 组 100 连接有 10,000 次成员访问和 100 次发送 | 分包计回首次编辑，分组计维护内存。单组、全部离线、过滤掉大部分事件或投影耗时主导时可能无益。任一分支可独立保留 |
| 07 随 02 归因 | 满 500 条后，旧等长 95 B 新记录触发 47,500 B 应用同步写。先看调用率与同步写占比，再比较有界存储 | 500× 是字节放大。撤销、清空、重开、变长记录、故障后可恢复性及临时峰值会限制方案。[事件日志](../../../../packages/kernel/src/event-log.ts)的分批整理临时多占空间，只作反例。没有业务影响不改格式 |
| 08 暂保留，三项分判 | 256 KiB 帧拆成 128 B 时旧累计前缀 1,024.5×，正常 16 KiB 管道单写 5 次均零前缀。SSH 不可压缩 B 字节首次交付至少 B/R 秒。调度看真实积压和到期偏差 | 先取真实帧长、分片、信用、链路与到期分布。收益依赖吞帧、弱化 EOF、额外并发或跳过回执时否决。每项只在有实际尾延迟时投资 |

**系统极限。** 串行关键路径才用 `S = 1 / ((1−p)+p/k)`，完全消掉一段也要覆盖原时间的 99.9% 才能到 1,000×。吞吐受限于 `min(各瓶颈资源每分钟供给 / 每个正确组必要消耗)`，还要逐项满足期限、峰值和队列稳定。不同阶段 P95 不相加，重合的工作只扣一次。若高频旅程真正需要的增量远小于整库，按变更维护现有投影有机会让工作量随增量增长。冷启动、丢事件、全量撤权和大规模改名会迫使重建。独立常驻缓存、另起 Worker、换壳或重写语言都不能自动降低这些成本，现阶段不立重写票。

## 复用与反例

12 月 12 日核对下列来源。先查 Huhu 的查询缓存、回执表、图追加算法和事件日志，再查 `temp/sources` 固定版本及运行时资料。外部证据用于设计反例，不计入 Huhu 的性能数据。

| 来源 | 支持的判断与适用限制 |
|---|---|
| [Electron 性能指南 §2–4](https://www.electronjs.org/docs/latest/tutorial/performance) · [Node 事件循环与分片](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop) | 按用户实际需要安排工作，长同步回调会拖延其他请求。Huhu 的 Electron 主进程、Renderer 与 Engine 要分开归因，分片已存在，缩小批次会多付调度成本，跨进程会多序列化 |
| [Playwright 自动等待](https://playwright.dev/docs/actionability) · [Electron 44.9.1](https://releases.electronjs.org/release/v44.9.1) | 点击调用包括目标可用性检查，不能当作处理器计时。桌面按实际 Chromium 152 取证，Web 按端检测能力，下一帧反馈早于异步内容时另追最终呈现 |
| [Parcel Watcher 的事件合并和历史快照](https://github.com/parcel-bundler/watcher#watching) | 上游会合并同文件事件，改名拆成删除和创建。已有历史快照接口可启发增量恢复，但持久快照占盘，各平台后端不同，原始事件不足以证明能安全删去对账 |
| [SQLite FTS5 §5.1.1、§6.1–6.2](https://www.sqlite.org/fts5.html) · [查询规划 §1.4](https://www.sqlite.org/queryplanner.html) | BM25 依赖全文表统计。事务分段及合并会影响写入，值得对新建索引测批次。普通表顺序前进通常比反复定位行更廉价，虚表实际开销仍须看计划和高可见率测量 |
| [QMD `8be0c42` 的 searchFTS](https://github.com/tobi/qmd/blob/8be0c42395c02ff73bce6d6c2e67d7905b0a771c/src/store.ts#L5310-L5359) | 本地 `temp/sources/mem-tobi-qmd`。它记录了内层 LIMIT 会被范围外结果挤满的失败，改为先物化完整命中再过滤。能借用反例，不能照搬其全库 BM25 分数 |
| [Herdr Core `779b863` 的发送上限](https://github.com/herdrdev/herdr-core/blob/779b86394f304f4b433b4db6ac9218005754857a/crates/herdr-core/src/wire.rs#L327-L339) · [常量](https://github.com/herdrdev/herdr-core/blob/779b86394f304f4b433b4db6ac9218005754857a/crates/herdr-core/src/wire.rs#L31) | 本地 `temp/sources/herdr-core-latest` 的普通输出受信用和 16 KiB 限制。这个检出不能代替实测 HC 二进制的版本和接收回调分布 |

## 验证与决定的演变

- **12 月 8 日**以方法容量为依据，顺序为受限搜索、空回执、任务与图，保留审计、Web 和传输观察。见[原报告](source/assessment.md)和[当时的路线](https://github.com/NAMEWTA/huhu/blob/a1c0c2a82165aeb465ae0be57f70eac5ed48164f/.agents/dev/changes/2026-12-08-whole-system-performance/breakthrough.md)。
- **12 月 12 日**增加出现过超限的真实启动旅程，调整任务补读、Web 会话与调度的假设。保留独立的受限检索实验。仅完成[样本复核](research/2026-12-12.md)，无产品采纳。
- **第一项实验**由 01 在冻结版用同一份资料库副本、相同缓存条件交错比较独立启动与固定前序后的启动。先各 5 次，统计 6 秒超限及分段等待。重复出现的同一段若足以解释超额，才比较一次只改一个因素的候选。驱动与真实可见性分歧时先修测量。各组均不复现且无可定位阻塞，停止启动改造，转 02。随后用[验收协议](validation.md)配平 A/A、A/B 并做混合回放，严守资源与功能门槛。

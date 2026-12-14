# HUHU 性能极限与收益评估

**评估日**　2026-12-08（台北）　　**源码基线**　`main@822c3fadb5665b83e06721da020d02dcaa35c6e0`　　**公开版本**　v0.0.3

## 一、结论与决策

**现有证据不足以支持 HUHU 在等资源下整体提升 1,000 倍。已经测到一个会令请求排长队的容量边界，以及几处能在现有架构里删除的重复工作。** 首先值得投入的是受限全文检索、外部文件变化处理，以及任务详情与依赖图。搜索有容量和排队数据，文件监听有可以直接判定的无效读取，任务有实际使用路径和历史端到端样本。其中已有一个同输入的千倍级工作量对照。在 4,000 条星形依赖边上，仓库现有两种建表方式生成同样的邻接表，新增及显式重抄的逻辑槽位分别是 8,006,000 和 8,000，差 1,000.75 倍。浏览器整次点击的加速仍待候选验收。[评估提交][head] · [既有整机实验][whole]

| 按机会排序 | 已验证的事实 | 在现有资源内首先比较的方案 | 何时值得做 |
|---|---|---|---|
| 受限搜索 | 1 万篇、半数可见，单核原查询闭环 16.34 次/秒。以 24 次/秒送入时，响应 P95 达 1.87 秒 | 沿用已有路径与行号映射，逐路径授权，再取可见行的全文字段 | 多主体 CLI/MCP 查询共用 Engine，或授权范围较窄时优先 |
| 外部文件变化 | 32 MiB 附件、该路径没有自写回执，监听器为辨认为外部写入，仍整读并散列；该步骤中位 44.19 ms | 查询现有回执表；仅在该路径可能命中时求内容版本 | 使用附件、外部编辑器或同步工具的大文件 Vault 优先 |
| 任务详情与列表 | 当前单详情也构建全类任务图；旧版千项列表实读 1,000 个任务文件，完整列表曾需约 0.4 秒 | 单请求复用已读事实，按所需字段决定投影范围；有证据后才扩展增量索引 | 首看任务与分类的实际点击量、详情耗时及大小库占比 |
| 任务依赖图 | 同输入下现有另一种建表方式可省 7,998,000 个显式重抄槽位。星形原函数 P50 15.90 ms、P95 26.90 ms | 针对当前可见边，复用仓库已有的邻接表追加方式 | 高频选中任务、依赖集中或低性能移动端。改动范围小 |
| 截断后的网关审计日志 | 第 501 条等长记录触发 47,500 B 同步写入，新记录本身 95 B | 先核算真实调用率和日志预算，再评估有界分段；须同时验证保留条数、崩溃恢复、临时磁盘 | 外部能力调用频繁且同步写出现在热路径时 |
| HC 帧与调度 | 极细分片可触发上千倍拷贝；普通 16 KiB 流式输出的管道对照大幅缩小。1 万计划空查约 2–3 ms | HC 先取真实帧形状；调度先取长期空闲成本和到期偏差 | 有代表性流量、功耗或尾延迟证据后再排期 |

本次只读核对提交、CI、构建日志和仓库记录，并在临时合成夹具上调用原有函数、SQL 或原方法片段。没有修改项目文件、提交 Issue 或实施候选。报告中“结果一致”的范围以各项已执行断言为准。用户没有提供部署遥测、个人 Vault、实际设备或业务流量配比，所以报告给出各个可测边界及复合工作负载的验收办法，保留整机倍数的未知量。

## 二、系统边界与证据可信度

基线提交于 2026-12-07 14:02 台北时间，提交主题是独立的原生 Pi 插件计划。当前工作区包含 5 个应用包（CLI、桌面、Engine、Server、Web）、8 个一层公共包和 10 个一层业务插件包。分类按各目录的直接子包 `package.json` 统计。Engine 装配 Vault、索引、权限及能力分派、插件生命周期、服务端与文件监听；桌面、Web、CLI、MCP 的同一操作可在 Engine 汇合。换 UI 框架解决不了这里重复读正文的问题，换服务端语言也不会自动减少读取次数。[源码树][tree] · [Engine 装配][boot] · [工作区][workspace]

父编排的七个 Change、61 张票涉及插件启停、统一定时、Web/H5 Host、任务、HomeCLI/HC、全仓交互和 UI 契约。编排记录的阶段性状态是 14 张有完成证据、4 张已入代码待验、9 张部分完成、34 张未开工。该数字反映文档中的盘点。#29 的原生 Pi 新插件要等其他全局工作归档；其预期功能未进入本报告的运行能力分母。[父编排][program] · [Pi 插件启动条件][pi]

**HEAD 的 CI 不能证明当前整机正确。** GitHub Actions #340 的 Ubuntu、macOS、Windows 验证均停在 lint。Ubuntu 日志是 9 个错误，含 SSH 测试中重复声明变量、Automation 定时规则检查等；独立 vendor 作业停在目录与来源清单比对。三平台后续测试和构建均被跳过。历史测试属于各自的提交。本地直连 Git clone 返回 403，已通过 GitHub 接口读取固定提交的完整文件树和关键源文件。当前实验 VM 的可用磁盘约 16 GiB，仓库全量构建要求至少 40 GiB 可用空间；因此本次没有当前 HEAD 的完整安装包、Electron 启动或手机实机结果。[本次 CI][ci] · [Linux 详细日志][ci-linux] · [仓库资源门槛][agents]

| 证据来源 | 能用来回答的问题 | 主要限制 |
|---|---|---|
| 本轮在 HEAD 原始方法或 SQL 上执行的实验 | 代码到底做了哪些工作、输入变大如何退化、组件的实测排队位置 | 合成数据；部分为方法截取或注入观察点。不能外推真实用户占比 |
| 老候选的成对整机实测 | 相同安装形态下，过去的优化对启动、PSS、索引和制品到底带来多大变化 | 旧候选、Linux、独立 profile、保留文件系统缓存 |
| 当前源码、产品计划、外部上游的固定版本 | 哪个入口可达、哪些约束有业务含义、历史结论是否仍有对应代码 | 每项需单独标明实际运行证据 |
| 计算上界、候选假设与验收设计 | 值不值得实施、怎样推翻一个假设 | 工作量倍数、理想对照、物理下界均需与实测改善分开读 |

## 三、当前实测的容量边界

### 受限全文搜索会先耗尽同步查询的处理时间

当调用者的知识范围限制批量读取时，`vault.search` 把 `allowPath` 传给 `VaultIndex.query`。底层为这一次查询创建内存 FTS5，扫描原索引八列，对每条路径判权，写入可见文档，提交一次事务，在该语料上做 BM25 排序，随后释放临时库。标题、标签、内容和路径的权重及同分次序都影响用户结果。对整库评分再过滤会让不可见文本改变可见文档的分数。该入口也有别于 Notes 的 `knowledge.search`，后者另有词法、向量、融合和片段处理。[能力入口][search-entry] · [FTS5 实现][search] · [知识检索][knowledge-search]

本轮使用 Linux x86-64、AMD EPYC 9V74、Node 24.22.3、SQLite 3.54.1，搜索绑定一颗逻辑 CPU，V8 老生代上限 256 MiB。测试文档半数可见，查询唯一标记，逐条核对身份。授权谓词使用路径前缀；实际产品还要进行知识授权与路径核验，HTTP、跨进程和前端也都有额外成本。闭环实验只保留完整原索引和现有查询自己创建的临时索引；三次预热后连续三组各 30 个请求。CPU 用户态与内核态时间合计约为墙钟的 99.9%，实测该条件下一个核已接近用满。[权限路径][acl] · [既有仓库基准][existing-bench]

| 负载 | 完成情况 | 服务或响应时间 | 意义 |
|---|---|---|---|
| 一次完成后立即发下一次 | 90/90 正确，5.508 秒；三组 14.82、17.20、17.25 次/秒 | 合计 **16.34 次/秒** | 特定数据与单服务者的短时有效吞吐 |
| 预定每秒 8 次，持续 4 秒 | 32/32 在窗口内完成 | 从预定到达到完成 P50 62.70 ms、P95 75.54 ms；排队 P95 1.90 ms | 这一档没有持续积压 |
| 预定每秒 24 次，持续 4 秒 | 窗口结束已完成 67/96；28 个等候、1 个执行，之后 1.901 秒排空 | 响应 P50 872.82 ms、P95 1,870.48 ms；排队 P95 1,812.17 ms，服务 P95 77.01 ms | 等待队列已主导长尾。所有 96 个最终均得到正确结果 |

定速实验使用单调时钟和事先排好的到达时间，同线程顺序回放。计时包含“请求本该到达、但前一个同步操作尚未结束”的等待。这个方法揭示单服务者的饱和行为；独立网络客户端、完整 Dispatcher、真实权限 I/O、长期温控或其他 Engine 工作不在回放内。在给响应时间设目标前，应同时报告成功吞吐、在途数和窗口末的队列。[监控指标方法](https://sre.google/sre-book/monitoring-distributed-systems/)

### 搜索成本在哪里，哪些收益可兑现

另一组实验在同一进程里同时保留完整索引和按同一可见范围预建的独立索引，分别调用现有搜索实现。每个规模 3 对预热、21 对交错计时。以下是两个时间分布各自的中位数及 P95。两边字段、分数、顺序逐条深比对，并核对预期唯一命中；每个规模另做 6 个查询，在改变隐藏文本前后核对结果。

| 总文档 / 可见 | 现有逐次建库 P50 / P95 | 预建可见语料后查询 P50 / P95 | 暖查询 P50 比 |
|---|---:|---:|---:|
| 100 / 50 | 0.974 / 1.431 ms | 0.100 / 0.258 ms | 9.70× |
| 1,000 / 500 | 6.438 / 9.021 ms | 0.113 / 0.247 ms | 56.91× |
| 10,000 / 5,000 | 62.572 / 90.161 ms | 0.161 / 0.245 ms | 388.14× |

10k 的额外常驻可见索引占 2,093,056 B SQLite 逻辑页，约 2.00 MiB，且每个不同可见集合都有独立的失效问题。这个对照说明每次组织可见语料远比一次稀有词查询昂贵。将 388.14×当作等资源上线承诺，会漏算冷建、增删改、撤权和状态常驻成本。仓库之前已把可见文档插入合并到同一事务，历史复测已获得 2.50×；那部分改善已经在当前代码中。[历史授权搜索验证][old-search]

**等资源候选**是使用当前已有的 `Map<path,rowid>`。仍检查每一条路径，授权通过后才以行号读取八列，用同一个临时 FTS 计算可见语料的分数。独立 10k 夹具中，现有扫描八列的 UTF-8 文本总量为 4,014,960 B。可见率 1%、10%、50%、100% 时，可见八列分别为 40,128、401,448、2,007,480、4,014,960 B。对应 **100.05、10.00、2.00、1.00 倍的字段搬运量差**。四档现实现都执行 10,000 次授权回调。本轮已核对 rowid 点取、执行计划和夹具更新/删除重插后的顺序；完整候选耗时尚待 A/B。八列求和不含 JS 对象、SQLite 内部页访问或分配器开销。高可见率下逐行 SQL 点取可能更慢，必须专门测量。[行号维护与查询][search] · [SQLite 执行计划判读](https://sqlite.org/eqp.html)

验收用两个独立主体、隐藏文档内容变动，以及创建、改名、删除、同大小同时间修改、符号链接或授权变化、同分排序、宽词和无命中。记录每次允许检查数、取出的行与字段字节、SQLite 页、进程树内存、成功吞吐与 P95。若权限解析仍占主要时间或 100% 可见时显著回退，停止在字段搬运上追加复杂度。

## 四、可以直接删除的重复工作

### Vault 监听器对无回执路径读取整个附件

文件监听要区分“HUHU 自己写入的回声”和“外部软件改了文件”。当前 `isEcho` 先同步读取完整文件，对字节求 SHA-256，再调用回执表 `consume`。而回执表在该路径确实没有记录时会立即返回 false，完全用不到版本值。监听器的快照哈希另有 1 MiB 条件；这里的回声判定没有这一条件。因此大附件即使没有任何待匹配回执，也会被读完。[监听调用][watch] · [回执语义][receipts] · [版本计算][version]

| 单文件 | 每次为回声判定读取的字节 | 本步骤墙钟中位 | 11 次最小–最大 |
|---|---:|---:|---:|
| 1 MiB | 1,048,576 B | 3.28 ms | 1.86–3.95 ms |
| 8 MiB | 8,388,608 B | 11.36 ms | 7.13–33.91 ms |
| 32 MiB | 33,554,432 B | 44.19 ms | 34.64–129.64 ms |

探针逐字核验四个 Git blob，抽取原方法及其版本函数，连接真实临时文件和原 `ReceiptLog`。每档一次预热，固定一个逻辑 CPU。每次结果为 false，统计的是传给应用的读取字节，含页缓存；不能把它直接解释为物理盘读量。另验真匹配只消耗一次、版本不匹配、后来匹配和 10 秒过期。计时不含 watcher 的批处理窗口、其他快照读或下游消费者。

**优先比较延迟计算版本的回执接口。** 回执表先看现有路径条目，确有版本可比时才读文件。对确定无记录的路径，此步骤的逻辑读取可由 32 MiB 降到 0，其他外部变更处理照常进行。验收需在同一 Vault 上重放外部编辑、自写、同路径不同内容、连续两次自写、过期、删除后重建和跨批改名，并核对事件顺序、索引可见时间与全程 P95。该方案只调整调用顺序，可以不增加永久状态。若统计显示外部大文件很少，用实际次数乘以每次节省的时间，再决定排序。

### 任务图在一次节点选中时反复复制邻接数组

`TaskGraphView` 在当前子图有选中节点时执行 `lineage(scene.edges,id)`。它沿两个方向建立邻接表，每遇到一条边就用展开语法复制已有列表，再添加一个成员。在 4,000 条边星形图中，光是重复拷贝旧成员就有 7,998,000 个引用槽位。两个方向合计构造 8,006,000 个逻辑槽位；同边数链形仅 8,000 个。槽位是算法计数，不代表同时分配的内存字节。现有任务场景函数用 4,001 个同目录未完成任务实际得到 4,001 个节点、4,000 条可见边和 4,000 个正确高亮后继，两种形状均成立。[场景入口][graph-view] · [高亮算法与邻接追加][graph]

| 可见边数 | 星形 P50 | 链形 P50 |
|---:|---:|---:|
| 128 | 0.031 ms | 0.024 ms |
| 512 | 0.253 ms | 0.085 ms |
| 2,000 | 2.835 ms | 0.397 ms |
| 4,000 | 15.897 ms | 1.155 ms |

用原函数、单核、8 对热身、31 对交替采样，计时与计数分开，逐一比对返回 ID。4k 的 P95 分别 26.898 和 1.635 ms。**1,000.75× 是两种输入形状的槽位数比，13.76× 是同一原函数的 P50 比**。后一数值才描述该实验里的时间差，也不能当作优化后收益。仅高亮函数在星形样本上已接近 60 Hz 的一帧 16.67 ms，浏览器整帧还需处理其他工作。

**同输入也做了独立验证。** 直接调用同一提交里未改动的 `lineage` 和 `widest`，后者分别喂入正向、反向的同一组边，只观察两个方向建出的邻接表。星形、链形、菱形、不连通图、环、孤点六类夹具的键及各邻居的顺序一致。对于同一张 4k 星形图，两个机制均做 8,000 次映射赋值；前者显式重抄 7,998,000 个旧槽位，后者为 0。加上新增项，算法层面的动作由 8,006,000 变为 8,000，得到 **同输入的 1,000.75 倍工作量差**。未计 V8 数组内部扩容，也未用两个不同职责函数的总耗时推断候选收益。

候选在当前 `scene.edges` 上按项追加，沿用同文件 `widest` 的做法，继续保持原遍历次序；先使用请求或渲染范围内的临时数据。使用全 Vault 的关系索引会引入被过滤的节点和约简掉的边。删去显式的平方级复制后，仍有建图、可达集合遍历、React 渲染和布局的成本。验收要覆盖链、星、分叉合并、跨目录、已完成任务、环、快速选择和切库，在浏览器测从点击到高亮入帧的 P95。ELK 已在 Worker 中，调整 ELK 无法直接消除本处主线程工作。[现有共享图逻辑][dependency] · [布局 Worker][layout]

### 一个外部调用可能重写 500 条审计记录

Dispatcher 返回外部能力结果之前会记录审计，普通工作台调用及插件调用走不同分支。审计文件最多保留 500 条：第 1 至 500 条追加，之后每次序列化并同步写回最近 500 条。固定 95 B 记录时，原方法在已有 499 条时写 95 B，在已有 500 条时写 47,500 B。另用 505 条可区分记录重开，得到连续的第 6–505 条，次序正确。这是应用层逻辑写量的 **500× 放大**。磁盘速度、操作系统写回和每秒外部调用数决定实际用户影响。当前记录的 `ms` 字段在 `audit.add` 前求值，直接拿审计自报耗时无法量出这段同步写的代价。[分派位置][dispatch] · [保留策略][gateway-audit]

可借鉴同仓 `EventLog` 的批量整理思路，但其暂时多留记录及临时文件的方式需要额外瞬时预算；在这次严格资源要求下只能作为对照。先从外部入口量满日志后的 CPU、写字节、阻塞时间和峰值磁盘，按记录长度波动、崩溃、截断尾行、清空与重启验证。不能以延后落盘、减少记录、改变最近 500 条可见集取得“收益”。[既有事件日志][event-log]

## 五、把压力极限放回真实工作负载

### HC 终端帧的极限和普通输出差距很大

HUHU 的 HC 客户端收到底层数据时，将帧字节送入 `FrameDecoder`。有前一块未完成时，它会拼接“此前所有字节＋新块”；完整帧再复制一次 payload。把同一个合法 256 KiB 帧分成 2,048 个 128 B 回调，原实现执行 2,047 次拼接，累计产出 **268,566,400 B**，相当于线上帧长的 **1,024.50 倍**，另有 262,135 B 的最终载荷拷贝。9 轮中位耗时，单块 0.026 ms、64 KiB 分块 0.071 ms、4 KiB 分块 0.858 ms、256 B 分块 15.553 ms、128 B 分块 31.808 ms。每次都核对类型、通道、数量和载荷字节。这里的“线上”仅指帧编码长度，样本为人工构造。[解码器][frames] · [客户端接入位置][hc-client]

重要的对照来自真正的生产协议。所查上游 Herdr Core 的普通流式输出会按最多 **16 KiB payload** 分块；256 KiB 是信用窗口。对“16 KiB 载荷＋9 B 头”，子进程一次写入本机管道，5 次均只有一个 `data` 回调，前缀拼接为 0。即使应用连续做 129 次小写入，也只产生 5–27 个回调，拼接字节比为 2.91–10.98。对 256 KiB 帧做 2,048 次连续小写入，5 次真实管道观测为 65–131 个回调，拼接放大 16.90–36.09。试验使用 Node 子进程管道，未接入真实 HC 守护进程、Unix socket 或浏览器；测试主机禁止监听 Unix socket。[上游窗口与块大小][hc-window] · [上游实际发送逻辑][hc-chunk]

这个结果支持有界流式解析的技术方向，但普通终端的优先级取决于真实 `(帧长、每帧的回调数)` 分布。若需要治理，应按已到达的字节增量收集，先识别 9 字节头、验证 16 MiB 限长，避免慢连接仅凭一个声明就分配 16 MiB，保留完整帧快速路径与 payload 所有权。验收要覆盖多帧同块、拆头、拆载荷、零长、关闭、背压、信用归还及慢消费者。该工作可以在既有 HC 客户端完成，新增 PTY、终端服务或独立进程没有对应收益证据。

### Web 广播中的重复成员检查

在配置逐身份事件过滤的 Web 入口，当前实现先按凭证组投影事件。每组投影完成后，再遍历在线事件客户端选出该组成员。用原 `attachWorkbenchStreams` 和回放逻辑、合成权限与 socket 边界运行，一个各组可见的事件在 100 个在线客户端下得到以下结果。每个接收者均收到一次、身份匹配、序号为 1。[广播循环][ws] · [Web 入口][web-share]

| 授权组 / 在线连接 | 实测投影次数 | 实测连接成员检查 | 必要发送 |
|---:|---:|---:|---:|
| 1 / 100 | 1 | 100 | 100 |
| 10 / 100 | 10 | 1,000 | 100 |
| 100 / 100 | 100 | 10,000 | 100 |

候选直接遍历本组在线事件连接，用分组容器替代现有全局登记，可将这一夹具的成员访问目标从 10,000 降至 100。离线连接全部关闭后，原实现仍为有效凭证组各投影一次，以维护重连回放；撤销全部凭证后投影归零。这是有产品意义的工作，验收要保住组间不可见、断线补发、撤权、顺序、epoch、慢消费者和资源释放。源码中公开 Host 的 Web Key 配置为单 Key 16 会话、Vault 全局 256 会话，父计划另记录了 Host 装配尚待整合。不能任意假定有 1,000 个独立会话。本轮验证的是当前回调职责，未测 WebSocket 网络吞吐。[生命周期][ws] · [公开宿主配置][public-config] · [装配状态][program]

### 自动化空闲心跳与定时计划

当前主接线路径用一个约 1 秒的公共心跳带动调度，约每五拍有恢复工作；不能再把 `PlanScheduler.start()` 当作并存的另一套同频定时器重复计数。用原 schema、原到期 SELECT 和磁盘 DELETE journal，固定时间、全部计划在未来，实测日历计划 100 / 1,000 / 10,000 条时，空结果查询中位分别为 0.121 / 0.328 / 2.864 ms，固定间隔计划为 0.128 / 0.281 / 2.372 ms。各 21 次，3 次预热另计。10k 日历场景的 P95 为 21.234 ms，不能只看中位。控制样例覆盖到期、挂起、时区变化、其他机器归属。SQLite 执行计划显示其中一支扫描计划索引，最后的 LIMIT 64 不等于最多查看 64 行。结果不包含其他心跳工作、动作执行和占用锁的写事务。[调度查询][sched] · [公共心跳][heartbeat] · [计划账本][plan-db]

优先记录 30 分钟至 24 小时的空闲唤醒、CPU 秒、事件循环延迟、领取偏差和睡眠恢复。若长期成本足够大，可比较“下一到期时刻＋配置变化唤醒＋有界恢复检查”，继续由 Automations 统一拥有业务时钟。时区变化、休眠跨期、来源停用、并发领取、重启后的副作用与运行账本都要复核。此处 SQLite 保存计划与执行事实，不能笼统按“可删除重建的搜索索引”处理。

## 六、全局收益、架构选型与守住的功能

### 历史整机实验提供了实际尺度

仓库已有一次与这个目标高度相关的优化。2026-12-04 对阶段一 Linux 成品与候选 `7ce75818` 使用独立 profile、实际桌面和空/2k/10k Vault，按 ABBA 两轮交错，每侧每档 4 次。进程新启，文件系统缓存保留；稳定 PSS 取就绪后若干采样点，全进程树统计。671 项 Playwright 通过、397 项跳过。下面节选可公开核对的整机数据。[成对整机验收][whole] · [环境与测量定义][historical-method]

| 旧候选实测指标 | A | B | A/B |
|---|---:|---:|---:|
| 2k 首页与 Engine 就绪 | 2,133.4 ms | 2,143.6 ms | 0.995× |
| 10k 首页与 Engine 就绪 | 2,132.2 ms | 2,126.9 ms | 1.002× |
| 10k 索引真正可查 | 2,778.0 ms | 2,706.9 ms | 1.026× |
| 10k 全进程树稳定 PSS | 796.2 MiB | 807.4 MiB | 0.986× |
| 10k 启动峰值 PSS | 912.2 MiB | 882.2 MiB | 1.034× |

同批 10k 文件的纯路径树物化曾由 8.888 降至 3.170 ms，2,500 条会话点查曾得到约 20–22 倍；12,000 行账本报表、320 条受管版本读取和保险箱快照登记约为 1.01 倍。**几毫秒的工作即使完全消失，也释放不出两秒的启动时间。** 旧 Linux AppImage 约 334.7 MB，同版 Electron 空壳已占 125.2 MB。即便删掉壳外全部内容，只看该形态的文件体积，理论改善也只有约 2.67 倍。它约束的是特定分发形态，无关检索吞吐和操作时延。v0.0.3 当前发布页的实际 Linux AppImage 为 334,371,903 B，与该旧候选是不同制品。[历史工作量][whole] · [当前公开发行物][release]

### “系统能力”的验收口径

建议主指标采用**固定服务质量与固定资源下，每分钟完成并验真成功的同一组用户旅程数**；同时分别公布每条旅程 P50/P95/P99、截止前完成数、错误、积压、排空时间和各资源峰值。不同操作不能任意加权。没有用户流量分布时，应把个人桌面编辑、受限 Agent 突发搜索、Web 多端协作、后台空闲、文件/终端传输各自公布；待有合法汇总计数后，再用固定权重补充综合数。

对串行用户等待，若某段原占比为 p，局部提速 k，则整体倍数为 1 / ((1−p)＋p/k)。即便局部成本完全消失，也至少要覆盖原路径耗时的 **99.9%**，才具备 1,000 倍的数学空间。若搜索占一个工作流的 50%，即便把暖查询的 388.14 倍全部兑现，整条路径约 1.995 倍；若只占 10%，约 1.111 倍。这里的占比只是示例。不同路径的倍数不能相乘。饱和系统的排队另算，前述 24 次/秒实验说明服务耗时小幅变化也可能显著改变用户的长尾。[Amdahl 定律](https://www.cs.utexas.edu/~byoung/cs429/slides20b-amdahl.pdf)；搜索队列逐次样本见配套证据包。

| 模块 / 可替换技术 | 代码与历史证据支持的投入方向 | 验收需要保住的行为 |
|---|---|---|
| 任务详情、分类、列表 | 当前详情从全类扫描构建依赖快照；列表在 DTO 投影之后才做多项过滤。先分开计时文件枚举、YAML、评论提取、图版本、筛选和返回字节。历史 1k 分类列表从 414.7 降到 395.4 ms，已有优化收益不能重复计入 | 父子分类聚合、跨目录依赖、评论、编辑冲突、重复 ID、损坏文件、恢复状态、时区与日期边界。[详情及列表][task-service] · [全类扫描][repo-scan] · [历史实测][old-tasks] |
| Vault 启动与变更 | 建路径树、监听器取启动快照、注册后对账，各自覆盖不同时间点。可研究共享初始枚举与重放变更的边界。新增永久索引需先证明可用同预算替换已有表示 | 启动窗口外部改名/连续写、索引就绪信号、取消重建后旧索引可用、空目录与大文件边界。[索引生命周期][vault-index] · [启动顺序][boot] |
| Web/H5 与桌面 | 当前 Web 入口静态引入工作台，工作台静态引用 10 个插件 UI 入口；编辑器、图等重件已有部分延迟加载。旧 v0.0.3 发布构建主 JS 1,946.57 kB、CSS 405.26 kB，构建估计 gzip 分别 588.62、70.69 kB。优先比较登录壳、带会话直达模块和首个可编辑页面的总耗时 | 按当前构建的 HAR、解析与执行 CPU、首个可操作时刻验收；保留深链、撤权、断网、手机真实输入与模块首次访问。首屏延迟到下一次点击应计回旅程。[当前 Web 入口][web-main] · [工作台装配][workbench] · [历史发布构建][web-build] |
| 邮件、账本与 Inbox | 邮件已有按来源版本验证的派生投影；旧 Mail 合并序列化曾多持有整份 JSON、收益落在噪声内。账本有整本状态读取、校验和报表计算，可先追踪同一请求内的重复快照。Inbox 已有丢回复后的目标查证 | 邮件变更、附件与撤权；账本余额、金额精度、时区、恢复；Inbox 丢回复重交不重复创建。[邮件投影][mail] · [账本][ledger] · [Inbox 历史恢复][inbox-hist] |
| SSH、版本、保险箱 | SSH 四跳和 SFTP 会受链路和对端限制；已有独立 EOF 散列用于发现同属性原地改写。版本历史的比较次数下降曾几乎不影响完整读取。保险箱解锁耗时包含有意设置的密码学成本 | SSH 流控与 EOF 校验、Git 冲突/恢复、凭证隔离、密钥派生强度和锁定语义。首次交付 B 字节的不可压缩文件，在链路有效速率 R 字节/秒下至少需要 B/R 秒。[SSH 历史验证][ssh-hist] · [文件传输][transfer] · [版本与保险箱历史][whole] |
| 语言、数据库和桌面壳 | Node 原生 SQLite 已经承担 FTS，等待发生在反复构造语料。React/ELK 外的普通数组操作已有确定放大。更换 Rust/Go、前端框架或数据库的价值，要以等功能 A/B 追到具体剩余成本。纯 Web/Server 值得作为用户已有浏览器时的独立形态评估 | 计入浏览器、Engine、HC 与子进程的增量和总成本；维持本地文件、离线、系统凭据、桌面入口、局域网 Web/H5、CLI/MCP 一致性。禁止把服务、内存或计算移到额外机器后称等资源。[应用清单][tree] · [七项计划][program] |

## 七、下一次同资源验证怎样决定取舍

1. **冻结可比较的基线。** 同一提交流水线若未走到产品测试，把原有失败记录单列。完整产品 A/B 需在同一可验收基线上施行；把历史已过的候选留作参照。固定 CPU/亲和性、内存上限、磁盘与文件系统、页缓存状态、Node/Electron/HC 版本、插件集合、授权集合、网络限速、Vault 散列与数据正确性断言。不通过增加并行进程、硬件、外部服务或缓存预算换分数。
2. **锁定端到端分母。** 搜索从发起到得到最后一个正确命中；任务从选中到详情/高亮可操作且可按原语义保存；大附件从外部关闭文件到另一端收到正确事件并可取回；冷启动同时计首页可用与最后一篇索引可查；终端计完整字节到呈现及信用回流；定时计到期到副作用完成并有持久回执。记录输入工作量、输出、截止时间和队列尾部，丢弃、降质或延期的请求均不能算完成。
3. **一次只改变一个可解释因素。** 第一轮比较三个低常驻成本候选：搜索先授权再取列、回执按需计算版本、场景内邻接追加。任务详情单独拆时。先做 A/A 和反序复测估计噪声，再用同一语料成对交错 A/B，并分开冷文件系统、暖文件系统、新进程、已有会话。以成对差、区间和原始样本报告；样本量不足时不报可靠的 P99。只在少数组件路径取得结果时只签该项收益。
4. **对每个方案设置能否决它的输入。** 搜索可见率 0/1/10/50/100%，稀有词、宽词、无命中、双主体撤权与更新穿插；任务在星、链、环、跨分类、坏文件和重复 ID 上核对；外部附加 1/8/32 MiB 与原地覆盖、自写回声混合；事件做断线重连和撤销；自动化测睡眠/时区、取消/重试、同一副作用只能提交一次。高负载下停发后计排空时间，重启后再验事实文件和运行账本。
5. **计资源和维护成本。** 同机按进程树量 CPU 秒/正确操作、峰值与稳态 PSS、SQLite 逻辑页、文件读写、峰值临时磁盘、网络字节、唤醒、FD、子进程。移动端并计浏览器缓存与解析 CPU。区分真实物理 I/O 与应用读写字节。比较后台 30 分钟和典型长会话，观察切 Vault、关标签、撤权后 0/5/30 秒及长时释放。维护性看新增事实源、失效规则、常驻状态、跨模块耦合与恢复分支；优先采用仓库中已有机制，能移除旧路径时逐项记下。
6. **按业务发生频率结算。** 对交互等待，可用“每天操作数 × 每次省下的关键路径时间”排序；对共享 Engine 另算负载上升后减少的队列。举例：每天发生 100 次本实验的无回执 32 MiB 外部文件事件，对应可消除本步骤约 3.125 GiB 逻辑读取；44.19 ms × 100 约 4.4 秒串行处理时间，未计其对其他请求排队的影响。这是方便代入真实次数的预算示例，不是用户的使用量预测。
7. **决策规则。** 成功输出、顺序、权限、耐久性和恢复不变量必须逐项通过；任何一项可重现的功能回归直接否决。资源设逐项上限，计入新增和替代成本；统计噪声覆盖的变化列作未定，不能当作已经证明零退化。达到这两条，且关键旅程收益反复越出 A/A 波动，才计入产品收益。若某个压测数字只在极端拓扑或分片下成立，只报告对应输入的局部边界。

## 八、证据如何复核

配套证据包包含原始 JSON、计数结果、复核脚本、来源 SHA、摘录和运行说明。脚本从指定提交读取原产品源文件，生成临时夹具；没有候选实现。不同探针均在同类 Linux VM 上运行，CPU 亲和性、V8 限额、采样次序、计时窗口及个别边界替身的差别，在各子目录说明中列明。管道与 Web 广播实验不能替代真实 HC 流量和浏览器。各历史耗时和发布字节链接指向自己的候选；未取得当前生产用户日志或 HEAD 成品端到端 trace。

本评估支持的决策是先删除可以证明重复、且可在已有数据结构内消除的工作，再测受影响用户旅程。当前最可靠的三个判断分别是：任务图存在同输入可消除的千倍级逻辑工作放大；10k 受限检索已有实测单核饱和；无回执的大文件事件存在可按文件大小准确计量的多余读取。整机的绝对上限、完整候选的等资源收益和跨平台体验仍待同版实测。

[head]: https://github.com/NAMEWTA/huhu/commit/822c3fadb5665b83e06721da020d02dcaa35c6e0
[tree]: https://github.com/NAMEWTA/huhu/tree/822c3fadb5665b83e06721da020d02dcaa35c6e0
[release]: https://github.com/NAMEWTA/huhu/releases/tag/v0.0.3
[ci]: https://github.com/NAMEWTA/huhu/actions/runs/47760771067
[ci-linux]: https://github.com/NAMEWTA/huhu/actions/runs/47760771067/job/146434448015
[web-build]: https://github.com/NAMEWTA/huhu/actions/runs/47461734731/job/145488693877
[hc-window]: https://github.com/herdrdev/herdr-core/blob/23bae62a2c6e7d8f8580b56f5f8cbe0b882e5c46/crates/herdr-core/src/wire.rs#L25-L33
[hc-chunk]: https://github.com/herdrdev/herdr-core/blob/23bae62a2c6e7d8f8580b56f5f8cbe0b882e5c46/crates/herdr-core/src/wire.rs#L345-L353
[whole]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/.agents/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/evidences/21-integration.md
[old-search]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/.agents/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/evidences/07-knowledge-search.md
[old-tasks]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/.agents/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/evidences/11-tasks.md
[inbox-hist]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/.agents/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/evidences/05-inbox-conversion.md
[ssh-hist]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/.agents/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/evidences/13-ssh.md
[historical-method]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/.agents/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/measurement.md
[program]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/.agents/dev/changes/2026-12-05-program-issues-21-24-25/program.md
[pi]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/.agents/dev/changes/2026-12-07-issue-29-personal-bot-pi-native/goal.md
[agents]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/AGENTS.md
[workspace]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/pnpm-workspace.yaml
[boot]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/apps/engine/src/boot.ts
[search]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/vault/src/index/search.ts#L56-L151
[search-entry]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/kernel/src/capabilities/vault.ts#L243-L253
[knowledge-search]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/plugins/notes/src/engine/knowledge/search.ts#L37-L86
[acl]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/kernel/src/knowledge-access.ts#L138-L180
[existing-bench]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/tests/perf/index.bench.ts
[watch]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/vault/src/watch/watcher.ts#L190-L245
[receipts]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/vault/src/receipts.ts#L47-L67
[version]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/vault/src/write.ts#L14-L20
[graph-view]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/plugins/tasks/src/ui/TaskGraphView.tsx#L203-L211
[graph]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/plugins/tasks/src/ui/graph-scene.ts#L13-L41
[dependency]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/plugins/tasks/src/shared/dependency-index.ts#L18-L35
[layout]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/plugins/tasks/src/ui/graph-layout.ts#L1-L25
[dispatch]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/kernel/src/dispatcher.ts#L154-L177
[gateway-audit]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/kernel/src/gateway-audit.ts#L48-L69
[event-log]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/kernel/src/event-log.ts
[frames]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/herdr-client/src/frames.ts#L36-L51
[hc-client]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/herdr-client/src/client.ts#L158-L195
[ws]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/kernel/src/server/ws-workbench.ts#L71-L94
[web-share]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/kernel/src/server/web-share.ts#L45-L53
[public-config]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/apps/engine/src/public-host.ts#L55-L64
[sched]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/plugins/automations/src/engine/plan-scheduler.ts#L182-L241
[heartbeat]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/plugins/automations/src/engine/index.ts#L421-L445
[plan-db]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/plugins/automations/src/engine/plan-database.ts
[task-service]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/plugins/tasks/src/engine/service.ts#L297-L327
[repo-scan]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/vault/src/semantic/repository.ts#L59-L115
[vault-index]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/vault/src/index/vault-index.ts#L74-L147
[web-main]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/apps/web/src/main.tsx
[workbench]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/workbench-app/src/workbench.tsx#L1-L25
[mail]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/plugins/mail/src/engine/mail-projection.ts
[ledger]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/plugins/ledger/src/engine/store.ts#L124-L155
[transfer]: https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/packages/kernel/src/server/transfer-http.ts#L55-L110

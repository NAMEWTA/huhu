# HUHU 全面改造文档对抗性审查

**NO-GO。暂缓把 P1–P7 整套原型作为最终体验交给用户确认。** 判断针对 2026-12-22 的 12 份输入文档。现有证据足够支持修复邮件正文丢失、改主密码漏确认、流水待删除随页面卸载丢失等具体缺口。它不支持把扩大 Git 同步范围、改授权时序、变更账本真源或替换宿主安全边界列为无争议的性能工作。

**最先改三处。** 先撤回决 D-02/D-03 中未经证明的默认授权和安全承诺，再把 Q1–Q8 映射到可选分支与实际可达操作，最后给每个原型补上断连、只读、拒绝、撤权和写入结果未知时的下一步。若需要图形帮助选择，可以先做注明问题和范围的独立探索稿。任何推荐项、模拟成功、走查记录都不能代替用户确认。

| 审查轴 | 裁定 | 最可能让用户失去信任的后果 |
| --- | --- | --- |
| 规格 | 不通过，见 K01–K08、M01–M08、N01 | 误传账本或服务配置，受限检索暴露不可见资料的影响，重复执行未知结果的写入，切页或关窗丢操作，首屏与真实宿主不符。 |
| 规范与工程边界 | 不通过，见 K09–K12、M09–M14、N02–N04 | 误改锁和恢复次序、误认备份范围、混用宿主入口、扩大外部插件权限，分波次才补关键契约导致返工。 |
| 证据 | 60 条抽检中 Verified 17、Partially Inaccurate 29、False 14。缺陷按根因另计，Blocker 12、Major 14、Minor 4。 | 这些数量仅描述本次抽检。每条 F 以表中限定的断言计数，同一段的其他推论单独说明。 |

## 审查边界与复核方法

- Windows 工作区 `D:\Document\code\huhu`，`git status --short --branch` 为 `main...origin/main`，起始仅本 Change 和本派发目录未跟踪。HEAD `85b92d71173942c8f0127d5af38023515f997a15`，产品 `81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1`。`git diff --stat 81ed9dc1d HEAD -- apps packages scripts plugins .github` 无输出。未把未跟踪设计稿当成提交内容。
- 通读下列 12 份输入及 `AGENTS.md`、四份背景文档。用 `git ls-files`、`rg -n`、逐行读取、Node 文件统计和 PostCSS 只读解析，交叉核对真实入口、权限、持久化、调用方、测试断言、现有 HTML 引用资产及 PNG 头。按 `zh-modern-web-guidance` 的离线 search、retrieve 核对动效、视图切换、无障碍与性能回退。未修改原稿，未创建产品实现、原型或运行附件。抽检不等于逐行审完全部产品代码。
- 输入指纹 `cf548081c7d21478ff6305bf0b3b24bca34302a5a8d62966cf57d4f12df80ec8`。取 12 份原文各自的原始字节 SHA-256，小写十六进制，按文件名升序拼接 `文件名=摘要`，LF 分隔、末尾无换行，再对 UTF-8 字节求 SHA-256。
- 统计口径 **S** 取 Git 跟踪的 `apps|packages|plugins` 下每个项目的 `src/**` 中 ts、tsx、css，排除路径段 vendor、ok-globals.css、themes.generated.css。行数计 LF，文本命中与 AST 调用、运行次数分开。已有 out/dist 未经本次重建，不能绑定正式安装包、证明首屏网络流量或说明提速。
- **Verified** 表示可从当前实现、配置或现存字节直接复核。**Partially Inaccurate** 表示有事实部分，范围、因果、数量或推论缺证。**False** 表示原断言与源码、测试契约、原文或其计算冲突。风险触发序列用于指导后续验证，未声称做过复现。文中“通过条件”均是待验收项。
- 以下按“来源缩写 + 行号”定位。代码路径相对仓库根。`背景/` 指 `.agents/skills-hub/dev/notes/context/`，设计、工作台、编辑器、网关分别指 `design-system.md`、`workbench.md`、`knowledge-editor.md`、`mcp-gateway.md`。`素材/` 指 `.agents/skills/dev-ui-motion/assets/components/`。

| 缩写 | Change 原文 | 缩写 | Change 原文 |
| --- | --- | --- | --- |
| 总 | [README.md](README.md) | 简 | [brief.md](brief.md) |
| 破 | [breakthrough.md](breakthrough.md) | 审 | [ui-audit.md](ui-audit.md) |
| 设 | [design-system-v2.md](design-system-v2.md) | 动 | [motion-and-microinteractions.md](motion-and-microinteractions.md) |
| 插 | [plugin-experience-blueprint.md](plugin-experience-blueprint.md) | 性 | [performance-engineering.md](performance-engineering.md) |
| 架 | [architecture-and-code-audit.md](architecture-and-code-audit.md) | 规 | [spec.md](spec.md) |
| 决 | [decisions.md](decisions.md) | 路 | [roadmap-and-prototype-plan.md](roadmap-and-prototype-plan.md) |

## 必改清单

Blocker 表示按文字直接实施会破坏明示约束，或本轮确认将锁定未经选择的行为。Major 必须在对应体验确认或技术切片开工前收敛。Minor 可随下一轮勘误完成。原型前要求写清行为与失败分支，运行证据由后续真实候选提供。事实编号 F 的路径和行号见文后核验表。

### 规格轴 · Blocker

#### K01　搜索可能返回不完整的可见结果，并让隐藏资料改变分数

**定位与反例**　性63–64、破43、89、路47，F05–06。`packages/vault/test/search-restricted.test.ts:19–49,56–80` 明确对照仅含可见语料的索引。全库前五都隐藏时，先取五条再过滤会返回空。继续扩大候选能补数量，仍会用隐藏语料计算 BM25 词频和长度。`packages/vault/src/index/search.ts:119–145` 先限定语料再评分，最坏候选遍历也不受 K 限制。

**修订及通过条件**　用可见语料决定候选、统计量、次序、同分与截断。先验证等价性，再选可见分区、增量统计或其他实现。`packages/kernel/src/knowledge-access.ts:131–176,187–232,287–292` 已缓存匹配描述，仍校验主体、凭据、用途、授权、删除代次、真实路径和文件身份。只复用能证明没变的描述，不把一次入口快照用于整个请求。保留 `packages/kernel/src/dispatcher.ts:658–704` 进入处理器前、提交前、响应和重放复核。按 0/1/10/50/100% 可见度测试隐藏词频变化、同名替换、改名、撤权、遗忘后恢复、别名及在途导出，命中和分数与可见索引一致，撤权后不再显示缓存标题、摘要或计数。P4 演示搜索中失权。复用 `packages/kernel/test/knowledge-access.test.ts:56,90,134,237–276` 的并发授权与交付用例。

#### K02　把 Git 默认外发范围扩展为敏感业务目录

**定位与反例**　决12、插17、架56、路40，F23。旧远端已配置的用户更新后首次同步，整目录规则会把新数据交给该远端。`plugins/versioning/src/engine/sync.ts:629–661` 还有排除、硬链接、知识治理、整代保险箱处理。插件能声明路径不代表用户同意传播，Git、数据包、脱敏导出是三种不同的动作。

**修订及通过条件**　撤下“默认全量纳入”。独立确认可同步对象，维持未授权不外发。用 `plugins/mcp/src/engine/index.ts:74–97` 的脱敏导出契约审定可移植字段，禁止捎带本机授权、密钥、令牌、机器路径和工具开放决定。账本正文、附件分别预览与选择，展示新增、跳过原因、冲突和目标远端。换机后仍须重新授权，`apps/engine/src/boot.ts:373–378` 的本机信任不能随同步恢复。用两个测试库走预览、取消、提交、拉取、冲突、停用插件，核对实际树与回读，保留 `.huhu/local`、runtime、cache 排除。

#### K03　Safe 格式直替可能误删访问检查或仍在使用的整代密文

**定位与反例**　规31、插16、路40，F22。`plugins/safe/src/engine/index.ts:139–159` 的前后检查、旧注册器对 reveal 的风险隔离和 callerProof 各有职责。按文中行号删“旧目录”会删错对象。`plugins/safe/src/engine/store.ts:338–347,417–475` 快照、发布和 `plugins/versioning/src/engine/sync.ts:657–661` 明示的本地留存语义可能与异步 GC 冲突。

**修订及通过条件**　按 `AGENTS.md:9–13` 同批撤 legacyRing 读取和依赖旧读法的测试。若替换旧注册器，同步切全部调用，保留暴露选择与高风险校验。仅有旧文件、混合代或清单损坏时拒绝读取、明确提示，不能当空库初始化、迁移或删除。只回收能证明属于应用且未被当前清单、进行中发布、快照和同步引用的临时或废弃对象，归属不明时保留。验崩溃前后、锁定中、改密中、快照重叠和 Git 排除，能重新解锁并精确读回当前代。

#### K04　账本真源相互矛盾，五秒撤销承诺不能因导航缩水

**定位与反例**　规32 要删 state.json 又允许标准 JSON，决65–69 把原文档与按月分片合成 A，插96 又主张每本 WAL，路65 继续二选一。`plugins/ledger/src/engine/store.ts:117–146,153–155,212–232` 依赖索引、版本、暂存状态和账本身份。插21 的“切页立即 flush”会使 `plugins/ledger/src/ui/Records.tsx:414–435` 所示五秒内撤销失效。

**修订及通过条件**　Q8 拆成明确互斥选项。建议保持当前原文档为唯一真源，只派生可删除索引，按库、账本、源版本、业务日和时区失效。分片或 SQLite 独占都是换格式，先列不再读取的内容及损失，不能把 CSV 视为附件、关系、预算、贷款和导入回执的完整备份。不得双写、读旧迁移或删用户文件。单删以原库、账本、记录版本和意图绑定操作，由跨页持有者保全完整撤销期，切库和退出给出明确结算选择。保留 F27 的版本和预览校验，新增能力须贯通描述符、处理器、权限、调用方和测试。验第 4 秒切页撤销、跨本同 ID、只读、并发编辑、断线查原回执和重开回读。

#### K05　首屏去重与缓存保活会漏接变更或保留已撤销内容

**定位与反例**　性24–28、34–42、动57、路39/57，F08–10、49。先完成 HTTP 读取，再发生修改，最后才连上 WS。`packages/kernel/src/server/ws-workbench.ts:169–186` 首次 hello 仅给当前序号，不重放这次修改。`packages/workbench/src/engine-client/react.tsx:52–82` 的补偿有明确理由。删除首次补偿又关闭聚焦刷新，可能长期显示旧值。隐藏 DOM 和 inert 不会自动保存草稿、停掉定时器或关闭独立 portal 和远端会话。

**修订及通过条件**　规定订阅先行并缓冲，或让快照携带同一主体、epoch、seq，缺口必须重拉。重连、唤醒、离线、事件淘汰、令牌更换、注销均有补偿。聚合读取逐字段鉴权，禁用与无权不能显示成零。先执行离开守卫，取消则留在原页。明确四个名额怎样计、超额如何处理，保留 Notes 在 Home 的使用、未决保存、看板事务与终端连接。Safe 明文立即清除，失权先撤 DOM、缓存和可访问内容。验第五页淘汰、原生关窗、退出再登录、焦点与滚动恢复、弹层回收、后台操作完成。

#### K06　提交动画和统一重试掩盖结果未知

**定位与反例**　设85、动10/41–43、规17/35、路20/48，F11、13、18、19。服务已收件而连接中断时，红色失败加“一键重试”可能二次发送。`apps/engine/src/boot.ts:735–745` 区分普通幂等与绑定 Vault 实例的 invocation-intents，`packages/kernel/src/server/capability-http.ts:101–105` 有按主体回查路径。不能把回执都归为可重建缓存。

**修订及通过条件**　定义未受理、处理中、部分成功、已生效、结果未知、已撤销权限。为每种写入标注原业务 ID、意图键、回执查询、无法确认时的保全路径。遵循 `AGENTS.md:19`，未知先查，禁换键重发。按域分别定义持久性、认领、普通 24h 租约、损坏隔离、停写与恢复。换格式前需结清或阻止遗留未决业务，不能把当前回执当垃圾丢掉或引入兼容读取。模拟写已落盘但响应丢失、用户取消等待、进程重启后复核，主效果最多一次，失败仍可取回输入。参考 `packages/workbench/test/engine-client.test.ts:62–86,111–123`。

#### K07　Chrome 合并没有完整的替代入口和宿主命中表

**定位与反例**　设54–62、决23–27/47–57、路17、规13/49，F33、37。`packages/workbench/src/shell/AppShell.tsx:603–653` 的标签关闭影响、打开功能标签、分区导航、窄屏标签、专注、快捷新建、状态槽各有动作。`packages/workbench/src/shell/AppMenuButton.tsx:7–18,32–48` 还要保留原生剪切复制选区。`背景/设计:74–75` 现有栏宽 45/53，触摸命中至少 44，状态栏 28。统一 40px 顶栏、46px Rail、24px 底栏无法直接证明容纳大字和触摸。

**修订及通过条件**　按 P3/P5 表逐条给出原入口、新位置、溢出顺序、键盘路径、回焦对象和回读。一个语义菜单可有按布局互斥的触发点。窄屏不靠悬停找操作。`packages/workbench/src/shell/WindowTitleBar.tsx:30–60` 保留原生回退区、全屏与居中胶囊。`tests/e2e/window-chrome.spec.ts:108–161,175,244,314,387,418` 要求三点 HTCLIENT、两侧可拖、系统按钮原生命中、失焦和恢复页可用。`tests/e2e/workflows/u02-shell.spec.ts:75` 的 Rail 入口须有等价操作断言。HTML 只能验证几何意图。

#### K08　待选方案已被写成唯一确认旅程

**定位与反例**　总5/53、决21–69、路9/15–21/32–34。若用户选 Q4-B 或 Q2-B，现有 P1 和 P4 连入口、关闭行为都不对。P6 只列代表页面，路40/64–65 将同时改变 Mail、SSH、HomeCLI、MCP、Git 等可见流程。`.agents/skills/dev-prototype/SKILL.md:8–19,39–52` 要求按实际体验和确认范围固定版本。

**修订及通过条件**　逐条采用下文决策表。已选项带选择依据，待选项保留分支，不把推荐视作授权。补齐每条改变可见行为的旅程，分批确认时逐项标出待确认范围。未覆盖的实施不能借用另一页面签收。P1 示例若可写，先说明保存在哪、重启后如何找回、怎样转正和退出。禁止静默清理用户在其中完成的工作。

### 规范与工程边界轴 · Blocker

#### K09　锁释放顺序反转与首建盲区会破坏单写者和索引一致性

**定位与反例**　性49–54/70–73/90、路41，F04、14。`packages/vault/src/vault.ts:70–88,197–232` 先获锁才写 PID。若 A 按方案先释放，B 获锁写入 PID，A 随后就会删掉 B 的所有者记录，破坏崩溃识别。`apps/engine/src/boot.ts:844–862` 的 reconcile 还覆盖枚举到订阅之间的外部修改。

**修订及通过条件**　保留持锁清理并保证 finally 释放。补获锁后写 PID 失败、启动各阶段失败、重复关闭的所有权回滚，旧实例不得清新实例记录。首建要有订阅、水位、缓冲和补偿机制。`packages/vault/src/watch/watcher.ts:112–142,173–223` 轮询入队只看 mtime/size，原生 flush 另比 hash，重命名可跨批，Linux 新目录另补扫。文件身份不能证明内容相同。验同大小同时间戳覆盖、无身份、同哈希多个候选、大小写改名、降级轮询、重订阅和 2,000 项取消重开，最终与干净重建相同。参考 `packages/vault/test/vault.test.ts:67–76`。性54 的技能版本命中零 I/O 也会漏掉被改写或删除的随包文件。`apps/engine/src/bundled-skills.ts:14–26`、`背景/工作台:45` 要求开库和重连均核对清单内字节，保留外部文件并报告失败。

#### K10　WAL 建议改变现有恢复、调度和备份模型

**定位与反例**　决13、性75–78/87、规18/35、路48，F11、50–51。`plugins/automations/src/engine/plan-database.ts:173–207` 从原库取路径、检查文件种类及 sidecar、拒绝 WAL、强制 DELETE 并验 schema。`plugins/automations/test/registry-plan-store.test.ts:508` 约束该失败路径。`packages/vault/src/vault.ts:178–198` 只读且不可写才回退临时状态目录，已有可写目录的只读打开不持写锁。跨四种数据类套相同 PRAGMA 会混淆谁可持有和写入数据。

**修订及通过条件**　先保留计划库排除和现有日志模式，把切换列为需要等价证据的独立设计。仅声明 checkpoint 无法覆盖返回忙、并发新提交和跨文件时间差。若要改变备份范围，另列决策、核对导出授权，冻结一致版本或取得独立一致快照，再校验每项选择与恢复后的业务关系。`apps/engine/src/boot.ts:268–325` 的 Ledger、Safe、Mail、Knowledge、SSH、HomeCLI 选择与验证不能省略。完成下一节的存储表，在只读、Windows 占用、断电、文件缺失及失败恢复场景逐项回读。

#### K11　共享前端不能抹平桌面与公开 Web 的信任边界

**定位与反例**　决11、架134–141、性11–15、设70、规34，F01–03、55、57。`apps/desktop/src/main/index.ts:63–66,84,261–263,293–317,341–353` 从本地 renderer 服务 `huhu-app://workbench`，缺资源时还有受控 Vault 媒体处理与 Range。Web 采用同源登录和公开路由。照搬任一份 HTML 会改变连接、预览或引导条件，内联脚本还与现有 CSP 冲突。

**修订及通过条件**　复用 `scripts/workbench-vite-options.ts:19–22`，先验证单次构建图、两个薄入口与独立 CSP。只通过 Web 资产清单公开所需块，不能向 Web 暴露 preload、桌面入口或回环能力。桌面经 `window.huhuHost`，保留 sandbox、contextIsolation、无 Node、来源校验和独立恢复页。首帧选受策略允许的同源静态初始化，缓存坏值或不可用回退，保留 Vault 真值。`apps/desktop/src/main/engine-supervisor.ts:190`、`apps/engine/src/serve.ts:30`、`apps/server/scripts/package.mjs:44`、`apps/server/bin/huhu:6` 消费路径须同批切换。`packages/kernel/src/server/web-assets.ts:11–30,72–78` 校验入口与深链。验桌面离线、桌面托管 Web、Linux 独立包无桌面依赖、刷新深链、懒块缺失、PDF/emoji/字体和 HTML 预览。检查 ASAR 之外的 extraResources 及共享块哈希。`scripts/check-asar-contents.mjs:13–28` 单独通过不覆盖后者。

#### K12　外部插件授权和隔离不能由内置 SDK 顺便放宽

**定位与反例**　架89–94、规18/24/33、决14。`packages/kernel/src/permissions.ts:7–47` 限外部 read/write，保留仅内置组。`packages/kernel/src/plugins/external.ts:274–319,373,510,821–900` 绑定摘要、授权、独立快照、子进程及生命周期。`packages/kernel/src/plugins/command-descriptors.ts:18–30,50–71` 有输入约束与默认不开放。共享执行进程扩大单个插件失败和残留对象影响范围，动态注册授权目录也可能扩大旧授权。

**修订及通过条件**　把任意扩权、共享进程及新外部格式从此次内置登记重构剥离。保留当前外部发现、摘要信任和显式授权，不做旧格式别名或分支。若将来更改，先证明主体、主机、凭据、取消、崩溃隔离和审计边界。覆盖摘要变更需重信、只读、启用未运行、已运行未开放、已开放未授权、在途撤权、清理失败。不能让外部命令取得 HomeCLI 终端、系统评论或任务内部回执。`背景/网关:22–29` 的 Task/Run/attempt、sourceId、修订与上游身份约束仍逐次生效。

### 存储与恢复验收表

以下是 K03–K06、K09–K10 在规22–35、路47–49 应补的业务边界。对每行分别执行原库可写、原库只读且目录可写、介质只读或普通目录回退、Windows 句柄未释放、空间不足、进程中止和重新打开。断言错误可见、无越权写、恢复结果与原意一致。优先复用现有快照和业务回执。

| 分类与依据 | 权威数据和失效策略 | 必测故障与恢复结果 |
| --- | --- | --- |
| 计划与执行 `plugins/automations/src/engine/plan-scheduler.ts:36–43,194–231,423` | 原库唯一日志，不在 scratch 创建第二套。保留唯一索引、时区、错过策略窗口、挂起及任务归属。 | 临近到期改时区、睡眠恢复、主机重连、插件启停、等待重试、running/unknown 重启、部分批次失败均不漏领或重执行。事务外完成外部动作，单计划错误不吞同批。 |
| 账本及附件 `plugins/ledger/src/engine/store.ts:121–146`，F23/27 | 若 Q8 选择现有 JSON 真源，SQLite 仅为版本匹配的投影。只读无缓存可直接读原文档或用隔离临时索引。 | 账本提交成功而索引失败、附件缺失、切日、重建或导入中断后，余额、转账双边、导入去重、贷款和附件均能核对。清索引不删账本。 |
| FTS 和语义索引 F05–07 | 更新、删除和权限变动有版本界线。无权、坏库或尚未追平时不返回旧结果。持久化全文副本纳入本机访问与遗忘清理，明确 cache、临时文件和 sidecar 生命周期。 | 首建中可见范围明确，断电后只发布完整代次。清缓存后与受限语料基准一致，换库、同 ID 副本、外部改名和墓碑恢复不串数据。 |
| 意图、幂等与审计 F11、17，`apps/engine/src/boot.ts:178,347,469,738–745` | 幂等租约、不可随意丢弃的调用意图、stateDir 中的通知和 runtime 审计各有保留条件。只读时不能凭 scratch 记录授权外部写。 | 日志尾损、写后掉线、磁盘满、数据库 busy 分清拒绝和未知。不得在主事件循环上用同步长等待掩盖超时。关库先停接单、结算和关句柄，再释放锁，无法判定则阻止重复执行。 |
| 邮件消息缓存 `plugins/mail/src/engine/message-cache.ts:51–93,626–638`，插101、规32 | 正文可否重新取得取决于远端，单列同步进度、未读与通知、草稿、发件事实、离线附件。 | 远端已删除、超过预算、首次重抓和中途离线时保留可见说明。旧信不误报，未知发送不重复，清缓存不清用户草稿。 |

### 规格轴 · Major

| ID | 定位与可触发的后果 | 修订与通过条件 |
| --- | --- | --- |
| M01 | 插13–14/101、规17、路40，F19–20。纯文本丢链接与大信未列出是两条路径。放宽 IMAP 限额仍会撞缓存预算，发信直接拼 HTML 又有正文和收件人边界。 | 同一结构化草稿只序列化支持的标记、转义文本并校验网址，保留可读纯文本。`plugins/mail/src/engine/smtp.ts:70–72,115` 只在信封携 Bcc，`plugins/mail/src/engine/graph-send.ts:10–20` 提交的 MIME 需携 Bcc，两路均禁止读取文件或网络。验收链接与粗体、附件、回复、部分收件人成功、未知结果回查。大信保留元数据与按需下载、失败重取、离线占位，区分自发自收与多个本机账号，验证回扫不产生假新信。 |
| M02 | 插15/108、动42–43、规17、路20，F21、31。Web 页关闭或拒绝剪贴板权限时不能保证 30 秒清空。动画和异步详情返回可能令锁定后的数据再次可见。 | `apps/desktop/src/main/index.ts:724–739` 串行写与到期比对，Web 没有等价保证时明确提示和手动清理，不能清掉后复制的内容。`plugins/safe/src/ui/SafeModule.tsx:23–28,78–99`、`plugins/safe/src/ui/PersonalWorkspace.tsx:121–153,426–465` 按实例、代次和可见性清敏。`plugins/safe/src/ui/SafeModule.tsx:89–94` 的五秒复核为解锁时断流兜底，只失效 safe.status。`plugins/safe/src/ui/PersonalWorkspace.tsx:40–53` 已每批 8 条并发，按修订核对。插109 批量摘要不得带密码，也不能丢失按账号、标签和备注搜索。验证改密不一致、原密码错、离开失败、超时锁定及晚到响应。`背景/工作台:94` 的 Mail/Git/Agent 运行凭据独立，Linux Secret Service 不可用时单独解释。 |
| M03 | 插22/113–114、路40，F28。尾部 8 KiB 可能包含凭据，照搬邮件图片策略可能拦截用户主动配置的本机 MCP。Windows 子进程存活结论缺退出证据。 | 显示结构化原因、有限脱敏片段和可重试条件，禁原始 stderr、命令行秘密进入 UI、日志或复制内容。按来源及传输分别核对本地回环、私网、远端、重定向和重新授权，保留来源指纹、每跳策略和用户选择。参照 `plugins/mcp/test/tool-directory.test.ts:11`、`docs/mcp.md:68`。用受控子进程验证启动失败、取消、重连、退出只回收所属进程树，保留 OAuth 取消和重授权。 |
| M04 | 插18–19/36–51、规14、路17/64，F24–25、29。模式切换、300ms 延迟和统一查找栏可能丢最后输入、让已撤销内容继续高亮或开放只读替换。 | 文档会话同步接纳事务，只延迟派生计算。验三模式、IME、跨行与 CRLF 定位、Esc 回焦、可写替换、只读仅查找、批注及墓碑。`plugins/notes/src/ui/documents/DocumentSession.ts:1162–1180` 的冲突检测要有断流补偿。纯文本、HTML 源码 `plugins/notes/src/ui/viewers/HtmlPreview.tsx:50`、编码转换及目录操作分别验只读、保存、未知回执、关闭重开。保留 `背景/编辑器:8–18` 上游基线和补丁记录。 |
| M05 | 插20/55/65–69、规15、路20/64，F26、51。草稿与业务提交混写会触发未确认的新建或覆盖别人修改。`plugins/automations/src/ui/OccurrenceHistory.tsx:43–47,101,198–206` 有每计划读取，30 条分页和去重 ID 不证明 30–60 次实际请求。 | 标注草稿保存位置和已提交版本。保留手动新建、离开守卫、逐字段冲突、可复制抢救正文、离线恢复和委派回答。按去重 planId 计数，标题、来源、回执摘要逐主体过滤，历史与当前名称分开。确认停用、受阻、固定字段、时区变更和上游撤权。 |
| M06 | 简21、审43、设81–82、路18，F38。`packages/workbench/src/command-palette/CommandPalette.tsx:120–131,259,283` 有编辑器链接、模态让位及新建，`plugins/mail/src/ui/MailModule.tsx:788` 也用 Mod+K。直接抢全局会丢局部操作。 | 定义输入法与嵌套弹窗优先，局部链接/邮件检索另有等价路径与快捷键。列各模式真实数据源、主体与执行目标。单字、空前缀、字面特殊字符、无权、请求竞态、加载失败、禁用插件均可演练。旧响应不可覆盖新查询，选中项可被读屏识别，执行和取消分别还焦。 |
| M07 | 设65–78、路15–16，F39、57–58。首次启动、自动恢复、无插件首页是不同状态。`packages/workbench/src/home/HomeModule.tsx:94–136,165–176` 有贡献卡片、习惯、活动与可用性判断。固定 2×2 不能覆盖自定义看板。 | 按 `背景/工作台:31,37,86–97` 限最近列表于本进程，保留显式路径、只读身份、手动关闭清记录。默认排版只决定初始布局，用户卡片可隐藏、重排、恢复，插件停用后可找回。验证看板修订冲突、原生关窗取消、专注跨日、机器休眠、零可用卡与超长库名。 |
| M08 | 插78/86–88/120、路64–65，F16、30。`plugins/ssh/src/ui/FilesPanel.tsx:96,440–444,663,742` 书签在组件内且有下载状态，`plugins/ssh/src/ui/FileTable.tsx:70–73,133–146` 排序后逐行挂载、右键依赖行内菜单。共享浮层和虚拟化会让焦点行失挂。 | 按库和主机关联书签，说明本地或可携带范围。验 5,000 行键盘定位、滚出后菜单目标、批选、右键、传输中断恢复、弹出窗与返回。HomeCLI 与 SSH 不共享连接、凭据或派遣状态。`plugins/versioning/src/ui/VersioningModule.tsx:195,207–216,262,278` 和 `plugins/versioning/src/engine/index.ts:42–66` 限制恢复范围。`packages/kernel/src/capabilities/vault.ts:168` 的可见索引项不授予恢复权限，运行记录不得被覆盖，保留目标版本、关系保护、冲突、二进制不可合并及取消。 |

### 规范与工程边界轴 · Major

| ID | 定位与可触发的后果 | 修订与通过条件 |
| --- | --- | --- |
| M09 | 架38/45–90、性13/53、路40/49/63，F47–48、60。`plugins/mcp/src/engine/store.ts:1` 已依赖 kernel。把导入插件的装配下沉 kernel 会形成回边。把默认关闭当成无需后台运行，会漏掉用户已启用的邮件通知、任务或恢复。 | 复用现有管理器，装配留在应用层，类型与纯 DTO 不依赖 React、Node 或插件实现。按已有静态注册生成可分析的字面量 import，离线清单校验无副作用，不在渲染器扫描磁盘。核对 `packages/workbench-app/src/workbench.tsx:88–98,231–264` 的命令、角标、首页卡、设置、弹窗、后台连接和依赖顺序。验默认关闭、显式开启、并发首次调用、加载失败重试、停用期间加载完成、注销回收。 |
| M10 | 设21–45、规49、审25–30，F40–41。`packages/ui/test/theme.test.ts:45–75` 锁定 P7 配色，按钮文字含 hover/pressed、危险文字和链接 ≥4.5，焦点 ≥3。`背景/设计:43–45` 统一 UI、代码与数字字体，终端另定。12px 档若纯线性，11px 会降到约 9.43px。 | 不降低已有断言。保留列表和标签下限 12、辅助 11，正文、编辑器、终端各按原职责。改变代码字族提交独立偏好决定。生成器校验八态、选中/焦点/禁用、透明材质叠底、强制色和字体缺失。设45 的 #1a1a1a 仍亮于 #161616，明确需要的是层级还是色温，以实际控件辨识验收。 |
| M11 | 设93–108、规28–30/54、路55–56，F42–44。`packages/ui/src/index.ts:1–2` 与 `packages/ui/src/controls.ts:1–3` 只部分重叠。删除出口、原生控件或所有例外，可能一并删除必要交互和覆盖。 | 先映射导出、控件种类、布局变体到使用者。保留文件选择、原生日期、密码自动填充、IME、焦点与表单提交。同步 `scripts/check-ui-authors.mjs:183–188,245–261,411–412`、`scripts/ui-author-policy.mjs:3–21` 和规则夹具，保留 `packages/ui/src/styles/vendor-overrides.css:1–4` 的 Sonner 无层白名单、`背景/设计:27–32,118–121` 的 OK 作用域、七层与同优先级顺序。27 条活重复按覆盖关系逐项处理，复验动态类与真实渲染。 |
| M12 | 动9–16/24–29/39–59、路19–20，F32–36、46。业务派发、动画结束、请求完成和用户看到结果被混为一谈。SVG 几何、聚光、模糊和裁切也未证纯合成。 | 原型按下表裁剪，操作只触发一次，遵循 active、disabled、busy 与焦点转移。保留 `packages/ui/src/components/ActionMenu.tsx:89–92` 的目标选择，避免旧弹层回焦夺走新对话框。处理中可切降动效，取消清监听、计时器与动画，键盘/触摸可完成同一操作。 |
| M13 | 总18–22、破67–68/95–110、性28/64、规42–45、路42/50/58，F01、08、54、56。未实测的倍数和多套目标被写成有把握的承诺，忽视长尾与失败。 | 采用下文指标表。`scripts/measure-notes-startup.mjs:16,76–103` 与 `scripts/trace-notes-startup.mjs:9–16,56,104` 有临时库和 Electron，后者出现热进程，不等于整机冷启动。先复核适用版本与隔离条件，记录每轮原始值、成功失败、异常及回退理由。 |
| M14 | 架98–155、规54、路63–75，F47–48、53–54、59。只拆 26 个文件达不到全仓行数门禁，合并 10 个检查也可能漏掉现有规则。 | S 下 TSX >450 有 59、CSS >400 有 17、TS >500 有 51，最后一项含非 Engine，先定义归属。按状态所有者、公共接口、依赖与测试切分，120 列重排后再核基线，避免只搬行数。架151 没有逐一列出 11 个脚本及工作流、文档、临时探针的调用关系。破99/105 仍引用启动和 SSH 探针，不能仅凭包脚本未登记就删除。工具重构需有等价违规样本覆盖 stylelint、边界、OK、颜色、生成漂移与 `scripts/check-homecli-terminal-boundary.mjs:35–52`。验证 Windows 路径、Linux server、独立 macOS 构建、分片用例并集和失败汇总。 |

### Minor · 勘误与可追溯性

| ID | 定位与依据 | 修订 |
| --- | --- | --- |
| N01 | 规格 · 审25 的首档 22px，设25–32 的首档 24px 且另列 Mono，路55 说七档。 | 固定一份七个 UI 角色加独立 Mono 的表，写清默认值、缩放下限与例外。各页引用同一表。 |
| N02 | 规范 · 设38 的 `scripts/gen-themes.ts` 缺包路径，审43 的 `packages/workbench/src/shell/shell.css:1098` 是键帽规则，动56 两处 instant 行号偏移。 | 改为 `packages/ui/scripts/gen-themes.ts`（`packages/ui/package.json:15`）、`packages/workbench/src/shell/shell.css:1060–1062`、`packages/workbench/src/shell/AppShell.tsx:660,723`。行号旁保留符号，B1/B9 依 F19/F27 更正。 |
| N03 | 规范 · `背景/网关:20` 声称无跟踪文件，同页 3、9、18 行及 `git ls-files -- plugins/mcp` 的 28 个文件直接冲突。 | 插111–115 引用当前来源管理与内核路由职责，标注资料过时，避免据此迁错目录。 |
| N04 | 规范 · 架54/75/82–84 把联合类型、可选属性写在对象值中，且 `load` 未约定默认导出和加载失败。 | 标明伪代码或给出可类型检查的接口和一份实例，注明贡献、稳定 ID、依赖清理与异常边界，避免复制后把类型当值。 |

## 跨文档裁决与前置依赖

### Q1–Q8 仍需按同一基准选择

下表是对现有方案的修订建议，均未替用户选择。决11–15 的 D-01 可先拆出可测的压缩实验，D-02 拆出同步与不可逆删除，D-03 拆出授权、回执、存储和订阅语义，D-04 先定义登记与依赖边界。D-05 的不新增多窗口按 `背景/工作台:31` 解为不新增多 Vault 窗口，保留 `apps/desktop/src/main/index.ts:376–428` 的 SSH 弹出窗。

| 决策 | 冲突定位 | 原型落笔前必须写明 |
| --- | --- | --- |
| Q1 决23–27 | 设52–57、路17 已画三层，简14、审13/37 还混合顶栏数与全部导航区。 | A 合栏或 B 独立标签在同一笔记、相同窗口下对比。单/多模块、文档标签、路径、溢出、脏标、关闭影响和恢复焦点不丢。按净可写矩形量增益，不能把左栏宽度算成垂直节省。 |
| Q2 决29–33 | 设81–82、路18 固定居中 640，B 为锚定 480，设另增冒号模式。 | 分别定义模态焦点约束与非模态关闭边界。列 `>`、`@`、`#` 和 `:` 的搜索域、字面输入和可执行项。375px 受可见视口和软键盘约束。 |
| Q3 决35–39 | 设38–45、路55 预设深度材质，规49 弱化对比度。 | A 差异化材质或 B 仅中性色均沿用已有文字和焦点门槛。给无模糊、无 squircle、强制色、失焦和不透明回退，不以阴影区分唯一状态。 |
| Q4 决41–45 | 设67–68、路15 把自动示例、固定历史和卡片跳转绑在一起。 | B 保留选目录，A 单列受管位置、生命周期、重复进入、命名冲突、容量不足、另存失败、恢复和外发限制。首次体验不启动真实 Agent/SSH/同步。固定历史是否跨会话另决。 |
| Q5 决47–51 | 设61–62、路17 只画静默方案。F37 显示已存在窄屏隐藏状态。 | A 低噪或 B 文字都要展示异常与恢复动作，开启、关闭、状态未知、管理插件停用、只读与断连分别表达。插件中心、管理页、命令面板和快捷键保留独立键盘及触摸路径。 |
| Q6 决53–57 | 设58–60、动25、路17 已采用悬浮。`背景/工作台:39` 为常驻原位展开，仅窄屏或专注时抽屉。 | 明确是否变更已有决定，A 分临时覆盖与固定后所占空间，B 仅一次重排。定义点外、Esc、键盘进出、失焦、切宽及选择被守卫拒绝后的状态。两案均保留当前项纵向名称，图标栏滚动可达。 |
| Q7 决59–63 | 审31 另提可选彩蛋，路15/55 未定切换按钮。`packages/workbench/src/shell/ShellBars.tsx:32–43` 是明暗切换及保存回滚。 | 区分预览、主题选择、明暗与跟随系统。矢量 A 或像素 B 均演示焦点、降动效、系统变化、保存失败回滚。不要无决定再加第三个长期设置。 |
| Q8 决65–69 | 规32、插96、路65 的三种真源冲突，且决12 把 Git 同步提前定案。 | 采用 K04 的单一真源决策，给出已有账本可读性、备份覆盖与损失清单。同步授权独立于存储选择。只模拟导入、重建、只读、冲突与失败恢复的可见行为，不伪装已验证数据库。 |

### 指标及 Wave 修订

| 对照原文 | 建议统一验收口径 |
| --- | --- |
| 总18、性11–15、规42、路42 | 以规42 为候选上限，入口 JS ≤600 KB gzip，CSS ≤120 KB 需明确计量形式，建议原始字节。按宿主、无库、登录、自动恢复到 Home 和直达 Notes 分列包图实取字节、字体、解析及首个有效操作。禁用插件独占字节与共享依赖分开，不能把请求挪过首帧就记为消失。 |
| 总19、破11/68/95–102、性28、规43 | L1/2/3 为 200/2,001/10,000 篇，600/850/1,200ms 作为待验目标。分开空白配置首启、冷进程、热重连、索引可搜、可输入且保存后可回读、后台同步完成。引导 ≤2 往返与单次聚合分清上限和候选方案，区分 IPC、HTTP 数、串行轮次与 WS。 |
| 总20/22、性64、审39、动10/24、规44–45、破104–110 | 以规为统一候选，L3 门控搜索 p95 ≤25ms，单读 ≤15ms，输入 ≤12ms，SFTP 5,000 项首屏 ≤50ms，2,000 变更单次阻塞 <50ms。菜单无动画等待是逻辑要求，<2ms 派发、<16ms 首次反馈和 ≤35ms 交互 p95 分别命名。不要用一次点击时差替代整段交互指标。 |
| 破68/83/99/109、性36/42、规45、路50/66 | 规定进程树与 RSS 采样点、共享内存计数、稳态及峰值。分别测无工作、脏稿、活动终端、登录、计划到期和重连。60s 零请求仅可约束无任务时的不必要轮询，另列撤权、租约、心跳、邮件和恢复流量。每轮固定平台、电源、输入、插件、权限、缓存、起止事件，报告成功/失败/超时和原值。5 轮只作探查，写明分位算法并增加尾部样本。 |

1. **Wave 0**　总53、破95、路29–34 对“批准实施后”与“原型前”的安排不同。把文档纠偏、用户选择、基线测量、原型确认分开记录。实验未跑时保留目标，去掉“已证实”“零风险”和确定倍数。先为可见改变建立下文记录，技术验证不得借原型签收。
2. **Wave 1**　路39–42 的 W1-B 已使用 W3-A 的密码、确认、冲突原语和 W4-A 的 syncPaths。先确定最小共享接口和可见行为，再让相应切片一次替换所有调用方。授权、订阅、锁与存储不能搭压缩改动一并放行。将 S1–S8、B1–B10 分成已证缺陷、需实验假设、产品选择，每项指定失败证据与回归入口。
3. **Wave 2–4**　路47–57/63–66 的 W2-C 懒加载与 W3-C 保活均依赖 W4-A。先交付登记契约和一个插件从清单到运行、停用的闭环验证，再推广加载和保活。前端产物路径与碰撞守护同步变更。W3 之后 W4 仍改大量页面，路58 的视觉核对只能覆盖当时内容。每个改变用户操作的切片都要先有对应确认。
4. **Wave 5**　路71–75 将工程检查放末尾，无法及时拦截前面引入的跨层依赖。把针对性守护移至相应切片，最终候选再统一验证。按 `AGENTS.md:27–32,42–47` 逐项重新检查内存、磁盘及会话，同机验证串行，实施者仅定向单文件单测，Lead 运行 E2E。四分片限独立 CI 资源，各 1 worker，保留三平台候选及 Linux server。回退用可恢复提交，涉及持久化后果须单列恢复条件，不留双实现。

### 动效 12 类逐项裁剪

动9–16、39–50 与路15–21 的共同测试为系统或用户任一路降动效即停位移，运行中切换立即收尾，读屏、焦点、进度和错误仍可见。基础可用路径不依赖新 CSS。沿用 `packages/ui/src/components/AnchoredPopover.tsx:111–156` 的可中断关闭与无动画完成路径，独立 Web 探测顶层、离散过渡、锚定位和可见性，分别提供普通定位、显隐及焦点管理。下列为设计判断，素材出处见 F46。

| 动效编号 | 场景和风险 | 建议落位与验收 |
| --- | --- | --- |
| 01 | 分段控件。`素材/navigation/animated-background/script.js:46` 写宽，everyday-actions 的 segment-glide 也改几何。 | 复用原分段键盘语义。量一次新旧边界，用位移和缩放表达已提交选择。隐藏后恢复、换行、字体加载后重算。 |
| 02 | 开关。`素材/feedback/everyday-actions/script.js:301–309` 改 SVG 宽度。 | 仅滑块视觉变化，44px 命中不动。启用意图与运行中分开，失败回滚并说明原因。 |
| 03 | 发送和提交。相同素材 451–462 行也改宽。 | 图标槽固定，等待期间防重入。部分成功和未确认单独表达，避免用抖动代替错误说明。 |
| 04 | 复制。动42 与规17 未按宿主区分。 | 真正写入后才反馈，不覆盖系统拒绝。仅在可兑现时显示倒计时，辅助文本不包含秘密。 |
| 05 | 锁。动43 与 K03/M02。 | 先隐藏私密内容，再动画。仅认证成功且代次有效才进入，锁定不等待退场。 |
| 06 | 数字。`素材/typography/sliding-number/script.js:41,75–87` 有定时和逐位节点。 | 高频秒表、未读连发和余额列表默认直接更新。只给单次明确变更短反馈，保留负号、币种、金额精度和读屏最终值。 |
| 07 | 完成、收藏、置顶。动45 与路16。 | 由实际状态驱动，连续点击顺序可复核，失败回退。行选择与行内操作独立，不能双触发。 |
| 08 | 快捷新建。动46 与 F35。 | 使用现有层栈、锚点和草稿守卫。输入打开浮层时不丢选区，触发器被移除时有回焦后备，Esc 只关最上层。 |
| 09 | 局部搜索。`素材/inputs/toolbar-dynamic/script.js:51,99–106` 带演示通信。 | 仅取动作片段，不带演示页消息桥。合成输入先由输入法处理，清词、收起、归还焦点分开。 |
| 10 | 通知和同步。动48、`背景/工作台:95`。 | 仅真实新事件轻提示，重放与旧信回流不摆动。同步过久转静态文字，暂停隐藏面绘制，保留任务和结果。 |
| 11 | 聚光。`素材/cards/spotlight/script.js:47–60` 直接改 left/top，与动9 冲突。 | 可先省略。若保留，只在精细指针命中单卡时更新合成层，滚动和缩放使坐标失效。绘制代价超限就关闭。 |
| 12 | 传输。`素材/progress/matrix-upload/script.js:162–219` 含模拟循环，路20 却绑插件/计划。 | 只挂实际传输。用已确认字节和总量，未知显示不定进度，校验与落盘分阶段。导入取消、断点、失败与回读成功均有独立状态。 |

不要把素材演示 DOM、全局监听、模拟计时或第三方样式整页带入。沿用共享控件、主题和层级规则，按动59 在 60/120Hz 记录耗时、掉帧、Layout/Paint 与长任务。保留冷加载和低端设备的无动画路径。

## 进入 dev-prototype 之前的逐项检查

### 每个场景都要补足的记录

- [ ] 路9–21 的每条操作列出现有入口、角色与权限、输入、可见结果、真实副作用、模拟范围、失败恢复和回读断言。给一次有代表性的完整旅程，包含对象名称很长、数据为空、部分加载、可重试失败、结果未知、禁用和失权。状态与同对象操作同排，先截断并能查看全文，挤不下的次要操作移入具名菜单。文件、档案和批注不共用删除损失模型。依据 `AGENTS.md:17–21`。
- [ ] 给 P1–P7 写出用户选择或清晰的探索分支。确认稿用本地 HTML 与完整离线资源、虚构测试库和可重置状态，不调用真实剪贴板、外发、授权、删除、持久化或系统窗控。浏览器可实际键入、切换、取消、重新进入并看见刚才模拟保存的值。重复点击、慢响应和返回顺序可控。技术机制以可见后果解释，不加不存在的产品按钮。
- [ ] 保留当前 Huhu 视觉基线、文字、控件和选择语义，明确本次有意改动。记录各页面可用宽高、主任务第一步、首屏可见核心信息、最小触控尺寸、滚动所有者、溢出与回焦。参照 `背景/设计:7,57–60,74–76,86,108–115,128`，按相同数据和状态并排核对。截屏不能证明完成操作。

### 路15–21 的七个场景如何验收

| 场景 | 必须能操作和回读 | 反例及绑定问题 |
| --- | --- | --- |
| P1 启动和导览 | 首次无库、上次成功直达、身份不符回选择页、打开/新建/导入/示例、取消目录、锁冲突只读、主题预览和平台键帽。 | F39/55/57、K08/M07。模拟示例缺失、非空目标、路径换盘、另存失败，不能误提示新建覆盖。Web 转独立登录，不能显示桌面目录拾取。`packages/workbench/src/launch/WorkbenchTourDialog.tsx:11–15` 有实际 Mod 字面量。 |
| P2 首页 | 默认四卡、主动加习惯、筛选、完成任务、专注启动暂停、拖拽和键盘排序、取消、保存并重开。 | M07。模拟任务插件关闭、统计失败、修改后旧响应到达、双端修订冲突、Esc/touchcancel、关窗结算。`背景/工作台:86–90` 明确不能移动已有自定义卡。 |
| P3 壳和笔记 | Q1/5/6 各选择下走品牌菜单、首页、换库、模块与文档标签、开关分区导航、快捷新建、专注、状态菜单。目录递归标签计数、文件行菜单、属性、批注、三模式查找与替换、保存回读。 | K05/07、M04。验证 375px 和大字体、聚焦后变窄、只读、冲突、离线稿、失权、长路径和无匹配。`packages/workbench/src/shell/ShellBars.tsx:47–69` 的 MCP 分流和快捷键设置仍可达。 |
| P4 搜索与命令 | 键盘与触控进入，单字汉字、前缀、路径、高亮与平台键帽，切换对象、无结果、执行跳转、Esc 返回触发点。 | K01、M06。模拟先慢后快、旧结果失权、弹层嵌套、输入法选词、局部 Mod+K、引擎断连。无权限不可展示敏感路径或可点击旧命中。 |
| P5 通知与浮层 | 胶囊边界和两侧拖动留白、单条/全部已读与清空、失败回滚、来源已不可用。菜单执行、打开二级弹窗、快速反向、遮罩内按外放、忙时退出和焦点归还。 | F32–35、K07。顶部滑动单列竖向滚动与收起手势竞争、指针取消、列表非顶端、日历横滚。通过显式按钮也可关闭。原生命中待宿主实测。 |
| P6 业务 | Safe 改密、显示与锁定，Tasks 冲突和正文保留，Ledger 新增、切页撤销和删除回读，Plugins 停用依赖与排序，Plan 触发、暂停、审批、失败及来源跳转。 | K03/04/06/12、M02/05。模拟启用未激活、启用失败、授权拒绝、只读和晚到结果。用正常流程完成一次，再触发失败并恢复。进度组件仅用于传输。 |
| P7 矩阵 | 同一对象和草稿跨 8 主题态 × 3 密度 × 3 字号 × 4 宽度 × 正常/降动效，共 576 种基础组合。单独核对系统降动效、手动降动效及运行中切换。 | 规48–50、M10–12。调试条不占用产品可测区域。覆盖 375/820/1280/1920 和阈值两侧、短视口、软键盘、缩放、粗指针、混合设备、强制色、读屏与键盘。按实际覆盖数记录，不把一次切换写成全矩阵已验。 |

### 七场景之外仍需覆盖的操作

| 缺口与定位 | 确认稿增加的最小闭环 |
| --- | --- |
| Mail，插13–14/101、规17、`背景/工作台:94–97` | 账号授权取消与恢复、写信加粗/链接/附件、收件人和密送、发送部分成功与未知回查、接收大信、离线重试、旧信回流。分栏偏好与写信草稿同时未决时切页取消，再保存重开。 |
| HomeCLI 与 SSH，规16、插78/86–88、M08 | 分开演示启动草稿、机器不可用、受控回答、观察与控制、主机信任、跳板、SFTP 选中及续传、端口转发、弹出窗和返回。后台会话不得随视图淘汰消失。 |
| MCP、网关与外部插件，规15/18、插22/113–114、K12 | 从状态栏到管理页或插件中心，配置来源、许可预览、连接失败、脱敏诊断、重授权、撤权拒绝、委派过期。区分 Web 密钥和工具密钥，`背景/网关:9–11,17–29` 的 `/mcp-management` 与 `/mcp` 各走原用途。 |
| 版本、知识和备份，规14/18、插120、K01–04/10 | 历史浏览、条件还原、冲突取消、遗忘后的还原拒绝，Git 逐项预览、敏感对象跳过，包导出范围和附件选择、目标已存在、取消及重开核对。`packages/kernel/src/capabilities/package.ts:182,204,245–276,340–359` 区分桌面与浏览器路径。 |
| Web、设置、健康与崩溃恢复，审38、规13/50、K11 | `apps/web/src/main.tsx:107,158,182–192` 的登录、过期、重登与草稿处理，刷新深链、返回、换身份后不残留旧数据。宽屏设置和健康中心可在视口边缘滚动，`packages/workbench/src/settings/settings.css:5–12`、`packages/workbench/src/health/health.css:9–13` 对照限宽区域。桌面启动失败、渲染崩溃与无桥接恢复页单独标出。 |

### 何时可以改判

1. **允许制作整套确认稿**　K01–K12 的文档冲突逐条关闭，Q1–Q8 有实际决定或明确拆出未决范围。M01–M14 各有相应验收场景和依赖，原型前先写清用户能看到的行为。后端运行指标保留待测，不能用动画模拟作为达标依据。
2. **允许交用户确认**　按 `.agents/skills/dev-prototype/SKILL.md:39–60` 完成离线走查、反向操作和重置。在原型目录外的 `prototype-review.md` 记录入口、版本、资源、已走场景与未覆盖项。保留可恢复的不可变完整资源版本并计算目录指纹。用户对该版本与范围明确认可后才算确认，变化范围重走。不得以截图、摘要或静默替代。
3. **允许宣称产品通过**　后续 Lead 在同一候选按 `AGENTS.md:40–56` 运行相应验证。`package.json:13–14` 的根构建仍须覆盖 `scripts/check-ok-class-collisions.mjs:140–148,327` 对全部桌面 CSS 分块的检查。Linux 实机对照，Windows 隔离桌面测原生命中、DPI 和文件锁，macOS 测原生窗控、安全区、全屏及 Cmd，独立 Web 另验真实浏览器和降级。核对用户手册、随包技能与发行物。原型签收仅覆盖已确认的交互。

## 事实抽检核验表

### 构建、性能与稳定性

| ID | 被审断言与定位 | 裁定 | 直接证据、影响与应改措辞 |
| --- | --- | --- | --- |
| F01 | 总18、性11，Desktop 9.58 MB、Web 5.04 MB | Verified | 本机已有 `apps/desktop/out/renderer/index.html` 与 `apps/web/dist/index.html`，分别汇总入口脚本、modulepreload 及 stylesheet，各 22 JS + 2 CSS。桌面 8,887,989 + 695,099 = 9,583,088 B，Web 4,482,563 + 556,729 = 5,039,292 B。均为十进制磁盘字节，不含后续动态块、字体与 HTML。 |
| F02 | 性11–14、破40，发版 100% 未压缩，ECharts 等全部首包 | Partially Inaccurate | `apps/desktop/electron.vite.config.ts:41–44` 未覆写，本机 `apps/desktop/node_modules/electron-vite/dist/chunks/lib-DoUt4oMD.js:595` 默认 minify 为 false。产物 `apps/desktop/out/renderer/assets/index-ByZ6bpKd.js` 4,027,082 B、104,090 个 LF，非 104,068。`packages/workbench-app/src/workbench.tsx:6–16` 静态引十插件，但 `plugins/ledger/src/ui/LedgerChart.tsx:8` 已 lazy，入口 JS 文本无 echarts 命中。CSS 实有 107 条 font-face，声明数不能证明首屏传输了 5.13 MB。未核对正式安装包字节。 |
| F03 | 性12、架136，双构建与两套前端落盘 | Verified | `apps/desktop/package.json:12–14` 先构 Web，再构 Electron。`apps/desktop/electron-builder.yml:12–22` 收录 out/renderer 和 extraResources/web。两者有不同入口和用途，压缩及复用收益待计量。 |
| F04 | 总19、破41、性49，三次遍历和小文件哈希 | Partially Inaccurate | `apps/engine/src/boot.ts:242–246,844–868`，`packages/vault/src/index/vault-index.ts:83–92,133–145,213–228` 两次不哈希快照，build 未 await，内容构建分片。`packages/vault/src/watch/watcher.ts:51–52` 的 start 无 withHash 形参，`packages/vault/src/watch/snapshot.ts:7–9,21–54` 才默认 true。仅入选、单链接、可读、≤1 MiB 普通文件计算 SHA-256 并截 16 个十六进制字符。三处枚举成立，非三轮全量串行内容扫描。 |
| F05 | 总20、性63，单个 guard 扫盘 7–8 次，500 篇必读 4,000 次 | Partially Inaccurate | 非委派且门控激活的成功 `notes.read` 可由 `packages/kernel/src/dispatcher.ts:161–163,195–202,508,641,664,676,689,704` 算出四处直接检查及两次 projectKnowledge 各一次检查，门控激活时每次投影还调 `packages/kernel/src/knowledge-access.ts:287–292`，合计可达 8 次 guard，未激活时跳过内部 project。`plugins/notes/src/engine/index.ts:471–476,617` 与 `plugins/notes/src/engine/knowledge/access.ts:48–71` 区分未发布、受管记录和按需内容复核。一次 guard、一次请求与磁盘读取次数不可互换。 |
| F06 | 性64、破43，每键重建 FTS5、2 万次 realpath | Partially Inaccurate | `packages/kernel/src/capabilities/vault.ts:254–263` 在 filterSearch 时传 allow。`packages/vault/src/index/search.ts:64–65,119–145` 仅该分支逐行筛选，重建授权子库、评分并 finally 关闭。`packages/kernel/src/knowledge-access.ts:187–232` 单路径可能两次 realpath，也会短路或递归。应按查询请求、候选和授权路径计数。 |
| F07 | 性65，SemanticRepository.read/list 重扫 | Verified | `packages/vault/src/semantic/repository.ts:55–117` 两者均 scanKind，按种类与目录枚举、读文件、解析、排除重 ID。缓存需保留 80–97 行未来版本只读及 ID_CONFLICT，157–165 行条件写。此证据不支持任意事件都扫全 Vault。 |
| F08 | 性22–28，hello 必然把 15 路变 30 路，Alt-Tab 拉所有页 | Partially Inaccurate | `packages/workbench/src/engine-client/client.ts:182–199` 首次 hello 与恢复连接触发 connected。`packages/workbench/src/engine-client/react.tsx:50–85` 端点失效、订阅补偿、resync 分开，staleTime 5s。`packages/workbench/src/engine-client/query.ts:70–105` 对在途、空闲活跃、不活跃分别处理。`packages/workbench-app/src/workbench.tsx:227,369–377` 确有独立客户端和 settings 读取。不能从这些调用点推出相同请求固定重发率。 |
| F09 | 性40–42、总20，固定 6 处全库失效、12 路隐藏轮询 | False | 性40 自列 9 个名称，另有 `plugins/versioning/src/ui/useCall.ts:12,15`。`plugins/notes/src/ui/documents/DocumentSession.ts:1162–1180` 仅脏稿、已连且无写入时查冲突。`plugins/tasks/src/ui/TaskDispatchPanel.tsx:151–159` 限 busyTask。`plugins/mcp/src/ui/McpSourcesPanel.tsx:78–86` 限登录中。`plugins/mail/src/ui/MailModule.tsx:324–336` 阅读或搜索才轮询，30 秒只改本地时钟。`plugins/automations/src/engine/plan-scheduler.ts:109–118` 属服务端调度。按激活条件分别统计，不能一律删除。 |
| F10 | 性86 S1，WS 24h 泄漏可达 1 GiB | Partially Inaccurate | `apps/engine/src/public-host.ts:57–59` 24h 和 256 会话，`packages/kernel/src/server/ws-events.ts:3–5,26–46` 每缓冲限 1000 帧且 4 MiB。`packages/kernel/src/server/ws-workbench.ts:27,78–90,123–128,154–166,194–200` 按主体广播、断开后可保留重放，信号撤销和关闭会清理。256 × 4 MiB 仅为帧字节预算推算，尚缺泄漏或 RSS 实测。 |
| F11 | 性87 S2，日志永不压缩、一次错永久锁死整个库 | False | `packages/kernel/src/idempotency.ts:29,45–70,94–113,134–165` 有 24h、剪裁、compact 与临时文件替换，歧义追加后要求重启核验。`packages/kernel/src/operation-receipts.ts:24–35,59–98` 有独立 damaged 和认领。影响相关新写入，不能外推全部 Vault 或给两者统一 TTL。 |
| F12 | 性88 S3，已证明同进程内同步写操作会交错覆盖 .tmp | False | `packages/kernel/src/capabilities/home.ts:94–106` 与 `packages/kernel/src/capabilities/system.ts:632–657` 的写临时文件和改名连续同步执行，没有可见的 await 交错点。固定 pid 后缀仅构成待查风险。要另证多实例、重入或陈旧读改写，且 `apps/engine/src/boot.ts:388,585–592` 使用 stateDir。 |
| F13 | 性89 S4，429 抛 TypeError | False | `packages/kernel/src/server/capability-http.ts:51,64,73–80` 返回字符串 error，桶按 caller，`packages/kernel/src/server/web-sessions.ts:182` 用 web 会话标识。`packages/workbench/src/engine-client/client.ts:129–138` 读字符串的 code/message 得 undefined，丢信息，单凭这一路径推不出 TypeError。`apps/cli/src/commands/call.ts:55–71` 有非成功状态解析。统一信封需覆盖非 JSON、401 冻结、已拒绝与写结果未知。 |
| F14 | 性90 S5，boot 无回滚、关库 PID 顺序反了 | Partially Inaccurate | `apps/engine/src/boot.ts:822–841,844–868,886–927` 在启动服务及公开宿主失败已有清理，watcher.start 等阶段仍需故障注入。`packages/vault/src/index/vault-index.ts:114–115,143–148` 只在 built 后允许取消，首建缺口成立。`packages/vault/src/vault.ts:197–232` 当前持锁删 PID 有所有权理由，文档反转会制造竞态。 |
| F15 | 性91 S6，同步导入大包 | Verified | `packages/vault/src/package/package.ts:13–14,169–226` readFileSync + unzipSync，已有单项 200 MiB、总 4 GiB、清单与暂存检查。4 GiB 是解压上限，不能当实测内存。流式替换保留校验、取消清理和最终发布，32 MiB 须测。 |
| F16 | 性92 S7，等待、背压、续传 | Partially Inaccurate | `apps/desktop/src/main/engine-supervisor.ts:53,124,287,314–316` whenReady 仅登记 resolve，须区分 whenStarted。`packages/herdr-client/src/client.ts:346` 可重复排 50ms，`packages/herdr-client/src/frames.ts:40` 拼接残片，无实测千次。`apps/cli/src/commands/ssh-files.ts:51–89` 部分续传确自 0 送块，`plugins/ssh/src/engine/client-uploads.ts:105–138,153` 按已有块摘要去重。可优化流量，保留源摘要、意图、偏移校验和完整回执。 |
| F17 | 性92 S7，满额重写、句柄和令牌 | Verified | `packages/kernel/src/notifications.ts:17–19,80–88`、`packages/kernel/src/gateway-audit.ts:30,58–74` 超额重写。`packages/kernel/src/server/transfer-handles.ts:33–70` Map 未见数量上限但有到期及撤销，`packages/kernel/src/server/task-mcp.ts:32–59` 每凭据定时检查。限容不得静默驱逐在途传输或延迟撤权。 |
| F18 | 性93 S8，关闭或取消后立即释放全部 CPU | Partially Inaccurate | `packages/kernel/src/dispatcher.ts:635–681`、`packages/kernel/src/server/capability-http.ts:81–84` 已传取消，`apps/engine/src/boot.ts:268–276` 快照也检查。应列未接通边界。取消等待、停止未提交工作与已生效的写入查回执分别验收。 |

### 插件 B1–B10 与相邻判断

| ID | 被审断言与定位 | 裁定 | 直接证据、影响与应改措辞 |
| --- | --- | --- | --- |
| F19 | 插13 B1，发信丢粗体与链接目标 | Verified | `plugins/mail/src/ui/MailComposer.tsx:433,603–613` 创建标记，`plugins/mail/src/engine/draft-content.ts:50–60` 取文本和换行，`plugins/mail/src/engine/outbox.ts:319–327,346–367`、`plugins/mail/src/engine/smtp.ts:22–33` 未传 HTML。丢的是 marks 及仅在 href 中的目标，已显示的 URL 文字仍在。`plugins/mail/src/engine/graph-send.ts:5–25` 已构造 MIME 后编码，需改同一正文输入和双通道测试。 |
| F20 | 插14 B2，大信和自发信消失，域名导致垃圾信 | Partially Inaccurate | `plugins/mail/src/engine/imap-message.ts:4,83–108` 对缓存大小不匹配、未删除且过限的项推进游标，不加入当批列表，不能推断服务器删除。`plugins/mail/src/engine/conversations.ts:70–98,238` 扣掉所有本机账号后无外部成员的会话会被略过。`plugins/mail/src/engine/message-cache.ts:51–93,626–638` 还有整包及编码预算。`plugins/mail/src/engine/outbox.ts:319` 可证域名，无法由此判投递率。 |
| F21 | 插15 B3，改主密码缺再次输入 | Verified | `plugins/safe/src/ui/SafeSettingsPage.tsx:38–53,76–105` 有解锁、旧密码、新密码长度及代次检查，少重复新值。初设 `plugins/safe/src/ui/SafeModule.tsx:246–248` 已有双框。`plugins/safe/src/ui/EntryEditor.tsx:453–474` 编辑密码有留存、设置、清空语义，`plugins/safe/src/ui/PersonalWorkspace.tsx:896–945` 已有查看及桌面复制提示。不能把新增显隐等同重新授权。 |
| F22 | 插16 B4、规31，旧读取器、旧目录、无限残留 | Partially Inaccurate | `plugins/safe/src/engine/store.ts:218–239` 有 legacyRing，`plugins/safe/test/safe.test.ts:204` 仍要求旧环解锁。`plugins/safe/src/engine/store.ts:417–475,494–498` 最后发布清单，失败有清理，成功路径未见回收旧版。`plugins/safe/src/engine/index.ts:138–151` 是访问判定及操作前后复核，所谓旧目录定位错误。 |
| F23 | 插17 B5、架56，遗漏目录即同步缺陷 | Partially Inaccurate | `plugins/versioning/src/engine/sync.ts:78–97,117–127,628–677` 的包含表确实未纳入两目录，另有排除理由和 Safe 处理。`plugins/ledger/src/engine/store.ts:16–37,107,130–155` 含财务正文和附件，`plugins/mcp/src/engine/store.ts:7–21,50–53,72–119` 区分原始配置和本机批准。可证范围，不能推出默认上传许可。 |
| F24 | 插18 B6，Mod+F 完全失效、按放大镜即切源码 | Partially Inaccurate | `packages/editor/src/rich/RichMarkdownEditor.tsx:656`、`packages/editor/src/vendor/open-knowledge/app/src/editor/find-replace/FindReplaceController.tsx:214–229,313` 限制内置查找，不证明原生查找失效。`plugins/notes/src/ui/NoteDocument.tsx:123–169,364,386–399` 先开对话框，选中命中项才经保存检查切源码。 |
| F25 | 插19 B7，纯文本和建目录只读提示缺口 | Verified | `plugins/notes/src/ui/viewers/TextFileView.tsx:71,96–100,167–170,186,197–200` 编辑条件看换行与编码，两类原因共用文案，缺本地快捷保存和待确认专态。`plugins/notes/src/ui/viewers/EncodingConversion.tsx:12,95` 转码另有保护。`plugins/notes/src/ui/NoteExplorer.tsx:225–228` 与 `plugins/notes/src/ui/NotesModule.tsx:590,841–844` 按钮与 canCreate 不齐。`packages/vault/src/vault.ts:102–127,227` 有写保护，不能宣称已越权写盘。 |
| F26 | 插20 B8，冲突裸 JSON、只有失焦保存 | Partially Inaccurate | `plugins/tasks/src/ui/TaskEditor.tsx:1066,1089–1095,1134–1141,1163–1164` 确有冲突 JSON 和用于抢救文本的只读区。390–434 行另有选择切换、在途保存及离开处理。800ms 应说明保存草稿还是提交业务版本。 |
| F27 | 插21 B9，宽限期卸载丢删除，正常成功路径三次调用 | Verified | `plugins/ledger/src/ui/Records.tsx:183–205,401–435,563,659` 清计时器，成功路径先读账本版本，再预览和确认。限真实卸载且尚未提交。`plugins/ledger/huhu-plugin.json:63–69`、`plugins/ledger/src/engine/index.ts:153–157,363–369` 未提供拟议单删能力，不能删掉预览绑定的校验。 |
| F28 | 插22 B10，零诊断、必残留、HTTP 无保护 | Partially Inaccurate | `plugins/mcp/src/engine/stdio.ts:36–55`、`plugins/mcp/src/engine/transport.ts:80–83` 丢 stderr。`plugins/mcp/src/engine/runtime.ts:168–181` 和 `plugins/mcp/test/mcp-sources.test.ts:832` 有其他启动诊断，未证 Windows 遗留。`plugins/mcp/src/engine/transport.ts:20–40,53–64,86–111` 已管保留头、自连、来源与重定向，未证明完整地址校验。 |
| F29 | 插36–37、44、51，记忆标注每键全扫、父级可统一延迟 | Partially Inaccurate | `plugins/notes/src/ui/NoteDocument.tsx:84–90,229–238,309–316,507,528–530` 只给已保存且精确匹配的标注，脏时传空。`packages/editor/src/rich/remembered-passages.ts:31–34,48–56,71–94` 按值与注册条件执行。`packages/editor/src/rich/RichMarkdownEditor.tsx:248–265,288–292` 已有事务及输入法处理。不能把大纲延迟套给会话真值。 |
| F30 | 插78，父组件渲染必重建终端 | False | `packages/ui/src/components/TerminalView.tsx:295,414–416,554` 确有输入回调依赖，但 `plugins/homecli/src/ui/ScopedTerminal.tsx:38–48,131`、`plugins/homecli/src/ui/LiveWorkspaceTerminal.tsx:98,179` 和 `plugins/ssh/src/ui/SshTerminal.tsx:42–44,94` 已稳定回调。应记录实际销毁、重连原因及次数。 |
| F31 | 架45、插108，safe.lock 未注册的范围 | Partially Inaccurate | `plugins/safe/huhu-plugin.json:16,21`、`plugins/safe/src/engine/index.ts:88,204–206` 已声明并处理。`plugins/safe/src/ui/index.tsx:8–27` 才是插108 所指的 UI 全局命令缺口，清单另列 commands。相反 `plugins/versioning/src/engine/descriptors.ts:69,180` 的 git.history、sync.preview.file 确未列入 `plugins/versioning/huhu-plugin.json:17–40`。 |

### 体验、动效、视觉证据

| ID | 被审断言与定位 | 裁定 | 直接证据、影响与应改措辞 |
| --- | --- | --- | --- |
| F32 | 简19、审39、动24，每次菜单点击固定阻塞 140ms | Partially Inaccurate | `packages/ui/src/components/ActionMenu.tsx:60–65,82–92` 选中后确等 onClosed，先复核 active、还焦，另有 resolveNextFocus。`packages/ui/src/components/AnchoredPopover.tsx:111–155` 等实际动画，无动画或非活动时可直接结束。`packages/ui/src/styles/components/overlays.css:369–388`、`packages/ui/src/styles/tokens.css:72,77,98,103–110` 默认 140ms，降动效淡出 80ms。延迟派发成立，不是 JS 同步阻塞或统一时长。 |
| F33 | 简20、审40、动25，Rail 每秒 60 帧全屏重排 | Partially Inaccurate | `packages/workbench/src/shell/shell.css:4,326–353,416–425` 有条件过渡注册属性，驱动列宽及标题偏移，常驻栏从主题宽至 192px。另有当前行的 rows 动画。`packages/workbench/src/shell/AppShell.tsx:184–207,501–514` 常驻与抽屉分流。全栏扩张有布局风险，实际受影响节点、帧率、卡顿待 trace。 |
| F34 | 审41、动26，顶抽屉进入横滑处理且裁切写死 | Verified | `packages/ui/src/components/SlideDrawer.tsx:176,298–316,363–378` 顶部也走向右分支，合格手势写 translateX，裁切用 42/30。已有 busy、嵌套对话框、日历横滚、降动效保护。出屏距离待实机确认。 |
| F35 | 审42、动27–29，闪帧、强排、每帧全树遍历 | Partially Inaccurate | `packages/ui/src/components/Dialog.tsx:113–151,207–211,260–266`、`packages/ui/src/styles/components/overlays.css:376–388` 普通初值 0.25/0.2，后者已有 starting-style。`packages/ui/src/components/FloatingActionMenu.tsx:153–215` 有测量、装饰动效和取消。`packages/ui/src/components/useEdgeLight.ts:26–50` 在合格指针移动后合帧，仅查 grid 标记卡。能证风险，不能证必闪、持续全 DOM 扫描或节省 90%。 |
| F36 | 简20，文字按钮零按压反馈 | False | `packages/ui/src/styles/components/btn.css:103–120` 普通、主按钮和危险按钮已有 active 背景，图标另有动效。应核对颜色可辨性，避免给整按钮再叠一层缩放。 |
| F37 | 审37、简16，桌面两个菜单、底栏永久可见 | Partially Inaccurate | `packages/workbench/src/shell/WindowTitleBar.tsx:51–59` 与 `packages/workbench/src/shell/ModuleRail.tsx:147` 非覆层同时可挂载。`packages/workbench/src/shell/AppShell.tsx:603–653,730–736` 底栏确有引擎文案，另一处就绪时视觉隐藏。`packages/workbench/src/shell/shell.css:975–1013` ≤820 隐底栏，≤560 隐品牌且折标签。`packages/workbench/src/shell/ShellBars.tsx:47–69` 插件数取 active，MCP 未知、关闭和运行状态分离。 |
| F38 | 审43、简21，面板全同图标、无键帽、单字都不搜 | False | `packages/workbench/src/shell/shell.css:1060–1062` 宽度上限 330。`packages/workbench/src/command-palette/CommandPalette.tsx:29–38,194–230,259,363,454` 文件命中共享 FileText，已有分组、平台键帽和汉字单字例外。可改进项是异步旧结果、类型区分和提示覆盖。 |
| F39 | 审11、设67–68，示例库要选目录、可直接延伸成固定历史 | Partially Inaccurate | `packages/workbench/src/launch/LaunchPage.tsx:53–62,105–120` 先选，`apps/desktop/src/main/index.ts:511,542,589,613–616` recent 为进程内列表，`apps/desktop/src/main/vault-session.ts:46–51,76–77` 复制及最多 8 条。`apps/desktop/src/main/startup-vault.ts:14–44` 仅恢复上次通过 ID 核对的选择。固定与跨启动列表需另决策。 |
| F40 | 审25–27、简15，所有文字 11–15px、终端全为比例字 | Partially Inaccurate | `packages/ui/src/styles/tokens.css:3–6,14–21` 标题和正文同 13 成立，编辑器 16 已是反例。`packages/ui/src/styles/components/core.css:151–165,175–187,740` 有固定 600 和 font-ui。`packages/ui/src/components/TerminalView.tsx:70–76,504` xterm 单读 terminal-font。`packages/workbench/src/shell/shell.css` 正则 `font-size:\s*\d+(?:\.\d+)?px` 命中 71，不能推导所有模块都固定 12。 |
| F41 | 审28–29、决36，共用中性色、七变量无消费 | Verified | `packages/ui/src/themes/surfaces.ts:7,18,28,41` 共享若干状态色。`packages/ui/src/themes/generate.ts:58,108–116,127–128` 输出 press-transform、focus-ring、chrome-backdrop、chrome-glass、launch-backdrop、label-transform、label-tracking，未查到自有样式 var() 消费。测试有名称引用，不能称任何文本都不引用。`packages/ui/src/themes/apple.ts:10` 与 `packages/ui/src/themes/notion.ts:12` 控件、卡片圆角已不同。 |
| F42 | 审46、架149，88 条重复基线中 61 已不重复 | Verified | 依 `scripts/check-css-duplicates.mjs:9–37` 用 PostCSS 只读复算 78 CSS，组件目录为同一组，按组、直接 at-rule、归一选择器计数。`scripts/css-duplicates-baseline.json` 内 27 仍重复、31 仅一次、30 未命中。`scripts/css-class-exceptions.json` 55、`scripts/css-ownership-exceptions.json` 33。清基线与删选择器是两项操作。 |
| F43 | 审46、设103–108，46 个确认死类、18 套冲突断点 | Partially Inaccurate | 无 46 项逐条清单和渲染证据，`scripts/check-css-classes.mjs:12,36,54` 查前缀及缺定义，不能反证未用。`背景/设计:118–124` 明示拼接类误判。`packages/workbench/src/shell/shell.css:259–2594` 提取媒体查询中的宽度得 17 种 px 数值，900 与 780 先核选择器重叠。7 个 `packages/ui/src/styles/components/*-etc.css` 共 1,059 个 LF，按 split 含尾空行才是 1,066。 |
| F44 | 审45、设95，344 裸输入、196/38 文件两种入口 | Partially Inaccurate | 下述 S 口径的 TSX 按 `<input\b` 匹配 360，去掉 packages/ui 为 346。S 内含双引号完整包名 `@huhu/ui`、`@huhu/ui/controls` 分别 279/83 文件，两组可重叠。`packages/ui/package.json:6–11` 确有两个出口，需按 AST 与控件种类列实际调用点，原数缺口径。 |
| F45 | 审3、11–15、简14，九图已覆盖所列宽度、八态与精确面积 | Partially Inaccurate | `docs/screenshots/` 下 workbench、navigation、ledger PNG 头均 1430×930，vault-launch 1280×800、plugins 1320×1050、plan 420×560、safe-account 540×452、spaces 270×166、notification-island-dark 432×358。根 `README.md:9` 把 workbench 图标为 v0.0.19。像素尺寸不能还原 CSS 视口、缩放和交互，缺 32%、85%、150px、释放 88px 的同状态测量记录。 |
| F46 | 动35–50，12 类所列片段在本地存在 | Verified | `素材/navigation/animated-background/script.js:1`、`素材/feedback/everyday-actions/script.js:205,301,356,383,398,451,486,637,723,745,760,819`、`素材/typography/sliding-number`、`素材/overlays/morphing-popover`、`素材/inputs/toolbar-dynamic`、`素材/cards/spotlight` 各 script.js 首行与 `素材/progress/matrix-upload/script.js:1,30` 均有对应 @part，决61 的 sun-moon 在 517 行。存在不能证明免适配或性能合格。 |

### 架构、存储和统计

| ID | 被审断言与定位 | 裁定 | 直接证据、影响与应改措辞 |
| --- | --- | --- | --- |
| F47 | 架25–27，版本引擎对 UI 包反向依赖 | Verified | `packages/ui/package.json:10` 从 git-history 子路径导出，`plugins/versioning/src/engine/sync.ts:5`、`plugins/versioning/src/engine/repo.ts:5`、`plugins/versioning/src/engine/descriptors.ts:1` 确有依赖。`plugins/versioning/src/ui/sync/SyncPage.tsx:3` 有类型消费者。包边界错误成立，`apps/desktop/electron.vite.config.ts:28` 不证明 React 整体进入主进程。 |
| F48 | 架29、45、141、149，游离文件、清单与手工注册表 | Verified | `plugins/mail/src/*.ts` 6 个、`plugins/ledger/src/domain/*.ts` 2 个，未落在 `oxlint.json:41–48,91–117` 三个专门层级。10 份 `plugins/*/huhu-plugin.json` 的 contributes.capabilities 长度合计 646，6 份 defaultEnabled=false，10 份 activation=vault-open。`apps/desktop/electron.vite.config.ts:9–28` 排除表缺 MCP，`scripts/check-css-classes.mjs:12` 前缀缺 mail/mcp。遗漏不能单独证明包不可执行，每加插件必改同步范围也不成立。 |
| F49 | 性34–36，所有模块无限挂载 | False | `packages/workbench/src/shell/AppShell.tsx:366–405,660,723` 对已访问首页、待办、知识库和打开的终端有特例，其他活动模块另行处理。Notes 在首页也可 active。切换使用 instant 成立，推广统一缓存反而可能增加常驻内容。 |
| F50 | 性75–76、破54，计划库需要为当前数据包做 checkpoint | False | `packages/vault/src/package/package.ts:33–48`、`packages/vault/src/paths.ts:11–15` 排除计划数据库，`packages/vault/test/package.test.ts:92`、`plugins/versioning/test/sync.test.ts:270` 锁定排除路径。实际 `packages/kernel/src/capabilities/package.ts:108–141` 经 withSnapshot，`apps/engine/src/boot.ts:268–325` 没有文中 backup.select 计划库快照。 |
| F51 | 性75–78，精简 14 索引后只按最近到期即可调度 | False | `plugins/automations/src/engine/plan-database.ts:43–55,75–80,89–90,100` 有 22 条显式索引含 2 个 UNIQUE，未给出 14 个冗余的查询计划。`plugins/automations/src/engine/plan-scheduler.ts:194–231` 四路 UNION 包含挂起恢复及两处 INDEXED BY plans_wall_clock，另查 pendingOccurrences。只看 MIN 会漏唤醒。 |
| F52 | 架35–36，两套 canonicalJson 函数实现确有差异 | Verified | `packages/kernel/src/idempotency.ts:16–27` 忽略值为 undefined 的键，`packages/contracts/src/execution-receipt-engine.ts:13–29` 输入为已校验 JSON。函数不同，未证共同输入域结果不一致。先定合法输入和固定向量，再复用纯函数。 |
| F53 | 总13、17、架13–18、98–127，单文件超 950 行共 26 个 | False | 总列 1,316，架列 1,276 且含脚本和配置。S 得 1,237 文件、246,531 LF，CSS 78 文件、23,799 LF，含尾空行则 23,877。>950 LF 有 28 个。架110 只列 Top 14，未闭合所谓 26。`plugins/tasks/src/engine/index.ts` 1,445、`plugins/ssh/src/engine/capabilities.ts` 1,317、`plugins/automations/src/engine/plan-service.ts` 1,033、`plugins/versioning/src/engine/sync.ts` 1,025 均需入清单。 |
| F54 | 总24、架148–155，CI 实跑 5.5h、四项均跑三遍 | False | `.github/workflows/ci.yml:17–20,50–57` 330 分钟是超时值，knip、format 已限 Linux。`package.json:8–14` lint 有 10 段，含 stylelint、规则自检和 HomeCLI 边界。无法从进程数推出耗时或精简后覆盖不变。 |
| F55 | 架136、设70，共享构建只差 adapter，直接内联脚本 | False | `apps/desktop/src/renderer/index.html:8–19` 和 `apps/web/index.html:5–20` 在 connect-src、frame-src、viewport 和入口上不同。两份 script-src 都未放行这段内联脚本。`packages/ui/src/theme.ts:63–106` 已有首帧缓存与 Vault 真值区分。 |
| F56 | 破11、51、67–68、路36–42，可据现有数据承诺倍数 | False | 破95–110 明示 E1–E3 未做，R1 自列 `1 / (0.65 + 0.35 / 2) ≈ 1.21`，推不出 1.4–1.8。压缩前字节也不能推出冷启降幅或 80% 时间归因。`AGENTS.md:18` 要求可比测量和成败数。 |
| F57 | 性15、破40，IPC 全部冗余且必闪蓝条 | Partially Inaccurate | `apps/desktop/src/main/index.ts:545–554,586–589` 确等 startup，避免选择页和工作台同时露出。`apps/desktop/src/renderer/main.tsx:11,27–28,38–64,148` 首读与 ready 后校验路径、代次，后者并发读 endpoint。两次调色有调用点，是否同一内容或闪帧无记录。 |
| F58 | 破42，首页串行问多个依赖 | Verified | `apps/engine/src/boot.ts:533–550` 依次取两种不同筛选的 tasks.list、notes.list、计划摘要、近期笔记另读，插件关闭或失败可回退。证据支持批量读取候选，不支持每次首页固定四遍任务全盘扫描。 |
| F59 | 总20、架106，421 处同步调用的范围及热路径判断 | Partially Inaccurate | S 内 TS/TSX 以 `\b\w+Sync\(` 得 1,160 处文本匹配，含 lstatSync 167、readFileSync 119。原文未附 421 的过滤条件。按调用图与实际频次拆分启动、后台、交互，剔除声明、冷路径与非 I/O 同名项。 |
| F60 | 架89–94、路63，按需激活和作用域回收的新增范围 | Partially Inaccurate | `packages/kernel/src/plugin-manager.ts:133–137,241–252,286–317,380,444–471` 已有等待、去重、依赖协调、Cordis fiber 及释放。`packages/kernel/src/dispatcher.ts:493,523`、`apps/engine/src/boot.ts:746–748` 已接按需激活。新增工作在选择插件、可发现性、后台触发与释放失败。 |

## 本次验证状态

本轮只有 Windows 工作区静态审查和既有文件复算，没有运行版验收结论。已完成 12 份原文、项目指令、四份背景资料以及上述关键代码、测试与构建配置的交叉核验。邮件输出、密码表单、受限语料评分、备份排除等可由源码直接判断。未证实的性能倍数、内存泄漏、逐帧视觉故障、投递率、Windows 进程残留和用户流失率均不能写入已知实测结果。

- **失败、跳过和仍在运行**　本轮未启动验证套件，无相关用例结果或后台任务。
- **未运行**　任务限定只读审查，未运行 E1–E3、单测、E2E、类型检查、构建、打包、安装包核验、实机交互、截图或外发。引用测试都指已存在的断言，不代表本次执行通过。
- **留给 Lead 的结论**　先修正决策和行为契约，再确认用户真正会看到的版本。以上材料不足以证明全功能零缩减或实际提速。

# 全仓调查及可复用实现

固定源码 `1646a500` 的 Git 树为分母。应用 3 个目录 106 个文件，共用包 7 个目录 1,983 个文件，内置插件 11 个目录 971 个文件，原生 PTY 35 个文件，根 vendor 26 个文件，外部插件样例 6 个文件。数字包含该目录下已跟踪的源码、清单和测试。另核对构建脚本 50 个文件、测试树 156 个文件、CI 4 个文件及打包资源、依赖锁和补丁。供独立浏览器使用的 Web 入口随桌面包分发。

在仓库根执行 `node .agents/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/inventory.mjs`，可得到各目录字节、各插件的完整能力和权限清单、候选定时调用行、知识调用线索、当前构建标识和逐文件重复清单。脚本接受另一个 Git 提交以复查漂移。源码按传入提交读取，构建指纹来自磁盘中实际的 `build-info.json`。[可执行清点](inventory.mjs)

## 从入口到成本

| 用户路径或对象 | 当前执行路径和发现 | 收益怎么验证，哪些事实会否决改动 |
| --- | --- | --- |
| 打开桌面与独立 Web | `apps/desktop/src/renderer/workbench.tsx` 静态导入 11 个插件的 UI 贡献或工厂，两端分别构建。Engine 的 `boot.ts` 静态导入各插件引擎、描述和卡片。所有内置清单均声明 `vault-open`。静态 import 本身无法判断最终解析、实例化或首帧的字节 | 用产物 chunk、首屏请求和 CPU trace 确定是否在未打开的模块上花费时间。分别看首页及第一次打开知识、SSH、邮件的总等待，也要打开深链、独立窗口和快捷键 |
| 首页数据 | Engine 的 `home.notes.recent` 和首页概览经 `notes.list`、`notes.read` 取值；可选插件停用有缺项表达。工作台有事件订阅和卡片刷新 | 记录首页发出的 RPC、相同路径的读次数、响应字节。若两次读取携带不同授权、版本或获取新鲜值的要求，分别保留 |
| Vault 打开、修改和回声 | `VaultIndex.build` 取快照、先建树，再分批建立正文索引。Watcher 启动时 `reconcile` 补中间窗口，重建时 `dirty` 重放自写与监听事件。语义仓储的 `read` 调 `scanKind`，解析全域并核实重复 ID。索引正文调用 `parseFrontmatter` 后又用 `splitDocument` 取正文 | 大库测首树/检索就绪、扫描次数、文件读量、RSS 峰值。本轮已复用 `fm.doc.body`，索引每个合格文本少拆分一次。缓存须经外部改写、大小写改名、重复 ID、重启、只读、取消重建验证 |
| 普通与授权搜索 | `SearchIndex.query({allow})` 复制当前主体可见行到独立 FTS5 库后计算 BM25；查询主体、可见语料、顺序和分数相关。仅在最终结果过滤私有行会改变统计量 | 用同一授权集合比较命中 ID、分数、次序和召回；对其他主体增删不可见高频词。分别测首次与重复查询、撤权、重建期间的临时库峰值 |
| 知识发布、回忆与维护 | `KnowledgeWriter.snapshot` 验证发布证明、清单散列和代次。快照构造为每个条目建立临时二元数组，`entries` 为每次匹配/未匹配都创建临时数组。Sources、Wiki、记忆维护和待办枚举均使用该入口 | 本轮已处理构造和枚举，两种规模有实际差分数据。[测量协议](measurement.md)。进一步共享快照须证明撤权、忘记和文件被外部修改后仍能即时失效 |
| 批注、文件树与编辑器 | `packages/editor` 包含同步的 Open Knowledge 上游、宿主适配及其配套测试。Notes 有文档会话、虚拟树、PDF 分段传输。Inbox 使用同一编辑能力 | 剖析编辑器首次激活、切标签、输入法合成、选择/撤销、关闭后的监听/文档留存；以上游用例和桌面/Web 对应操作复验。源码目录大小不能当发布包大小 |
| 定时及领域动作 | Automations 现有 `Scheduler`、`ScheduleGate`、`PeriodicPlans`、`PeriodicOccurrences` 和启动恢复。1 秒检查截止/观察/周期计划，5 秒检查跟进、提醒和在途恢复。5 个插件显式登记周期来源 | 测没有计划、有计划、集中到期、来源停用时的唤醒数、SQL/文件读量、到期偏差、漏执行与重复记录。可从既有最近截止时间唤醒机制入手。补跑次数与手动运行分别核对 |
| 收件转换 | 创建笔记和档案已调用目标能力。原 Inbox 从 Vault 读取 Notes 回执并解析私有 JSON，转换成任务也在 Inbox 读目标仓储 | 本轮把只返回目标 ID 的查询归回 Notes 和 Tasks，Engine 注入 `readTarget`。文件格式、事务和失联后的核实语义可直接比较。[归属与取舍](boundaries.md) |
| 工具网关、CLI 和插件生命周期 | `CapabilityRegistry` 区分可声明的名称和活动 handler，Dispatcher 重新核实授权、校验输入输出并维护受理身份；Web 分享另有邀请与主体 | 分别量发现目录、CLI 首调、暖调和高事件率。只有纯静态投影可按任意主体共享；回执行为和撤权联验优先于降低 RPC 数量 |
| homecli、SSH、原生 PTY | homecli 通过 `packages/herdr-client` 管宿主 HC；SSH 另有连接、流、文件、监控与隧道。可共享终端 UI 或测量夹具。打开的传输、缓冲、租约及辅助进程属于各自会话 | 1/4/8 面板固定输出序列，慢消费者、切回前台、断线重连、关闭再打开后比较最后序号、文件散列、FD 和内存。宿主常驻且被别的项目共享的 HC 单列归属 |
| Ledger/Mail/Versioning/Safe/Guide | 实际对象分别是账簿和报告、邮件目录与 MIME、Git 历史与冲突、本地密文、生成的指南。缓存失效条件分别取决于交易修订、邮件身份、提交身份、解锁期和模板内容 | 小/大账簿查询次数；首/重复打开同一 MIME；重复快照和写入后的 Git 历史；保险箱锁后清理；指南内容相同时的磁盘写入和 watcher 事件。每条都保留对应的失败输出 |
| 三平台分发、外部插件与开发工具 | electron-builder 的 `files`、`asarUnpack`、`extraResources` 和 `beforePack`；还需 CLI 单文件、PDF cmaps/字体/wasm、离线 emoji、每平台向量库和 PTY。目录下的测试、脚本和 `temp/sources` 与运行制品有不同闭包 | 四种成品分别量压缩字节、解包字节、安装后文件和离线首次使用。先从内容相同的资产或从未到达的依赖查起，逐项验证资源实际读取的路径与权限 |

## 安装包的数量级

本机现有 `out` 标记为 `ff8004585a49f121f1d043442b48cf4f7c17272e`，到本次审计基线之间的 Git 差异只有两份 E2E spec。Renderer 为 41,565,267 字节，Web 为 28,495,756 字节，两侧各 495 个文件。按**同相对路径且 SHA-256 相同**匹配出 279 个文件、10,191,876 字节可研究的第二份数据。

| 目录 | 两端相同文件数 | 重复的第二份原始字节 |
| --- | ---: | ---: |
| api | 4 | 1,575,955 |
| assets | 77 | 5,105,054 |
| cmaps | 169 | 1,167,747 |
| standard_fonts | 16 | 798,046 |
| wasm | 13 | 1,545,074 |

本机 Electron 44.9.1 Linux x64 上游 ZIP 为 123,084,231 字节，其中 `electron` 文件原长 228,826,440 字节，ZIP 内压缩长度 94,414,272 字节。历史 Linux AppImage 若达到 1/100，预算约 3.30 MB。不同容器使用不同压缩和去重方式，上述 ZIP 数字是架构成本的参照。同版本打包配置的空窗口对照已在本轮构建，完整产品候选需用相同格式重打对照。[历史制品与目标换算](measurement.md)

## 复用决定

| 需求 | 本仓可直接使用的实现 | 调查边界 |
| --- | --- | --- |
| 测量和故障诊断 | `tests/perf/index.bench.ts` 有固定语料、正确性、A/B 和退化对照；`tests/e2e/perf.spec.ts` 覆盖 2k/大型库、编辑、邮件、终端；`scripts/measure-{notes-startup,homecli-workbench,ssh-workbench}.mjs` 可复用 | 清点补充 Linux 全进程 PSS 与发布清单枚举；执行原件保存在 `temp/dev/2026-12-01-whole-project-efficiency/` |
| 业务调度/状态拥有者 | `PeriodicPlanSource`、来源修订、撤销信号、SQLite 发生日志，以及现有 `scripts/lint-scheduling.mjs`；Notes 的 `KnowledgeWriter`、`OperationLog`、主体守卫 | 使用现有接口和日志，不再造调度中心、写入总线或第二份知识库 |
| 编辑器、终端和分发 | 固定上游来源由现有台账管理；`workbench-vite-options.ts` 已共享两端配置；`check-asar-contents.mjs` 会检查打包禁入项及版本。当前四处产品改动沿用 Huhu 已有实现 | 若实施后续上游修改，先查 `temp/sources` 中对应版本并登记固定提交和文件。编辑器围栏识别的已有上游可回溯到 [Open Knowledge 固定文件](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/core/src/markdown/fence-regions.ts)。[Huhu 上游台账](../../../../../../../docs/upstream/ledger.md) |

## 调查覆盖的边界

目录和插件清单做了全量枚举。源码语义审阅优先走真实入口，再沿写入、恢复、关闭和缓存失效追踪。静态查找到的 174 行计时关键词包含注释、技术计时和 UI；原生及依赖内间接计时仍须用运行轨迹补查。知识关键词亦会漏掉服务别名。每次变更以新增入口、动态注册、外部插件清单和原生平台重新开差集，差集由对应实施票收口。[计时逐文件清点](scheduling-audit.md) · [约束与证明范围](invariants.md)

Linux 同版空白窗口完整打包后，AppImage 为 125,178,800 字节，deb 为 99,743,900 字节。分发调查下一项是从当前实际包内定位应用依赖、ASAR 及平台资源所占份额，并做完整离线访问验证。[空壳方法与目标差距](measurement.md)

## 阶段一基线复点

2026-12-03 以阶段一候选 4（`dd60c31b`）为新分母重跑同一脚本（[B7](../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#b7)）。应用 3 个目录 109 个文件，共用包 7 个目录 2,026 个文件，内置插件 11 个目录 1,049 个文件，原生 PTY、根 vendor 与 CI 不变，测试树 162 个文件，构建脚本 49 个文件。11 份内置清单共 647 项能力，比 `1646a500` 多 19 项：Tasks 新增 `tasks.folders.*`（7）、`tasks.dependencies.*`（4）、`tasks.batch.*`（5）和 `tasks.deletions.*`（2），SSH 新增 `ssh.fileSessions.bindShell`。归属检查与 Engine 注册一致，新增计时见[计时清点的复点一节](scheduling-audit.md#阶段一基线复点dd60c31b)。

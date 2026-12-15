# Huhu 整体优化与迭代编排

**Windows 联合结算 · 2026-12-15**　[根报告](evidence.md)及 [组合 04](evidences/04-acceptance.md)记录已验产品 7ea92b923acc4dd895a240937350f053749bccd3、全部成员和条件缺口。三个额外检出均已回收，本地与 origin 均只剩 main。报告提交后以 v0.0.5 核对发行。下文保留各阶段发现及当时的待办。

**Windows 第四十六轮 · 2026-12-15**　首发流水线 49456646742 在 Linux 单测失败。顾问 [t1fs](../../../../../tools/herdr-core/2026-12-14-alignment-win/t1fs/report01.md) 完成交叉复核后已回收。先在 Windows 用目录提示复现旧链接，2e8dad771 修复后原生与目录两路、Wiki 文件 13 项、监听器 11 项及两条桌面旅程均通过。91593d68d 与 552bd3722 分开处理测试环境。依用户确认保全首轮提交和历史标签，按首轮标签对象校验后更新未发布的 v0.0.5 到 552bd37220dbbd373c02cf208209bc0f4d5f19fb。见[发行复验](evidences/04-acceptance.md#发行复验)。

**Windows 第四十五轮 · 2026-12-15**　7ea92b923acc4dd895a240937350f053749bccd3 通过 01–06、10、11-ctl、60 Hz 全 11 项、P06 和截图。原生系统凭据存储受限，成品 4 过、1 阻塞、1 跳过，15-one-time-workspace 另测同包通过。原件按 [V03](../process_2026-12-13-seven-integrated-verification/evidences/03-acceptance.md)、[W02](../feature_2026-12-12-markdown-wiki-memory/evidences/02-distribution.md) 与 [冻结对照](source/windows-candidate.tsv) 复查。已推送产品 main，保全 136 份样本，核对并回收额外检出。下一步复查仅余 main、提交联合报告和发布。

**Windows 第四十四轮 · 2026-12-15**　4c1f06286926cf518e292ec94852d01192afe22c 有 75 项包含证明，01–05、10、11-list 通过，06 在 automations 引用 HomeCLI 时报告 sessions.ts:1311 的 TS2345。将 interrupt、kill 两处相同的终端检查收进共用入口，未改变异常顺序与输入权核对。control-unit 16 过、1 仅 Linux 跳过，control-ts 模块类型检查通过。下一步重新冻结、按影响重验并打包。

**Windows 第四十三轮 · 2026-12-15**　c1732515fc22e0170ace9da96ce68d29a1c1028e 的 75 项祖先、01–05、10、11-hc、17-huge 均通过。A09 保留 25 组历史画面，原构建 18 条、测试凭据 3 条。21-walk 首过 30/45，按 [U17](../feature_2026-12-12-workbench-ui-ux/evidences/17-integration.md) 分别复验。10.5 万文件目录、20 次多批注自动保存及 [H6.4](evidences/03-sessions.md) 已补。遵照用户要求，后续 GUI 仅在独立 Windows 桌面执行，不切换用户桌面。下一步核对公共检查、60 Hz 现行动效和 Windows 发行包，保留完整首轮记录。

**Windows 第四十二轮 · 2026-12-15**　3dffbba2f976e0b8c7fd9b712767efde3c35619a 的 75 项祖先证明与 01–05、10 通过。11-hc 2/2，11-fixture 的 T3 测试凭据副本 1/1。185 项首轮异常最后一次原构建 89、副本 96，见 [V03](../process_2026-12-13-seven-integrated-verification/evidences/03-acceptance.md)。17-huge 的目录未展开，probe-huge 确认未发平铺页请求，huge-ready 定向修正后保留完整断言通过。独立复核 t1fq 已回收，提出核对预览后自然滚动、用提交后用例复验 10.5 万文件。16-a09 六指纹通过，首轮 2/21，缺 magick、凭据和 PowerShell 命令适配。b796020be8557e40ed47d9f9bf71ddae4e9a51c8 只改四份测试。接续专项、检查与打包。

**Windows 第四十一轮 · 2026-12-15**　92ea5b2a91a1307adbdc7c12285aa6a8f6b4a4de 的 75 条祖先核对与构建通过，格式在修正后通过，增量数字见 [V03](../process_2026-12-13-seven-integrated-verification/evidences/03-acceptance.md)。t1fn、t1fp 只读复核已回收。pi6 使用真实 Pi 和 Core 确认跨空间定位，20-f11-r2 已测 3 档，18-comments 首个实例退出需干预，另测。383a695a5c68476f63328960d892e3cb4da176a6 修复嵌套文件树焦点、滑动行宽度变化、中断等待、平铺目录读取和相关验收。先失败后通过的 tree、controls、list 分别 7、23+16、8 项通过，另跳过 1。接续实机复查、专项、独立复核和打包。

**Windows 第四十轮 · 2026-12-15**　196bc2f31b7bee3560d7eb0b95b671b20c5fc858 的 native2 11/13 通过，SSH 819/820 均复验回焦，HomeCLI 的虚拟树和中断反馈未闭合。p05 宽屏返回等待失败，交 t1fn 只读诊断。t1fm 交回 alignment/e2e-recheck 2e43e55686c59757e1fbee9674a26071207466ac，预合并树 5355b66aef7cc97e1c05cafbc71039895cde2cae，dev-196bc2f31/touch-0 至 2 分别 16、22、85 通过。父 196bc2f31 在 b41358d652406ad54289c879590ac6452b8d8ae2 合入，75bd1e3e5f0c2d74b5453d8605d915fb4538e16e 为横竖屏时滚动定位增加聚焦边距，保留 U16 完整可见要求。下一步按影响复验。

**Windows 第三十九轮 · 2026-12-15**　7eaf33526a990f9eca540f57ae3c1d977303ab72 的 75 条引用与检出核验、01–06、10 通过。完整套件按影响续查见 [V03](../process_2026-12-13-seven-integrated-verification/evidences/03-acceptance.md)。首批原生复查 74/91，另有凭据依赖，副本不计原生通过。独立复核 t1fj 后，由 t1fk 在 alignment/e2e-recheck 交回 0366159b6d0deede89ee5a9b2503ffe145e97ec6，父 7eaf33526a990f9eca540f57ae3c1d977303ab72 在 e8d175104c5dc10dc6e4da60d3524c19cea7336b 合入。混合权限导出先证实错误，再定向验证 13/13，[证据](evidences/01-knowledge.md)。196bc2f31b7bee3560d7eb0b95b671b20c5fc858 更新 11 个用例文件，F6 构建复查未受知识包改动影响的 UI。下一步核对触控、任务回焦、导出新构建、专项及打包，分支清理待验收后执行。

**Windows 第三十八轮 · 2026-12-15**　整合产品 2a2c62f3e52fe2b79ed6c0a8a159874280c5deda，树 c7429c08ec8a542550ffe88c594123e260568c70。三个临时终端均已验收交回并回收。复用 UI 检出建 alignment/e2e-recheck，每次无提交预合并后按树运行单文件定向测试，核查父子 SHA 和写树再将 main 快进。原件在 win-merge-unit-e5-{ui,legacy,wiki}，共 206 项通过。完整 E2E 首轮记录保留，复查时以完整名称和新旧位置比对。

| 父 | 子 | 双亲提交 | 单测 |
| --- | --- | --- | --- |
| 75962a9bacd9ab9c1f5777b82dedc70aa5cf834d | 0d3e87a382f9acb3b24412f7161748ec16665471 | c3a09c6e012af9c356318e1b80c0b12049a75ed9 | 12 + 22 + 20 + 85 |
| c3a09c6e012af9c356318e1b80c0b12049a75ed9 | 09250cc4d08d0554167d2020be1daaef861b0d15 | 29f335c7a1fc468af8da58cdeaee0b78b120d34a | 66 |
| 29f335c7a1fc468af8da58cdeaee0b78b120d34a | 4e328f7c6573927fb9583fabed95972db7f122a2 | 2a2c62f3e52fe2b79ed6c0a8a159874280c5deda | 1 |

下一步重新冻结、按影响检查和打包，核对全部工作树与远端。专项和实际产品复验尚未签收。

**Windows 第三十七轮 · 2026-12-15**　951cfd988f8de3883be4736a3f5200da2e3eea92，t1ff、t1fg、t1fh 已交回并退出。Lead 复查 Windows 专用路径、外部数据包回执、触摸布局和真实入口。Electron 44.9.1 与 Web 共用已有具名容器，Modern Web Guidance search/retrieve 取 css-layout 和此前触摸规则，保留控件 44px、两栏实际几何和滚动断言。U16 在 820 仍开抽屉。跨端授权、移动读回及账本等待见同名报告。

- dev-f1f70fe92/01-lead 至 06-socket 保留定位结果。03-lead 为 4/5，账本在 04-books 通过。临时副本 02-mirror 通过 2/3，07-business 缺测试资源未收集。08-business 在独立应用目录、假服务和本次临时资料库内用已有 TestProtection，94 项通过 73，失败 21。11-business 覆盖临时目录、CLI、自动化、邮件、主机、输入与专业分隔条问题，22/22，含重复同定位的对照和新增 SFTP。未计算成系统存储验证。仍须复测 P05 和浏览器服务端导出。10-p05 实测 1280×800 同时报告精细与粗指针，文件面板 146px、列表 56px，保留原 75% 门槛。
- 09-unit-mcp 四项通过，13-knowledge 两项通过。接下来按三个提交合并，干净冻结，复核 91 个本机入口、存储受限业务和专项。保留原始状态，未签收组合 04。

**Windows 第三十六轮 · 2026-12-15**　main f1f70fe928f76a0603feb6bdfea52b790b6ac051，树 196a60b8e53b4433f5662b8c47f8c16ef27876ee。freeze-f1f70fe92 下 01–06 与 10 均过。领域 07 见上一轮，复核本轮差异。08-audit 逐项对照原 429 文件及实际增补，4,481 项中 4,338 过、143 条件跳过，无遗留失败。09-vendor 限三 worker 后 526 文件，9,148 过、4 跳。未将先前 IPC 中断和超额并发记为通过。

- 11-all-e2e 为同一 Windows 构建的完整非打包首轮，单 worker、零重试。1,438 项中通过 641、跳过 615、失败 182。另记 3 次退出超时，不能只查 182 条。详见 report.json、errors-current.json、results 下原件。已复核并回收本轮隔离调度残留。
- t1ff、t1fg、t1fh 用三个既有检出分查外壳、终端、知识。Lead 核对任务、账本、浏览器授权、系统依赖及退出。dev-f1f70fe92 保存定位复测，真机系统存储单列。离线业务复测仅将测试夹具 TestProtection 接入临时副本，限指定临时根和每例独立 Vault。正式构建和打包不带该替身。待逐项复验、专项与分支收尾，组合 04 未签收。

**Windows 第三十五轮 · 2026-12-15**　产品提交 942fcdb24183305989a607b12261c7a960541d1b。freeze-28a555629 版本、结构、格式、lint、类型通过，knip 检出自动化测试使用的系统工具未登记。f2a8496e3aaac525363859547967da630757e5c7 仅更正插件自有 icacls.exe 声明。freeze-f2a8496e3 的 knip、领域与原 43 文件定向复验见 05、07、08-f2-recheck。各文件一个 worker，保留先前声明的用例时限，框架默认用例上限 60 秒、清理 30 秒。按名回查的其他过滤项不计跳过。邮件 OAuth 16 过、发件箱 20 过、工作区 21 过、SSH 61 过 4 跳。Wiki 恢复发布原等待断言复验通过。08-audit 以逐文件用例身份叠加覆盖，4480 项仍有四项失败。

- win-f2-repair/f4-55 已确认文件头 BOM 被当成内容格式字符。复用 Frontmatter 解析结果，仅诊断时略过字节序标记，保留 YAML、正文、哈希与审批原字节。正文与元数据中的格式字符仍拒绝，2 过。
- f4-2 在首次启动隔离周期扫描，避免将“重开仍在排队的任务”和“扫描遇到已关闭任务取消派送”混为一例。重开后增加队列占用断言，恢复正常扫描后检查迟到回执和只发一次，通过。f4-49 两项 SSH 偏好通过。
- f4-28 延长含冷启动的 Windows 整例上限后，第二个 5 秒通知断言仍有一次读到空数组。仅在失败时记录状态的 timing 复验未复现，10.20 秒通过，原因未定。移除诊断，保留两处 5 秒等待。四个文件均待新候选复核。

**Windows 第三十四轮 · 2026-12-15**　产品版 c92d7edb8c980467d97a629773cdf7a74c384b8c。父分支 main 自 f6386bca6280a925ce92b61b24b890554b277136 起，用交回的 alignment-ui 检出和 alignment/validation-recheck 逐项合入上轮三项 C，按以下顺序，每项 P 为上项 M。核对暂存树、双亲和父分支快进，原件在 integration/windows-1214。仅测试和资料有后续差异，待整合验收。

- win-merge-unit-ui，M fa950e517578137490bbc632364d419add75e328，树 c4b4574ccedd4fb309dba118bb2444775c3df37f，终端 79 过、10 跳。CLI 与 HTTP MCP 重开核对同一工作树。
- win-merge-unit-legacy，M 733dfbbe021c5257699bce2922195be93643d694，树 63c7bb5f4e15c625703cabe36502faf456044791，数据库 13 过。Windows 模拟目录 W_OK 拒绝，文件只读、崩溃日志与临时库读权限实测。
- win-merge-unit-wiki，M fe77a59bb2dbc3deee94137417aefac5ddd7df13，树 eb4b51d21f7b84ae08bb215618bf0402baa47ebf。索引与笔记 76 过、2 跳。入口首轮 11 过、2 项旧拒绝码不符，目录策略 2 项在后台发布前即结束轮询。内核对不可验证链接和未登记副本统一 NOT_FOUND，保留拒绝，不向外透露目标，服务层仍核 PERMISSION_DENIED。沿用 durableWait 给 Windows 的异步投影留出提交时间。r2 两端拒绝及两条目录策略共 4 过。合并验证使用 60 秒默认用例、30 秒默认清理上限，单独声明的产品门槛另计。

**Windows 第三十三轮 · 2026-12-15**　回收 t1f7、t1f8、t1f9，待逐支整合 C 5ffd09a96c4ee7dfbc6f38e09c6e9ae05cc00d28、ac3f411f1c19cd451b3860765c890ed301c46887、de847c2ad90df809974ddda13df82ce99b9b621a。t1f7 报告指出知识可见性守卫先于笔记入口执行，待核对链接拒绝码。主树产品 c92d7edb8c980467d97a629773cdf7a74c384b8c，后续 a329d6e75c38d131f05e733454a7249ee67e3a62 为上游夹具与重放清单。

- win-f2-repair 的 git 先通过两端各 23 个操作及另两条对象校验。禁用插件超 5 秒，git-disabled 改框架上限 60 秒后 6.03 秒通过。Git for Windows 拒绝 os.devNull，沿用仓库 /dev/null。MCP 6、插件中心 8、任务状态 17 条通过，Web 两文件 33 过、3 跳。邮件原矩阵记录 IMAP 命令数 24→28，mail-matrix 原样 5/5，每端检查 48 个操作，IMAP 各 1 次 STORE，未复现首次差异，不以复跑归因。
- 上游 Git 用例改 USERPROFILE。官方 pwsh 7.7.1 单独解包核对，Windows detached 输出为空，改为非分离后读回原值。vendor-r2 为 182 过、2 跳。顺带补齐 4dbb37511 文档路径更新漏掉的 UPSTREAM.md 重放项，vendor-check-r2 与 vendor-dir-r2 通过。

**Windows 第三十二轮 · 2026-12-15**　产品 45ba23576558fa1359946f3199acea26cc269883，冻结 main 09b73372d61d17550f7e2d7858d428e861aad9e1，树 b7281a389e2f9b35f10ae12a9da59f6a5ce5079b。integration/windows-1214/freeze-09b73372d 保全 65 个本地、4 个远端分支和 4 个检出的清单及祖先关系。版本 0.0.5、结构、格式、lint、knip、类型、领域核验和构建通过，未推送。原件按序号分目录。

- 08-unit 的 Node 检查 83 项通过，Vitest 三 worker 首轮 IPC 关闭，8 个已报告文件保留，余下按 429 个文件的发现清单去重续跑，最后 120 个文件使用单 worker。progress.json 收齐 429，无重无漏。分批统计 4457 项中 4112 过、203 败、142 跳，另有任务状态文件收集错误。保留 Windows 超时及清理失败，按文件复验。09-vendor 的独立配置未继承 worker 上限，最高同时有八个文件在执行，9145 过、3 败、4 跳，仅作诊断，显式限制 3 后重新验收。
- t1f7、t1f8、t1f9 在上述冻结点分别接笔记与资料库、终端和工作树、自动化的 Windows 故障。我负责 Git for Windows 配置、MCP 与插件状态、反馈图标、IPv6 回环测试及上游测试。定向原件 win-f2-repair，独立回环探测能绑定 ::1，但连接返回 EACCES。计划合入后按影响补验，保留产品响应、发布与持久化阈值，暂不签收。

**Windows 第三十一轮 · 2026-12-14**　3036e175513b3576f2db5bb41e5a2cd947e68df1 的分栏、原生控件、动效与抽屉共 40 条通过，领域源码见 win-f1-dev，25 个发生状态 175 条边、450 个任务图转换和 520 次知识前缀检查，故障检出和重验通过。复用已交回的 alignment-ui 检出，独立分支 alignment/author-recheck 依次合入上轮三项 C。首项 P 为 3036e175513b3576f2db5bb41e5a2cd947e68df1，后项 P 即前项 M。均核对暂存树、双亲、父分支快进与祖先。原件均在 integration/windows-1214。

- win-merge-ui，M c7111ce8bcadb39bcc5983cdd42cd3447dc10e98，树 d4d05270f8738d32b684f58d483c440d8d548eac。首页 4 条通过。
- win-merge-wiki，M 8d16a8371bb19494956998b799598d7813007fc7，树 febbe641c5ef3bcd564bc69c8eead0231d0544fa。公共样式与导出并发追加，逐行保留双方具名入口和组件层。诊断、任务、收件与档案 7 文件 193 条通过。
- win-merge-legacy，M 45ba23576558fa1359946f3199acea26cc269883，树 850bf355ef45b29fd9890264cbced457f21afb0e。账本和首页合用数值变更动效，首轮漏删回调导致格式、lint 和前四文件收集失败；r2 整组 94 条通过，lint 检出 rail 与外观名冲突。改为 navigation-link，r3 的 18 条 SSH 及完整 lint 通过，132 条组件规范诊断归零。待新候选公共验收。

**Windows 第三十轮 · 2026-12-14**　6b6cd936e 为三个兄弟分支的共同父版本。UI t1dy 526089c621104b1fcb6ce3ba5ef46fba468d32c5，Wiki t1dz 0a994867934a7b169b64ceed3e5b6790defcbc0b，Legacy t1f0 f4bef86592854f6fdb9222b044b51ded9df8829b，均已检查交回范围与差异并回收临时终端。对应[派遣清单](../../../../../tools/herdr-core/2026-12-14-alignment-win/manifest.tsv)。领域脚本在 win-f1-dev 依据领域源码复核，尚不计公共验收。待独立集成树逐支合并、复核共享控件和动效及相关测试，再冻结主检出。

**Windows 第二十九轮 · 2026-12-14**　6b6cd936e7f9597d117e3b74cd8f9045a65c103d 修正盘符导入、隔离源副本、测试依赖与类型，处理样式硬编码、重复、归属及前缀。分包类型、knip、类名、归属与重复复核通过。首轮领域检查在 Windows 创建文件链接报 EPERM，已换用与 Tasks 同样的独立插件副本，验收仍需重跑。win-f1-authors 记录 132 个组件规范问题，停止全量验收，全部检出快进 6b6cd936e 后按首页、诊断与任务、插件控件分工，Lead 处理终端、侧栏和设置。记录见 Herdr Core 的 t1dy、t1dz、t1f0。待合并、新候选及集中验证。

**Windows 第二十八轮 · 2026-12-14**　[组合 03](evidences/03-sessions.md) 双仓和三栏实机通过。首次冻结 fdcf525f5652b46e52543274329728018a954c50，树 cfd2d4061f45bd723af1dd1134ca26ef645618bf，本地 64、远端 4、检出 4 均为祖先。集成原件 integration/windows-1214/freeze-fdcf525f5。版本、证据、格式通过，lint 8 处、knip 3 个脚本入口与 jsdom 声明、内核测试的地址类型、领域脚本 Windows 盘符导入失败。修订后重新冻结，按 validation.md 续验。

**Windows 第二十七轮 · 2026-12-14**　首屏解码 P 058345eff8235e0d3fe05ca6407224a4b4999c69、C e503883031ad4414aa60e85cda380a5f7c2ea045、M 765d1a4418f2577aa196c5aec1bb0feaf4f453e6，树 692a8b31f00bdd1a3b5424f66b0982754d407beb。核对父树、子树、合并树、双亲及快进。21 条单测、两处类型、边界通过，实机重连待复验。本批所有 HC 临时会话已结束，136 个额外检出临时样本已同路径保全和校验。1ef7293d5 的 Web 1280、H5 390、收件打断及 22 组布局比较均过判据，见 [V01](../process_2026-12-13-seven-integrated-verification/evidences/01-web.md) 与 [V02](../process_2026-12-13-seven-integrated-verification/evidences/02-traces.md)。待检出包含核对、集中套件与整合签收。

**Windows 第二十六轮 · 2026-12-14**　编辑器 P 51184af704a3f0cb57d539a2713396ce61d222ec，C 5d97039e4285784cddc31c0a27a8e4cd112f06f9，M 0dd3e8b39027b55696aa80fdaec2831dd89090b4，树 5ad98851393a26b0cd81c3d042c1e1dff17d3b8d。U09 P fcc486a8f394b7220339fb38369cd97d3e9feafe，C 82d80e66f5865859e2b0ba5c2be873871dd29660，M 69d882d422fc43e79ba4e881b48928987780e48a，树 aef8584a00d5b5d2db1bb3dfcf321a915aac532a。验双亲、树、快进与包含。菜单真实编辑器通过，切回逐栏检查待实测。0adf9d232 的触控表格 199/200/201 通过。Windows 临时成员均已回收。余项为 V01 宽度打断、切回终端、性能缺口及集中验收。

**Windows 第二十五轮 · 2026-12-14**　活动分栏 P c0b47056c1f73fb8ec8fb87be4dbc9951a949531，C 25ce02eeb4b99fc934a39ebc12d85e685690083d，M fc5b2635519d6e572f377794d5b9cf2bd602049e，树 23147cf7f7634c2182c5587e0e8a6a80d7e699a1。独立检出验树、双亲、包含及快进。画布 16/16、HomeCLI 类型通过。c0b47056c 的 UX12 H5 390 通过，Web 1280 跑到末尾但慢帧未达标。独立复算确认 P09 校准不能估算 G，待核实已展开引用菜单失效路径。下一步验分栏、动效和引用菜单，未冻结。

**Windows 第二十四轮 · 2026-12-14**　U09 诊断 P c8c2de27df1f201bac4161bb49e8337d73427f2，C 29680a4a76332a8725a05c3521e1fa94eb7cb19b，M bd2919602cbdbff75d31399430bcce9cd0223493，树 6c38c8b43def19855e3594c53fd36faf252f1809。V01 引用读取 P bd2919602cbdbff75d31399430bcce9cd0223493，C f03707e9ce88bb11a8ef441281565c8faba48f90，M f321d8e06b5a2f08dcd5be790a812bbf28b7797e，树 db748067e1d3936c6dac84b5d82dd8a6af117db6。各在独立检出核对双亲、树、快进与包含。档案 10/10、任务 89/89 通过。第三栏实测交集高为零，局部滚动后显示提示符，已派修。待测引用优化、P09 和集中验收。

**Windows 第二十三轮 · 2026-12-14**　候选准备 7350e4b347e0178d859a9d06f910ec309f4963aa，版本 0.0.4 → 0.0.5，35 个文件只改版本，sync-version --check 通过，未打标签。组合 01 知识更正和手动整理通过，组合 02 实测 a91ae144f 任务、2ec8ceabc 档案通过。知识、任务与档案的首轮错误和重试见 [01](evidences/01-knowledge.md)、[02](evidences/02-workbench.md)。V01 仍有索引与资源排队，U09 第三栏首屏待修，P09 的期限与资源不满足。待合入剩余工作、重新冻结并集中验收。

**Windows 第二十二轮 · 2026-12-14**　组合 01 的 P 5b41be61a543cf8cc210797f8a232e148f6173b3、C 1f0c19b5a7fe08ed60e5cc428921da7e3796247e、M 1f616dae286ce67b488b6ea0260e4f1be5d3b315，树 fd31c451d2e7f7d1e2b8192ba233ee61776e515c。组合 02 的 P 1f616dae286ce67b488b6ea0260e4f1be5d3b315、C 33e9d49b20478eb97270b2d746be4e4c8c9b7b78、M 2cdef183fce37450889fa45c98c9b0b2bc579aed，树 cafd1b69f8f1d3bc094159b722aa40c007ba30f7。两次独立合并核对树、双亲、差异、快进与包含关系。知识更正、联查、撤权 1/1。U09 双仓实测通过，第三栏空白。P01 九次业务正确但全部逾期。V01 浅色详情已跑完，账本读取超时。待顾问反馈及修正，未冻结。

**Windows 第二十一轮 · 2026-12-14**　U09 的 P 85ffb2cb9eb156b301d7c88abede67f2d4aee26c、C cc611e606bbb88caa41014d611eaed5648f326a6、M d6737354abb686ee6426100246ba03c230a569cc，树 76979c2486115e3d50d489b76eb813d917983330。P02 的 P d6737354abb686ee6426100246ba03c230a569cc、C 31a00490ed3fe1ccad2643e1d2fbda8542fd6136、M 4fea486576094d72b13605b66ed8817e9aa2b330，树 7c1d8ce8f102ffe9b7a677d9c19e5904da08c5ca。分别在独立检出合并，核对树、双亲、差异、快进与包含关系。U09 定向 71 项，P02 定向 11 项及相关包类型检查通过。组合 01、02 补用例。新的 V01 试验在富文本挂载后订阅引用索引，待验证。P01 重测登记超过起点，未冻结。

**Windows 第二十轮 · 2026-12-14**　P e6dbfdfc50d89243581f37464c8b38555465a6a1、C 5bb0210121738ab26f0127ed4f891e09332d9981、M b4563df9c9ae2d2b63faa6a8d3cc4548882b3a65，树 a6f96a7d019f57ad68e2722c9e77ef46f4a59c30。独立合并 P01 校准诊断，定向 4/4、列表 2 条，核对树、双亲、差异、快进与包含关系。U09 已定位缩列丢失光标行，待合入。V01 引擎取样显示引用索引在富文本下载时同步反复进行路径检查，另有账本导航双命中与退出超时。

**Windows 第十九轮 · 2026-12-14**　P b00313b4005051ede820bdbd749d28da2dc76581、C b615433a4c63f6b484c30a3f0b4686351382f1bd、M 5fb5fc24d1c64e742ef1178bb36fd3a6f1390199，树 fc7b689c303c7f7a1cee4bee8e58051736154080。独立合并 U09 诊断，列表 9 条，核对树、双亲、差异、快进与包含关系。U17 逐页更新了 276 组图像配对，双仓和分栏待复测。V01 在仅保留 Chromium trace 时首次详情仍超时，P01 的提醒和吞吐仍待定位。

**Windows 第十八轮 · 2026-12-14**　4d272f79478d16db0296b1aab830f57bfabcf4d0 的 P06 两端 2/2，首次可编辑阶段传输增加，V01 仍在等编辑器。撤销该预载，隔离双重跟踪的影响。U09 分栏、P01 混合链路分别由 t1dg、t1dh 排查。

**Windows 第十七轮 · 2026-12-14**　P bbe81976643666f10e5d11bdbeed311c365c9e5f、C 945bd75de706363e1c632b5fc566aa0c82671472、M f4900831ff70c518722b40ac720f3722b7b3f86b，树 5e2d5a76841b9b386fc4c38dfb3f1ec533da953d。独立合并 P06 取样工具，已核对树、双亲、差异、快进与包含关系。事件 3/3，浏览器两端校准 2/2。V01 详情标题反馈已出现，但 4 s 内编辑器尚未就绪，预载试验定向 84/84，成品待测。终端按顾问方案取证中，混合提醒待定位，未冻结。

**Windows 第十六轮 · 2026-12-14**　P eeb2bf676afdcff690b8ae58e85413e0d54b57b9、C 5680fe0e08e2f9b46f3d3f3856638ed354598daf、M 726b0308245687231fcaf4d9f7003e18c09737c6，树 c9f77b1b91c3a7f75e6ca47a92f2096329dd4ad3。独立合并后已核对树、双亲、差异、快进与包含关系。U09 60/60、类型与 Web 授权会话复测通过。U17 276 个入口已配图，尚需处理终端草稿、分栏首屏与内容差异。P01 混合校准未通过，P06 待整合，V01 首开编辑器超时，SSH 本次连接通过、系统存储写入报错，未冻结。

**Windows 第十五轮 · 2026-12-14**　P ccefc2bf47da2a4c74439bb8f0d78e0b48afb2ce、C fe0f768fd530ef470efe83c4e0908141346fe9a6、M b846a126ee978a9c8099fb5674f5bfb3b973acf7，树 8d9641f4bad5c102b10182328c0c544ff7ba21d2。第三批工作台在独立检出补 Windows 夹具后核对树、双亲、差异、快进与包含关系。U09 会话 4/4、交互 58/58，目标工作区首轮 18/21，四项定向复测通过，包类型通过，会话 E2E 列出 9 例待跑。U17 Web 首轮 16/17，已修笔记抽屉用例，桌面取证复测中。V01 浅色三次关闭慢帧占比均低于 5%，退出超时，整轮失败。P06 实机脚本已派单。未冻结。

**Windows 第十四轮 · 2026-12-14**　P 7151df64ce7954070fdbce2a1f68e2345144f9af、C 5f2d96b32ef120fe127e9fe899bc3eb2d693c194、M 426d558162971a7dabf133595460997606e1aeaf，树 399aec4ce2537b8da664fde0bc22175c06c67ca6。第四批 Wiki 独立合并，已核树、双亲、差异、快进与包含关系，Windows 取样 4/4，知识脚本列出 14 例待执行。W08 时间线 10/10，P07 审计 6/6，P08 真机终端 1/1。主线 620535ef8 构建通过，U17 浏览器采集中，U09、V01 待验，P09 容量未定。未冻结。

**Windows 第十三轮 · 2026-12-14**　P bdcea683f4a03cc3d4098579c845e4b0e6b1cf65、C 04a26e31ec3b481db6d6a648aeadff6c4d858329、M 43220654da9ba424a61c8a00a30487777772c2cd，树 be28a1cfa66581c7d0c4c708d43ce976ce8d4b5b。第二批工作台独立合并后核对树、双亲、git diff --check、快进和包含关系。U04、09、10、14 定向与 notes、ssh、homecli 包类型通过，关闭标签测试的错误点击已订正并保留首轮记录。W08 时间线复测中，U17 五组产品采集脚本尚待全部整合和实测。终端未读完成及 Windows 性能取样已派发。未冻结。

**Windows 第十二轮 · 2026-12-14**　P a7d1ae65c77a23af8b700380354cf72e3742b0d1、C bca68c3e13a742d0dea4b20775ea6b038aa88ab0、M bdcea683f4a03cc3d4098579c845e4b0e6b1cf65，树 b30d4b0741451f829f709bf6858e285d816550e3。独立检出完成 [Wiki 三次整合](../feature_2026-12-12-markdown-wiki-memory/evidences/04-recall.md)，核过双亲、树、git diff --check、主线快进与祖先关系。补读、CLI 与 MCP 定向通过，两处首轮异常已修复复测。[P02](../refactor_2026-12-08-whole-system-performance/evidences/02-scoped-search.md) 四轮正确性一致，低可见比例减工作量，全可见耗时未定。UI 第二批已无冲突合并待验，P7 的知识、收件和终端场景用例在办。W08 完整时间线、V01 和产品实测待跑。未冻结。

**Windows 第十一轮 · 2026-12-14**　主线已整合 Wiki 第二批，P bdffb2fb4e8fd6966de5d393f6ccc3cc2ff7d69b、C fdcbfdca8df8f9020139eb959a0a52976779a01f、M d4f07317f1e868389a3da79e78b957e9f0fb00a8，树 cf1facfb29f2e693b74ad9082988571146adec08。独立检出合并，核对双亲、树、git diff --check、主线快进和祖先关系。整理记录沿用新版契约，徽标与审核队列共用待审筛选。[W08](../feature_2026-12-12-markdown-wiki-memory/evidences/08-automation.md) 的组件和类型已验证，仍需复测提交凭证。U09、10、14、档案改名与 W04、05 用途链待整合；[U17](../feature_2026-12-12-workbench-ui-ux/evidences/17-integration.md) 已固定 276 项设计参考，待产品比对。P02 对照和 V01 焦点试验进行中，未冻结。

**Windows 第十轮 · 2026-12-14**　主线 27415998a 加在办改动。U04、06、08、15 修补定向分别通过 16、17、6、19 项，详见对应报告。U09、10、14 第二批 380e45f84 待验，档案子目录与改名在办。Wiki 分支 096baa086 将批次证据随结果写入，W08 正复测，另有[检索独立审查](../feature_2026-12-12-markdown-wiki-memory/review.md)七项在办。P02 原生解析试验未见收益，继续规则匹配对照。U17 按原型指纹采集参考，不将参考当作产品签收。候选未冻结。

**Windows 第九轮 · 2026-12-14**　工作台首批 P = e15f665e988c6c0db55c2161aafb906b22c41428，C = b3fd5b9e9a2a9c34205699d5372f35deb769946a，M = e4fd51990244d54d36fb012bc2f70ff38b4ffe06，树 7ddd34fca9724fbe2e1a7f13617d097a07d86dca。独立检出验证双亲及树后 main 快进，原件 integration/windows-1214/merge-ui/。三处冲突按[笔记集成检查](../feature_2026-12-12-workbench-ui-ux/evidences/04-notes.md)处理。[两批 UI 复核](../feature_2026-12-12-workbench-ui-ux/review.md)尚有缺口，待二次实施。Wiki 48a08dd6e 已修正同根续读、续批、取消和导航，见 [W06](../feature_2026-12-12-markdown-wiki-memory/evidences/06-extraction.md)、[W07](../feature_2026-12-12-markdown-wiki-memory/evidences/07-consolidation.md)。W08 待合并，P02 采集分段数据。待继续实测、整合、逐项验收及交付，产品未冻结。

**Windows 第八轮 · 2026-12-14**　Wiki 第一批 P = af60af73b4b29ca1bd0415c169244efb4df9bda8，C = f7aa7883b9cfab15f441a2b727e968b01eb9972b，M = 779234150b8dc8bad4f0a73f16467cd399dca816，树 056fcc6780c094dec10b0699677795a8189d48e9。已核对双亲、树和 main 包含关系。唯一冲突在性能 validation.md，保留主线目录层级并切换 local-search.spec.ts。已检查打包探针、归属说明、忽略和 Vault 合并，定向初验见 [W01](../feature_2026-12-12-markdown-wiki-memory/evidences/01-local-search.md)，原件 integration/windows-1214/merge-wiki/。未冻结。[独立复核](../feature_2026-12-12-markdown-wiki-memory/review.md)提出 W06–08 八项，第二批修正与调度测试并行。U15、U16 单测已交回，UI b3fd5b9e9 准备合入。P02 正采样，P05 仅有[计算对照](../refactor_2026-12-08-whole-system-performance/evidences/05-task-graph.md)。组合票、逐页核对、整仓验收及发布仍待做。

**Windows 第七轮 · 2026-12-14**　主检出 4ac1b4302，Wiki f7aa7883b 目录和复跑检查见 [W07](../feature_2026-12-12-markdown-wiki-memory/evidences/07-consolidation.md)，准备在独立集成检出核对主线与 Wiki。UI 12054126f 及之前 [U08](../feature_2026-12-12-workbench-ui-ux/evidences/08-mail.md)、[U11](../feature_2026-12-12-workbench-ui-ux/evidences/11-automations.md)、[U12](../feature_2026-12-12-workbench-ui-ux/evidences/12-capabilities.md)、[U13](../feature_2026-12-12-workbench-ui-ux/evidences/13-safe.md) 定向分别通过 45、47、18、22 项。U15、U16 派发，P05 正核对图算法。未冻结，待成员余项、真实入口、独立审查、整合及验收。

**Windows 第六轮 · 2026-12-14**　主检出 39247e266，未冻结。[V01](../process_2026-12-13-seven-integrated-verification/evidences/01-web.md) 两主题重现任务详情关闭掉帧，等外壳整合后复测。[U06](../feature_2026-12-12-workbench-ui-ux/evidences/06-inbox.md) 定位 Windows 替换和大小写问题，修补同步 UI be9de2e60、Wiki f5d5b6ce4。U07 定向 27 项通过，U08、U11 首验发现邮件清单和只读夹具差异。U12、U13 在办，接续 U15、U16。[W09](../feature_2026-12-12-markdown-wiki-memory/evidences/09-lexical-reuse.md) 定向 33 项通过，W07、W08 已交付分批工作与归档时钟，待补导航和调度验收。组合票、整体性能、全量验收及发布尚未完成。

**Windows 第五轮 · 2026-12-14**　主检出 3e0f2ce24，未冻结。Wiki 7bc562802 的 [W06](../feature_2026-12-12-markdown-wiki-memory/evidences/06-extraction.md) 已有分段提取回执，继续 W07 与 W08。W04 排序同分对照待核。UI 48686e836 的 [U06](../feature_2026-12-12-workbench-ui-ux/evidences/06-inbox.md) 收件服务和档案定向通过，Windows 域入口的替换仍间歇失败，转顾问。U07 与 W09 在实施。Electron 44.9.1 的 Chromium 152.0.7977.167 已核对。V01 的 Windows 基线、性能对照、集成及审查均未结束。

**Windows 第三轮 · 2026-12-14**　主线 5aea7ffc9，尚未冻结。[W03](../feature_2026-12-12-markdown-wiki-memory/evidences/03-wiki-pages.md) 在 831d9cc7a 完成发布与引擎两个文件各 9/9。[U05](../feature_2026-12-12-workbench-ui-ux/evidences/05-tasks.md) 重跑 15/15。[U04](../feature_2026-12-12-workbench-ui-ux/evidences/04-notes.md)、[U10](../feature_2026-12-12-workbench-ui-ux/evidences/10-remote.md) 已交回，正在验证。U06 与 W04 后端已派发，Lead 同步命令行及 MCP 接入，待按契约 2 联调 U04 并复核 W05。性能对照、完整入口、独立审查与组合票仍未闭合。

**Windows 第四轮 · 2026-12-14**　主检出安装锁定依赖完成。[P03](../refactor_2026-12-08-whole-system-performance/evidences/03-vault-watch-receipts.md) 在 Windows 分状态重测 8 MiB，80 轮样本中仅有效回执分类观察到耗时缩短。其他指标不计正收益。[W04](../feature_2026-12-12-markdown-wiki-memory/evidences/04-recall.md) 已交回契约 2、CLI/MCP、导航和联查，[W05](../feature_2026-12-12-markdown-wiki-memory/evidences/05-governance.md) 三文件 10/10。U04 笔记定向 182/182，U10 远程 35/35。U06 已交回目录冲突和来源写入，U07 与 W04 工作台派发。W06 正在核对长会话跨批进度。待整合前端、引擎、入口及版本，原失败和受限项不结转为通过，仍未冻结候选。

**Windows 接续 · 2026-12-14**　主检出起点 `4dbb3751167ea211db97ef47a44820f004ce897c` 与远端一致，工作树干净。已保存[本地 61 个分支和远端 4 个分支](source/windows-start.tsv)。`alignment/integration@f31bb5925` 已在主线历史中，仍保留作性能对照。已在 `temp/skills-hub/worktree/` 恢复 `alignment-wiki@782b4baba` 和 `alignment-ui@322fd662b` 两个检出，直接父分支为 main。合并前还要核对本机旧分支中改写过提交历史的补丁。

已复核 P7 全部 63 份文件及[换机包](source/pause-20261214.zip)的 115 项校验和。Windows 执行原件位于 `temp/skills-hub/dev/2026-12-13-program-system-alignment/integration/windows-1214/`。[本机派遣](../../../../../tools/herdr-core/2026-12-14-alignment-win/manifest.tsv)从 U03 首页交互开始。Lead 先在 Wiki 原分支复现 W03 的外删和人工保存三例，再检查 W05 授权与遗忘。未冻结候选，尚无新增签收。用户本次指定本机仅验证 Windows，其他平台交 CI/CD，授权通过验收后推送并发布补丁版本。

**分支复核**　[旧提交对应表](source/windows-legacy.tsv)列出 137 个仅在旧分支历史可达的提交。其中 108 个稳定 patch-id 一致，24 个同主题提交有改写，两个文件会话提交合并至 `0d279330e`，邮件缓存暂存及其两个辅助提交对应 `dcf1848a2`。该表只定位审查对象，合并仍须逐支证明包含关系。保留原 `refs/stash`。U09 由同一 UI 检出中的独立执行者复核会话和历史，和 U03 分文件提交。

**Windows 第一轮**　UI 检出到 302bf77c635ac050c75e6536e0d4b46298bf0a6f。[首页](../feature_2026-12-12-workbench-ui-ux/evidences/03-home.md) 31 项、[终端](../feature_2026-12-12-workbench-ui-ux/evidences/09-terminal.md) 103 项定向单测经修正后通过，真实交互与独立复核待做。U05、U14 已派发。[W03](../feature_2026-12-12-markdown-wiki-memory/evidences/03-wiki-pages.md) 三例分别通过，六来源登记仍需连跑复核。接着处理 W05 并核对各票的未交项。成员票尚未签收。

**Windows 第二轮**　UI 检出到 dec2140225f694db4b942df912fc0a4daed8f47b。[任务](../feature_2026-12-12-workbench-ui-ux/evidences/05-tasks.md)、[版本](../feature_2026-12-12-workbench-ui-ux/evidences/14-versioning.md)已交回，等待定向验证。U04 和 U10 分别接续。Wiki 整文件 4/9，另有编译占用、修订诊断、备份版本冲突待查。P03 分状态计划和驱动已落地。49 个旧头与[归档](../feature_2026-11-19-huhu-issues-3-10/branch-cleanup-2026-11-23.md)分支名和完整 SHA 一致，直接集成线 4d86c84bc、4ae7e7e40、d056eb638 先后已进 main。准备在独立检出 alignment/legacy 逐支保全曾经改写的同源历史，要求每轮树与当前集成线完全一致。UI 与 Wiki 活跃代码另行正常集成。

**历史归并**　主树已从 7b50e3bc55fc2cefcfa8e449d254c6864f2dcf8a 快进至 0a3bd28aac9ea99d1342b39d900b8fdea4746972。[逐支记录](source/windows-merged-legacy.tsv)中的 49 个旧头与归档完全匹配。核验 137 项对应提交已在已验收集成线的后继 main，按拓扑从含其他分支的头开始，在独立检出合入 46 个旧头并直接证明另 3 个已包含。仅对这些已重做并归档的历史使用 ours 策略，每次复核双亲顺序、暂存和提交树 fd51e04b6c5b84d4aae88bd5b50932d9a9ae2cbb 不变，归并后仅 alignment/ui、alignment/wiki 未进入 main。原件 merge-archived.cjs 与日志在开工目录。第四检出 alignment-legacy 干净，留给后续集成。U14 单测 22/22，U05 首轮一项分组测试待复核。W03 五项复验进行中。

## 上一主机进度

**当前接续点 · 2026-12-13 已启动**　开工时主检出干净，本地和远端仅有 `main@429675fd3cbb01436078e01055377609d304f8d3`。已核对 [P7 确认稿](../feature_2026-12-12-workbench-ui-ux/prototype-review.md#用户反馈与决定) 63 份资源，指纹 `e4c2e1970ba2`。本地主检出首项修复为 `c7c9813e7f0bef78c4ffaa98d560f607449a9ef9`，未推送。尚未冻结产品候选，成员与组合票均未签收。

**已保全**　[Web 1280 首轮与四轮复跑](../process_2026-12-13-seven-integrated-verification/evidences/01-web.md)、[原实包、首次超时和重跑](../process_2026-12-13-seven-integrated-verification/evidences/02-traces.md)、[开工版本和依赖](../refactor_2026-12-08-whole-system-performance/evidences/01-baseline-and-invariants.md)。已重建桌面、Web 和 CLI。万篇原样严格测试 1/1 通过，树可用 4,236 ms。

**进行中**　[Core 派发](../../../../../tools/herdr-core/2026-12-13-alignment/topic.md)按[清单](../../../../../tools/herdr-core/2026-12-13-alignment/manifest.tsv)接续。改前构建保存在开工原件的 build/prechange.tar。P01 在主检出增加万篇、混合负载和空回执测量。两个源码检出均从开工 SHA 分出，直接父分支均为 main。仓库根下 `temp/skills-hub/worktree/alignment-wiki` 的 `alignment/wiki` 承接 W01、02、03、05。`temp/skills-hub/worktree/alignment-ui` 的 `alignment/ui` 承接 U01 控件和提交图、[U02 外壳](../feature_2026-12-12-workbench-ui-ux/evidences/02-shell.md)、U03 首页、[U09 工作区](../feature_2026-12-12-workbench-ui-ux/evidences/09-terminal.md)。[U01 读取与比较组件](../feature_2026-12-12-workbench-ui-ux/evidences/01-controls.md)已交回，待接入和实测。[W01](../feature_2026-12-12-markdown-wiki-memory/evidences/01-local-search.md) 和 [W02 源码](../feature_2026-12-12-markdown-wiki-memory/evidences/02-distribution.md)已在 `eb7a359f0` 生成声明并提交，检索单测 22/22、3/3。W01 正跟进独立审查提出的遗忘索引风险。[W03 源码](../feature_2026-12-12-markdown-wiki-memory/evidences/03-wiki-pages.md)已交回。

**局部候选**　主树 `d812019323bda1e698de805c634aa1e31745e83e` 含 [P03 回执改动和数据](../refactor_2026-12-08-whole-system-performance/evidences/03-vault-watch-receipts.md)，需排查 8 MiB 反例。`temp/skills-hub/worktree/alignment-integration` 为 `alignment/integration@f31bb5925`，直接父分支 main，先作独立对照，后续推进到集成基线。当前四个检出已满。UI 至 `ee0d219e1`，U01 四项反例已修复，U02 单测 64/64，U09 六项失败修正后复测 50/50，仍需核对独立审查项。Wiki 至 `de0d9aeef`，叠加 [W05](../feature_2026-12-12-markdown-wiki-memory/evidences/05-governance.md) 初版后有 8 项 Wiki 失败，需分离复核。均未集成。独立审查见各票报告。

**首轮实测**　SSH 工作区首次列表竞态已复现，修复后单测 52/52、桌面回归 1/1 通过。实包仍需复验。Web 1280 暗色收件缩窄慢帧 9.89%，未达标。旧轨迹复算完毕，94 对中 69 对有成本增加。万篇采样校正了 Markdown 转义预期，固定前序的编辑延迟为 16.3 ms，超预算须保留。V01 双主题选择诊断 1/1 通过，旧预选故障未复现。原始失败和条件跳过已按 [V03](../process_2026-12-13-seven-integrated-verification/evidences/03-acceptance.md) 回读。

**下一步**　Lead 复核 P01 对照样本、跟进 V01 布局和 [P02 受限路径优化](../refactor_2026-12-08-whole-system-performance/evidences/02-scoped-search.md)。两轮各 252 条正确，半数可见宽词平均 283.425 ms。万篇五对中第 5 对前序出现无法确认退出，缺失 1 次。[U03 首批](../feature_2026-12-12-workbench-ui-ux/evidences/03-home.md)已交回。W03 核对删除、人工时间与分段证据修订。候选改变后按影响重取等价基线。

[启动 Goal](goal.md) · [用户请求](source/request.md) · [跨模块行为](spec.md) · [先后顺序与写入分工](plan.md) · [旧失败、跳过及最终验收](validation.md)

## 成员与终点

| 代号 | 既有 Change | 交付给整批的结果 | 当前状态 |
| --- | --- | --- | --- |
| U | [工作台 UI/UX](../feature_2026-12-12-workbench-ui-ux/plan.md) · [规格](../feature_2026-12-12-workbench-ui-ux/spec.md) | 17 票。统一布局、输入、动效和返回。U17 对照确认范围，覆盖 J01–J20、M01–M05。 | P7 延续 23 组 276 个场景，沿用[D21 主题配色](../feature_2026-12-12-workbench-ui-ux/decisions.md#d21-侧栏和按钮跟随主题)，更新[提交图、会话返回与档案目录](../feature_2026-12-12-workbench-ui-ux/prototype/README.md#从四张反馈图开始)。全部已确认，U01 实施中。 |
| W | [Markdown Wiki 与记忆](../feature_2026-12-12-markdown-wiki-memory/plan.md) · [规格](../feature_2026-12-12-markdown-wiki-memory/spec.md) | 9 票。保留通用全文，撤向量，交付按授权读写、增量检索和定时归档。按 S8 A–H 验收。 | 01、02、03 无票据前置。W05 实施中，W01、02、03 已交回源码，待修复审查问题及联验。 |
| P | [全系统性能 #30](../refactor_2026-12-08-whole-system-performance/plan.md) · [规格](../refactor_2026-12-08-whole-system-performance/spec.md) | 9 票。逐旅程取证，P09 在同预算、同功能下核算整体容量 G、资源和回归。 | 现有研究可复用。A/B 未冻结，不能承诺提速倍数。 |
| V | [七项复杂验证](../process_2026-12-13-seven-integrated-verification/plan.md) · [判据](../process_2026-12-13-seven-integrated-verification/spec.md) | 3 票。定位 Web 动效与收件选择、复核布局成本与实包超时，V03 对账历史验证和新候选。 | 原实现已合入本次检出。旧失败仍待追因和复验。 |

共 38 张原票，保持原编号和唯一报告。本 Change 只新增[四张组合票](plan.md#组合验收票)。[旧七项批次](../process_2026-12-05-program-issues-21-24-25/evidence.md)的 61 张开发票已经归档，遗留验证由 V 承接。[#29](../../rejected/feature_2026-12-07-issue-29-personal-bot-pi-native/brief.md)已拒绝，不纳入。

## 调度与收尾

Lead 统一管理[本机资源](../../../../../../../AGENTS.md)。验证名额由 Lead 串行调度。启动前用 `hc ls --all`、进程、`git worktree list --porcelain`、内存与逐级 cgroup、各卷空间和 inode 复测。含主检出最多 4 个工作树，含 Lead 最多 7 个会话，逐一放行。同机验证和重任务共一个名额。创建检出、启动会话和定向单测需至少 12 GiB 可用内存，重任务需 20 GiB，各级有限 cgroup 也须满足。相关卷预计写入后仍需空余至少 40 GiB，空间使用率 ≤85%，inode 使用率 ≤90%。运行中低于 6 GiB、出现 OOM 或磁盘越线时停止本任务重负载并保留现场。

最终由 Lead 在同一候选集中验收。每张票有实际结果或确认阻塞后，在所属 Change 的 `evidences/` 写同名报告，重试更新原报告。原件分别留 `temp/skills-hub/dev/<change-id>/tasks/<票名去扩展名>/<run-id>/` 或 `temp/skills-hub/dev/<change-id>/integration/<run-id>/`，共用运行只存一份。失败、跳过、不可比、未运行与豁免分开写。各成员达到自己的终点才写根报告，整批再按[组合 04](tasks/04-acceptance.md)汇总。本次按[用户要求](source/request.md#2026-12-13-原型确认与交付要求)提交并推送文档与原型。Goal 启动后按[宿主机范围](validation.md#本批测试范围)验收，将所有 worktree 成果和分支[合回 `main`](goal.md#合并与分支收尾)，最终本地和远端仅保留同步的 `main`。发行打包由 CI/CD 负责，打标签、公开发布和部署另行授权。

## 后续迭代目标

按 [Goal](goal.md#启动与恢复) 和本页顶部的接续点继续，最终按[组合 04](tasks/04-acceptance.md)核实整批交付。

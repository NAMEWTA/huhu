# 工作台开发交接

## 2026-12-28 13:57 · 目录中途替换与时间预览

整合和干净验收检出到 `5922b0981`，旧端 `81ed9dc1d`。`85716cffd` 桌面、Web、样式、源码规模与内核、工作台、测试项目类型通过。大库打开后 20 次输入均收到，但最终文本未能按时读回。`cffaf924d` 的笔记整目录 857 过、1 败、2 跳过，单文件通过，仍需整目录复验。详见 [A19](../2026-12-22-product-perfection-overhaul/evidences/19-flagship-notes-tasks-automations-polish-and-split.md)。

`a0deda983` 保持读取顺序和写目标解析。`5922b0981` 将预览更新限定在当前滑尺。定向单测共 73/73，保留首败和修复，见[独立复审](review.md)。w400-arc 的 31 次按住、松手和零计划核对全过，但预览都晚于首帧。19:03 另作保存重开。干净复验以 404 批次逐项核对。A12、A14、A18、A19、A20、A23、A24 和 B 的矩阵尚未签收。未推动主线、版本或发行。

## 2026-12-28 13:17 · 入口实取与大库回读

整合线到 `025bfa988`，独立验收检出 `cffaf924d`，旧端保留 `81ed9dc1d`。`639cf5c36` 图谱和回执两卷复验见[图谱记录](evidence.md#两卷图谱与双资料库复验)。E2 比对见 A12、A19 和 A20。热读与输入达标，非空受限检索、最长监听阻塞和 SFTP 首屏仍超标。A20 第二项已重开。导入取消无残留，首轮慢样本保留。

`14a6b8eaa` 持久库故障回归 50/50。`cffaf924d` 切库和导览等 13/13，实取双宿主构建对照见 A14，仍超预算。`025bfa988` 去掉重复类型后需复验规模和类型。plnotes-395 在隔离检出串行复验笔记整目录，下一步回读首败及大库两轮可见性。A18、A23、A24 和三份 Change 终验未完成，不推送或打标。其他在途 Change、共享历史、标签与 stash 保留。

## 2026-12-28 12:36 · Windows 解包目录与监听修订

`f6a692e08` 的 A22 显式范围 2/2，图谱边界与撤权 5/5。长旅程在 D 卷冲突确认超时，C 卷取消暂存未等到回执。相同构建的 Windows x64 解包目录 5/5，ASAR 投影与 CSS 检查通过。清单夹具误用 Node 的执行失败，原提交改用 Vitest 后 75/75。详见[实际构建](evidence.md#真实构建和操作回读)和 A23。

`a4c391594` 补跨批删除，八个文件 70 过、3 跳过。`639cf5c36` 增加暂存、取消暂存请求和 Windows 第二客户端分段计时。干净检出已通过桌面和 Web 构建、源码规模、Vault 与根测试项目类型，按 w391-g1、g1c、scopegit、refs 重跑。继续核对 K12、CLI、A12 同口径 E2、A19 整个笔记目录。A14 和 A18 仍有预算超额。A23 未作全量，A24 未冻结，未追加远端工作流。

## 2026-12-28 12:17 · 图谱、资料库和任务组合

`75c7f1b82` 的组合结果详见[逐组复核](evidence.md#组合旅程复核)。含先前四区与看板在内，60 项里 56 过、4 败，0 跳过、0 重试。四处首败均在 Git 界面操作途中。万文件、万条图谱已核实际滚动与命中。热轮成本另算。此前主线 CI 和其他平台未重跑。

`cf57db5b0` 仅对本次实际配置的布尔键启动 Git。`2210561ab` 对一次纯推送的每个阶段分别校验完整历史。两项改动都有真实首败，四组定向 57 过、35 项未选。九个改动文件格式与 lint 通过。`f6a692e08` 在正向旅程中先确认本次请求的结果。验收检出重建桌面与 Web 及 versioning 类型通过，继续核对 type388-tests、size388、w388-g1、scopegit、refs。整合线和旧端都保留，账务所 Change 不纳入本次提交。

A12 的大批监听和受限热查询、A14 入口预算、A18 交互、A19 笔记目录、A23 和 A24 尚未闭合。不得将定向通过作为两轮主线、正式版本和制品的验收依据。

## 2026-12-28 11:54 · 生产入口与跨功能复验

Windows 主检出和验收检出均已到 `75c7f1b82`。旧端保留 `81ed9dc1d`。11:53 再取全部远端分支和标签，两个分支头无变化，整合线两端各含登记提交 836/836，主线两端各含 396/836。三个检出均无本编排的 source 或 reproduction 目录。其他 Change、标签和 stash 保持原样。

- A21 三目录 549/549 及插件中心 23/23。A19 笔记目录 857 过、1 败、2 跳过，`943b9a174` 收窄 CLI 启动依赖后原失败定向通过两次，仍须复验目录。显式 F11 的首败和 `28c4c815c` 三档复测见 A19。
- `c9723f7d0` 延迟 SSH 桌面启动，保留启动态选择与停止后失效边界。`28c4c815c` 桌面与 Web 构建、CSS、H10.2 与双端请求观察通过，禁用插件独占均为 0。入口总量仍超预算。A12 监听和受限热查询、A18 交互也未达标。
- `75c7f1b82` 只更新六个 E2E 文件。w384-zoom、storage、combo4 共 8/8。继续按序检查 w384-g1 和 w385 系列的最终状态与逐例回读。实际数字见[台账](evidence.md)及各同名报告。不得把分项通过合并为 A24。尚未推送、升版、打标签或发行。

## 2026-12-28 11:26 · 插件目录复验与启动路径

整合线 `1796c47db`，独立验收检出 `47780cfab`，旧样本 `81ed9dc1d`。11:25 Git 远端直接回读只有 main 和整合线，23 个远端标签对象均与本地对应标签一致。此前几次 TLS 失败。主线原 CI [51878149489](https://github.com/NAMEWTA/huhu/actions/runs/51878149489) 仍为失败，没有新推送和工作流。继续保留原有 stash 及其他 Change。

- pl379 系列用 Windows 独立桌面，干净检出逐目录 `pnpm exec vitest run plugins/<插件>/ --maxWorkers=1 --no-file-parallelism`。mail 219/219、tasks 701 通过和 2 跳过、automations 205/205，进程均退出 0。任务中的 F11 需要显式启用，TW6 仅 POSIX。三组 stderr 有 React act 警告。notes 出现 knowledge-context-client 的 HUHU_CLI_UNAVAILABLE。以最终日志核对齐全范围和失败位置，按序继续 safe、ledger。
- A14 在整合检出复用 deferredUi 及现有插件事件代次。防止旧工作区读取在插件停用、策略变化或切库后发起连接，保留“下次启动生效”。A19 继续核对真实 CLI 子进程的依赖、超时与 MCP 会话。先检查 u381 和 pl381-f11，再检查 u382-deps-red。未提交的测试及实现均不得作为候选证据。

## 2026-12-28 10:59 · 召回、同步和邮件回调

本机整合产品与独立验收检出为 `47780cfab2f4deb5ee9f1ad7f4d18f8abe357372`。远端 10:37 重取成功。仍只有 main、整合线，分别为 e39ebed98、546575934。836 项合并链无异常，双方 main 仍缺 440 项。保留独立的 accounting-firm-books 在途工作及原标签、stash。未推送或启动新工作流。

1. [A10](../2026-12-22-product-perfection-overhaul/evidences/10-engine-vault-and-transport-hardening.md) 新建父目录身份与崩溃恢复 114/114，[A12](../2026-12-22-product-perfection-overhaul/evidences/12-restricted-search-bm25-and-read-models.md) 标签与首建 31/31。含外来暂存文件保护和跨线程有序结果。运行数据仍需 E1、E2 原驱动核对。
2. [A19](../2026-12-22-product-perfection-overhaul/evidences/19-flagship-notes-tasks-automations-polish-and-split.md) 任务图、提醒、HTTP MCP、F11、召回、W09 热查、CLI 和 MCP、Wiki 手工确认均已定向复核。[A21](../2026-12-22-product-perfection-overhaul/evidences/21-daily-plugins-mail-ledger-safe-plugins-center.md) 已复现并修正禁用端口和取消重绑，跨设备账号、OAuth、插件中心定向通过。按 pl379 的 mail、tasks、automations、notes、safe、ledger 顺序串行复核完整目录。需读取 .gate.jsonl 最后一行及原日志，断言全过但进程超时也按失败。
3. [A23](../2026-12-22-product-perfection-overhaul/evidences/23-repo-gates-ts-coverage-and-ci-sharding.md) 主线 CI 旧首败位置、本轮源码规模与类型首败已定向通过。A12、A14、A18 仍有性能和真实宿主缺口。B 的 15 票及五组组合、全仓终验、两轮主线、知识、单次补丁和回收均待办。

## 2026-12-28 10:14 · 插件验收首轮

本地整合线 `8193e384e`，10:09 远端复核无变化。验收检出 `a81263c06`。依次查看 [A19](../2026-12-22-product-perfection-overhaul/evidences/19-flagship-notes-tasks-automations-polish-and-split.md) 和 [A21](../2026-12-22-product-perfection-overhaul/evidences/21-daily-plugins-mail-ledger-safe-plugins-center.md) 的 pl358 首败及复验范围。自动化、保险箱、账本完整目录通过。任务有 1 项断言失败、2 项超时、2 项跳过。邮件进程超时。笔记目录仍在本机串行验收，已发现工作台同步预览确认与工作台专有能力清单两处旧断言。下次按日志终态回读，任何一个用例未收齐都不能签收全组。主线旧 CI 的作业与错误见 [A23](../2026-12-22-product-perfection-overhaul/evidences/23-repo-gates-ts-coverage-and-ci-sharding.md)。未触发新工作流。

## 2026-12-28 09:50 · 按需导入、索引与引擎计时

整合线和验收检出 `a81263c060887cfedef3b13bac8c912b24f9d395`。两个验收检出使用 Windows 的 core.symlinks=false，旧端为 81ed9dc1d。09:40 远端 main 与整合线各在 e39ebed98、546575934，未推送新内容。主检出另有独立的 2026-12-28-accounting-firm-books 在途工作，保持原样。

- [A12](../2026-12-22-product-perfection-overhaul/evidences/12-restricted-search-bm25-and-read-models.md) 暂扣改名和首建事务已复验。正式监听无丢失或重复，心跳间隔超限。保留受限检索的真实物理路径复核。
- [A14](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md) 按需加载导入，关窗和真实坏包重试已核对。E1 六次成功，三档恢复均超时限。引擎首次安装技能耗时另列。首页 CSS 与直达笔记的资源仍超标。
- [A23](../2026-12-22-product-perfection-overhaul/evidences/23-repo-gates-ts-coverage-and-ci-sharding.md) 恢复原行数上限，资料库与根测试项目类型复验通过。按 pl358 各插件日志续核 A19、A21。待 A12、A14、A18 性能和真实宿主、B 各票和组合矩阵、A23、A24 同提交整批验收。未进行主线合并、知识交付、版本和发布。

## 2026-12-28 09:04 · 严格类型与真实跨窗口

验收检出 `aadc16aa4f01d59bce7e759c5895b05a74c0ee19`。工作台、编辑器类型检查首败分别在测试的编译目标和项目归属，已修复并通过原命令。S 口径原始超限文件 28/28 见 [A23](../2026-12-22-product-perfection-overhaul/evidences/23-repo-gates-ts-coverage-and-ci-sharding.md)。桌面、独立 Web 构建通过，样式冲突为零。Windows 独立桌面实测 [B07](../2026-12-22-git-graph-and-vault-files/evidences/07-display-ignore.md) 与组合 2 共 2/2，编辑器六项 6/6。A12 原生突发诊断 d328-watch 的通知、检索均 2000/2000，最长心跳间隔 840.046 ms 超标。

A14 三档 E1 共 6/6，恢复就绪分别为 8586.0、13058.1、18137.3 ms。四入口实取 1/1，Home CSS 161378 字节，直达 Notes JS gzip 1309896 字节、CSS 432689 字节。E3 两端各 16/16，单轮 INP 112 和 64 ms。A12 现场 d336-watch 发现一个暂扣文件的后续事件使 637 个新文件全部回到同步观察。先修该项，再回到启动索引重复工作。A12、A14、A18 性能和同版完整验证仍待处理。未推送、打标签或发版。

## 2026-12-28 08:49 · 原生监听顺序、首页和打开笔记

整合检出及分离验收检出均为 `989f9aac99e623daf6a48b9b7ced43a48e1184cb`。08:32 刷新远端仍只有 main 和整合线，全表 836 个头的实际父链无偏差。main 两端各含 396 个，整合线两端各含 836 个。保留原 stash、标签和历史。总编排的两个临时目录在三个检出均不存在，旧端基线检出只用于对照。未新增推送、标签或 Actions。

[B01](../2026-12-22-git-graph-and-vault-files/evidences/01-graph-navigation.md) 在 `d8fa61d70` 两档复跑全过，[B07](../2026-12-22-git-graph-and-vault-files/evidences/07-display-ignore.md) 万文件保存清空 64/64。新增跨窗口真实用例 `35b1294f7`，待运行。[A12](../2026-12-22-product-perfection-overhaul/evidences/12-restricted-search-bm25-and-read-models.md) 在已有批次边界前只等待一次，暂扣文件修改和改名用例已补。工作台空闲快照和普通文件直接打开、同步正文首挂、使用手册已更新。原失败与复测见各票。

接续核对源码规模、分包类型、根测试类型、原生事件、两端重建及 B07、A06、E1 和 E3。C 卷余量约 40.3 GiB，NTFS 无 inode 用量。原始 E2 监督器默认启动线仍为 41 GiB，未满足前带显式预算的样本只用于诊断。保留性能未达、两轮主线推送、知识、补丁及发行待办。

## 2026-12-28 03:42 · 图谱、规则和凭据

整合线与独立验收检出更新至 `d8fa61d70fc1ddfea9b2fbe1b8f573dfba8761ae`。邮件 `1a09f3487` 新测试和凭据矩阵 16/16，独立桌面 SSH 逐跳指纹和备份恢复 1/1。[B02](../2026-12-22-git-graph-and-vault-files/evidences/02-commit-diff.md) 单路径元数据读取 `868220fc5` 定向 19/19，另有 `4f3b67b9e` 复位记录。[B07](../2026-12-22-git-graph-and-vault-files/evidences/07-display-ignore.md) 原万文件保存第 29 轮超时，`c5a898458` 的规则专用通知 124/124，`824fed473` 的无变化写入反例修复 2/2。两处性能首败仍须回到交互界面复测。A23 根类型检查首败已补文件清单参数声明，按原命令复查。下一步核对两端构建、两个规模用例及跨窗显示更新。

[A12 诊断](../2026-12-22-product-perfection-overhaul/evidences/12-restricted-search-bm25-and-read-models.md) 显示监听三批都存在超额心跳间隔。需在不改变续期上限、物理身份、失权及停机语义的前提下验证原生突发场景。系统卷余量约 40.4 GiB，未达到原 E2 监督器默认的 41 GiB 启动门槛，本次显式诊断不作正式成绩。两轮主线交付、知识沉淀和补丁发行仍在后续。

## 2026-12-28 03:24 · 两端清理复点与规模用例

刷新所有远端头和标签后，本地与 origin 各只保留 main 和 integrate/workbench-completion-20261226。两端整合线都包含全部 836 个登记提交，逐条核对父链无异常，main 两端仍各缺 440 个。当前主检出 `3e50732e0`，独立验收 `d06579da7` 和基线 `81ed9dc1d` 两个分离检出均干净。总编排的两个临时目录在三个检出均不存在。保留原 31 个本地标签、原 stash `f4a4c1585` 和共享历史。未触发 Actions。

[B01](../2026-12-22-git-graph-and-vault-files/evidences/01-graph-navigation.md) 的 10000 提交完成 32 轮，1001 提交第 16 轮范围复位超时。单路径元数据读取、范围复位取证及邮件失败保护用例正在主检出待验。独立桌面 B07 运行中，每轮保存、清空均核对整棵目录、设置和回执。先完成串行复验，再评估 A12 监听及 A14、A18 入口和交互成本。未达到统一候选、两轮主线交付或发行条件。

## 2026-12-28 03:05 · Git 批读与发送前复核

整合线和干净验收检出在 `d06579da78fb55c6fcdbb35b7a2e60d2ef428ba6`。02:49 刷新两条远端分支和所有标签，未见变动。保留 31 个本地标签及原 stash，没有推送、打标签、触发 Actions 或归档。两个临时目录在整合线保持删除。

[组合 3](../2026-12-22-git-graph-and-vault-files/evidences/05-note-timeline.md) 与 [A09 邮件](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md) 的先前失败均按原时限通过。[受限检索](../2026-12-22-product-perfection-overhaul/evidences/12-restricted-search-bm25-and-read-models.md) 分段诊断 252/252，全可见热查中位数 4545.11 ms，预算仍未过。维持严格的逐文件物理检查。[B04](../2026-12-22-git-graph-and-vault-files/evidences/04-push-and-sync.md) 末端授权与批读修复后的 30 项定向运行通过，重建后组合 1 已在同一检出通过 6/6，包含原来两次超时的场景。图谱和显示规则规模测试顺次运行，按实际报告更新。自动审批以策略限制为由拒绝回收本轮 23 个已退出的测试临时目录，合计 297209937 字节。独立桌面进程已退出。系统卷接近 40 GiB 下限，大批量夹具改用 D 盘。

## 2026-12-28 02:48 · Windows 分项复测

整合分支 `9416cb6ac9e7bd02d8ac1789c73b27b10cbcfc08`，干净验收检出 `47321ff90`。组合 1 在 `ea742a711` 首轮有两次超时，换独立临时卷后原时限 6/6。组合 3 在 `47321ff90` 的重做处失败，已改用源码模式平台绑定，接着重跑。A14 两端构建和入口实取已更新，首页 CSS 与直达 Notes 两项仍超预算。联系人栏因缺签收原型路径跳过，需校验后补验。A12 万篇诊断及 Git 批读、失权测试见后续记录。前两目录已删除，保留共享历史、标签、原 stash。尚未进行主线推送、升版或发布。

## 2026-12-28 02:23 · 生成区复用与组合验收

Windows 整合线与干净分离检出 `ea742a711dd1bac93a4c94eb14280f74b5c48187`。初次行数门禁在 forget.ts 报 621 行，复用生成区替换函数后为 613 行。门禁、plugin-notes 类型、36 项写入就绪和精确遗忘复测通过。接着在该提交串行检查两端构建、M09a、时间线、语言、实际入口字节、图谱写入和万篇分段诊断。

02:20 复算 [登记表](branches.tsv)。778 个直接第二亲、57 个第二亲后继和一个起点均核对通过。两个整合引用各 836/836，两个 main 各 396/836，主线接纳和推送还缺 440 个。三个检出均无本批已删除的两个临时目录。保留了全部标签及原 stash。没有新建分支，没有推送或触发 Actions。

## 2026-12-28 02:16 · 外部装载、保稿与精确遗忘

主检出整合线和分离验收检出更新到 `5b25e07e1992bda919c5074c2cbb550b236a50f1`。02:09 刷新全部远端引用。两个 main 仍为 `e39ebed98`，远端整合线 `546575934`，没有新的分歧。用户确认保留共享历史，31 个本地标签和原 stash 未改。

`1c59f72fa` 与 `5bd222264` 解决 [复审](review.md) 的外部撤销、恢复基线、重连、未交付尾字、同名草稿覆盖、记忆保稿和撤回后比较原稿残留。见 [A06](../2026-12-22-product-perfection-overhaul/evidences/06-notes-inline-find-plaintext-and-editor-fixes.md)。`82be8685b` 源码规模、plugin-notes、editor、desktop、vault 类型检查通过。接续新提交上的类型、构建、真实编辑流程和 A12 万篇诊断。性能预算和同版矩阵未通过前不推主线、不创建版本和标签，不归档。

## 2026-12-28 02:04 · 同一检出的组合场景和历史回归

Windows 整合线与分离验收检出 `82be8685b00696d02d796eec2a5ae242567a5239`，未推送。分支登记未变，两个 main 仍待合入。上次已清除的临时目录不再建立。未改共享历史、标签和 stash。

Windows 独立桌面串行构建和实测。历史 126 项按用例最近的定向运行全部通过，末项 M09a 覆盖写回、磁盘生成区比对和 notes.read。B10 关联记录、撤权和离线重连 3/3，B05 在途遗忘和撤权 4/4。四入口实取 1/1，语言和富文本 4/4，源码规模通过。首败、适用提交和未达项见 [台账](evidence.md)。继续处理 [审查](review.md) 新列的草稿与撤销边界、A12 检索及监听、A14 和 A18 预算。组合 1–5 未全部同版验收。未开始统一终验、主线交付、知识交付及发行。

## 2026-12-28 01:30 · 核对 Wiki 真实写回和脚本体积

Windows 主检出为整合线 `8109f5184ec0925b33e0de49cd2fc1d9b2c6f35c`。整合线和远端整合线各含 836/836 个登记头，两个 main 均为 `e39ebed98`，各含 396/836。刷新全部头与标签后无新远端开发提交。用户确认保留共享历史、全部标签和原 stash。只保留两条分支，使用两个现有分离检出做串行验收及旧版对照。

[历史用例](../2026-12-22-product-perfection-overhaul/evidences/23-repo-gates-ts-coverage-and-ci-sharding.md) 125/126。UX03 连续 3 次通过，M09a 扩展保存步骤后失败，见 [独立复核](review.md)。同时修正编辑器配置按需加载、监听回退和入库前处理。继续核对 A12、A14、A18 等性能与分波验收。主线两轮交付、知识更新及版本发行均未执行。

本机自动审批以策略阻止为由拒绝删除 26 个已经结束的独立测试目录，共 431129737 字节。位于本机临时目录下的 hu245 前缀，涵盖 prior263、prior272、u265 至 u271、w263 和 w272 测试。已保留。后续使用 D 盘容纳新增输出，继续逐卷检查空间。

## 2026-12-28 01:02 · 真实路径和独立复核

整合线 `f1f3213a43d676204f2933f6568cd5ced279e18b`，Windows 干净分离检出，正在串行核对双构建、剩余五例、首开、语言及笔记类型。此前 `bc65aa2a9` 复跑 13 个历史失败项，转绿 8 项。累计 121/126 项按各自最近结果通过，详见 [A23](../2026-12-22-product-perfection-overhaul/evidences/23-repo-gates-ts-coverage-and-ci-sharding.md)。其余为 Wiki 重建、任务触控、取消后选择附件、计划时区和动效切页。另见 [独立审查](review.md)。

`a754aebe3` 修复词典守卫，`ec911d398` 改查计划真实时间及 UTC，`e92a6f00c` 核对文件菜单实际退出，`d52def818` 修复 Wiki 重挂和 Web 图片意图，`f1f3213a4` 复核取消手势。尚需按原门槛完成检索、监听、首屏与交互，随后进入同候选终验。无新推送、标签、发行或归档。

## 2026-12-28 00:31 · 本机定向复验

整合线 `bc65aa2a99b90b18f1cd11224e63eeace966ba11`，Windows 干净分离检出同提交进入串行双构建。主线及发行未动。保留历史提交、标签和 stash，不重建已删目录。当前 [历史用例](../2026-12-22-product-perfection-overhaul/evidences/23-repo-gates-ts-coverage-and-ci-sharding.md) 113 通过、11 失败、2 超时。另有 A17 需核对关闭卡片设置后的焦点。复验这 13 项及 A17，再核对语言、双链和单行溢出。未进入统一候选验收。

`7bd548c7c` 编辑器补全和创建隔离、`5a34970da` 词典、`305b398c0` 提前派遣提示、`9dc0903fe` Wiki 终态回读、`a1d3e144f` 溢出判断、`15d974f05` 分段时间、`99351a754` SSH 和模式选择器。定向 Wiki 31、标签布局 12、派遣 19 项通过。最早派遣时间 3 项通过，另 151 项未选。固定上游重放无差异。受限检索、2000 文件监听和首屏仍超出性能目标，见 [A12](../2026-12-22-product-perfection-overhaul/evidences/12-restricted-search-bm25-and-read-models.md) 和 [A14](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md)。

## 2026-12-27 23:44 · 历史场景与受限检索

整合线 `bf5bf9e07`，主检出继续修改，两个分离检出用于 Windows 串行复验和同口径对照。见 [历史场景](../2026-12-22-product-perfection-overhaul/evidences/23-repo-gates-ts-coverage-and-ci-sharding.md) 与 [五档检索](../2026-12-22-product-perfection-overhaul/evidences/12-restricted-search-bm25-and-read-models.md)。126 项已覆盖，最近 81 通过、40 失败、5 超时。待复跑 45 项，保留首次失败。E2 检索结果 255/255 符合预期，四档非空可见语料 p95 超标。不得删除权限与实际路径复核。

`a9b6ad810` 处理阅读双链的归属、异步列表和拖选，阅读 8、笔记菜单 8、页面索引 1 项定向通过。`12766fdb4` 仅允许已验证的编辑器预览资源在同源沙箱内嵌入，静态资源测试通过。`b84a0e7af` 延迟账本、邮件、版本页面的专属样式，样式测试 18 项通过。`253dbe05b` 拒绝过期确认后刷新任务前置条件，同版本与真实新版本 2 项通过。仍需双端构建和真实桌面复核。主线和发行保持原状，未为试验触发 Actions。

## 2026-12-27 23:06 · 双端构建后的首五组

`db68a3d85` 的 Windows 独立桌面，编辑器 6/8、外壳和全局新建 2/5、首页与样式恢复 1/2、入口采集 1/1、权限和标签 3/3。合计 13 通过、6 失败、0 跳过。对应历史待核清单为 74 通过、12 失败、40 待跑。知识更正与撤权耗时约 2.8 分钟，保留此前连接重置失败。源码规模 2001 文件、361687 LF，编辑器与 UI 类型检查通过，工作台 `Dashboard.tsx:524` 的空定义类型失败。见 [首屏字节](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md)。

两项档案测试在自动保存模式寻找手动按钮，需保留自动保存首笔和离开时排空后读回。阅读链接已有按钮却未解析目标。Git 首次提交在 5 秒时仍显示正在提交，需查真实调用回执及历史。全局新建任务已进入详情，后续速记的默认名称是日期前缀。A17 重试按钮已出现，断言重复限定对话框。其余 40 项分组继续串行。未执行正式全量和主线推送。

## 2026-12-27 22:57 · 编辑器、任务和 Git 首次提交

Windows 整合线 `db68a3d85ee5c7f40d2c2542ec97ae55c44f9547` 干净检出，`pnpm build` 和 `pnpm --filter @huhu/web run build` 均通过。独立桌面 B08 在组合输入期间收到旧保存回执、C04 三种属性与正文编辑顺序、源码宿主和空档案双语提示均通过。其余场景继续串行核对。源码预载与阅读双链已接入真实宿主。独立审查要求继续验证同时挂载两个编辑器，以及旧请求阻塞时同一源码编辑器切换宿主的补全。

历史 CI 待复核的 126 个场景至 `99df00d27` 涵盖 86 项，按文件与用例名取本机最近一次结论，68 通过、18 失败、40 未运行。未把该统计当作同版全量。Web 预览首次打开时静态文件响应 200，浏览器仍显示错误页，回查为 `X-Frame-Options: DENY`。限定已核验的预览文件并另验其他入口拒绝嵌入。A12、A14、A18 性能、整批分波和终验均未闭合。两端主线未动，未试推、升版或发布。

## 2026-12-27 22:10 · 属性保存与宿主回归

Windows 干净检出 `87247535ee71e31c4aa9842be56ac6c6804bad9b` 已通过 `pnpm build`、`pnpm --filter @huhu/web run build` 及独立桌面 C04 两个相反编辑顺序，0 失败、0 跳过。实际末字丢失已复现并修复。详见 [A19](../2026-12-22-product-perfection-overhaul/evidences/19-flagship-notes-tasks-automations-polish-and-split.md)。同一检出 SSH 5/6，HomeCLI 和历史 5/5，工具栏 15/15。源码规模通过。监控侧栏切换周期后重新打开操作菜单失败。

旧例按文件和用例名归并。至 `fd68e1c6c` 的 126 个待核场景中，31 个最近一次通过、9 个失败或超时、86 个未复跑。至 `87247535e` 为 51 通过、1 失败、74 未复跑，后续回执另计。受限检索和内核检查 58/58，四入口采集 1/1，性能仍未达标。整合线及远端整合线各含 836/836 个登记头，主线各含 396/836。两轮主线交付、补丁发行和终验仍在后续阶段。

## 2026-12-27 21:30 · 整合线复验

在 `68b364e8df6a4809ffb547b00bf06f87a89b08b9` 干净 Windows 检出上串行完成双端构建、8 个包的类型检查和源码规模检查。独立桌面 6 组 16 项通过，0 失败、0 跳过。覆盖目标机补放、SSH 窄窗、插件启停和换包、自动化交付、四入口、粗指针、正文附件、MDX 和启动页导览。见 [A14](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md)、[A20](../2026-12-22-product-perfection-overhaul/evidences/20-terminals-homecli-and-ssh-virtual-sftp-split.md)、[A21](../2026-12-22-product-perfection-overhaul/evidences/21-daily-plugins-mail-ledger-safe-plugins-center.md) 与 [A23](../2026-12-22-product-perfection-overhaul/evidences/23-repo-gates-ts-coverage-and-ci-sharding.md)。恢复 Home CSS 167802，直达 Notes JS gzip 1393701、CSS 454677 字节。继续按实取口径处理超额。

历史三轮 Windows 中待核的 126 项，在宿主批次前已按名称逐项匹配到 22 项本机通过，覆盖不同版本，104 项仍需复验。宿主组在途，已见文件树选中边框、图谱提交选择及历史恢复失败。保留原失败，先对照当前产品和原票再改。A12 热检索、A14、A18、分波、同版全量与跨 Change 验收未闭合。两端仅保留 main 和整合线，两次正式推送、复盘、补丁发行及最终回收未开始。

## 2026-12-27 21:04 · 初次清理回读与 Windows 复验

主检出已切回 `integrate/workbench-completion-20261226`。原始 343 个本地头、102 个远端头均为 `4f23ef568` 或其祖先。清理提交 `546575934` 已快进至远端整合线，未触发普通 CI。按每个头的原值核验后回收本地 341 条、远端 100 条，两端各留 main 与整合线。主线未变，23 个远端标签、原本地标签和 stash 保留。两临时目录共 598 个文件已删除。清理前已提取[逐票结论](evidence.md)和[分支标识](branches.tsv)。旧提交可达，不重写历史。工作区以当前 Git 实测为准。

`a11282d6a` 修复 [外部提交 CI 594](https://github.com/NAMEWTA/huhu/actions/runs/52108027008) 的 Git 文件清单超限。该 CI 基于 1682974eb，另有编辑器测试环境、分片声明及端到端首败。Windows 原命令复验供应商交接 8/8、分片 21/21、项目覆盖与大清单 16/16。开发证据 57 项变更、730 对票与报告，CSS 类名及归属检查通过。完整套件和新候选普通 CI 待验。

`624330fe8` 移除编辑器未使用的第二套查询运行时。`9e75aa2e6` 的桌面、Web、编辑器样式检查及原始 MDX 3/3 通过。四入口实取见 [A14 报告](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md)。插件页首布局通过，SSH 抽屉窄窗与插件快捷新建仍需复验。HomeCLI 和外部插件还在处理二次冲突、回执不明、重装及旧确认，按当前代码和实测更新。未推产品主线、未升版，三份 Change 原地保留。

## 2026-12-27 · Windows 整合

在 `integrate/workbench-completion-20261226` 接续。两端 main 仍为 `e39ebed98`。外部更新 `1b0c84e2c` 和 `1682974eb` 已分别经 `bd59d5d2f`、`4f23ef568` 双亲合入。对照[分支登记](branches.tsv)、[票据与证据](evidence.md)、[独立审查](review.md)和[验收契约](spec.md)。临时目录已从整合线移除，后续不依赖旧探针或原机器的日志。

## 开发验证与待办

- Windows 独立桌面 `9301c344e` 七组 20 项通过。后续 11 项中 6 项通过、5 项失败，涉及 HomeCLI、SSH 和插件操作。检查计划选择器、只读授权提示、窄屏抽屉与停用撤销。历史 [CI](https://github.com/NAMEWTA/huhu/actions/runs/52098040503) 及前一轮首败需按同名用例核对，本机开发期不触发新工作流。
- `540362a6d` 修复进程补放版本，原回读 5、预期 6，定向 13/13。目标工作区另一文件 20 项通过、3 项分别超出 5 秒，定向重试仍超时。需分析实际 Git 操作和磁盘等待。`f380d2250` 的自动化、转发、终端布局与检查器焦点两组各 3/3。
- `bf9d71242` 修复插件中心重同步后撤销消失。`5620f4233` 恢复 SSH 授权提示。`378623eae` 修复原始 MDX 冷打开后全选删除及粘贴错位。`97b0e0fa2` 修复窄屏菜单 Escape 连带关闭抽屉。定向测试通过，待重建桌面与 Web 后在独立桌面复验并处理审查发现。
- A01 旧端真实任务单读 30/30，原探针 0/30，不能推断提速。A12 非空检索与 A14 入口预算仍超标，A18 交互延迟待解。分波验收、39 票同版复核、A23、A24 全量及跨 Change 验收尚未结束。
- 两次正式主线推送、知识沉淀、补丁发行、制品校验和最终回收均待执行。三份 Change 不归档。

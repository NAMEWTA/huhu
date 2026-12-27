# 工作台开发交接

## 2026-12-27 19:51 · 首次打开、组字和新一轮 Windows 分片

Windows 整合版 9301c344e 在独立桌面通过[七组 20 项](source/windows-journeys-9301c344e.json)，含笔记冷加载、原始 MDX、文件树、插件状态、SSH、邮箱和 MCP。此前组字与空树的[失败和诊断](source/windows-input-investigation-8125fba52.json)单列。继续查加载中用户主动回到正文、块内全选与删除，不改变 A12、A14、E3 预算。19:34 的[远端与本地头](source/windows-ref-inventory-9301c344e.tsv)及[431 条合并关系](source/delivery-branches-20261226.tsv)只证明到整合线，两端 main 均为 e39ebed98。主检出有外部工作，保留原样。

读回外部提交 1b0c84e2c 的[Windows 分片失败](source/windows-ci-1b0c84e2c.json)。两轮共 127 个不同用例，6 项已单列，余下 121 项只确认可发现。先处理 HomeCLI 冲突后按旧版本放置原进程的实测失败和过期控件定位。未新推送、打标签或启动 Actions。

## 2026-12-27 19:13 · 已切至独立检出，目录提交时机与分片前提复验

本地整合线 f6ff2aad9 现在检出在 `temp/skills-hub/worktree/wt-owner-ssh-26`。主检出由外部同步进程使用，18:56 的外部提交 1b0c84e2c 已保留并双亲合入 bd59d5d2f。两端 main 仍为 e39ebed98。[426 条分支合并记录](source/delivery-branches-20261226.tsv)，[18:56 的 102 个远端头与 330 个本地头](source/windows-ref-inventory-f6ff2aad9.tsv)。执行前重新读取 Git 和其他进程状态，不在主检出混合暂存。

[目录创建首败](source/windows-journeys-folder-boundary-c8e9198d3.json)与[宿主检查](source/windows-unit-f6ff2aad9.json)已复验。[11 条旅程](source/windows-journeys-f6ff2aad9.json)有 9 条通过、2 条失败。接续 A14 文档详情冷开焦点、原始 MDX 组字落盘，再核对[旧 CI 的 Windows 失败清单](source/windows-ci-51ccc1169.json)。新增空树拖入、筛选后目录重名已重现，修复在 feat/delivery-empty-tree-drop-guard-20261226。A12、A14 及 E3 仍超标，尚未终验、推主线或发布。

## 2026-12-27 18:38 · 文件树启动探测与目录删除缺口

整合线 c8e9198d3。[421 个已整合分支头](source/delivery-branches-20261226.tsv)与[两端引用](source/windows-ref-inventory-c8e9198d3.tsv)已分别登记。[入口实取](source/windows-a14-0666ce5e0.json)仍超预算。接续 [38 个宿主签名中余 2 个未接入](source/windows-unit-c8e9198d3.json)，已在 Windows 重现新建文件夹未确认就写入。tree-confirm-and-create 与 tree-creation-contract 仍在处理。A12、A14、E3 和同候选门禁尚未通过，无新推送或发行。

## 2026-12-27 18:09 · 末行提醒、编辑器回焦和批注路由

整合线 ccebc2cfd。[末行触控](source/windows-reminder-touch-13602d6f4.json)、[编辑器 10 项](source/windows-journeys-ccebc2cfd.json)与[焦点三次复测](source/windows-editor-focus-ccebc2cfd.json)通过。18:07 回读 101 个远端分支、23 个标签，整合线远端 51ccc1169，main 两端 e39ebed98。[418 行开发与修复分支](source/delivery-branches-20261226.tsv)均能追至整合线，尚未合入两端主线。继续核对 A14、A12 和 [E3 超限](source/windows-e13-5c00656c8.json)，接 A23 工程门禁与 A24 同版终验。无新推送或 Actions。

## 2026-12-27 17:48 · 文件树抽屉菜单、界面职责和手册

整合 a9125f500。[15 处职责违规已复验](source/windows-unit-dfe301542.json)，[八组触控文件树](source/windows-vault-files-appearance-89b593d64.json)与[两张手册新图](source/windows-journeys-02d0e5692.json)已核对。[分支登记](source/delivery-branches-20261226.tsv)413 行，尚未进入两端主线。先续 [B12/13 末行触摸](source/windows-journeys-a9125f500.json)和 E3 编辑器回调隔离，A12、A14、E3 及终验仍开放。未启动外部工作流。

## 2026-12-27 17:25 · 编辑器样式实取与随库 SSH 复验

整合 103a24c50，双端构建成功。[A14 路由](source/windows-a14-66d7925e9.json)直达笔记 CSS 仍有 461947 字节，JS gzip 1425285 字节。[SSH 三项](source/windows-journeys-103a24c50.json)通过。17:22 远端 101 头、23 标签，整合线远端 51ccc1169，main 两端 e39ebed98。尚无本轮新增推送。接续[15 条界面职责违规](source/windows-control-style-boundary-66d7925e9.json)、B06–B10 触控场景、A24 公开说明与旧图，A12、A14 与 E3 仍超标，尚不能冻结。

## 2026-12-27 17:11 · 提交图和存储规则的窄屏复验

整合线 0cab6fd60。已补[图与父版本](source/windows-graph-appearance-aa1cab194.json)和[存储及看板](source/windows-storage-appearance-0cab6fd60.json)八组触控取样。首败和复测见[Windows 台账](source/delivery-20261226.md)。[405 项分支记录](source/delivery-branches-20261226.tsv)均可从整合线到达，尚未推送。接续 A14 编辑器未用样式、SSH 随库凭据说明，再补 B 同版场景。A12、A14、E3 超标项未关闭。

## 2026-12-27 16:49 · 深目录保存与图谱外观首测

整合线 `4051bdf42`。[400 项来源](source/delivery-branches-20261226.tsv)含直接第二父 373 项和经其祖先合入 27 项，尚未推主线。72e459533 [原深目录长文](source/windows-l3-typing-72e459533.json)20/20，API 与磁盘完成回读，最长心跳间隔仍为 15.64 秒。A12 其余性能预算不变。桌面与 Web 构建通过。图谱八组外观首测遇 CSS 等值缩写，继续按正式颜色复验。

## 2026-12-27 16:41 · A01 长文同条件回读与 A23 四分片清点

整合线 `eaf77a8f0`。Windows [基线](source/windows-e2-hot-ops-81ed9dc1d.json)补齐旧端长文，[三次对照](source/windows-l3-typing-eaf77a8f0.json)仅两级目录同时按时通过。输入 p95 旧 4.5、新 7.1 ms，保留深目录回读超时。A01 只确认采样。[分片清点](source/windows-discovery-eaf77a8f0.json)覆盖 263 文件 1606 项，未执行全套。16:33 远端 101 分支、23 标签，main 两端仍为 e39ebed98，未触发 Actions。

继续验证受邀 Web 的万条索引快照首筛，检查保存回读、动态授权、外部移除和连接失效。B 图谱八组外观待合入实测。A12 检索与监听超限、A14 入口、E3、跨 Change 和同版终验仍开放。

## 2026-12-27 16:23 · 工作区和推送回查、目录撤权与实包看板

整合线 `eaf77a8f0`。[398 个已合入来源](source/delivery-branches-20261226.tsv)中 371 个直接为第二父提交，27 个由第二父提交包含。`fd8b96cb9` 合并时写树命令遇到 Git 临时索引锁。已核对父提交 `d81efa55e`、`132486fac`，相对第一父提交只改一份用例，文件对象与第二父提交一致，索引干净，未删锁。

[Windows 工作台 10 项](source/windows-journeys-42f069a1e.json)和[目录包看板](source/windows-journeys-packaged-42f069a1e.json)通过。另核[实际宽高](source/windows-journeys-eaf77a8f0.json)。[旧清单首败 4 项与修正后 63 项检查](source/windows-unit-42f069a1e.json)分开登记。整合线尚未推送，本轮未触发 Actions。旧版长文与同驱动整合线复测在进行，随后继续 A23 根类型检查和四分片核对。性能缺口、全量同版、主线合并及正式发行仍开放。

## 2026-12-27 15:45 · 桌面包原生文件监听、编辑器样式重放与项目历史撤权

整合线 `4387bc1c4`。15:44 远端只读复核 101 头、23 标签，主线两端仍在 `e39ebed98`。当前[分支表](source/delivery-branches-20261226.tsv) 390 个来源，363 个直接第二父提交，27 个由第二父提交包含。整合分支另有远端检查点 `51ccc1169`，不覆盖其设计文档。未推送或启动 Actions。

[两端入口实取](source/windows-a14-dde45812b.json)仍有超限。编辑器重放一致，Windows 目录包离库运行补验原生监听及锁定时的凭证访问，[在途项目历史撤权](source/windows-journeys-4387bc1c4.json)通过。继续用固定旧版复核 A01 长文，推进 B09、B11、提交与推送的撤权和结果回查。暂不回收分支或开始发版。

## 2026-12-27 15:29 受限索引、同步观察与 Windows 目录包

整合线 `7f80b880d`，[385 条侧线](source/delivery-branches-20261226.tsv)中 358 条直接为合并次亲，27 条经后代合入。15:00 只读回查 101 个头、23 个标签。主线两端仍为 e39ebed98，远端整合头 51ccc1169。未推送、未触发 Actions。主线合并、两端包含和回收仍待完成。

[本机复验](source/delivery-20261226.md)覆盖 B14 计数、受限 Web 及所有者取消、B02 双向受限改名、B12 真重载和组合 1 的独立文稿同步。产品构建 `3f7ecf09e` 的[未发布包](source/windows-asar-3f7ecf09e.json)与[四项操作](source/windows-journeys-3f7ecf09e.json)通过。保留上轮非发布包对照。手册已同步索引范围、文件统计与凭据换机。

下一步核对打包后独立引擎加载技能、受控文件改名与监听，继续编辑器样式投影、交互和组合验收。预算、原票矩阵、同版全量与非 Windows 平台仍有缺口。版本仍为 0.0.23，未进入反思、清理或正式发行。

## 2026-12-27 14:39 短窗与回焦复验、存储权限首败

63626bb69 维持[370 个分支头](source/delivery-branches-20261226.tsv)。[本机串行 4 过 1 败](source/windows-journeys-63626bb69.json)，[图谱 100% 和 200%](source/windows-graph-window-63626bb69.json)合计 16 处可命中，提醒原键与通知回读、看板换主体通过。B14 受邀 Web 增加授权后看见 2 份文件却只计 1 篇笔记，受限身份能重建和清除整个测试库索引。先按原用例修复计数和操作权限，然后补桌面与非受限主体对照。后续缺口、远端状态和验收顺序见下一条及[票表](source/delivery-tickets-20261226.md)。

## 2026-12-27 14:34 图谱短窗、计划回焦和直达笔记实取

整合线 63626bb69 已包含[370 个分支头](source/delivery-branches-20261226.tsv)，343 个直接作为合并第二亲，27 个经后代。14:21 只读回查 101 个远端分支与 23 个标签。相对起点，另一个开发会话把整合线推到 51ccc1169d138e3b7a14d6d678c97c7c5fc71d8b，新增的规划目录已保留。main 和 origin/main 仍是 e39ebed98。本轮没有推送、触发 Actions、发版、删分支或改动 stash。

[运行证据和缺项](source/delivery-20261226.md)已补回原票。A16 查完 27 处，A19 补齐树、任务与自动化两项。A14 直达笔记 Web JS gzip9 为 1425270 字节，未达标。接续从 63626bb69 的桌面和 Web 构建、图谱 1001 条 320×568 两档缩放、断线改期与通知回查、B14 文件统计及 B15 换主体开始。复核 B14 授权路径计数和索引操作范围。A01、A12、A14、A18 的可比性或预算缺口仍在，A23、A24 及 B 矩阵未验收。终验、主线推送、知识和发行均待办。

## 2026-12-27 13:29 历史授权、附件重试和解包字节

整合线 1558a7300 已包含[登记的 354 个分支头](source/delivery-branches-20261226.tsv)，327 个直接为第二亲，27 个经后代。13:25 只读回查 100 个分支和 23 个标签未变化，main 和 origin/main 仍是 e39ebed98。未推送、升版、运行 Actions 或删分支。保留 stash 与其他 12 月 27 日规划目录。

[权限变化、源码和多选 6/6](source/windows-journeys-e1d56f28f.json)，[解包进度两轮逐字节核对](source/windows-unpack-1558a7300.json)。[PDF 首败](source/windows-journeys-1558a7300.json)后换用 D 盘临时目录，原断言[复跑 6/6](source/windows-journeys-reading-1558a7300.json)，原因未定。继续核对 A16 选择器、A19 和 B 验收矩阵。保留 A01、A12、A14、A18 的可比性及未达预算问题，未开始整批终验、两轮主线、知识或发行。

## 2026-12-27 12:48 树返回、历史分页与受阻回执

整合线 fa82b337f 已包含[登记的 340 个分支头](source/delivery-branches-20261226.tsv)，313 个直接为第二亲，27 个经后代。12:43 回读 100 个远端分支、23 个标签均未变化，两端 main 仍是 e39ebed98。保留 stash 和主检出中新出现的其他 2026-12-27 规划目录，未暂存这些目录。没有推送、Actions、升版或回收分支。

[目录返回与真实渲染 14/14](source/windows-journeys-fa82b337f.json)覆盖原文读回、自动保存、断点、三种编辑模式和资源树。另见[回执与偏好边界](source/windows-unit-1ea5c16e5.json)。HomeCLI 两项真实 Git 单独采用 30 秒上限，不推断提速。继续 B05 历史撤权、B08 普通导入、B09 换库与多选、B10 图片重试，核对 A12、A14 与交互性能缺口。仍待同一提交终验、主线交付、知识、发布与清理。

## 2026-12-27 12:13 图谱回焦、目录末页与随库凭证

整合分支 93e78b192 的[328 个分支头](source/delivery-branches-20261226.tsv)全部可达，301 个直接为第二亲，27 个经后代。12:10 再次核对 100 个远端分支、23 个标签未变化，两端 main 仍在 e39ebed98。没有推送、触发 Actions、升版或删除分支。保留已有 stash。

同版本 [Windows 旅程](source/windows-journeys-93e78b192.json) 23 过、5 败、2 跳过，包含重跑。先核对图谱长流程、浅克隆详情、长列表回切和 B11 真实创建。B06 末页、B07 本地偏好、B13 提醒失权和 B14 存储统计在独立检出，待合入复验。见[台账](source/delivery-tickets-20261226.md)及[原始首败与条件](source/delivery-20261226.md)。仍有性能与同版验收缺口，未进入发布阶段。

## 2026-12-27 11:31 计划导航、文档时间线与双仓库回程

本地整合到 5cc836079。[319 个分支头](source/delivery-branches-20261226.tsv)全部在整合分支，292 个直接为第二亲，27 个经后代。11:22 回读 origin 的 100 个分支和 23 个标签均未变化，main 与 origin/main 仍在 e39ebed98。尚未推送、触发 Actions、升版或回收未入主线的分支。

A17 真实恢复、A19 隐藏期间失权与双仓库往返通过。5cc836079 计划入口和文档验证 200/200，工作台类型检查中新增夹具使用了当前库未声明的 Promise.withResolvers，需改用原有延迟守卫模式复查。当前还在处理 B01、B02 详情正文和键盘返回原行，B04 后台同步竞争及 B06 跨入口权限。请对照[首败与复验](source/delivery-20261226.md)和[原票台账](source/delivery-tickets-20261226.md)继续，保留性能缺口，不用阶段结果代替同版终验。

## 2026-12-27 11:07 原生标题栏、崩溃恢复和检索停放

本地整合 86e0d7ddd，[312 个分支头](source/delivery-branches-20261226.tsv)均可达，285 个直接为第二亲，27 个经后代。main 与 origin/main 保留 e39ebed98。仍在 Windows 定向开发，未推送、未触发 Actions，未升版。

标题栏两处首败已通过，崩溃后同一计划详情连续两次读回。[86e0d7ddd 回程](source/windows-journeys-86e0d7ddd.json) 8/8。复审发现页签预热后可能显示旧计划，离开时地址保留旧计划。已在原构建前的单测重现，继续核对可见抽屉、离开、重返和换库。核心记忆等停放子页另补访问检查。[E1 六段及入口](source/windows-e1-pair-81ed9dc1d.json)已核，仍有长文、搜索、监听与首屏预算等缺口。

## 2026-12-27 10:41 样式清理、审批与书签、图谱边界

整合 07d5913e7。[307 个分支头](source/delivery-branches-20261226.tsv)在该点均可达，280 条直接、27 条经后代合入。10:35 回读 100 个远端头和 23 个标签未变。main 和 origin/main 同为 e39ebed98，仍无本轮推送和 Actions。

[新增回程](source/windows-journeys-07d5913e7.json) 4/4，覆盖审批拒绝再批准、双主机 SFTP 书签、浅克隆和万条图。编辑器类型问题已修，A14 [资源实测](source/windows-a14-549f95498.json)仍超预算。B07 同一用例两次读到旧规则，ed2f483ed 已加物理改名回读，待合入复验。A19 知识页隐藏后多发一次检索，定向修复中。

## 2026-12-27 10:24 派遣目录、上传回执、看板与外部操作

本地整合 5156453d2。[302 个分支头](source/delivery-branches-20261226.tsv)全部可达，275 个直接为合并第二亲，27 个经后代可达。10:07 回读 100 个远端头与 23 个标签无变化。main 和 origin/main 仍为 e39ebed98，均未包含这批整合。没有推送或启动 Actions。

设备目录变化不再割断同一物理资料库的 HomeCLI 派遣回执。Web 数据包的持久结果和短期上传许可分开，桌面与 Web 均按原意图核对。b68c067b7 构建的[存储和双端提醒](source/windows-journeys-b68c067b7.json)通过，关窗提示重复匹配的首败已保留，[同一构建复验](source/windows-journeys-838038060.json) 3/3。5156453d2 的[纯推送、字面规则和目录首页](source/windows-unit-5156453d2.json)定向 28/28。编辑器基础类型检查两处 ImportMeta.hot 失败。

从编辑器测试工程归属、A16 历史前缀豁免和已排期的原生 B12 回执接续，复验 B04/B07/B11 实机。[逐票进度](source/delivery-tickets-20261226.md)和[本轮明细](source/delivery-20261226.md)分列范围。A01、A12、A14 性能缺口与最终同版仍在，未发布、未回收、未归档。

## 2026-12-27 09:45 凭据迁移、派遣与界面验收

整合 f6c15c09b，构建 c516846b8。库内密码与本机 SSH 指纹分开，[SSH 副本、MCP 与双终端](source/windows-journeys-c516846b8.json)通过。A12 前两项、A15 三项和 A16 外缘几何有 Windows 定向依据。保留首次 Home 停在 201px，[两轮逐键复验](source/windows-journeys-f6c15c09b.json)均通过。详见[过程](source/delivery-20261226.md)与[逐票](source/delivery-tickets-20261226.md)。

下一步核对 A16 历史清单、A17–A22 与 B 票原场景，继续解决 A01、A12、A14 性能缺口。登记的 293 条均在整合祖先中，尚未进两端 main。未启动 Actions、发布、清理或归档。

## 2026-12-27 09:26 四槽、同步确认和减少动效

整合 `e6c3e022b` 含 [289 个登记头](source/delivery-branches-20261226.tsv)，262 个直接为第二亲，27 个经后代合入。远端最近回读为 09:02，两端 main `e39ebed98`。A13 四槽、双终端与快返已复验。B04 和 B13 已经按实机首败修正并复验。凭据在设备目录不可用时经 ZIP 换库读回通过，SSH 文件超 6 行，先处理 OAuth 可用性和代理创建。另查 HomeCLI 四类派遣控制文件与打包边界。继续 A01、A12、A14、E3 实测缺口和分波核对。见[逐票表](source/delivery-tickets-20261226.md)及[复验](source/delivery-20261226.md)。本机 Windows 开发阶段未推送或运行工作流，未升版本、打标签、发布、回收分支或归档。

## 2026-12-27 09:04 桌面六态、技能安装与同步反例

整合 `dbc229898` 已含[285 个登记头](source/delivery-branches-20261226.tsv)，258 个直接为第二亲，27 个经后代合入。09:02 回读 100 个远端分支、23 个标签，未变化。两端 main 为 `e39ebed98`。技能首次安装与 SFTP 已在 `d3ba3add8` 定向复验。六态补测已落盘。先回收 `v85-sync`、`v85-ui`、`v85-conflict` 结果，按首败继续 B04，双构建后复验同步、B13、手册。A12 补批量 watch 事务中断，A01、A12–14 仍有性能缺口。见[逐票表](source/delivery-tickets-20261226.md)和[首败与复验](source/delivery-20261226.md)。仅本地 Windows 验证，无推送、工作流、版本和标签变更、发行或删分支。三份 Change 原位保留。

## 2026-12-27 08:22 存储与 Git 回执复验

整合 `9e665ccdf` 已含[281 个登记头](source/delivery-branches-20261226.tsv)，254 个直接为第二亲，27 个经后代合入。08:21 回读远端 100 个分支与 23 个标签无变化，两端 main 为 `e39ebed98`。B14 重启、写锁与切库，B04 纯推送、手动同步、冲突，B01 万条提交图和 B03 两次部分暂存均已定向复验。CLI 手册已核对。先检查技能首次安装的同步开销和启动读写边界。继续 A12、A13、A14、A20 性能缺口及独立审查。见[逐票表](source/delivery-tickets-20261226.md)和[首败与复验](source/delivery-20261226.md)。本轮仅本地 Windows，未推送、动标签、发行或回收分支。三份 Change 留原位。

## 2026-12-27 08:01 同步预览、资料库复制和存储复验

整合 `33fe24f34` 已含[277 个登记头](source/delivery-branches-20261226.tsv)，250 个直接为第二亲，27 个经其后代合入。07:51 回读 100 个远端分支、23 个标签，本地与远端 main 仍为 `e39ebed98`。普通同步确认、换仓认证、冲突本地提交回读和关窗修订冲突已定向通过。整库复制后清理警告和 NTFS 同名创建回执已修。先复验 B14 的独立重启与文件列表，补传输去重后的复测。继续处理 A12、A13、A14、A20 性能缺口。见[逐票表](source/delivery-tickets-20261226.md)与[首败和复验](source/delivery-20261226.md)。开发阶段只用 Windows 本机，未发起工作流、主线推送、变更版本或标签、发行或删分支。三份 Change 原位保留。

## 2026-12-27 07:24 自动化回程、设备信任与受控同步

整合 `b41232fff` 已含[267 个登记头](source/delivery-branches-20261226.tsv)，240 个直接为第二亲，27 个由第二亲后代带入。07:03 回读 100 分支、23 标签，两端 main 在 `e39ebed98`。Windows 自动化、插件权限、SSH 抽屉与传输原失败均有定向复验。SSH 密码随库，指纹按本机实例绑定。先复核 B04 预览确认、授权及冲突回执，修正首次类型和行数失败。受限搜索、2000 事件、入口体积、空闲内存及 SFTP 5000 项仍未达标。见[逐票表](source/delivery-tickets-20261226.md)与[分轮证据](source/delivery-20261226.md)。继续 Windows 本地串行，不启用开发 CI。未推送、未改版本或标签、未发布、未删分支。三份 Change 保留，临时材料待验收后清理。

## 2026-12-27 02:08 首建强杀、自动化撤销与第三波实机

整合 `899a727dc` 已含[259 个登记头](source/delivery-branches-20261226.tsv)，232 个直接为第二亲，27 个由第二亲后代带入。01:54 远端 100 个分支、23 个标签未变，两端 main 仍在 `e39ebed98`。Windows 存储 88/88，空缓存首建及更新强杀 4/4。主题、导航、动效和任务实机 21/21。自动化原组 3 过 3 败 1 超时，先用新构建重验菜单撤销、任务插件停启和窄屏回焦。继续处理 SFTP 5000 项、受限搜索、2000 事件、入口载荷与空闲内存。见[逐票状态](source/delivery-tickets-20261226.md)和[首败复验](source/delivery-20261226.md)。当前为开发，未发起 CI、主线推送、版本变动、发行或分支回收。三份 Change 保留。

## 2026-12-27 01:01 大资料库、真实宿主和双端构建

本机整合 `e300ddd1b` 可查[分支台账](source/delivery-branches-20261226.tsv)和[逐票状态](source/delivery-tickets-20261226.md)。243/243 个最终头已在整合线，main 和 origin/main 仍在 `e39ebed98`。00:54 远端 100 头、23 标签未变。Windows 105002 文件 F09 在原时限完成，桌面大文档 2/2、附件和批注 12/12。三档冷启 6/6，L3 恢复首次有效操作 14821.8 ms。先从[最新记录](source/delivery-20261226.md)核对首败，继续处置 SFTP 52.5 ms、2000 事件阻塞、受限搜索、首屏预算与内存。知识沉淀和临时目录清除在终验之后。保留三份 Change，未推送、触发工作流、打标签、发行或回收。

## 2026-12-27 00:10 Windows 知识面板、正文恢复和文件表

整合线 `b093ad7e6` 已含[237 条登记头](source/delivery-branches-20261226.tsv)，210 个直接为合并第二亲，27 个由第二亲后代带入。00:07 从 origin 回读 100 个分支、23 个标签，未变化。两端 main 仍为 `e39ebed98`，本轮没有推送、触发 Actions、发行、归档或回收。截图专属 Core 归属和退出已实机通过。SFTP 首屏五次 p95 49.1 ms，仍查字体降级。笔记正文、档案和知识面板分开加载。故障注入确认卸载后迟写、编辑器首次失败与共享样式被跳过，已合修复。新构建共享样式失败和重试、档案及首用 6/6，关闭重开 4/4。先修 1 MiB 进入源码前超时，再定位 105002 项资料库 Engine 超时、监听心跳、受限搜索、首屏和驻留内存。[本机记录](source/delivery-20261226.md)列明各版本。三份 Change 继续保留，终验前不删除交接文件。

## 2026-12-26 23:24 凭据跨库复验、文件回执与真实工作台

整合分支 `integrate/workbench-completion-20261226` 在 `e87a34b10` 已含[登记的 228 个分支头](source/delivery-branches-20261226.tsv)。其中 201 个直接为第二亲，27 个经第二亲后代可达。上次回读 22:59 两端主线仍在 `e39ebed98`，保留 99 个远端分支，尚无本轮主线推送、触发 Actions、发行、归档或回收。凭据随库的[设计与边界](source/vault-credentials-20261226.md)已有完整副本、整库备份、跨设备、显式同步和独立 CLI 实证。邮件分栏 2 项、网关与 SSH 定位原失败已恢复。两套模块截图在收尾未能证明专有 Core 的归属。已核实并关闭两个隔离 Core，两个临时资料库仍在。下一步合截图夹具修复并复跑，继续处理监听、受限搜索、首页与笔记实取、SFTP 和内存超限，再推进矩阵与共同验收。[定向原件和限制](source/delivery-20261226.md)不可代替同版终验。

## 2026-12-26 22:21 凭据随库、Windows 故障恢复与桌面入口

整合线 `c4bf15152` 已包含接手时 99 个保留远端头。此刻[台账](source/delivery-branches-20261226.tsv)登记 212 条、覆盖 211 条，SSH 新用例支在途。Windows 首败及复跑见[定向检查](source/windows-unit-c4bf15152.json)与[独立桌面](source/windows-journeys-92d56b457.json)。五个真实文件占用场景通过。邮件保存、完整 ZIP 换 ID 换设备以及 Safe 锁定复验通过。系统凭据写入失败已有产品替换路径，继续核对普通同步、受控分享、SSH 和桌面实操。两处清理超时、旧写入器回读、分享反例变量以及两处格式错误待修复复测。网关与 SSH 工作台截图仍有三败。A12 受限搜索、监听、A14 首屏和 SFTP 性能未过。主线两端仍以 `e39ebed98` 为上次回读，无新推送、标签、发行或归档。

## 2026-12-26 21:53 实机重开、主题、四槽与大库

[整合头](source/delivery-branches-20261226.tsv) 62aff085f 含 204/209，尚余工具表、退出回执、侧栏着色、规模测量与链接实测五支待合。21:49 回读远端 100 个头、23 个标签与前次一致。main 两端 e39ebed98。Windows [双端构建](source/windows-build-62aff085f.json)成功，[八组定向](source/windows-journeys-62aff085f.json) 72 过、7 败、2 个 Linux 专用用例跳过。退出回执、主题层、MCP 过滤与示例采集保留首败，下一步合修复后复测。两宿主到期回执、单读达标。SFTP、受限搜索、监听与首屏仍超预算。凭据三度写入失败，需隔离的新测试项可以写、读、删后恢复邮件。未触发开发期 Actions，无主线推送、升版、标签、发行或归档。

## 2026-12-26 21:35 目录、计划心跳、文件表与本地光标回归

整合线 62aff085f 目前包含 [204 个已登记头](source/delivery-branches-20261226.tsv)，177 个直接作为合并的第二亲，27 个由历史后代带入。新增工具目录和计划规模探针两支仍待合入。测试与产品分开提交。见[Windows 回归](source/windows-unit-a0de99d2e.json)与[首次实机反例](source/windows-journeys-ebb231a20.json)。目录、批注新构建实机 11/11，权限失效、首次查询与定时恢复不能据此推断大库时延达标。计划规模测量脚本重写缓存方法失败。宽屏 MCP 目录名称逐字竖排，待合入修正与复验。继续按原票追查。仍未向主线推送或触发 Actions，保留未完成项和凭据阻塞。

## 2026-12-26 21:14 万文件显示、受限检索与回执核对

af29cfd2e 的 [B07 真实一万文件](source/windows-display-cost-af29cfd2e.json) 热操作 60/60，[A12 受限检索](source/windows-e2-dispatch-af29cfd2e.json) 255/255，四个非空可见档均超时延目标。桌面到期计划和 Web 直达笔记[追加观测](source/windows-e13-diag-af29cfd2e.json)均通过原断言，保留先前失败和预算缺口。[A](../2026-12-22-product-perfection-overhaul/evidence.md) 和 [B](../2026-12-22-git-graph-and-vault-files/evidence.md) 可按原票查同名报告。下一步先合测试复现，再按分支复测目录、权限、首屏、SFTP、调度与编辑器本地在线状态。Windows 凭据写入仍阻塞，未触发 GitHub Actions 或发行。

## 2026-12-26 20:56 桌面与 Web 的 OAuth、定时和资源复查

af29cfd2e 的[双宿主读数与首败](source/windows-e13-af29cfd2e.json)已保全。MCP 等待同一尝试两端状态各 60/60，取消回读通过。Web 计划到期成功，桌面连续两次回执不符。Web 直达笔记的 Worker 结束时钟缺失。独立复核已查明目录挂载时机与本地在线状态存在重复工作。等待合入分支、定向复测与 B07 成本和 A12 五档结果。资源、凭据和终验条件未满足，未触发 Actions。

## 2026-12-26 20:37 独立桌面七组和大库长文回读

整合线 af29cfd2e 的[七组真实窗口](source/windows-journeys-af29cfd2e.json) 33 过 1 败。跟踪 D03 首败后已有 f14952b8e，另有 5b6db8e95 等待合入。196/198 个登记头在整合线，另外两条支线正在开发。长文保存成功，[回读](source/windows-e2-editor-af29cfd2e.json) 仍需 40.91 秒。SFTP、笔记单读、首页和直达笔记资源仍超标。继续核对授权轮询、空闲与计划到期、目录成本和五档受限搜索。保留凭据阻塞、旧端和最终同版缺口。未推送，未触发 Actions，未升版或发行。

## 2026-12-26 20:23 重新同步后的正文写入、目录回放和双端构建

整合线 af29cfd2e 已合入本次登记的 196 个分支头。169 个直接作为第二亲，27 个随历史后代带入，启动时保留的 99 个均在。新增的示例图采集支仍在开发。见[双亲台账](source/delivery-branches-20261226.tsv)和[逐项结果](source/windows-unit-af29cfd2e.json)。Windows 双构建已通过。后续先读本轮目录故障与计数、首屏样式、触控、档案和正文的独立桌面结果，再核对授权轮询、L3、SFTP 和资产预算。凭据写入宿主问题未解。19:54 回读 100 个头和 23 个标签与启动快照无变化，main、origin/main 均为 e39ebed98。仅本机开发，无 CI 触发、推送、升版、打标签、发行或归档。

## 2026-12-26 19:44 实机百页、待授权轮询与保存失败

整合线 9bec8ab27 已包含 184 个已登记头，启动保留的 99 个都在。另有 6 个有独立提交的分支和 MCP 轮询修复需合入，见[双亲台账](source/delivery-branches-20261226.tsv)。[单测](source/windows-unit-9bec8ab27.json)、[Windows 实机](source/windows-journeys-9bec8ab27.json)、[百页](source/windows-graph-viewport-9bec8ab27.json)、[长文](source/windows-e2-editor-9bec8ab27.json)和[双端交互与六态](source/windows-e13-9bec8ab27.json)已登记。下一步复验慢轮询、批注分包、目录故障计数与触控、文档写入时机和重复读取。保留索引、资产、凭据和性能缺口。main 与 origin/main 仍为 e39ebed98，无开发期推送、升版、标签或发行。

## 2026-12-26 19:04 三档冷启与万条图谱首败重测

同一产品 cad96c923，Windows [实机](source/windows-journeys-cad96c923.json)、[性能](source/windows-e13-cad96c923.json)、[诊断](source/windows-e2-diagnostics-cad96c923.json) 已保全。184 个登记分支头中 178 在整合线，99 个启动保留头全在。下一步合并 UI09 邮件与触控、图谱百页、目录采样与恢复、资料库元数据五条父支，复验红测和实机。当前 main、origin/main 仍为 e39ebed98。交互首步、原生凭据、长文、检索、监听、首开、资源及 SFTP 预算均未关闭。没有推送、升版、打标签或发行。

## 2026-12-26 18:12 首页与账本复测、真实目录及图谱缺口

截至 7593335c6，177 个已登记分支头均在整合线内，含启动保留的 99 个。main 与 origin/main 仍为 e39ebed98。双端旧版空闲六态已补齐，[旧版长文](source/windows-e2-editor-81ed9dc1d.json) 回读超时不计输入。Windows [存储、目录和账本](source/windows-journeys-cae23bc33.json)、[快捷入口原限复测](source/windows-journeys-1722d505b.json)、[分波和门禁](source/windows-unit-067bc9379.json) 已登记。下一步按相同产品构建复验图谱、首用样式、目录失败恢复及新版性能。图谱深页分支还在开发。凭据写入 Win32 8、A12 和 A14 预算未解除。未推送、升版、打标签或发行，开发期不用 Actions。

## 2026-12-26 17:37 双机与技能通过定向复测，凭据宿主阻塞

整合线产品 dbb40d82c。全部 173 个已登记分支头均在整合线内，含启动时保留的 99 个。main 和 origin/main 仍在 e39ebed98，未推送、未升版、未打标签、未发版。[技能草稿与邮件实测](source/windows-journeys-eef63659a.json)、[安全复验](source/windows-journeys-dbb40d82c.json)、[单测与凭据宿主取证](source/windows-unit-25e453fa3.json)。个人技能五项与保险箱十项均过，邮件仍有两项在账户保存失败。Win32 独立桌面的全新合成凭据写入失败，需正常隔离凭据宿主后重跑。旧端空闲三项和 Web 六态正在串行补采。继续 A12、A14 性能与组合 4、5，勿用旧侧或不同版本的定向结果代替整批候选。开发期不用 Actions。

## 2026-12-26 17:23 技能树、双机图谱与存储故障矩阵

整合线 61173f04f，台账 172 条里 171 条已合入整合线（含保留的 99 条），剩余邮件夹具在修。17:08 只读回查 origin 的 100 头、23 标签与启动时一致，main 与 origin/main 均为 e39ebed98。未推、未升版、未发版。Windows [分波 42 次逐文件单测](source/windows-unit-61173f04f.json) 含首败，五类存储 72/72。双机图谱、SSH、档案重试与技能目录已过定向实测。[组合 2 与保险箱原失败](source/windows-journeys-686fd6eaf.json) 现已有针对性修复，下一步新建两端产物复验，并重跑邮件三条。A01 旧端三态要复采，A12 / A14 预算未达标。继续只在本机 Windows 串行验证。

## 2026-12-26 16:49 大库基线与编辑器、图谱、监听的复验

整合到 cf1aff59b，main 与 origin/main 仍在 e39ebed98。旧端 [热读等五组](source/windows-e2-reads-81ed9dc1d.json) 和 [检索与监听](source/windows-e2-dispatch-81ed9dc1d.json) 已落盘。旧端保存超时使 20 次按键全部无效。图谱的真实部分暂存、纯推送、冲突取消及主题 46 状态通过。下一步修已授权技能目录被二度隐藏、档案样式失败重试，复验 SSH 350→382→366 和跨机器图谱。A12、A14 仍未达标。旧端空闲场景在测，继续本机 Windows 串行验证。未推、未升版、未发布。

## 2026-12-26 16:23 双库实收发、触摸与失焦复核

九条修复已用双亲合入 bed9c957b，主线和远端仍在 e39ebed98。Windows 串行 [237 项单测](source/windows-unit-bed9c957b.json) 通过，两构建成功。[真实交互](source/windows-journeys-bed9c957b.json) 17 过、4 失败、3 Linux 限定跳过。双库实收发、四槽和双页草稿已过。下一步复验 Web 原生焦点、技能目录、两个更新入口和 SSH 分隔条，再核组合 1。A01 旧版 L3 单读等在跑。入口与检索预算尚未达标。按最新指示开发期只在 Windows 本地验证，Linux、macOS 核对移到最终必要的主线及正式发行流程。三份 Change 保留原位，未升版、推送或发布。

## 2026-12-26 15:56 双端构建、四态回读与组合复核

本机整合产品 d84f7b3a4 双构建成功。定向首八组回执见[用例原始分项](source/windows-journeys-d84f7b3a4.json)、[规格及规范审查](review.md)。任务资源、原稿比较与提醒回读过。入口预算、四槽、技能草稿与真实 Git 双库仍需继续。已登记九条独立修订，汇合前复现故障并串行重建。当前不推送或触发 CI。

## 2026-12-26 15:23 旧端三档六阶段、发布目录和双库发送定位

旧版 L2、L3 各 2/2，第一次 L3 隔离自检失败保留。Windows 目录更换和恢复、真实 ASAR、分栏样式归属通过。Git 双库发送已经比对远端提交，卡在私有快照清理的 EPERM。待验证同一键不会再次发送。目标机移动态取消和离线禁止写入正在修正。[记录](source/delivery-20261226.md)及[原始测量](source/windows-e13-81ed9dc1d.json)。

## 2026-12-26 15:16 旧版六阶段与分栏回读

L1 的旧端冷启、桌面和 Web 资产实测已取得，原始单轮数据和正式脚本摘要见 [Windows 旧端记录](source/windows-e13-81ed9dc1d.json)。不据单轮或不同驱动宣称提速。5,000 项 SFTP 保持原时限通过；月牙亮度与单分栏缺失均在旧实现复现，修复后待双端实跑。组合 2 的工具权限、组合 3 的原文档与提醒跨日测试均已合入。Windows Web 产物切换中回滚失败，已按原路径恢复旧目录。正在补齐发布目录的有界重试、失败保全与回滚验证。

## 2026-12-26 14:32 Git 回读、时间弧与真实终端窗口复验

整合头 `463846757`。Windows 的显式 Git 同步定向组 9/9，真实双库首次发送却有 2 例原回执为 unknown，禁止据远端已有候选宣告成功或换键重发。任务分类的关系图首败后在原时限复跑通过。笔记三种编辑模式的 Git 夹具已修复。HomeCLI 单栏拖动、分屏、历史固定及 5,000 项 SFTP 首屏待修复复验。B13 真实操作通过，图像对照暴露月牙过亮。A01 旧检出已恢复锁文件指定补丁，正在构建。详见[现场台账](source/delivery-20261226.md)。本机 Windows 串行验证，尚未推送或触发 Actions。

## 2026-12-26 工作台 Windows 实机首轮

本机整合到 `ffeb8be8d`。详见 [44 个单测文件](source/windows-unit-f6ac40bfe.json)、[四条入口实取](source/windows-a14-bc6478f6a.json)、[27 项字形样本](source/windows-a15-bc6478f6a.json)和[支线合并证据](source/delivery-branches-20261226.tsv)。受管示例、双端任务定位和断线回执共 8/8。主题、B04、B10 仍须复核。`wt-owner-ssh-26` 中的图分支已合入，复用同一检出分离到 `81ed9dc1d` 准备旧端同机测量。未向远端写入。

## 2026-12-26 写锁恢复、命令入口和受控同步

复核至 `d67ced4ed`。A12 的 7 项崩溃恢复首败均已复测成功。`f6ac40bfe` 定向 44 文件通过 655 项、失败 1 项、按平台跳过 2 项。Git 发送首次超时，重跑单例通过，整文件复验仍需完成。继续处理 A14 入口负载、A16 样式归属、B10 旧查看器引用、B04 Git 重复读取，随后在独立桌面核对工作台实际操作。见[复验](source/delivery-20261226.md)、[分支双亲](source/delivery-branches-20261226.tsv)、[39 票](source/delivery-tickets-20261226.md)。本机 Windows 串行，未向远端推送、未打标签。

## 2026-12-26 双宿主实测与第三组 Windows 复验

已核实到 `f349b2a20`。A22 已接回 B01–05，B06–10、通知和工作台外壳已合入整合线。按[首败与复验](source/delivery-20261226.md)、[分支台账](source/delivery-branches-20261226.tsv)与[39 票](source/delivery-tickets-20261226.md)接续。`d714cb573` 修复真实点击关闭属性面板，不能替代新壳层的入口预算复测。A12、A14、A17、A18 和受控同步继续整改。未写远端，也未改版本或标签。

## 2026-12-26 第二组 Windows 复验

当前核实到 `25baf93bb`，整合线仍未向 main 交付。[复验记录](source/delivery-20261226.md)列明首败、修正与范围，[票表](source/delivery-tickets-20261226.md)和[分支头](source/delivery-branches-20261226.tsv)同步更新。继续复验 B11、A14 构建与入口、A12 动态授权和整机性能。B01–05 从 A22 的 `87cc72907` 开发，须先双亲合回 A22 再入整合；B06–10 单独核实。仅本机 Windows，尚未推送、清退或发行。

## 2026-12-26 Windows 本地定向复验

最新已核实节点 `5ee202693`，位于整合线，尚未合回主线。见[首败与复验](source/delivery-20261226.md)、[39 票](source/delivery-tickets-20261226.md)、[双亲台账](source/delivery-branches-20261226.tsv)。A19 和 A20 多项定向修复已通过。继续核实 A21、A22 与旧回执，A12 检索及心跳超限，A14 需重建实测，A23 编辑器严格宿主检查有首败。只在 Windows 本地串行验证，开发期没有触发新 Actions。终验、主线推送、知识清理、版本、发行与回收均未放行。

## 2026-12-26 Windows 性能与交互复验

当前整合提交 `c258c0248`。先读[39 票核对表](source/delivery-tickets-20261226.md)、[首败与复验](source/delivery-20261226.md)和[双亲台账](source/delivery-branches-20261226.tsv)。本轮只在本机 Windows 串行测试，界面使用独立桌面。未推测试分支，未触发 Actions。A12 热搜已观察到超限，A14 要在新构建复验，A19/A20 在独立分支处理。主线、知识、发行与两端清理均须等待正式验收。

## 2026-12-26 Windows 复验和启动阶段

整合线 `integrate/workbench-completion-20261226` 已到 `2c155c2ea` 及后续门禁修复。原 99 个分支及 6 个新增分支已合入此线。每个头、实际双亲和主线包含情况见[分支明细](source/delivery-branches-20261226.tsv)。[本机首败与复验](source/delivery-20261226.md)按实物记录，仍在做类型、A12、A14、A16、A19 与宿主验证。普通开发检查只用本机 Windows，Linux 和 macOS 在最终正式发行时核对。未推主线、未升级、未发布、未清退。

## 2026-12-26 原 99 条保留分支已在本地整合

`integrate/workbench-completion-20261226` 到 `ea0a2d064` 已接入接手时 99 个远端头。见[合并双亲和主线包含表](source/delivery-branches-20261226.tsv)及[复验明细](source/delivery-20261226.md)。主线仍在 `e39ebed98`。正在按源码门禁拆分超限文件，随后要复核三份 Change、同提交验收、两轮主线推送和正式发行。保留分支、临时复现及原票，尚未到清退步骤。

## 2026-12-26 继续开发 · 首轮整合

本地 `integrate/workbench-completion-20261226` 从 `e39ebed98` 出发。`aac04684a` 保存接手时已存在的 README 变化。`f99ded285` 合入 `f6c734c72` 及其历史，共覆盖接手表中 60 个待合远端头。此处仅指本地整合，推送与同候选签收仍待完成。以[逐项记录](source/delivery-20261226.md)跟踪分支、首败及复验。

### 原件取证方法

原 `evidence/` 中的报告和来源清单已整理到 `source/`。28 个旧作业 ZIP 和 3 个交接归档的原件可从 `e39ebed9837c907720598d0b2973623c03ff6b5c` 取得，见[原路径、大小、SHA-256 及 Git 对象](source/receipt-files.tsv)。这个提交已在远端主线历史中。提取时用 `git archive --format=tar --output=<临时目录中的文件> e39ebed9837c907720598d0b2973623c03ff6b5c -- <本编排目录>/<表内原路径>`，在独立临时目录解包，按表核对散列后再使用。避免在旧版 PowerShell 用文本管道写二进制。临时脚本仍在 `reproduction/`，整批复验取证完成后按计划清理。

## 2026-12-26 Windows 本机接手

从最新 `main` 开始，先看[可复制的目标](README.md)、[本机核对与定向测试](evidence.md)和[完整分支表](source/branches-20261226.tsv)。[整合检查点 0238d3195](https://github.com/NAMEWTA/huhu/commit/0238d31951f223b21c91fb80fa4d60989ca54ef1) 已推送并回读。原 Mac、云端交接、A12、A13 及本地同步分支均已在主线。无需按旧交接重建这些分支。本地只留主检出与 `main`，远端保留 `main`、73 条修复线和 26 条 QA 线。版本仍是 `0.0.23`。

### 先处理主线失败

[主线 #589](https://github.com/NAMEWTA/huhu/actions/runs/51877452907) 的四个作业均失败。接续时先对照更新后的主线和最新 CI，保留首败及每次修复的提交。

1. [Windows](https://github.com/NAMEWTA/huhu/actions/runs/51877452907/job/160388665364) 与 [macOS](https://github.com/NAMEWTA/huhu/actions/runs/51877452907/job/160388665304) 的 `pnpm lint` 报同样 5 项。检查 `tests/e2e/workflows/storage-behavior.spec.ts:178` 的 finally、`plugins/notes/src/ui/useNotesSecondaryViews.tsx:11` 的未使用导入，以及 `plugins/ssh/test/` 下 `workbench-motion.test.tsx:900`、`transfer-center-progress.test.tsx:108`、`host-sidebar.test.tsx:408` 的可选链和数组展开。行号以检查点为准。
2. [Linux](https://github.com/NAMEWTA/huhu/actions/runs/51877452907/job/160388665346) 停在 `node scripts/check-development-evidence.mjs`。本机在检查点复现 160 项，157 项是本编排旧 `evidence/` 目录中的文件，另 3 项是 `reproduction/cross-computer-2026-12-25/` 下的 bundle 和两个 ZIP。先保全原始提交、散列、正式结论和复现路径，按证据规则整理正式报告与来源并修正引用。不要放宽检查器或直接清空历史。开发期间保留复现能力，整批完成后按编排第 5 步清除临时交接材料，收尾复核目录与 CI。
3. [供应商测试](https://github.com/NAMEWTA/huhu/actions/runs/51877452907/job/160388665095) 有 9,176 项通过、1 项失败、2 项跳过。`CodeBlockView.dom.test.tsx` 的 HTML 预览编辑源码场景读取了未定义对象的 `dom`。先在相同宿主和依赖下复现，区分用例时序和编辑器实现。
4. 对照 `fix/a23-common-product-source-candidate-20261226` 与当前主线。任务编辑器、SSH 主机编辑器的两套拆分需要逐项对照，早期候选另有 `vault-index.ts` 冲突。分支表列明 89 条冲突分支和 10 条无文本冲突但有失败或待选方案的分支，详见[复验条件](evidence.md)。先核对祖先关系，避免对同一修改重复处理。保留独立 QA 的真实历史和普通工作流，未经核对不替换发行工作流。

### 开发进度与验收差距

A 的 24 票和 B 的 15 票都有原票报告。[历史矩阵](source/scope-matrix-e179-05a0-r2/summary.md)在当时的统一候选上没有签收任何一票，后续的定向结果也未组成同一版本的 A24 终验。下列结果来自不同提交，不能累加为整批通过率。

- A04 [#584](https://github.com/NAMEWTA/huhu/actions/runs/51837225163) 普通邮件测试 211/211，仍有格式问题。B13 [#578](https://github.com/NAMEWTA/huhu/actions/runs/51832880933) 已跑 Electron 与 Web 旅程，[#582](https://github.com/NAMEWTA/huhu/actions/runs/51835931124) 同产品普通用例 28/28。
- A12 [#581](https://github.com/NAMEWTA/huhu/actions/runs/51834445140) 五档仅一档观测达到 25 ms，配对不合格。2,000 项监听零漏重，最大心跳间隔约 164 ms，超过 50 ms。A14 [#546](https://github.com/NAMEWTA/huhu/actions/runs/51800530390) 四个冷入口仅两个达标，[#585](https://github.com/NAMEWTA/huhu/actions/runs/51838173950) 的 R29 校验仍失败。
- A23 [#588](https://github.com/NAMEWTA/huhu/actions/runs/51839494405) 的格式、lint 和 SSH 类型检查失败。A24 尚需在同一产品提交完成全部套件、真实界面、跨 Change 场景、性能及桌面和服务端制品核验。后续开发与知识收尾分别推送，最后只升一次补丁并正式发行，三份 Change 不归档。

---

以下为按当时提交记录的历史交接。旧分支名、主线位置与发行安排仅用于追溯。

## 2026-12-25 22:54 UTC+8 · A14 #546：四个实测冷入口中两个达标，仍不签收

[原始 Linux CI #546](https://github.com/NAMEWTA/huhu/actions/runs/51800530390) 的产品为 99e07842，非当前开发整合。安装、完整格式和 lint、双构建、原 497 个具名用例与新增一例均过；另有 R21 141/141、R23 6/6、档案 50/50，不能把重叠用例累加。四冷入口 CSS（含注入原字节）/JS（gzip9）：无库 114874/303553，登录 116416/306749，恢复首页 193620/429927，直达知识库 547208/1601064 字节。前两项同时达到 120000/600000；恢复首页 CSS 超标，直达知识库两项均超。三种返回首页的增量均在限额内，不能替代冷入口。整仓 TS 停在 Ledger，独立继续检查观察到 13 处诊断。原 11 个入口用例实际 5 过、2 失败、4 未运行，其中有一项是三投影结构检验；首个公式/属性聚合用例失败、属性迟到测试超时，原看护在根进程非零后发现一个存活 Xvfb 并已排空。末端合并预算步骤未运行，七入口的独立真实测量仍有原件。见[本次原始资格与永久归档](source/ci-546/official-result.json)；未签 A24，main 未更新、未发行。

## 2026-12-25 22:20 UTC+8 · A14 #545：检查器的树与所验提交不符，七个入口没有新测量

[官方 #545](https://github.com/NAMEWTA/huhu/actions/runs/51798555155) 核对的产品为 99e07842，QA 1bc67829。仓库身份、资源准入通过，起跑约 14.245GiB 可用内存、85GiB 可用盘，无 OOM 变化。Linux 监督器同时要求正确提交与另一个提交的 Git 树，在实际安装子进程启动前即退出 125：安装阶段失败，余 21 阶段未运行。没有运行原 497 项、11 个真实 GUI，不能产生新的 CSS/JS 预算结论。保持原产品、原资源和功能门，修正 QA 绑定并增补真实调用对照，不用孤立构建替代首屏。[逐阶段原收据和六件原 ZIP 的固定位置](source/ci-545/official-result.json)。未推 main 或发行。

## 2026-12-25 22:08 UTC+8 · 原八旅程及三项独立通过；#544 仍卡全仓 TypeScript

[官方 #544](https://github.com/NAMEWTA/huhu/actions/runs/51795913465)，开发源 2e132a5f，QA 22215275。41 阶段 40 通过、1 失败。19 组原登记 166/166；原八个 Linux 真实浏览器旅程 8/8，B09 原跨窗多选/复制通过，其独立稳定命中见证 1/1；另 A23 Electron/Web 媒体控件 2/2。同一 Linux 主机上的两种渲染端不是两个操作系统。核心手势真实，但本轮一次通过不能反推 #541 的偶发问题永久消失。

普通 lint、格式及桌面/Web 构建通过，全仓串行类型检查首停 Ledger 测试夹具第 186 行 TS2554；后续包不冒称绿。整次官方仍失败。[各分区、原始手势/独立诊断、类型错误及119项原ZIP的固定回执](source/ci-544/official-result.json)。不代表 A24、各平台真实安装或发布；原包只留于固定祖先，最终删引用前须由远端 main 可达并在新 clone 逐字核读。

## 2026-12-25 21:45 UTC+8 · A12 #543：同宿原始 10k 配对，四档性能仍红

[官方 #543](https://github.com/NAMEWTA/huhu/actions/runs/51793461763)，A 81ed9dc1、B 51bb708c、QA d0a052f9。原驱动、同宿独立安装、11/11 阶段运行完成，两侧 255/255，无失败/超时/跳过；B 的三条真实相对路径/身份用例全部通过，每侧 249 次磁盘审计。原五档 hot p95 (0/1/10/50/100%)：A 43.602/71.279/175.714/577.830/1072.189ms，B 0.795/28.111/163.841/737.531/1454.495ms；B 只有 0% 通过 25ms，高两档慢于同宿基线。单对不等于最终五对或平台/发行验证，A24 仍 0/39。

[逐档和各查询类型的回执、固定原始 ZIP](source/ci-543/official-result.json)。30 个 CRC 和官方 SHA-256 核验；原件留在祖先归档而非 live Change，删末次引用前必须从最终远程 main 及全新 clone 读回。

## 2026-12-25 21:25 UTC+8 · A20 原门 #542 仍未达

[官方 Linux #542](https://github.com/NAMEWTA/huhu/actions/runs/51790741670)，源 40dd0e33／QA 6722f470。8 组原登记 57/57，原生 Electron 真实合成回环 SFTP 一次调用返回 5,000 项，独立提交 16.0ms、双帧 38.5ms。原五次同条件/335 范围完整，实际双帧 **69.5、64.7、58.4、59.2、80.2ms，均超过 50ms**。独立分段 commit/first RAF/second RAF 中位数 32.1/13.3/12.8ms；同树仅交换设备偏好模块的五对 commit 均减少 0.8–4.2ms，双帧有一对增加 7.2ms，所以不证明整个版本更快，也不替代原门。18 阶段通过、1 不完整，整次 run failure；没有重试。

[逐项官方回执、53 项原 ZIP 的固定归档链接](source/ci-542/official-result.json)。开发线后续 8181de86 不等于这个产品源，A24 仍 0/39。归档提交删除末次任务引用前必须由最终真实远端 main 可达且在全新 clone 读取。

## 2026-12-25 21:00 UTC+8 · #541 终态（不得据此发布）

[#541 真实 Linux](https://github.com/NAMEWTA/huhu/actions/runs/51787923308) 在产品 5d43eeeb、QA a0a0c26d 上结束为失败：19 组普通 **166/166**，实际原始 GUI **7/8**（零重试），38 阶段为 36 通过、1 失败、1 不完整。B10 两条原附件旅程均已通过；B09 中段修改键多选在真实 Electron 的原断言（691 行）失败。实际首个 pointerdown 以前视口已经上移 182px；仅凭这段时序不能认定根因。lint、format、产品及 Web build 通过。串行全仓类型检查首停 @huhu/kernel，仅该失败阶段报两个诊断；后序工程尚未证明。

[逐组正式回执、原 ZIP 固定提交与两处准确诊断](source/ci-541/official-result.json)。原 ZIP 未放入活动 Change 树；发行清理前必须证该固定归档提交可从最终真实远端 main 到达并能在全新 clone 读取。开发后续 647a83f9 与 40dd0e33 不等于本次产品父。A24 仍是 0/39。

## 2026-12-25 20:55 UTC+8 · 交接增量（不是最终签收）

当前开发整合 [647a83f9](https://github.com/NAMEWTA/huhu/commit/647a83f9b3e8b3e7eb515933148a8f0f50315d75)。冻结运行中的候选和后续开发分开：[Linux #541](https://github.com/NAMEWTA/huhu/actions/runs/51787923308) 的产品父是 **5d43eeeb**，保留原 8 个真实旅程，普通登记 160+6；102 个控制、38 个命令准入/120 个拒绝不等于旅程通过。主线仍 2c0bcd3f，公开版 v0.0.23，最终同 SHA 0/39。

- 编辑器真实四段包级严查已通过。旧 fixture 在错误工程导致 6 个诊断；仅该未改 fixture 转入严格 host，其四个真实供应模块未被替身代替。
- 两个固定源码供应在 R21 独立双父上的 11 个原始步骤符合预期；四件可重建，Open Knowledge 和 ORCA 的 Git 文件表均闭合逆→正→逆。**不能当作首屏/整页预算达标**，也不等于晚合入的 96256dd3 已重新全测。
- PluginCenter 旧/新行为各 14/14，真实工作台 TS/锁定 lint 通过。根从 1127 行降到 375，六个辅助各 32–267 行。共享 KeyValueGrid 详情及真宿主仍未签，不能写整票通过。

[按真实 SHA、双父、原包、散列及未验范围复查](source/ci-541/candidate-custody.json)。以下是有日期的历史断点。

## 2026-12-25 20:38 UTC+8 · 先读：三个 Change 的真实交接状态

当前开发整合 [`eea70cbd`](https://github.com/NAMEWTA/huhu/commit/eea70cbd64b08666c4b4e31c4b5392d4f9951d6c)。**最终同一产品 SHA 签收 0/39，不是零项已实现。** 已核远端 main `2c0bcd3f`、公开 Latest `v0.0.23`；本批尚未推 main、删除分支或发行。以下各项来源不同，不可相加或当 A24：

| 事项 | 已在真实入口证实 | 不能据此签收 |
| --- | --- | --- |
| A01 原基线 | [#540](https://github.com/NAMEWTA/huhu/actions/runs/51783867597) 12 阶段真执行；11 通过，原 Web Notes 一次保存，API 与磁盘一致。[三次原始时钟对照](source/ci-540/three-original-worker-clock-observations.json) | 原 worker 结束时间仍为空，E1 无合格原测量；20 个仪器控制不是产品结果。 |
| A12 watcher | [#539](https://github.com/NAMEWTA/huhu/actions/runs/51783076649) 当前 63/63；2,000/2,000 完整索引回读，无漏无重。[原采样与独立诊断](source/ci-539/original-and-diagnostic-watcher.json) | 原最大间隔 155.920ms，扣去标称 20ms 后 135.920ms；两项都须严格 <50ms。诊断计时和受限搜索分开。 |
| A14 / A23 / B10 | [CSS 归属与作者检查](source/ordinary-native-slices/64fe-physical-css-ownership-and-ui-author.json)：作者检查零问题、60/60、CSS 原 5/5；三投影同为 101,510B，仅 CSS 投影。[B03/B10 实际作用域](source/ordinary-native-slices/eea70cbd-b03-b10-and-independent-a23-gate.json)：B10 同一已挂载表面在两侧各 81/81，真实 vendor 与 host 项目退出 0。 | #534 原四冷入口 CSS 120,386 / 190,989 / 121,928 / 544,577B，全部超 120,000B；新的投影不等于实际冷首用。普通编辑器类型项目仍有 6 个归属诊断，B10 原桌面回归未签。 |
| A20 | [#537 原五样本与同树配对](source/ci-537/original-and-same-source-window-frame-boundaries.json)：SFTP 功能与独立原生旅程通过。 | 原五轮 0/5 ≤50ms，p95 76.5ms。配对不是两套完整 revision，也不是物理显示证据。 |
| A22 / B03 | [#538 双宿标题交叉核对](source/ci-538/a22-failures-two-host-custody.json)：Linux 644 过/3 失败/21 跳，Windows 483/9/2。Linux scope 2/2，Windows 0/2。B03 新确认/取消分支完整普通 67/67。 | 共享 3 个失败标题，但 Git 在不同步骤；Windows 独有 6 题。不以测试标题推导根因，不把新普通 67/67 认作双宿回签。 |
| A23 规模 | [固定 A11 源码阈值与实际红门](source/ordinary-native-slices/eea70cbd-b03-b10-and-independent-a23-gate.json)：独立 checker 源叶 `d32126e1`；在 `815ce5c2` 精确比较完整 1,575 个文件，39 个 >950、另 79 项独立阈值/棘轮违例，118 项。 | 该工具尚未登记到普通 main CI。须对冻结产品、不可变 A11 和真实前一主线 SHA 复验，不按本机第一父随意重设基线。 |

接下来依次实测明确修复，冻结同一产品候选完成 A24/39 票；再按 [Program](program.md) 的两次主线推送及对应普通 CI、复盘和清理、版本化主线及其 CI、正式 patch 发行与五份下载后哈希回读执行。开发或 QA 引用不是清理名单；先证保留的原提交均从最终真实远端 main 可达。下文为历次检查点，不能覆盖此处或更晚的实测。

[中途提交/双父保全清单](source/branch-preservation-register/README.md) 是回收分支前的可复核基线，不是可删除名单。

[Linux #480–482 原件](source/linux-480-482/README.md)：B13 已出2/6张图，原默认2k监听最大超额172.094ms且无丢失，另一物理探针在产生任何样本前停止。不是最终验收。

[Linux #478–479：真实入口预算与历史仪器](source/linux-478-479/README.md)。四种入口均实测而 CSS 未达标；两种200笔记仪器真实保存，但都无合格基线。另有两组 Mac Node 24 局部证据，非同 SHA 最终验收。

[Linux #476–477、原件和三十九票审计快照](source/linux-476-477/README.md)：10k A/B 五档均未达标；整合候选已有 6/7 个普通旅程通过，仍保留逐名缺口和一项真实图谱失败。没有最终 A24、主线或发行签收。

新收据 [Linux #471、472、473、475](source/linux-471-475/README.md)：A15 旧版 0/24 实际目标字形，新版 24/24；B13 晨间 07:15 已更正但 1/6 图且两项真实旅程仍失败；#472 未起任何 job。分开看每个产品 SHA，不能替代 A24。

Linux [#467–470 原始回执和各自边界](source/linux-467-470/README.md)：A12 有界重试已复核；A22 逐条清点不完整；B13 真实捕获与 DST 未过且早晨读数与原型不同；A14 结构 CSS 仍超标、真实入口尚无合格收据。没有最终 A24、主线或发行签收。

Windows #456 和 Linux #463–465 的[正式原件与范围](source/windows-456-linux-463-465/README.md)：Windows 五套定向全过；A05 旧首败行未证；A15 禁用色即时恢复；A22 首次包装测试未开始。这些不是主线或发行验收。

## 最新已归档证据 · Linux #455–462

[原始收据、指标及哪些没有运行](source/linux-455-462/README.md)。#459 三端 CSS 仍超标；#462 仅确认 Linux 同一文件旧红/新绿。Windows #456、各开发分支和同 SHA A24 独立核对；main/发行未由这些验证推进。

## 前一轮正式结果 · A12 与 A14

[#452–454 原始收据与未达门槛](source/linux-452-454/README.md)。A14 定向测试和生产图通过，三款投影必要 CSS 仍为 195,785 至 197,230 字节，三项质量检查失败。A12 统计反例和限定功能验证通过，原 10k 同机各 255 次调用均成功，但五档热 p95 全超 25 ms。两票与整批均未签收。独立主线文档提交 `c2bc84803` 需在最终合并时保留；它不是本批交付。

## 当前验证优先级 · 2026-12-25 接续

- Windows [#449 完整正式回执与四个原生/单元用例表](source/windows-native-full-449/README.md)：2/2、23/24、181/182、33/35，0 skip。此前 9 MiB 两种中断和派发前真取消已通过；新首败为合成桌面 OAuth、IMAP 缓存用例、实际 IME 组合阶段两断言。OAuth 修复叶 [90f964658](https://github.com/NAMEWTA/huhu/commit/90f9646580546be46584c86c1213a41994038d20) 仍待同源复验。
- A12 [#450 回执监督失败正式结果](source/linux-a12-witness-450/README.md)：旧反例未认证、A/B 未运行，不能计入性能或功能通过。先修监督回执，按原功能门槛复验。
- A14 已保全独立产品叶 [fc768a97b](https://github.com/NAMEWTA/huhu/commit/fc768a97b8115a5ec7a77fc828f012cf2797a347)（唯一父 d7889f244，48 个文件、原有六个组件样式 100 条规则静态零遗漏）。[精确同源码非发行 CI](https://github.com/NAMEWTA/huhu/actions/runs/51706635728) 包装 408b5a085；以回执终态签各项，不能把静态审阅当作实际 CSS 预算或真实用户首可用通过。

**当前有效范围（2026-12-25 09:56 UTC+8）**：恢复全部 39 票。完成本文两次开发/收尾主线推送及相应 CI 后，用户要求从正式 `main` 作一次 patch（+0.0.1）正式发行；再安全回收本批 worktree 及已经证明由 `main` 包含的其余分支，最终只留 `main`。未通过之前仍禁止发行，不部署、不预览；三份 Change 保留原目录。旧回执内“不发行”指原阶段或历史授权，不是新终点。以 [program](program.md)、[spec](spec.md) 和 [handoff](handoff.md) 最新条款为准。

**当前接续，不是验收回执。**
- A01 验证脚本修订已保存在 `fix/a01-note-asset-calibration-20261225`，两次独立提交 [049dff399](https://github.com/NAMEWTA/huhu/commit/049dff399f86a2bd9902aca71ac884f724f47ccf) 和 [f7ca63fd7](https://github.com/NAMEWTA/huhu/commit/f7ca63fd7fcd8fcba3fb8c2f4ab2da3f77df1551)；父为本接续线 f5aba29。修复测量入口、区分首可用和真实编辑保存；尚未在本批目标宿主跑通，不能替代 E1/E2 结果。
- A12 小型正反例及功能诊断与原 10k 比较独立；另有后继工作叶 `fix/a12-watch-plain-wikilinks-20261225` [e6a22e1ae](https://github.com/NAMEWTA/huhu/commit/e6a22e1aef98075c0a8834c19fbc30e2d524cbb8)（单测 de5a34b3c → 产品；父 de2478550），不等于观察器最大阻塞达标。
- [Windows #449](https://github.com/NAMEWTA/huhu/actions/runs/51704153455) 已终止为失败，产品 bdb38da11，CI 单父 8c35939be。安装、构建、Chromium 及两个原见证成功；完整 Mail、Mail 单元套件、完整 session 三阶段分别退出 1。四个其他作业跳过。详细数量与新首败只凭 GitHub [原件](https://github.com/NAMEWTA/huhu/actions/runs/51704153455/artifacts/17816472902) 解读（64,558 B，SHA-256 `b4eac60272dbad1441cdf318f9cdffa1103af8e4e05443b0369a8bb610b7ad4c`），不能以阶段退出码猜某个测试是否失败或另发同源重复跑。

## Mac 接续 · 开发分支和验证状态（非最终审核）

| 作用 / 直接父 | 当前可恢复提交 | 验收范围 |
| --- | --- | --- |
| A04/A13 共同产品 `qa/workbench-delivery-w12` / dddf248c6 | [修复叶 bdb38da11](https://github.com/NAMEWTA/huhu/tree/bdb38da116d58b340109bf50f53df9a6d21a0763)，依次 e163f4053 → 6a81e1cd3 → bdb38da11 | 分别修真上传中断的两个后端结果、四槽实淘汰后IME、未发POST时的真取消；三次独立推送，不以跳CI算通过。[#449](https://github.com/NAMEWTA/huhu/actions/runs/51704153455) 绑定CI 8c35939be，唯一父bdb38da11；完整复验按实际终态更新。 |
| A12 原叶 `feat/a12-restricted-search-and-read-models` / c9ffe5f1b | [修复叶 de2478550](https://github.com/NAMEWTA/huhu/tree/de2478550586b0e8396e98651f52a128c255b4ad)，依次 6c8c6769e → 7b9f59ce3 → de2478550 | 独立加入旧量尺的复用语句反例；按调用计量实际执行；最后才优化产品中同次已核验文件键的重复构造。三个检查点均非性能通过，仍需同宿主的小正反例以及原端到端每比例p95、真实外改至全量回读。 |
| A14 原叶 `fix/a14-feature-widget-css` / d7889f244 | [#448](https://github.com/NAMEWTA/huhu/actions/runs/51703912341)，CI-only 7955a9137 单父d7889f244 | Linux三产物和私有CSS归属通过；必要CSS在三个投影均超120KB。[正式结果](source/linux-renderer-448/README.md)。 |
| #447 原错误实验与交接 | 原产品523fa320b → CI 8f0d2ac2f；[原回执](source/windows-native-original-447/README.md) | 0/3；精确首败用于后续修正，不能给绿。 |

修复与验证叶未提前合主线；生产候选不含用户现有主检出改动。分支未通过对应签收及同源组合验证之前不改 main，不执行两次最终推送、收尾删除、打标签、发行或部署。没有用仓库里的历史绿色替代当前39票终验。

**2026-12-25 09:40 UTC+8 · 已在用户指定 Mac 恢复开发。** 原产品、Windows [#447](https://github.com/NAMEWTA/huhu/actions/runs/51702913488) 三条原用例 0/3 通过，首次定位实际断言 Mail 1867、session 237/322；[正式报告和两份原生回执](source/windows-native-original-447/README.md)。先独立修复并在新 SHA 完整复验，不以诊断代替同 SHA 全量。主线暂不合入，先保全未验叶；A12/A14、A01 基线、其余39票以及A24仍待验证。

## 2026-12-25 09:18 UTC+8 · 原SHA远端保全与#446最终实证

最新接续优先于下方历史记录。实际通过 GitHub 正常非强制推送并回读原 [fix/a14-feature-widget-css](https://github.com/NAMEWTA/huhu/tree/d7889f244c45f0e81d02344efd393dc1488a7103) ：原始 commit `d7889f244c45f0e81d02344efd393dc1488a7103`，tree `2d068a7ecef69b83dd80f2058f68cc956992ca6b`，唯一父 `a14878971a8c81d9dfd2d6ffc8f23842160e6a40`，官方 Actions 查此SHA为0；这是未验收保存提交，不算通过。原 [branch-map](reproduction/cross-computer-2026-12-25/branch-map.tsv) 的29/29真实本地开发分支原SHA全部精确可恢复，13个实际远端refs覆盖了所有原始祖先；29组有序parents及实际祖先关系已逐一再核验。两实际worktree均可依原分支获取，无需旧电脑。接收者从[恢复说明](reproduction/cross-computer-2026-12-25/README.md)进入，原 bundle 仍作为独立精确恢复的备份。

官方 [Windows-only #446](https://github.com/NAMEWTA/huhu/actions/runs/51570193849) 是 CI `4826027886bee204ea8be8c355621aee7024f9a0`，唯一父且原产品 `523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c`；Windows [job159386735957](https://github.com/NAMEWTA/huhu/actions/runs/51570193849/job/159386735957) 失败，另4jobs skipped。已经从官方 [artifact17762591325](https://github.com/NAMEWTA/huhu/actions/runs/51570193849/artifacts/17762591325) 真下载、校验，并在 [本Change保留官方脱敏结构化验收原字节](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/reproduction/cross-computer-2026-12-25/windows-native-v2-51570193849-artifact17762591325.zip)。65,178 bytes，SHA256 `2238fbd56622f47b875785d4324ccbd8f13ae51da39245b548fe1fddb243cf16`，21个仅JSON/JSONL成员校验CRC、JSON结构及敏感模式；不含原始日志、用户资料、构建产物。避免此前官方artifact到期导致接续失证。

| 门禁 | 实际原case结果 |
|---|---|
| 资源准入、依赖、生产build、Chromium | PASS（此 Windows CI scope） |
| 两条原A04定向见证 | 2/2，通过，另22为设计未选择，不是全量通过 |
| 完整 native Mail | 23/24，1失败，0skip/todo |
| 完整 Mail Vitest | 精确24文件，181/181，0skip/todo |
| 完整 native session-flush | 33/35，2失败，0skip/todo |

三条确切失败（artifact中均为unexpected、outcomes failed；覆盖数一致）：

- `tests/e2e/workflows/mail.spec.ts:1805` **窄屏 Web 工作台流式上传 9 MiB 邮件附件，重开草稿验证哈希并可取消**，13,571ms。
- `tests/e2e/knowledge/session-flush.spec.ts:224` **C06 停放恢复读盘在途时保留富文本组合输入，条件保存仍保护磁盘新版**，9,596ms。
- `tests/e2e/knowledge/session-flush.spec.ts:293` **C06 停放恢复读盘遇到组合输入时，磁盘回退也只自动保存提交后的文字**，10,000ms。

先在合法同产品候选、按原真实fixture定位这三条，再保原全Mail/session全量复验及跨Change场景，不根据当前报告臆测失败根因。历史其他宿主/局部通过仍只适用其原SHA/范围；A04/A13均不签整票。A12 restricted search/watch门禁仍红，A14新私有CSS生产图中断，并无最终同源A24三安装器/Linux服务端验收。当前无产品分支符合提前合入main的条件；`origin/main`仍 `3e0fc410d63664f1816c470ad691428bcbeb3a23`。当前仅保存与交接，不触发新QA、不开启新开发、不做两次最终main推送、发布、归档或清理。

## 2026-12-25 09:14 UTC+8 · 跨电脑接续保全（非整批验收）

用户本次优先要求将现有成果 commit/push、把跨电脑持久化材料放入本 Change 和将尚不具备合入资格的 worktree 保全远端，而不是继续扩张实施/重复全套。原39票硬门槛与禁止升版、标签、发行、部署、归档不变；仍不得提前清理 reproduction。已实际恢复原云工作机，昨日 A14 52已改+14未跟踪源码文件全部仍在，确认tracked diff SHA256 `2dc9c6b15ada885843a8393cc38ffda259f751c5242d60048eff18266e36fe10` 与停点一致，逐个核定路径后将66文件完整提交原 `fix/a14-feature-widget-css` 叶 `d7889f244c45f0e81d02344efd393dc1488a7103`（tree `2d068a7ecef69b83dd80f2058f68cc956992ca6b`，未验收 `[skip ci]`）。两实际检出源均已提交、无源未跟踪；一检出是本次专用 `handoff/workbench-delivery-2026-12-25`（原A14叶真实保留），另一为历史独立积分树 `qa/workbench-delivery-a04-native-v2` `4826027886bee204ea8be8c355621aee7024f9a0`，保留现有开发资料；接手电脑可自己创建独立worktree，无需旧机器或旧目录。原云可用盘约16 GiB，今天没有重跑构建/产品测试；下一电脑依据根AGENTS及environment现实资源重新准入。Mac若使用仍只限用户明确指定路径隔离范围，不读取其他资料或做系统安装。

**跨电脑入口：** [恢复说明](reproduction/cross-computer-2026-12-25/README.md)，[原 A14 精确 Git bundle](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/reproduction/cross-computer-2026-12-25/a14-feature-widget-css.bundle)，[候选归档](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/reproduction/cross-computer-2026-12-25/candidate-patches.zip)，[逐原件内容/基准/依赖索引](reproduction/cross-computer-2026-12-25/candidate-index.json)，[实际29本地分支及有序parents/远端祖先映射](reproduction/cross-computer-2026-12-25/branch-map.tsv)。独立bare恢复已实证 A14 原3提交、原tree完整（唯一prereq57dd，未重写）；100份实际仍需接续的patch/协议/指纹逐byte校验，无选定件缺失，不带源快照、用户数据、凭据、依赖、原始日志或临时build。旧已被合入/替代的A13、A04等patch不重复保存。候选ZIP不允许整体apply，逐票独立核基准与真实行为。若原A14直接远端ref已建立核对SHA/tree后直接fetch，否则按README bundle原样恢复；不可用伪造SHA替代。当前交接以QA `dddf248c6b0f49e29af0f9d894647ee6f8485486` 为底，不用旧分支文档覆盖新交接。

**A04 新实证 #446（替代昨日「待触发」状态）：** 被取消的原候选 v1 [51569180500](https://github.com/NAMEWTA/huhu/actions/runs/51569180500) `996da363c...`：意外同时运行未单独资源准入的Linux vendor；Win前置13.43 GiB过，其 owned-command 初始context还仅允许旧w12 ref，install exit125，build/Chromium/2/24/全Mail/session均未运行；全run实际取消。已修正独有v2 [51570193849](https://github.com/NAMEWTA/huhu/actions/runs/51570193849) `4826027886bee204ea8be8c355621aee7024f9a0` 唯一父原产品 `523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c`（仅3批准CI/guard文件变化）；独有实际Windows [job159386735957](https://github.com/NAMEWTA/huhu/actions/runs/51570193849/job/159386735957) 失败。实际资源准入/依赖/生产build/Chromium通过；两个原始 A04 Windows 定向见证 **2/2通过**；原Mail全Vitest project **24文件通过**；完整 native mail.spec.ts、完整 native session-flush 各实际 exit1 失败，不能用定向、单元或旧源证据冒充。其余4个job均实际skipped。官方脱敏 [artifact17762591325](https://github.com/NAMEWTA/huhu/actions/runs/51570193849/artifacts/17762591325)，65,178 bytes，SHA256 `2238fbd56622f47b875785d4324ccbd8f13ae51da39245b548fe1fddb243cf16`，有效期至2027-01-07 11:08:41 UTC。若未保存到本交接，接收者先官方权限下载、校验SHA、读取 `summary.json` 及case结构结果，列真实失败title/line/count；当前只核实阶段状态，不虚构case细目。禁止重跑已取消旧run假装新证据。原A04/A13产品 scoped 本地237/237与精确523fa build通过仍有效，仅限其源/范围；新完整native失败不签A04或A13。

**A14 本轮实证与下一步：** 原tests-only `505a66b105359571b732d6393ed6c0663eb85713` 实际2/2红（根data-table CSS与Gateway旧入口）；私有6组组件及共享保留源真实ownership5/5。首次全UI249/348，98旧测试仍从已经移除根barrel导入组件，另1是同原未改tokens.css格式换行、不是曲线数值；测试fixture迁真实子入口、PostCSS比较真实语义值 `a14878971a8c81d9dfd2d6ffc8f23842160e6a40`，原断言不删、不改曲线；全UI34文件348/348，Notes image-view21/21（369/369，无未捕获）。真实本地 `pnpm build` 被暂停中断exit130，standalone未启动、新renderer图/新指标/全strict/quality未验。上个已构建 A14 `57dd8ef3ffd29563630a21188aab2163c24ac8d6` raw CSS Desktop227553/Web228998（>120KB）；JS gzip约497/496KB，未完成四真实首用。先在原d788干净检出按项目Node24.24.0/pnpm12.10.1与冻结依赖安装，真实 `pnpm build`、`pnpm --filter @huhu/web run build`、`HUHU_U0_DESKTOP_APP="$PWD/apps/desktop" pnpm e2e tests/e2e/workflows/feature-widgets-css.spec.ts --workers=1`（实际构建图的静态产物测试，不是浏览器首用）。然后 `pnpm typecheck` 含根vendor declarations先决，`pnpm lint`、`pnpm format:check`、`pnpm knip`，按原A14四真实E1及CSS/JS预算再继续下一date-controls候选。严禁降低 E1/E2 或拿旧产物通过替代。

**主线资格：** 39票最终同产品SHA的新终签收仍0；A02–A11的10票旧历史合入/有限历史通过（A04已发现真实回归重开），不能作为新的A24。`main`/`origin/main` 实际仍 `3e0fc410d63664f1816c470ad691428bcbeb3a23`，其 [#440 CI](https://github.com/NAMEWTA/huhu/actions/runs/51491770135) 三平台lint失败、vendor通过；非新候选。A01/W1/W2、A12 E2原p95 25ms/watch50ms仍严重未达（不许减权限扫描/原子性），A14 CSS与E1、A15–A22真实UI/能力契约/安全、B01–B15前置与原票、A23/A24三平台桌面安装器/Linux server同提交与双main推送/反思/清理未完成。无新产品分支足以安全推进 main；本次专用交接分支不是main交付，保留原DAG。先取得 #446真实逐case失败证据、并按原分支推进；共享真实A04/A13 scope可复用且其它旧参与者/全局主进程多窗口真正actuation、native IME、Mac受限IPC仍待验。

### 建议使用的技能与接续提示

先 `dev-handoff` 读本文件与同 Change [program.md](program.md)、[spec.md](spec.md)，核上述远端、原sha、bundle及资源；依 `dev-workflow`/`dev-program` 判断前置，`dev-worktree` 从叶到原直接父做独立真实双亲组合验证，`dev-build`/`dev-verify` 实际原回归与原门禁；冲突用 `dev-merge-conflict`，最终全部达到原终点才 `dev-reflect` 及收尾。不从main重开或拿旧任务回执代替实际条件。可复制提示：

```text
使用 dev-handoff 读取 .agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/handoff.md，核实当前origin真实分支/精确SHA及本Change跨电脑恢复包、#446失败证据、实际资源，优先完成最早原门禁和A14已保全叶。沿原39票/双提交交付与禁止发行归档约束继续，不盲apply候选、不提前main。
```

## 2026-12-24 18:46 UTC+8 · A04 / A13 独立积分树组合、固定 native QA 下一步

**当前实证组合不是 A24 或整批签收。** 39票最终同 SHA 尚无整票签收；A02–A11 10票旧主线历史通过/合入，A04重新打开，其他旧票历史范围仍需最终组合复验。远端 main 仍 `3e0fc410d63664f1816c470ad691428bcbeb3a23`，禁止提前 main、升版/标签/Release/部署/归档。真实新 QA 产品 `523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c`（树 `6c81583d31d20ae5e4d5c449a66f3b06c9e1da12`）含已真核的 A04 原回执、global 先获许可后另一参与者等待时新编辑、确切 Vault scope、picker跨新会话、Home布局迟到和A13异常导航。独立积分树真实27 frozen offline install 2.9s，同卷 hardlink；唯一app-shell测试冲突保双方，不用旧文档覆盖新交接。原9文件237/237无未捕获异常；生产build18s/新exact SHA build-info 523fa、0.0.23不变；新清洁积分strict首败是未生成vendor declarations，依根规则真实3 vendor build:types后原strict三包93s、全lint/format2303/knip真实全过，不放宽。

逐级双亲：`b86983cd3a4995afb356e19c84ccde1690c8c8b9`=d51487d6+d6b8142e，`684dd41d947ceefb0c5e5488801960f2898c2878`=775f1f0b+b86983cd，`c5a28890949248b1041a5c0bfd44ad3568b2f12f` nofile已实际非强推回读 A04 ref，`523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c`=d6b8142e+c5a28890。积分树验证后实际父检出只FF到双亲M，各真实tree相等，各叶最终SHA在QA可达，本地无他人未跟踪/暂存。原A12开发ref最新 `c9ffe5f1b356aa12f2217faf3f8af6a9d6026e96` 已非强推回读，双亲 `7e0c74259ab947be26c8f9ec0767d68527358727`=a7d226c35+bb2b6f086，固定SQL复用原77/77、严格TS，仅定向，不改权限、不实称新的M2通过；尚未进本 A04 scope product。旧A12分支无最新主线evidence路径，正式证据在最新QA原票。见 [A04](../2026-12-22-product-perfection-overhaul/evidences/04-mail-richtext-oversized-and-outbox-recovery.md)、[A12](../2026-12-22-product-perfection-overhaul/evidences/12-restricted-search-bm25-and-read-models.md)、[A13](../2026-12-22-product-perfection-overhaul/evidences/13-ws-subscribe-first-and-safe-keepalive.md)。

优先新 `qa/workbench-delivery-a04-native` 仅Windows普通非发行候选，固定 product 523fa320；源/候选严格唯一路径差异（ci.yml和探针脚本），真实资源10/40与3/10/85/90、独有进程/证据，先两条原真实Windows首次失败（原准确title定位新行，仅选2，不冒称24），再原完整24 mail.spec、原全 Mail 24文件项目、原35 session-flush。不重跑旧619源 run、不发布，不跳过真实失败。旧 [51554529426 attempt2](https://github.com/NAMEWTA/huhu/actions/runs/51554529426) Linux45/45、Windows22/24+其它157/157，只旧源；新真实CI未触发时不能号称运行。Dot口径四原Mail网络红与旧源原样4/7复现，保留网络策略；主进程多窗口最终actuation、其它业务current、Mac本机压力/IPC目录、原真实IME、A24三平台安装器仍未验。A12 p95 25ms/watch 50ms仍不满足、A14 raw CSS227553/228998仍大于120KB；其余39整体尚缺。A14追加控件/日期私有样式、A18搜索、A19事件范围、A21时钟与B候选均仅隔离准备时不算实际；继续最早原门禁，不拿CSS推测、静态补丁或跳过原基准作绿。保留三Change与reproduction，未到清理阶段。

## 2026-12-24 18:15 UTC+8 · 独立开发保全、两宿主证据与已知回执/导航首败

**仍未终验，不推 main、不发布。** `main` 与远端主线仍为 `3e0fc410d63664f1816c470ad691428bcbeb3a23`。用户要求完成阶段及时 commit/push；实际非强推并回读的开发检查点：A12 `a7d226c35068e6f9f65b9b18ac5ce2432f98cd53`、A13 `c2e4a1e453fd137892f2e167160de5557a5b322e`、A14 `57dd8ef3ffd29563630a21188aab2163c24ac8d6`、A15 `998c51c56c18e4960feaee4a94ce745e60cafa1c`、整合 `a5722115ee762b86797d0c7b06899a30f1b43e44`、试验 QA 旧 `7eb0d39973a33c21c51992a94bc55fb08242ca95`。这些均保持原完整 Git 父链；末端 `[skip ci]` 是无文件变更保全，不是 CI 通过。最终两次 main 必须以实际合格的普通非发行工作流回读验收，不带该标记，若推送不触发需按 A23 设计正规非发行 dispatch。以下记录覆盖旧“原分支未推进”的陈述。

- 用户明确允许本批 Linux/Windows 普通非发行 CI 临时资源准入。精准源产品 `619869305d915367dc2c1cf361bfcbd86b486d09` 的受控 CI 检查 `da500145eeb7c05d8906be599d4edb7462b99efd` [51554529426](https://github.com/NAMEWTA/huhu/actions/runs/51554529426) attempt 1 Windows GitHub 内部错误、Linux 被取消，不算验收；同一 run 合法失败复试 attempt 2 整体失败。Linux 遵照实际准入、真实 AF_UNIX S1、IPv6 24、public-host 17、knowledge-jobs 3，45/45 无跳过，受控子进程均退出 0。Windows 准入、install/build、Chromium，package 58、operations 98、S1 pipe 1 均通过；原 `mail.spec.ts` 真 22/24，失败 1451（离开时两笔分栏设置写与迟到读取）与 1674（草稿失败保留、重试离开并返回编辑），仍红。只适用于该源候选，不代表最终 A24，Linux 真正非发行 server 包与另一个 A14 源产物也不能混 SHA 作最终证明。Mac 用户限定目录内宿主压力不足，且现有真实 IPC/Keychain 目录边界不获授权；原生安装器三平台仍未验。
- A13 新独立 QA 叶 `fix/a13-navigation-settlement-exception`。旧产品 tests-only `d89711c75` 额外 4/4 失败、3 个未捕获拒绝；页内真实 section 新旧导航竞态 `8bc15a609` 首败 1/1。产品 `d5a482744eba9a9b4831c9d4a56fd7a1d309bbff` 让四槽结算原承诺拒绝同一实际错误、已改变工作台槽位不误回滚、历史 Back 前后与更新的真实模块/section 保留；严格 TS 首败四个闭包 nullable 错误，不放宽类型，复验完整类型、定向 lint、原三个正式文件 66/66，无未捕获异常。双亲 `1fe4e9612fc877a682a97d0c2cc29681260f1a21` = 旧 QA 7eb0d3997 + d5a482744。详见 [A13 原票证据](../2026-12-22-product-perfection-overhaul/evidences/13-ws-subscribe-first-and-safe-keepalive.md)，不是 A13 总票通过，也未在 main。待 A04 真实验证后再作组合和同源真实宿主。
- A04 专有 `fix/a04-mail-lifecycle-guards` 当前 `29c9892498176474e1a00fffa1cb0e8c003a437c`，未合。真实原分栏观察器共享单 query 请求而非伪造两次读，V3 leave 14 个 pane、15 个 store 回归及严格 TS 通过。附件 tests-only `393037ccf` 真 7/16 首败、修复 `b52eb91ac` 同原请求句柄 POST 前登记、撤权立即失效、匹配迟到回执/未知不可重复发送、存储失败零 POST 且只取消未使用申请。附件 16/16、原 Web logout 38/38、严格 Mail 类型通过。V4 增补 8 新例首跑，其中未知结果保留回执再停靠为真实失败，6 例 jsdom Range 缺 `getClientRects`、1 例 discard fixture 超时，不把工具不支持当产品断言；必须修几何/时序 fixture 复现真实红，再独审实际产品。窗口退出不能推断 sessionStorage 跨标签持久，真实 IME 与原两条 Windows 流程仍未复验。
- A14 分支最新保全已记录 source 所属 CSS/真实 Noto fallback 及 Linux 非发行服务端包，真实图 Desktop raw CSS 227553、Web 228998、standalone 228983，低于原 695099/556729 但**未达 120KB**；JS 约 497/496KB gzip（同口径），四条真实首用和激活失败重试尚未执行。优先保留 A14 自己的完整所有权和原型证据，合并时不得丢本主交接。
- A12 原 E2 安全扫描及 watcher 性能红依旧：不得用异步 watcher 作为同步权限/文件身份证明，不得代次缓存未授权路径、更改原阈值/fixture 或暴露部分索引。下一步有限固定 SQL statement 复用、精确原功能复验、合格宿主同原 E2。没有全量同 SHA 合格证据前，A01–A24、B01–B15 仍非整批签收。

## 2026-12-24 17:49 UTC+8 · 用户明确边开发边推送：六个真实开发检查点

以下仅开发接续保全，不是正式 A24 两次 main 推送，也不签任何未验票。用户明确要求每完成实质阶段 commit/push。以下六条均已真实GitHub快进/新建、每个远端 ref 回读与 Git 对象一致；`main` 仍 `3e0fc410d63664f1816c470ad691428bcbeb3a23`，不升版/标签/发布/部署/归档。新 marker 都是原父完全相同的 tree，不撤销/重写任何原开发提交。原普通CI的三平台未全部满足资源门禁，按 [GitHub 官方跳过规则](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/skip-workflow-runs) 暂存零文件 checkpoint `[skip ci]` 避免不合格自动重跑，绝不是验收通过。正式 A23 必须保留实际普通非发布 main 触发（必要时增加 `ci` 的 `workflow_dispatch` 而非发行工作流，确保合格资源与确切SHA），两个正式 main head 不带 skip 标记且必须真实回读主线CI。

| 远端真实分支 | 原终点/直接父 | 原 tree | 实际回读 checkpoint |
| --- | --- | --- | --- |
| `feat/a12-restricted-search-and-read-models` | `89c1078ecdd26f0e6a6192f793779e1827fd7d8b` | `f622d09caccdcff45dad3bd4a682fe46e868b8f1` | [`a7d226c35068e6f9f65b9b18ac5ce2432f98cd53`](https://github.com/NAMEWTA/huhu/commit/a7d226c35068e6f9f65b9b18ac5ce2432f98cd53) |
| `feat/a13-ws-subscribe-first-and-keepalive` | `69052b54cf0422245abba9e10ecc26725d48cc9b` | `53f3642cdacdd42e405c2b15c909f2dcf0d69913` | [`c2e4a1e453fd137892f2e167160de5557a5b322e`](https://github.com/NAMEWTA/huhu/commit/c2e4a1e453fd137892f2e167160de5557a5b322e) |
| `feat/a14-builtin-ui-lazy-boundaries` | `2f2ec31b2c90b0aa04369967636e5d366e5d7eb9` | `fd7a9afc572a45f03e87741b95e499f5686d037a` | [`7ccd6fe539ece5b1fdf9a5261bc1c0140e8cca9c`](https://github.com/NAMEWTA/huhu/commit/7ccd6fe539ece5b1fdf9a5261bc1c0140e8cca9c) |
| `feat/a15-theme-scale-foundation` | `ece2a14ff05bf8905341b74a9a8dee31ed9cda29` | `546bc1cd6b5cd302dd605999687a50297e8abe9a` | [`998c51c56c18e4960feaee4a94ce745e60cafa1c`](https://github.com/NAMEWTA/huhu/commit/998c51c56c18e4960feaee4a94ce745e60cafa1c) |
| `feat/workbench-delivery-integration` | `370b74abb13496d584ef74185e9ae34ff833ab19` | `ab5d150c34385d4040c83b829d677f9d309ad748` | [`a5722115ee762b86797d0c7b06899a30f1b43e44`](https://github.com/NAMEWTA/huhu/commit/a5722115ee762b86797d0c7b06899a30f1b43e44) |
| `qa/workbench-delivery-w12` | `09f9e7aa2afe1ec411921e98769e25fe2527b525` | `b11b192bd062f95bda5fb22952830937960d1537` | [`b15b52830b3c2990c585015d5b5b41ccdeb279a0`](https://github.com/NAMEWTA/huhu/commit/b15b52830b3c2990c585015d5b5b41ccdeb279a0) |

本地 QA 双亲回收再次证明：`c202e7aec33f93131f78002a746ce3be5409b91d` 逐个与A12 checkpoint `a7d226c35068e6f9f65b9b18ac5ce2432f98cd53` → `6b1a2af30de8e9795149a57f75134a7ab9ea2942`、再与A13 checkpoint `c2e4a1e453fd137892f2e167160de5557a5b322e` → `09f9e7aa2afe1ec411921e98769e25fe2527b525`，每次实际第一/第二父及不变 tree 核对成立；最终`b15b52830b3c2990c585015d5b5b41ccdeb279a0`零文件父为后者。原admission及受控平台probe远端不重复推。

所有当时20条非main本地ref的实际 terminal SHA 表如下；逐个 `git merge-base --is-ancestor` 相对于实际回读远端checkpoint证实。未新建无意义重复叶ref；父ref中保全叶原SHA，不代替最后 main/origin/main 逐个包含证明。

| 本地终分支 | 精确终提交 | 至少一个已回读远端包含它 |
| --- | --- | --- |
| `feat/a12-restricted-search-and-read-models` | `a7d226c35068e6f9f65b9b18ac5ce2432f98cd53` | [`feat/a12-restricted-search-and-read-models`](https://github.com/NAMEWTA/huhu/tree/a7d226c35068e6f9f65b9b18ac5ce2432f98cd53) |
| `feat/a13-ws-subscribe-first-and-keepalive` | `c2e4a1e453fd137892f2e167160de5557a5b322e` | [`feat/a13-ws-subscribe-first-and-keepalive`](https://github.com/NAMEWTA/huhu/tree/c2e4a1e453fd137892f2e167160de5557a5b322e) |
| `feat/a14-builtin-ui-lazy-boundaries` | `7ccd6fe539ece5b1fdf9a5261bc1c0140e8cca9c` | [`feat/a14-builtin-ui-lazy-boundaries`](https://github.com/NAMEWTA/huhu/tree/7ccd6fe539ece5b1fdf9a5261bc1c0140e8cca9c) |
| `feat/a14-renderer-graph-projection` | `47b64390d7c5b4aaad3afaf8fec616e3dfa71112` | [`feat/a14-builtin-ui-lazy-boundaries`](https://github.com/NAMEWTA/huhu/tree/7ccd6fe539ece5b1fdf9a5261bc1c0140e8cca9c) |
| `feat/a15-theme-scale-foundation` | `998c51c56c18e4960feaee4a94ce745e60cafa1c` | [`feat/a15-theme-scale-foundation`](https://github.com/NAMEWTA/huhu/tree/998c51c56c18e4960feaee4a94ce745e60cafa1c) |
| `feat/workbench-delivery-integration` | `a5722115ee762b86797d0c7b06899a30f1b43e44` | [`feat/workbench-delivery-integration`](https://github.com/NAMEWTA/huhu/tree/a5722115ee762b86797d0c7b06899a30f1b43e44) |
| `fix/a01-build-node-loader` | `6a1da0f20e475923d6009b8cdd14f0eea5719766` | [`feat/a14-builtin-ui-lazy-boundaries`](https://github.com/NAMEWTA/huhu/tree/7ccd6fe539ece5b1fdf9a5261bc1c0140e8cca9c) |
| `fix/a01-worker-and-editor-evidence` | `cca6d6622de8b5a66d3e59697a574cbac15883c3` | [`feat/a14-builtin-ui-lazy-boundaries`](https://github.com/NAMEWTA/huhu/tree/7ccd6fe539ece5b1fdf9a5261bc1c0140e8cca9c) |
| `fix/a03-homecli-inspector-gutter` | `231ef63aa28e7a377b6cdc3c8fbe47b79fd80131` | [`feat/a14-builtin-ui-lazy-boundaries`](https://github.com/NAMEWTA/huhu/tree/7ccd6fe539ece5b1fdf9a5261bc1c0140e8cca9c) |
| `fix/a12-detail-read-model-performance` | `d43f34970a919e8783d44838496359041d2c4551` | [`feat/a12-restricted-search-and-read-models`](https://github.com/NAMEWTA/huhu/tree/a7d226c35068e6f9f65b9b18ac5ce2432f98cd53) |
| `fix/a12-native-search-identity-performance` | `eb633fcb7d9b016c10299bcc2af61bb170e3b838` | [`feat/a12-restricted-search-and-read-models`](https://github.com/NAMEWTA/huhu/tree/a7d226c35068e6f9f65b9b18ac5ce2432f98cd53) |
| `fix/a12-search-partition-scope` | `95ac5873e6c822a204fd2247f8701d99244f8622` | [`feat/a12-restricted-search-and-read-models`](https://github.com/NAMEWTA/huhu/tree/a7d226c35068e6f9f65b9b18ac5ce2432f98cd53) |
| `fix/a12-search-request-syntax` | `4215f2d7d6ce38fbb9fae4d7148be4093b21e60e` | [`feat/a12-restricted-search-and-read-models`](https://github.com/NAMEWTA/huhu/tree/a7d226c35068e6f9f65b9b18ac5ce2432f98cd53) |
| `fix/a12-watch-event-authority` | `c2a118c174735237ec5e846cac308bfbac4d8cdb` | [`feat/a12-restricted-search-and-read-models`](https://github.com/NAMEWTA/huhu/tree/a7d226c35068e6f9f65b9b18ac5ce2432f98cd53) |
| `fix/a12-watch-knowledge-burst-coalescing` | `da0f25eb98fd2a9283998623d91dafe93bb02c51` | [`feat/a12-restricted-search-and-read-models`](https://github.com/NAMEWTA/huhu/tree/a7d226c35068e6f9f65b9b18ac5ce2432f98cd53) |
| `fix/qa-admission-native-read` | `14d49d310826c5b7aa34155bc1f629c53dc06791` | [`feat/a14-builtin-ui-lazy-boundaries`](https://github.com/NAMEWTA/huhu/tree/7ccd6fe539ece5b1fdf9a5261bc1c0140e8cca9c) |
| `fix/workbench-ci-first-failures` | `5a8ae831066968d70c06845b26f47ea731f22d57` | [`feat/a14-builtin-ui-lazy-boundaries`](https://github.com/NAMEWTA/huhu/tree/7ccd6fe539ece5b1fdf9a5261bc1c0140e8cca9c) |
| `qa/workbench-delivery-w12` | `b15b52830b3c2990c585015d5b5b41ccdeb279a0` | [`qa/workbench-delivery-w12`](https://github.com/NAMEWTA/huhu/tree/b15b52830b3c2990c585015d5b5b41ccdeb279a0) |
| `qa/workbench-delivery-w12-admission` | `bc47e3e75e3151c6202b4e8a6302146973438254` | [`feat/a14-builtin-ui-lazy-boundaries`](https://github.com/NAMEWTA/huhu/tree/7ccd6fe539ece5b1fdf9a5261bc1c0140e8cca9c) |
| `qa/workbench-delivery-w12-platform-probes` | `da500145eeb7c05d8906be599d4edb7462b99efd` | [`qa/workbench-delivery-w12`](https://github.com/NAMEWTA/huhu/tree/b15b52830b3c2990c585015d5b5b41ccdeb279a0) |

A14 2f2ec31b2c90b0aa04369967636e5d366e5d7eb9 真实第一批功能专属CSS：`4e19704c7019c60049bcc28659d1fe3188df4684` tests-only旧 global xterm/Review归属真实两项红，另两个新子路径不存在；产品实体122/122，full lint/format/knip，Vite双宿主24s与独立 Web 实际 build/CSS A/B/C=0；实际3套图postcss逐声明验证6个代表selector唯一非required。当前结构 required CSS desktop227553/Web228998/standalone228983 bytes，JS gzip（原Python相同level9）desktop497169/Web496384；已实质减少root依赖，仍不达120KB、真激活与四路实际冷启未验。后续 Notes Retry、真实PTY、Widgets、A15/A16适配和A04前序实际两失败优先；不把静态selector图或CI旧产品当真机整验。

## 2026-12-24 17:41 UTC+8 · 真实 Linux/Windows scoped CI 结果与同产品 Linux 服务包

**仍非批次终验。** 截至本节真实远端 main `3e0fc410d63664f1816c470ad691428bcbeb3a23`、原 A12 `7004475a...` / A13 `c698df8c...` 均原样；无 main 推送、升版、标签/发行、部署或归档。原 QA `4935381...` 已在其直接父线以 `c202e7aec33f93131f78002a746ce3be5409b91d` 保留双亲 `4935381f7104a77d441c9a156b74a4b62b5b6578` 和 `da500145eeb7c05d8906be599d4edb7462b99efd`，真实集合含后者且与产品619的非5个CI路径逐字节无差异。QA修复空检出已实际回收，当前唯一检出A14 `bb32d50a...`，原正式主线不动；CI试合不是最终主线祖先证明。

- [同一 CI run 51554529426/attempt2](https://github.com/NAMEWTA/huhu/actions/runs/51554529426/attempts/2) 真实总体 failure。官方脱敏 ZIP [Linux 17756137865](https://github.com/NAMEWTA/huhu/actions/runs/51554529426/artifacts/17756137865) SHA256 `d31f2c81fde4ac08f7ee55bfa4326514b9120db2887cc3277fa3148532d1f64b`、[Windows 17755896313](https://github.com/NAMEWTA/huhu/actions/runs/51554529426/artifacts/17755896313) `b6864e33e5cb0f4d053bfd8a63a593f1d44090db082346b98b723e9eed7c8fb3` 均官方回读并本机校验完全相同，摘要严格 source619/candidate-da500/run51554529426/attempt2。真实 Windows 起始13.609GiB、Linux14.218GiB，原本批临时 profile全部资源准入且无硬停。Linux安装/四个原文件实际 command0，真实 supervisor child-exit、root exit0/drained=true/reaped 1,2,2,2,10；S1 AF_UNIX 1/1，server IPv6 24/24，public-host 17/17，knowledge-jobs3/3，合45过0失败0跳过。Windows实际 frozen install/build/Chromium install成功、package58/58、operations98/98、S1 named pipe1/1，157过0失败0跳过。原 C12、S1及旧Dot IPv6、engine knowledge jobs宿主缺口仅按这个产品范围通过，后续最终同提交仍复验，不充当全部平台验收。普通verify/vendor明确 skipped。
- Windows 原24条 `mail.spec.ts` 实跑22过2失败0跳过；原历史0/10不当本次结果。真实失败行1451「邮件分栏等待写权限，离开模块等两笔保存且迟到设置读取不覆盖宽度」8881ms；1674「邮件草稿保存失败时保留工作区，重试后可切换并继续编辑原草稿」33809ms。原邮件投递/富文本/授权/附件等22项实际过，两个原E2E失败待复现并保留；public cases只有名称/状态/时长，没有原始断言与敏感数据，不猜根因、不重试原候选、不缩小用例，独立核真实A13/A14保活及mail source守卫、实际修复后复验。CI attempt1的GitHub internal error与此前 a928 guard/path 首败独立保留。
- 同产品 `bb32d50a1805203f33a8d0030ef4813bcecfe270` 与 `529bfd6709ecca3328dff2cfc18eacd821c42628` `git diff --exit-code -- . :exclude .agents` 无产品差异，实际干净正式官方Node24.24.0 Linux/x64、pnpm12.10.1完整 `pnpm build` 24.017s exit0、build-info确切bb32/0.0.23、CSS全部A/B/C=0；原 `pnpm --filter @huhu/server run package:linux` 33.072s exit0（真实 standalone Web build/pnpm deploy42生产依赖/ESBuild/完整archive自验）；64MiB非发布 [本地真实文件名称] `HUHU-0.0.23-server-linux-amd64.tar.gz` SHA256 `71626c47101434ddb5a42dfa5fedb77af2994dc1f5b5f4bd52226ad7b0f76ad2`，实际独立 `node scripts/check-asar-contents.mjs --server <archive>` 回读747个Web文件及必需server runtime完整、全部sha、无桌面owner，真实隔离解包 bundled node v24.24.0 linux x64，直接真实包内 `bin/huhu --version` exit0 `0.0.23`；完整format同提交exit0。实际checksum二次验证后保留原本地非发布archive，回收仅自建解包目录，不触碰原 reproduction。该证据只签A14 server projection子片，尚缺最终三平台安装器、Linux真实服务端旅程/跨Change及A24。没有启动/部署服务或发布包。

## 2026-12-24 17:37 UTC+8 · A14 懒分包、真实平台 CI 首败与复试

**接续点，不是终验。** `main` 与 `origin/main` 仍 `3e0fc410d63664f1816c470ad691428bcbeb3a23`，原 A12/A13 远端分支未覆盖；本次没有 main 推送、升级、标签/发行、预览、部署、归档或清理正式证据。用户已明确选择本批 Linux/Windows 普通 CI 资源临时例外，不扩展至 Mac hosted，不降低原功能/安全/性能/三平台包/同提交最终验收。

- 本地 QA `4935381f7104a77d441c9a156b74a4b62b5b6578` 是 `619869305d915367dc2c1cf361bfcbd86b486d09` 与 `a928b25fec3c32bae2b28f41d817ac585f369864` 的双亲试合；当前 A14 懒分包独立直父基线619，工作分支 `feat/a14-builtin-ui-lazy-boundaries`，不以试合代替 main 祖先证明。原 A12 原叶89c1078，A13 69052b5，独立 A15 主题 ece2a14，均保持原历史；原件累计恢复包版本7精确20 refs/3前置，588个条目校验，SHA-256 `d0f9aa7ce8e7e98b202895e865898e78ffaef361f3ff94d5e619863ca32dc156`，不含认证/真实用户资料。
- A14 按需 primary tests-only `51a82ebac711e84f389d645e7182f4becf4828c3` 10旧静态入口真实失败，`cd9cb7232d9f2d87ea21ef43050f7f1009158004` lazy 主体保留元数据、命令、可见 4 槽、跨源授权意图与编辑者寿命；路径/自动化旧源、迟到 mail/SSH/HomeCLI、plugin异步列表回归逐一红绿。原 ledger-deletion 15个在完全未改的父619同样失败，A13真实四槽保活改变了旧测试卸载前提；`a1b7b47b3040050fdc33abd8bac03876d42f5069` 真实关闭 Ledger tab（不加虚拟时间），`56b48121ad3b1d8a3e637630da4c0cdac759bb72` 健康长期连接 fixture 用实际协议 heartbeat 每15秒，原两个30秒及原重试、授权、回执/失败断言不变，实跑15/15。真实 HTML/CSP不变，桌面专属和未知源不出Web图。
- `270dbeaff3bc762a8435e8b4d140c2737273ca32` UI `terminal`/`theme-catalog` 独立导出与所有实际消费者迁移，移除旧重出口（零兼容）；本地真实20文件319/319，lint首败因本次抽离后旧 ledger badge import 未用，确认实际 badge 已迁贡献后删除；完整 lint/format(2350文件)/knip复验绿、独审APPROVE。正式同SHA `pnpm build` 21.037s 与独立 Web 10.19s、CSS A/B/C=0，build-info 同270/0.0.23。真实静态 required JS gzip desktop567452/Web566739 bytes（目标600KB达），CSS raw363604/365049（目标120KB未达）。同SHA实际四条用户路径字节、真实字体/冷起时间、E1和三平台安装器仍未验，不用静态图代替。
- 独立复审继续发现同源 policy/resync 已挂载 receiver 被旧全局 epoch 永久排除但 EngineSession 同一 key。真实 tests-only `6609b05ad48221e40a1abb9276630951c23a802f` 两项首次失败（合法新path零调用），`6666c52a32b4184da9c288d8d4b0600274400e5c` 区分 same-source 策略清旧intent vs 新身份 bind/release vs engine.closing终点；真实同一Provider listener、重同步、keepalive、旧source、禁止跨授权66+其他20=86/86，原ledger15/15。严格全量 typecheck（270）实际TS2345失败：组件窄props被人为提升ComponentType后 class invariance 无法满足 HomeWidget host contract。使用现有明确 ModuleContribution / HomeWidgetContribution / SettingsPageContribution 类型15包 no-bail 首次仅新 Desktop fixture 的宽 union TS2322 失败，其余项通过；`bccac774c` 精确 DesktopWorkbenchEndpoint 再实跑 workbench-app 45.254s exit0、三文件16/16，独立静态 APPROVE；不使用 cast 或 any。A14原CSS门禁、M2、E1仍不通过。
- 普通 QA 平台实际 [51551752154](https://github.com/NAMEWTA/huhu/actions/runs/51551752154)：真实Windows初始13.4256GiB、Linux14.3283GiB且相关卷均准入。门槛仅本批：真实effective≥10GiB内存+每相关盘≥40GiB；单平台/单任务，低于3GiB连续两采样、盘<10GiB或>85%/inode90%、OOM、未知/采样失败、原超时时间均硬停，不继续其他任务。Windows真实冻结安装、build、Chromium install 已进入 mail-native-a04 时守护本身 ENOENT（Playwright标准 `test-results` 清理了旧守护文件），不签任何mail；Linux install监督124，官方artifact 17753147703 ZIP SHA256 `a2f4e81604c3720e981b3895158e96233a04d4b0d8dbd0a5ca5bd50d0a93fdc6`，有效内存13.504/13.743/14.097GiB、盘85.288→83.944GiB、OOM0，无资源停记录，监督原因未能从旧记录证实，后续4项没有运行。旧普通verify/vendor明确 skip。
- 独立 QA 工作树 `temp/skills-hub/worktree/qa-platform-probe-repair` 仅约0.13GiB增量、无依赖或本地重进程，原主检出唯一重slot。修复 `da500145eeb7c05d8906be599d4edb7462b99efd` 单父a928，累计619产品树仅批准五个CI路径：`RUNNER_TEMP` 每run/attempt专属实际卷、独立raw/public与 Playwright output、先控制停机后记录，Linux `Popen.poll` 真实收父退出码、reap后ECHILD+真实`/proc`祖先 pidfd 再确认，拒残留/不可见，固定监督枚举，不把可能的旧僵尸推断当实证；只允许从619→a928线性QA修复链每commit五路径，实际Git HEAD/SHA一致。独立静态 `node --check`/Python AST、非host context Node1/Python125真实拒绝、其他全部jobs及工作流字段与原一致，特殊job仅full git历史/隔离artifact路径，原native/assertions/资源阈值不变。远端快进a928→da500已真实回读；[51554529426](https://github.com/NAMEWTA/huhu/actions/runs/51554529426) attempt1 已完成 failure，Windows 准入/工具 setup 真实 success 后 job cancelled；官方 check-run failure 注解是 `GitHub Actions has encountered an internal error when running your job.`，Linux job 尚无 steps/annotation，logs HTTP404/artifact空，无后续 ref 竞争或用户取消证据。只重试一次同 run/同SHA failed jobs，attempt2 实际 queued，Windows进入guard / Linux queued，尚未有产品native结果。Windows/Linux后续仅按同产品适用范围复用，Mac hosted原不合格，用户Mac指定目录外真实IPC/Keychain和当前压力不足仍不运行。
- A15 Mono、A16纯CSS分解、A17恢复/managed demo/IPC、A18命令/Island、A19 Inspector/树、A20 terminal/SSH、A21 ledger/mail/plugin receipt、A22 diff/K02已有冻结独立候选，不计实际验收；Noto锁定5.3.2的101 face 已实际原Oracle全覆盖与真实生产图取证，见下节。A02–A11历史原验收只继承原范围，W1/W2以及B01–B15/A23/A24未全验。A12真实同E2当前task p95 2.51ms达、notes5.61ms；watch805.04ms及受限检索各占比超过≤25ms均失败，不能以删真实权限/持久回执做指标。

### A14 字体与公开构建资源（尚未完成四路冷启/真机）

- tests-only `cc87e91dc5df522d844b4f1f8537e9c36d9ec6eb` 旧 Noto eager CSS assertion 首败、compiler不存在，53项其余绿。`52728ba605ac2bc8e727f44094c930a70e78261b` 将原未被 vitest workspace 发现的字体策略测试移动到实际 desktop/test；再次真实未实现红。实现 `529bfd6709ecca3328dff2cfc18eacd821c42628` 同锁 Fontsource 101 faces 根据独立原 CSS每个 Unicode 字符、顺序/URL/字体权重/风格/显示策略验证；实际 4 文件58/58。运行时先真实构造 descriptor 并全组成功才注册，不预载字形；缺 API/描述符/manifest/解码时加载原字体CSS；若CSS自身失败，保正常 Vault 打开及系统 sans-serif、仅固定无敏感告警。真实首构 Vite 在晚阶段去掉仅CSS动态模块的JS，投影严格 lstat ENOENT；新增真实 `noto-fallback.ts` 样式拥有模块并返回真实安装结果，不扩大图白名单/不吞缺资产，复验双宿主21.02s和standalone12s左右 exit0，CSS A/B/C=0。构建时真实字体编译检查完整，Fontsource两族仅WOFF2关闭inline，其余默认不变。
- 实际构建存在最终格式/精确工具入口修订前的 working-source 投影：desktop771/Web771/standalone747，101 Noto外部真实字体均manifest可达，同源fallback 101 faces、raw95718非required。静态 required JS gzip desktop582753/Web582034/standalone573947，CSS raw253038/254483/254468（仍**不达120KB**，对应270结构性实际减110566；综合gzip约净减31KB不是仅延后同字节）。旧固定 E1 数据 Desktop rawCSS695099 / JS gzip2018131，Web556729 / 1362592；与新静态图方法不能直接宣布真实首屏提速。真机四路径网络/第一可用/真实glyph/字形fallback仍未跑。实际 Notes `host-fetch-BOU2jb3a.css` 325006 raw/43206 gzip 是非根静态但 Notes真实依赖的 vendor scope，不能从实际直达预算扣除或猜purge；需要合格原生/浏览器验证及受控上游可达性，无真证据不删vendor。
- lint首次严格指向已不需要的 triple-slash 类型引用与两个startsWith等价规则，修后实际全绿；format定位先前 source-fence return 纯格式；knip报告运行时新原始fallback CSS Fontsource dependency未被发现，登记精确 `src/fonts/noto-fallback.css` 真入口（不忽略依赖），实际knip全绿。实际三直接包（UI/Desktop/Web）严格typecheck 93.065s exit0；Playwright正常任务发现一条，`--list`不是实际浏览器运行。精确提交后同产品构建和实际Linux服务端包待结束后更新。本地系统Node 24.24.0 路径缺原正式 LICENSE；实际从 nodejs.org 官方 v24.24.0 获取对应Linux x64 31MiB archive SHA-256 `e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17` 与官方manifest一致，仅隔离提取原bin/node及LICENSE、真实v24.24.0/linux/x64；原服务器非发行包留待同安全候选本机构建，不改系统/发布。继续真正私有 CSS owner（terminal/review/tree/graph/status）、同组件loader迁移等冻结候选，并保证真实Notes草稿/错误重试/样式恢复与所有视觉路径，不以静态预算替代验收。

## 2026-12-24 16:39 UTC+8 · A12 再优化、真实资源准入、A14 双宿主构建切片

**仍为开发接续点，不是终验。** `main` 与 `origin/main` 仍为 `3e0fc410d63664f1816c470ad691428bcbeb3a23`；远端原 A12 `7004475a1`、A13 `c698df8ca` 未被覆盖。正式两次 main 推送、复盘、清理、审核均未开始。仅临时普通 QA 分支 `qa/workbench-delivery-w12-admission` 推送两个已真实回读的只读资源探针快照；未触发发布、未升版/标签/部署。原 39 票未全通过，以下历史成果仅按实测范围继承。

### 最新 A12/E2（同原基线、同机，不降低门禁）

- 原叶 `78dff74667103cf10e7674f36e5d625e7220d602` 连续五个双亲修复，保留原 `7004475a1` 历史：任务详情 read DTO 严格按实际模型身份，原写入/新鲜读取不缓存；检索原生真实身份核验、请求 partition scope/当前 policy、单请求纯语法去重，无授权或文件内容缓存；Notes 同一 watcher 控制批合并重复工作，不合并外部文件事件或省略授权。
- 试整合 `685cc2254b0962c97857c5f3f0c174ba29fda74e`（保留 15:43 最新主线交接，实际原整条 E2 四重采样）：75 读、255 dispatcher、200 restricted、11 watch 全业务断言通过；2000 外改均真实全回读，无重复/丢失。旧 `tasks.read` p95 477.93ms → 原首败 31.19ms → 2.51ms（目标≤15，当前此项达）；notes 5.61ms。watch 最大 805.04ms，仍远高于 <50ms。受限检索 0/1/10/50/100% 各 p95 53.8–82.54 / 64–113.58 / 126.67–171.44 / 484.4–580.01 / 831.94–1006.49ms，仍劣于原同机旧侧且未达≤25，不能签收 M2。实际原新版 625 物理审计批压缩与 500 逻辑保留逐项核验，未降审计或权限。诊断专用带观测 build 非验收证据：watch 同步 classify 620.33ms（自身26.39）、index.applyChanges 299.88ms、events.publish 317.47ms；真实2000次回放事件及2004次knowledge.snapshot，不能删真实 replay/auth。索引需另证安全持久分段，不能以 fast-return 掩盖不达门。
- A12 事件权限首败 tests-only `60089fd74`（32次 empty full snapshot、publication/pending实时读取32保持）；实现 `c2a118c174735237ec5e846cac308bfbac4d8cdb` 只对精确 owner/session缺省且每事件确认无发布代次、无 pending/roots/grants/保护规则的实时状态早返，已发布/损坏/缺凭据/撤回/普通外部真实文件权限完整保留。`knowledge-authorization`、recall、publication、gate 30/30，restricted/supplement/syntax 25/25，kernel+notes typecheck exit0。事件权限分支已双亲合回原A12 `89c1078ecdd26f0e6a6192f793779e1827fd7d8b`，再入本地 QA `05816d8fcbcba7012a918e154e2ce7210ab07424`。最新事件优化还未同E2重测，不可把上述685的性能当新结果。
- 原 `knowledge-jobs` 2失败在新旧两端同 `NODE_USE_ENV_PROXY=1` 策略真实拒绝，保持原 transport，不用改变代理策略假验。AF_UNIX 真listen EPERM、IPv6真实bind后fetch超时、Chromium下载403依旧，Windows A04 0/10 原生凭据、原四槽/双SSH及安全快返、E1/E3须合格宿主。

### 实际 CI 与用户授权的隔离 Mac

两个普通非发布只读准入运行：[51543396899](https://github.com/NAMEWTA/huhu/actions/runs/51543396899) `cb885b07ce786a125286e9e6d7441433206e92c1` 与 [51545288532](https://github.com/NAMEWTA/huhu/actions/runs/51545288532) `bc47e3e75e3151c6202b4e8a6302146973438254`。三平台资源检查均失败，verify/test-vendor均明确 skipped（无重构建、无发行）；官方 REST 实际日志非估算。第二次修复 Windows 原 `Get-Volume -FilePath` 对 JSON array 类型转换失败，保留精确实际卷路径与顺序核验，Linux 仍拒将可见 cgroup 当完整祖先。第二次实测：Windows 15.995GiB 物理/13.381GiB可用，NTFS 两相关卷 219.712 / 76.628GiB free，0.123% / 70.002% 使用，盘过、20GiB内存不过；Linux 15.614GiB物理/host可用14.276，85.436GiB free、41.145%/6.119% inode，两个可见 memory.max/high 无限但完整 namespace PID1 EACCES，effective未知、不准入；Mac hosted 7GiB物理、free+spec 0.315GiB、44.231GiB free 但86.157%使用（超85%）。本批 Dot 低资源例外和用户指定 Mac 例外不自动扩展给普通 CI；仍待合法宿主资源证实或用户明确例外。修复叶 `14d49d310826c5b7aa34155bc1f629c53dc06791` → admission `bc47e3e75e3151c6202b4e8a6302146973438254` 双亲、再入 QA `46a3daa5291fa6ff50f1932ac253a57ca23ceef4`。远端仅此准入分支，正式两次 main 推送皆未发生。

用户另明确允许其 Mac 指定目录内隔离非发行原生验证/编译（与更早拒绝不同），只在独立项目子目录与专属 HOME/cache/store/TMPDIR/工具/产物内操作。真实 Mac ARM64 16GiB 物理，官方 portable Node24.24.0、pnpm12.10.1，固定685完整 Git history/锁 e1102d...，原 `pnpm install --frozen-lockfile` 27 workspaces 正常供应链及实际生命周期，exit0 6.076s；原 `pnpm build` 完整 CLI/Web/Electron main+preload+renderer/check:ok-css，exit0 12.117s，CSS A/B/C=0，build-info 真正685/0.0.23，Git clean。资源单槽、两次≥70%压力可用及保守reclaim≥5GiB、swapout不增；build运行最低67%、最低5.466GiB、128.210GiB盘、swap增量0。随后官方 Electron 非发行下载预检67–69%未达70，exit70，无子进程，安全暂停该宿主。真正桌面生命周期固定 /tmp/huhu-engine-uid、HC helper /tmp/hc-d-*、长路径fallback，某些 packaged credential 测试真实 HOME/Keychain；这些系统目录不在用户给定边界，不启动、不改路径/模拟规避，须合格隔离宿主。Mac已结束所有任务、完整证据/构建保留；不能把这次早期同SHA编译当 A24最终、E1/U01/A13/DMG/Keychain 真机验收。

### A14 宿主投影可实现切片（整体仍未验收）

- 首败 `257f36312fc1780d56ce0ecf49f19130fbe2239b` 使用真实 Hono route 和普通合成文件：旧首页返回不登记 index，未登记 desktop JS 和旧 index 均200。复验原清单隔离正确。正式宿主 12 文件 130/131，唯一旧 IPv6 实际 host bind 后fetch timeout；不将失败改 skip。
- 真实 `pnpm build` 首次因 Vite/Rolldown 三个真实 NUL 虚拟运行时被 cwd 错标记为 desktop 来源而明确拒绝。仅允许精确三个生成 runtime ID；原独审再次指出缺失、库外、任意虚拟、嵌NUL、跨平台大小写边界，新增真实常规文件和负例首败6过1失 `missing.ts` 被认作来源，最终 canonical realpath+regular root内路径、unknown fail-closed、casefold只比较宿主前缀。独立静态复审 APPROVE。真实正式架构夹具7/7（实际 ASAR 和真实 tar 夹具、负向、共享所有权、无旧文件），`pnpm build` 原生生产投影、`pnpm --filter @huhu/web run build` 独立 Web exit0，全部CSS A/B/C=0。六直接包严格typecheck 150.05s exit0，首次入口索引类型错误已实修；完整 lint、2302文件format、knip exit0，真实 .d.mts sidecar 登记精确入口、未新增 ignore。产品 `6862db9c36ec3b47a1ed6536e101dce9b5e8191d` 提交后原 `pnpm build` 再实跑 21.124s exit0，build-info 完整同 SHA、0.0.23，树干净；原来双宿主投影实际逐SHA文件653/654，共651份/36.826MB合法共享，打包桌面投影仅2个专属文件+manifest。独立Web物理632文件、无任何 desktop/unknown来源；仍未实际制作三个安装器或Linux服务端最终archive。
- 结构性 required 入口 JS gzip约1.412/1.415MB、CSS557/559KB，**超过 A14 目标600/120KB**，实际浏览器四条路径尚未验。这是 A14 host graph 子切片，后续 10插件+系统页懒分包与真实路径预算、E1冷启动/native CSP、A15 Mono/A16 CSS仍必须完成；不可将架构夹具算真机包验收。

## 2026-12-24 15:43 UTC+8 · 试整合门禁、同机性能首败与并行可做切片

**只进行本地开发/定向试验，原39票未全部通过；第一次正式main推送仍未发生。** `main`/`origin/main` 仍 `3e0fc410d63664f1816c470ad691428bcbeb3a23`。A12/A13 原远端引用均未动。继续使用下方本Dot一次性独占低资源预算，原产品质量、安全与验收指标不变。现只有一个检出；执行者隔离源码草稿，无共享重负载或额外 Git worktree。两次产品/复盘主线推送、复盘、临时清理和归档条件尚未开始。

### 本地试整合与同一产品提交证据

试整合 `qa/workbench-delivery-w12` 从整合线 `e000c985a65aa716e15a0f7e84074358197d9247` 建立，各双亲合并如下（非正式整合、未入main；以后按叶→直接父、QA→整合逐级证明终提交祖先关系）：

| 试合并 | 第一父 | 第二父 |
|---|---|---|
| A01 `54a3ed90213eec296be8fda2656f0481c6268d6d` | `e000c985a65aa716e15a0f7e84074358197d9247` | `cca6d6622de8b5a66d3e59697a574cbac15883c3` |
| A12 `25b78a90f22e9ad97331ddd868e555592ae44978` | `54a3ed90213eec296be8fda2656f0481c6268d6d` | `c258ce4d48329fba5a859820fcdf5ae0b1bd6cd3` |
| A13 `2e60d9a287284911a1d8a79b2073083ad482a3bd` | `25b78a90f22e9ad97331ddd868e555592ae44978` | `25ec8e1f2614dae8003ea1c14f20cfa98a10bbd4` |
| A13追加 `e524d4f1f97eba45158765192f891f4efac09b55` | 本地格式修复 `b0008ffead5f8dd9478004976c581423ab34cce8` | `69052b54cf0422245abba9e10ecc26725d48cc9b` |
| U01 `84d403c9a2bbec54db7f2d659a0e8b6a3fc4fb92` | `e524d4f1f97eba45158765192f891f4efac09b55` | `231ef63aa28e7a377b6cdc3c8fbe47b79fd80131` |

组合首败真实复验：A13两原生button采用既有共享控件、logout 38/38；格式仅9处本地源码，不改vendor；原整合 evidence structure 704 pairs、format、knip、vendor字节、build 全过。U01同一client真实EventStream/Provider组件新四例（浏览器/桌面endpoint×真实epoch/policy frame，合成HTTP/WS注入，不伪称OSI网络/原生E2E），正常同epoch重连仍保图谱、旧读不abort，真正来源边界必须关闭清筛选/取消旧读，工作区非图谱选择保持。tests-only `204a188d0dda2e20280dccf0daa3874e5669ef4c` 四例精确在graph未清处失败；独审产品 `ffaf7c75142f4d7bd91a3ea89cc59c4de32d33d2` 后同一组合 `keepalive-business` 66/66、`workbench-motion` 82/82、`commit-graph-selection` 6/6，总154/154。该运行30.02s，最低可用内存7.974GiB/卷16.257GiB。原远端离线占位包含在82例，图谱的特殊gap/closing与324px真实九点仍须直接实证。

**同一 `ffaf7c751` 实际全原始本地门禁**：`pnpm lint` exit0/15.03s、`pnpm format:check` exit0/2285文件/3.00s、`pnpm knip` exit0/9.00s、`pnpm typecheck` 原脚本vendor types+26 workspace、并发1，exit0/678.37s（最低可用5.297GiB）、`node scripts/ok-patches.mjs --check-vendor-directories` exit0/3.04s、`pnpm build` exit0/30.03s（最低6.305GiB、卷16.274GiB），每个桌面CSS chunk A/B/C均0。build-info 版本0.0.23、commit完整ffaf7c751，git干净。Vite静导/动导重复告警保留，属于A14；不是A24全量单测/真实平台/安装器证据。

### A01/A12 E2 同机真实新侧（非终版）

固定同一原旧端 `81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1`、新 QA `ffaf7c751`，11个校准driver文件逐项SHA256完全一致、同机器同资源口径，旧端原始取证未覆盖。6个阶段新侧ID：`qa-index-20261224T074154259Z-05e8cea5` 51过；`qa-dispatcher-20261224T074157229Z-80ab642d` 3过/1失/251未到；`qa-package-20261224T074203467Z-59b7e74f` 准备/导入/取消各1成功（旧同步取消不适用）；`qa-reads-20261224T074212505Z-c1e2dcda` 75过；`qa-restricted-20261224T074224539Z-7eb5b37c` 11过/1失/188未到；`qa-watch-20261224T074233557Z-17bc7a82` 11过，2000真实外改全回读、无丢/重复。原报告与NDJSON保留在原性能驱动运行目录。

两首败均在第3次外部调用 `audit-did-not-advance`：dispatcher 首个hot rare、restricted零可见notes denied第2次。独审核对旧 `GatewayAudit` 500物理/逻辑窗，新A10保持500逻辑、磁盘追加至625再完整原子压缩；旧探针硬要求磁盘=逻辑，仅500→501时首败。此不是当前已证明漏写/安全回归；但余档/撤权未到，禁止记通过。校准方案必须同一新版探针双端复跑，核真实每调用追加一条或仅按明确阈值完整尾窗重写、逻辑精确500、磁盘≤625、顺序/哈希及原权限/结果断言，保留旧/新首败原件。

实际性能仍未达到预定 M2：`notes.read` 热p95旧5.07→新5.48ms，`tasks.read`旧477.93→新31.19ms仍>15；watch单次最长卡顿旧958.39→新1762.54ms（M2<50），新同一合成2k输入全事件1847.78ms/可搜2340.29ms，不能因回读成功计为性能通过。64MiB导入单样本旧156.81→新411.94ms，不据单样本做最终结论，需复验。已优先分派实际索引/watcher热路径定位，不降指标、不丢变更/墓碑或缩小语料。E1/E3、浏览器长文及SFTP仍缺实际宿主，A12未完成。

### 仍可独立推进的候选（未验/未合）

- A14 真实双薄入口/共享投影候选（原base `e524d4f1f`，tests SHA `1f011510…`，产品 `b5239d46…`，独立复审后 correction `9b2569c6…`）。独审阻断原包目录互覆盖、归档路径/类型/链接真值、旧index正式E2E/探针；修正候选隔离服务端Web输出、保原native图请求、严格tar inventory，以真实Vite emitted graph/worker/包检查复验。未实跑、不签A14。主控另独占真实10插件及system按需元数据/模块/设置/卡片/长期连接，保持命令状态及真实流源边界；实际动态源码草稿未提交/未验，不以字面import或手写graph冒充。
- A15 `ece2a14ff` 的主题纯切片已原实跑；新增相邻同选择器重复首败定位：A15 `a862ef619` 去掉旧逗号选择器的 h2 项后把 `.shell-habit-row` 从精确2变3，原checker基线不变。可安全拼接紧邻同层同selector有序声明，无中间规则；需原门禁红绿，不能扩大基线。Mono已有精确锁定/OFL许可真实字体，相关候选仍未验，暂让位A12性能首败。
- A16 仅独立CSS纯分解（A15原base `ece2a14ff`，tests `08320ebe…` / product `62441fcf…`，独立静态批准）：18 shell+22共享叶最大320LF，502+175有序AST、4142逻辑selector和27活重复同源等价、layer guard严守原两入口和vendor/OK；不删任何未经渲染核实的重复/死类，须承接上面的A15重复实际修复。两个既有Homecli/SSH workbench CSS漏标准层首行的header-only候选已独立生成。1920外缘滚动独立真实Playwright候选编写中；所有CSS/build/真实浏览器与分波门禁仍开，不签A16/W3。

目标宿主：Dot 原生AF_UNIX权限、真实IPv6请求超时、官方浏览器CDN403均未解除，不能用静态/组件替代真实E2E。原主线CI `51491770135` 首败，不代表当前候选。真实GH CLI还不可用，普通非发行QA候选只在授权（及真实runner资源合格或用户另行授权本批临时例外）后取证；普通ci没有三桌面安装器/A01全量及真实资源门槛，须补足同SHA非发布验证。严禁发行工作流、标签、版本变更、部署。原 `reproduction/` 保留。


## 2026-12-24 15:16 UTC+8 · 本地可执行门禁持续推进

本机仍采用下方用户一次性授权的低资源准入；所有 Git工作仅此唯一检出。原远端 main/A12/A13 refs 未推送；仅本地新分支及合并关系。**本批未全部完成，不能进入第一次主线推送。**

| 当前本地分支/终点 | 本轮证据与剩余项 |
| --- | --- |
| 整合线 base `235a294ad` | 共享 CI 修正 `5a8ae8310` 已双亲合回 `81c5c1bfe` (parents原main/首败修正)，完整lint/52单测，未合main |
| A01 `cca6d6622` | [原报告](../2026-12-22-product-perfection-overhaul/evidences/01-perf-baselines-e1-e3.md)。旧端固定实跑594成功、同步取消1不适用，原报告/NDJSON可重审，最终同一驱动双侧仍未全验；其实际 build 子修正 `6a1da0f20` 双亲合入 `cca6d6622` (parents `7ca7276ae` / `6a1da0f20`)。首败原pnpm build tsx CLI 非必要 IPC EPERM；独审后复用 repo 已用的 Node --import tsx 同脚本，原完整CLI/Web/Electron/CSS A/B/C全0，30.03s，最低可用内存6.307GiB/盘16.287GiB；技能原verify过。build-info SHA 6a1da0f20，版本0.0.23未变。不是原生运行/三安装器证据 |
| A12 `c258ce4d4` | [原报告](../2026-12-22-product-perfection-overhaul/evidences/12-restricted-search-bm25-and-read-models.md)。141/150任务服务红绿及新取消回执、25状态、7native-replies、CLI/HTTP原5秒各过，S4独立8红后四文件179过；矩阵/受限六文件120过；K10/K12十九文件最终374过+15 Windows平台skip（原ops十一wrapper EPERM已换既有真实子进程loader并95过3skip，不降低真实崩溃验证）；C12实际host配置1红→2/2全过。两IPv6实际回环用例仍失败，最小::1真实bind成功但fetch超时；S1真实AF_UNIX listen EPERM（未入业务断言），须合格CI/宿主。vault/kernel/engine最新类型均过，tasks先前类型过。原叶未合入 |
| A13 `25ec8e1f2` | [原报告](../2026-12-22-product-perfection-overhaul/evidences/13-ws-subscribe-first-and-safe-keepalive.md)。保留原39dc祖先，`49eb603a6` 双亲同步主线 A05（parents39dc9531c/3e0fc410d，A05/正式docs与主线字节一致）。完整组合首败精准复现；`56fa793a6` 十生命周期原测试全部红；`291b8c5b8` 独审修复，十场景全绿+关联五文件181/181，`25ec8e1f2` 原dialog this类型修复，三直接包typecheck全绿，web-logout38/38。仍待真实原生四槽/SSH以及原safe-tags快返E2E，未合入 |
| A03/U01 `7c480494e` | 同本机普通目录测试：真实首次图谱在Core迟到时错误闭合，原　`edde9e761` red；轨道组件red=divider，`7c480494e`后真实组件状态回归1/1过，12/44轨道、取消/键盘/浮层/终端节点仍保留；原324px九点需真正E2E，首次图源与真正stream epoch边界仍待 |
| A15 独立候选 `ece2a14ff` | 仅原A03直接依赖的主题/字号纯切片，在前序宿主阻塞时独立推进，无A12/13代码冲突，未正式合入。真实生成器、14红后71绿、appearance-density12/12、UI typecheck过；真实双宿8主题、Mono/A14分包、A17相关布局与分波未验 |

目标宿主缺口：官方Playwright Chromium CDN反复403，系统wrapper指向不存在binary；合成AF_UNIX真listen EPERM，IPv6真bind但fetch超时，不藉IPv4/静态mock代验。CI [51491770135](https://github.com/NAMEWTA/huhu/actions/runs/51491770135) 是原主线lint首败，非当前候选结果。三标准runner确曾实际调度但无实际资源余量记录；本机一次性例外不自动扩展给CI。如后续正式候选通过本机可运行部分，使用非发行合格CI条件逐平台取证，保留实际资源不足/未验；主线第一次推送仍须整批A24和全部Branch条件满足，不触发release/preview/标签/部署。

## 2026-12-24 14:39 UTC+8 · Dot 云端继续（用户授权本批临时资源预算）

暂停后原本地工作区因 Dot 挂载切换不可见。确认新检出为完整历史、最新远端主线 `3e0fc410d63664f1816c470ad691428bcbeb3a23`，两条未合原分支 `7004475a1`、`c698df8ca`；全程不重置、不覆盖原用户文件。旧本地对象不可达，已从原分支及保留差异重建。原产品、验收、两次主线推送及不发布/部署/归档的契约不变。本轮未推任何远端。

用户本轮明确允许临时调整 HUHU 构建资源限制。**仅适用本批 Dot Linux 主机开发，不改根默认规则，也不放宽产品测试、性能口径、平台或正式验收。** 本机实测物理 9.73 GiB、可用约 9 GiB；共享 ext4 19.52 GiB、检出前约 18 GiB 可用；home/tmp 单独 tmpfs 各约4.9 GiB，不用于重缓存。完全单 worktree、Lead 独占单负载槽，验证串行，worker 只在隔离松散副本写候选。实际工作盘统一 repo、pnpm store、Electron、Playwright、工具 cache、TMPDIR、构建输出；hardlink，frozen lock、供应链策略及 normal install scripts 均保留。Node 24.24.0 / pnpm 12.10.1，NODE_OPTIONS=--max-old-space-size=4096，child-concurrency=1，network-concurrency=4；定向单测单 worker，Playwright 单 worker。每次启动内存≥6 GiB、盘≥6 GiB（首次锁定安装≥8 GiB），运行每3s监测，连续两次可用内存<2 GiB或实际盘<3 GiB/利用率>85%/inode>90%即停本任务进程组；单命令30分钟保护，保留首败。实际 cgroup v2 路径未挂载可读，不冒称无限，OOM/进程异常退出记录为失败。不可验证平台交由实际合格非发布 CI；需要额外资源时重新核预算而不是降验收。迁出本 Dot 或本批结束即恢复根默认20/12 GiB、40 GiB保护值。

原 `pnpm install --frozen-lockfile` 全 27 workspace、政策核对 1695 entries、1477 packages，exit 0（150.08s；最低可用内存8.585 GiB、盘16.458 GiB）。短暂 npm tunnel 错误由官方下载重试恢复，无禁用供给链校验。实际完整资源记录留于本批专属运行原件，临时材料完结后清理。安装/验证适用当前主线及两个未合分支（lockfile、package manifests 完全一致）；旧 A01 性能基线的锁文件不同，须按原基线重装并使用同一驱动口径。

首败修正 `5a8ae831066968d70c06845b26f47ea731f22d57`，基线 `3e0fc410d`，独立静态审查无阻断。完整 `pnpm lint` exit 0（15.02s），22 改动文件 format 检查 exit 0；正式单测 mail/draft-attachments 8、mail/accounts 22、desktop/workbench-lingui-filter 2、contracts/knowledge 17、ledger/backup-engine 3，合计52/52。双亲合入整合线 `81c5c1bfef5be5ee6581e85ce1654afe722f0ad8`，第一父原main，第二父首败修正；不代表 main 或 origin/main 已纳入。

A12 继续原分支：ORCA 主线原修正 `cfcd785d1` 的精确 cherry-pick `4fad65b01`。S6/S7 tests-only `fceac77618f4aa43625c187bf94e929791773bca` 17 fail / 5 pass / 119未选；`51aa45b97` 修复后整份 task service.test 141/141 通过。S1/S5 tests-only `ab22a4bf4`：S5 6 fail / 19 pass；实现 `edda71ceb` 后 task-status-changes 25/25 pass。S1 remote-task-dispatch 原/新两版同默认5秒均超时，未证实行为，继续定位。CLI `便捷命令：tasks` 1通过 /17未选（测试体816ms），HTTP `依赖能力并发防环` 1通过 /70未选（615ms），仍用默认5秒，不用30秒诊断替代。独立复审要求明确 Dispatcher 中普通 Error cancellation reason，不从 I/O 文案判断。A12 总票仍未验收、未合入。W1/A01、A13 及后续门禁均未完成。各正式同名报告后续补齐。

2026-12-24 09:54 UTC+8，Windows。**当前仅做云端交接，待用户恢复开发。** 收到 [README 中的提示词](README.md) 后，从 `NAMEWTA/huhu` 最新主线核对 [program.md](program.md)、[spec.md](spec.md) 和原票。两份计划、39 票及 A `32a9bf4d`、B2 `60eba7ee` 已确认，冲突按 A。历史回执里的工具、角色、盘符和槽位仅用于追溯。无需访问原电脑或私人会话。

**最新范围**。先把全部开发分支合回 `main`，验收后推送并核对 CI。再按[收尾步骤](program.md#4-复盘与长期改进)复盘、提升知识、补齐正式证据并清理临时材料。把收尾改动和删除项提交，第二次推送 `main` 并核对远端和 CI。三份 Change 留在原目录待用户审核。不升版、不打标签、不发布 Release、不归档。

## 从云端恢复

在有仓库读取权限的检出根执行。先保留已有改动。浅克隆需先用 `git fetch --unshallow origin` 补全历史。下面的显式 refspec 也适用于只检出默认分支的环境。若远端已推进，按新记录核对，不强推、不重置。

```sh
git status --short --branch
git worktree list --porcelain
git remote
git rev-parse --is-shallow-repository
git ls-remote --heads origin
git fetch --no-tags origin refs/heads/main:refs/remotes/origin/main refs/heads/feat/a12-restricted-search-and-read-models:refs/remotes/origin/feat/a12-restricted-search-and-read-models refs/heads/feat/a13-ws-subscribe-first-and-keepalive:refs/remotes/origin/feat/a13-ws-subscribe-first-and-keepalive
git merge-base --is-ancestor ae7394dfe origin/main
git merge-base --is-ancestor 7004475a1 origin/feat/a12-restricted-search-and-read-models
git merge-base --is-ancestor c698df8ca origin/feat/a13-ws-subscribe-first-and-keepalive
git rev-list --parents -n 1 ae7394dfe
```

1. 三次祖先检查应各返回 0。若远端分支消失或不符，先查是否已合回主线或有新交接。需要创建本地分支时，在新检出中按需逐条执行下面命令。已有同名分支就先比较历史，避免覆盖。整合线旧头是 `ae7394dfe^2`，已在主线历史中，无需单独的远端引用。已有新整合线时使用新头。
2. A12、A13 起点早于主线交接。始终保留最新主线作为文档入口。用原分支和原检查点先复现，按需引入主线已有修正。尤其注意合入主线前后的 ORCA PDF 来源字节校验。每次记录新的父子 SHA，独立复审并通过组合验收后双亲合入整合线，再将新增提交双亲合回 `main`。保留旧合并证据。
3. 在目标主机重新核对根 AGENTS.md、进程、内存、磁盘和并发额度。Node 按 `.node-version`，pnpm 按 `package.json` 的 `packageManager`。在实际验证的检出内按 [CI](../../../../../.github/workflows/ci.yml) 安装依赖，执行 `pnpm install --frozen-lockfile`。构建、验证串行。需要桌面环境时按宿主隔离要求运行。推送和读取 CI 前核对权限。

```sh
git branch --track feat/a12-restricted-search-and-read-models origin/feat/a12-restricted-search-and-read-models
git branch --track feat/a13-ws-subscribe-first-and-keepalive origin/feat/a13-ws-subscribe-first-and-keepalive
git branch feat/workbench-delivery-integration ae7394dfe7c4cb29b522cbe0c2bb17a5258c9c42^2
```

## 远端检查点与 CI

2026-12-24 回读。下列三次检查针对 12 月 23 日的提交。恢复时再查最新运行。先读各失败步骤日志，分别复现，不把未运行的后续步骤计为通过。

| 提交 | GitHub Actions | 失败步骤 |
| --- | --- | --- |
| 主线 `2a7cf2a86` | [51268729731](https://github.com/NAMEWTA/huhu/actions/runs/51268729731) | Ubuntu、macOS、Windows 的 `pnpm lint` 均失败。`test-vendor` 通过 |
| A12 `7004475a1` | [51268721648](https://github.com/NAMEWTA/huhu/actions/runs/51268721648) | 三平台 lint 失败，另有 `node scripts/ok-patches.mjs --check-vendor-directories` 失败 |
| A13 `c698df8ca` | [51268720217](https://github.com/NAMEWTA/huhu/actions/runs/51268720217) | 同样四个步骤失败，具体根因待比对 |
## 本次保存了什么

- `main` 合并提交 `ae7394dfe7c4cb29b522cbe0c2bb17a5258c9c42`。第一父 `c2de4bee75eafd69dde3a56063a4e873c59c74a1` 含原有协作和暂停回执，第二父 `6d068a5d125496d9f825d94c701a92403e228724` 是 `feat/workbench-delivery-integration` 的本阶段提交。无冲突，树 `ac5d7d037530dc33cc85a2cf456666bb17bc6358`。用 `git diff --exit-code 48f850cd4 ae7394dfe -- . ':(exclude).agents'` 确认产品与最近整合验证相同。本交接只改开发记录。
- [分支台账](program.md#本批分支与工作树台账)保留 10 条子分支和整合线逐级双亲合并的完整 SHA。已合分支随主线保存，未合的两条另推同名远端分支。推送前远端主线 `a00bde66f9691d69227522265ed4734abd863f3b`。恢复时核对下方提交是否仍可从远端到达，不能把已合的整合线旧提交当成后续新提交的合入证据。
- 本次无产品版本变更、发行标签、草稿或归档。预检时最新正式版 `v0.0.23` 指向 `81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1`。原发布计划已取消。历史预检见[发布记录](../../../ops/runs/2026-12-23-huhu-workbench-release/run.md)及[暂停步骤](../../../ops/runs/2026-12-23-huhu-workbench-release/steps/002-pause.md)。检查点的常规 CI 不算候选终验。

## 39 票与下一步

| 原票 | 暂停时的进度 | 恢复条件 |
| --- | --- | --- |
| [A01](../2026-12-22-product-perfection-overhaul/evidences/01-perf-baselines-e1-e3.md) | 2/4。校准旧侧 `a12-old-cal1` 后任务单读 30/30，旧探针 0/30 不可比 | 补齐 E1/E2，包括 Web Notes worker 响应字节和长文打开超时。主检出已变更，旧侧必须用原提交、原构建与同一探针。未得出提速结论 |
| A02–A11 共 10 票 | 各票勾选项已完成，均已入主线。含来源文件恢复、档案引用、MCP 停用与 A05 修正 | [逐票证据](../2026-12-22-product-perfection-overhaul/evidences/)。W1 以下缺口仍开，尚未全量验收 |
| [A12](../2026-12-22-product-perfection-overhaul/evidences/12-restricted-search-bm25-and-read-models.md) | 0/4。`feat/a12-restricted-search-and-read-models`，`7004475a1321d7a0e2d7995918c49f365c9dc916` | 先处理下述 S6/S7，复核 S1、S4、S5 及原票全部门禁 |
| [A13](../2026-12-22-product-perfection-overhaul/evidences/13-ws-subscribe-first-and-safe-keepalive.md#试合并与暂停) | 分支 3/3，组合失败后重开第二项。`feat/a13-ws-subscribe-first-and-keepalive`，`c698df8ca646542d6def1300505802f6c1b8316b` | 修复并复验 A05 快返，重新做独立复审和组合验收 |
| A14–A22 共 9 票、B01–B15 共 15 票、A23–A24 共 2 票 | 26 票均未启动 | 按原分波顺序推进。全量套件、真实界面、同口径性能、跨 Change 和主线交付均待做 |

### 先查 A12

1. 读 [t1hp/report07](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1hp/report07.md) 和升级诊断 [t1ht/report01](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1ht/report01.md)。四条静态反例未实跑。优先用测试库复现删除后同 ID 文件回到原路径被误改，逐字节核实新文件和原回执。再查证明消费后恢复依赖、字段无效但同 ID 带边的文件、分类内重现同 ID 成员。
2. [S4 原目录恢复](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gw/report07.md) 92 过，平台跳过 4，筛除 32，需独立复审。[S1 远端确认](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1hp/report05.md) 和 [S5 提前完成](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1hp/report06.md) 必须用原意图核实，不能换键重发。t1gw/task08、09 仅为未派发草案。CLI、HTTP 两项 5 秒超时，放宽至 30 秒只用于诊断，须回到默认门禁。

### A13 与 W1

- [A05](../2026-12-22-product-perfection-overhaul/evidences/05-safe-master-pw-gc-and-legacy-removal.md) 在 `48f850cd4` 上单测 92/92、构建 CSS A/B/C 均 0、独立桌面 E2E 13/13。A13 分支定向单测 48/48。两者试合后，真实四槽与双终端仍过，`safe-tags.spec.ts:1010` 快返锁事件连续两次未恢复锁页。试合并已撤回。云端按 [A13 证据](../2026-12-22-product-perfection-overhaul/evidences/13-ws-subscribe-first-and-safe-keepalive.md#试合并与暂停) 重跑并重新采集 trace，核对重挂与锁状态的关系。重建后复跑两组，不降低断言。
- [U01](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1hk/report05.md) 工作区图 4/5。324px 宽度下行左侧 3/9 点命中分隔条，首次打开返回工作区的原因待查。[邮件](../2026-12-22-product-perfection-overhaul/evidences/04-mail-richtext-oversized-and-outbox-recovery.md) Windows 0/10，隔离标记新建失败 code 8，需干净 Windows 环境复验，勿动用户凭据。Linux 主机 ubuntu26 不可达，待恢复或由 CI 取证。

## 资料与本机清理

- **仅供开发和验收期间接续。** 整批开发、验收和复盘取证完成后，删除整个 `reproduction/` 目录及同类临时材料，更新本段和所有相关引用，纳入第二次主线推送。当前[复现材料](reproduction/README.md)包括 A01 校准探针、A12 旧侧统计、U01 和 A13 的诊断源码。测试日志、运行原件、真实资料、凭据、依赖、构建与个人会话索引未上传。原始日志路径只用于本机追溯。换机后须用同一环境和探针重采两侧，不能跨主机直接比较耗时。
- 历史试合并和分支顺序见[分支台账](program.md#本批分支与工作树台账)。按每行合并 SHA 执行 `git rev-list --parents -n 1 <合并SHA>`，检查第二父与登记终提交相同，再分别核对终提交是否为 `main` 及刷新后的 `origin/main` 的祖先。已合分支无需在新机器逐一建分支。
- 本机原 `temp/skills-hub/worktree/` 下三个槽位为历史检出，没有新改动，分支提交均可从远端恢复。回收临时检出后从上面的远端引用接续，不复用旧构建。本批本机工作会话已退出，未向云端预留资源。此前审批未准删除的合成测试目录 `baselines/calibrated/e13/scratch/case-9GCjOA` 约 271 KB，保留在原机。旧邮件任务的 stash 另行保留，不属于本批。

## 建议使用的技能

按 `dev-workflow`、`dev-program` 核对原票及依赖。处理现有失败时先用 `dev-debug`，再按 `dev-build` 实施。用 `dev-review` 做独立审查，`dev-worktree` 核对合并关系，`dev-verify` 验收。仓库入口在 `.agents/skills/<名称>/SKILL.md`。

### 联合普通路径 Linux #483（冻结 f542d45a；不是 A24）

[官方运行](https://github.com/NAMEWTA/huhu/actions/runs/51720414022)已终止为失败。[原始回执及逐组清单](source/linux-483/receipt.json)记录 22 个 Vitest 组完整命名清单 145 项，其中 142 通过、3 失败，所选用例 0 跳过、0 未处理异常；单独 Node 清单 52/52。三个真实失败位于 ImageView、看板草案及显示规则服务。两次原构建以及 lint/类型/格式均非零；因此 16 个浏览器阶段内的 17 项真实宿主见证全部未执行，不能算通过。被刻意排除的其他用例不计入分母。产品原始双父、17 个来源祖先和正常规则均未调整。下一门是根因复现与修复后同源实跑；不是全票签收或发版许可。

### Linux #484–485：真失败分层与定向修复验证（非整批验收）

- [#484 普通联合诊断](https://github.com/NAMEWTA/huhu/actions/runs/51721646134) 固定原产品 f542d45a。37个按名的单测中34通过、3失败，0所选跳过。lint、format、类型与两项整包构建均失败；构建回执只留有生命周期错误码，不能据此归因。 [原始回执](https://github.com/NAMEWTA/huhu/blob/e4f625e380ded1b2edcfdf8dcfeb30e592f449da/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-484-485/484.zip)。
- [#485 B13 原生](https://github.com/NAMEWTA/huhu/actions/runs/51722219106) 固定产品 e1276a99，日期/时间弧线单测 24+4 均通过。原 Web 和 Electron 两条旅程均运行但未通过：Web 首个失败为傍晚拖动断言，Electron 为提醒入口的任务栏按钮。六张合成对照图仅实际导出两张。 [原始回执](https://github.com/NAMEWTA/huhu/blob/e4f625e380ded1b2edcfdf8dcfeb30e592f449da/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-484-485/485.zip)。
- [精确 SHA、逐项结果及独立本机对照](https://github.com/NAMEWTA/huhu/blob/e4f625e380ded1b2edcfdf8dcfeb30e592f449da/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-484-485/receipt.json)：真实 ResourceTree 静态链接原缺导出，修后97模块成功；A15测试夹具原缺两项，修后导入真实子路径。contracts 原 TS2339 在同一272文件图修后为0；5+10个指定 lint/format 文件修后无问题。B07 使用真实 VaultFiles 的合成资料库保留原始文件；A20 CSS 所有758/554条编译顺序和字节一致。这些是分项验证，不代表新联合产品的整包、跨宿主或 A24。归档原件不占现行 Change 文件树。

### Linux #486：真实归因，不是最终性能签收

[官方运行](https://github.com/NAMEWTA/huhu/actions/runs/51722914165)七个阶段均成功。[原始回执](https://github.com/NAMEWTA/huhu/blob/5b57f0294f09771cc42d89a55cb14eb1ebb153ba/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-486/486.zip)和[分项及边界](https://github.com/NAMEWTA/huhu/blob/5b57f0294f09771cc42d89a55cb14eb1ebb153ba/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-486/receipt.json)均绑定历史产品 f7d9fd95。默认配置没有启用 Versioning；2,000 次真实外改均写入、入索引、逐字节及持久库回读一致，无丢重。带插桩最大超额延迟 639.70ms（38 个采样点），不能算作 <50ms，也与未插桩的 #481 分列。45 个实际 dispatcher 调用的五档平均值分别为 53.88、62.79、179.48、700.05、1365.26ms（非 p95）。32 个独立原生模型样本不经过产品权限、排名或投递，不能用于 25ms 门槛。下一步在含对应优化的独立联合 SHA 复跑原未插桩门。

### Linux #487：普通定向入口逐案复验

[官方运行](https://github.com/NAMEWTA/huhu/actions/runs/51723719559)在产品 5ebc8c50 上执行59阶段，48通过、2失败、9不完整。[原始回执](https://github.com/NAMEWTA/huhu/blob/6605bea89fe9cb8077099cb308ce518dfd486424/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-487/487.zip)与[按阶段、平台及病例索引](https://github.com/NAMEWTA/huhu/blob/6605bea89fe9cb8077099cb308ce518dfd486424/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-487/receipt.json)绑定本次提交。Vitest 157/157、Node 52/52、格式与Web/桌面实际构建通过。20项原生用例实际11通过、9失败；不是未运行，也未签收全票。lint只有 ELIFECYCLE；TypeScript 首批真实 TS2307/TS5097 等出现在 editor 类型项目，截断记录不代表全部诊断。保持原门槛，诊断修复后复跑。

### Linux #488–489：准入失败与 B13 真实旅程

[A14 #488](https://github.com/NAMEWTA/huhu/actions/runs/51724890710)在探针准入即停，产品阶段为零，不能据此判断性能。[原 ZIP](https://github.com/NAMEWTA/huhu/blob/55005ef06756a23bf5e08ca2d5f8e333d7927f0d/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-488-489/488.zip)。[B13 #489](https://github.com/NAMEWTA/huhu/actions/runs/51725667206)在 c19066612 实际完成28/28单测和生产构建；两个原生旅程各执行一次、各失败一次。Web已拖到13:30，但截图时状态回到07:15，原定6张仅晨间1张；Electron在夏令时重叠选择超时。[原始回执及实拍](https://github.com/NAMEWTA/huhu/blob/55005ef06756a23bf5e08ca2d5f8e333d7927f0d/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-488-489/489.zip) · [精确产品、阶段和截图清单](https://github.com/NAMEWTA/huhu/blob/55005ef06756a23bf5e08ca2d5f8e333d7927f0d/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-488-489/receipt.json)。没有补造图片、重试或以单测代替原生通过。

### Linux #490：根图已低于预算；真实直达还没有同次证明

[官方运行](https://github.com/NAMEWTA/huhu/actions/runs/51726413462)在 7821b8dbf 完成真实构建。桌面、双宿主Web、独立Web根图的必要CSS原字节分别103,517 / 105,059 / 105,059，JS gzip9分别299,539 / 302,725 / 300,357。[原ZIP](https://github.com/NAMEWTA/huhu/blob/640d639456d7fbb96ce28cba14335d8029f317e8/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-490/490.zip) · [入口、失败项和停止条件](https://github.com/NAMEWTA/huhu/blob/640d639456d7fbb96ce28cba14335d8029f317e8/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-490/receipt.json)。定向单测425/427，作者夹具5/6，CSS归属0/2；完整lint、类型检查仍红。系统页首用阶段因受监测目录或其所在卷身份变化而中止，后续Home、Notes及最终预算未运行，根图不得替代实际首屏。

### Linux #491–492：普通整合与真实回环 SFTP

[整合 #491](https://github.com/NAMEWTA/huhu/actions/runs/51727735844)（产品 bdfdb80e）：32 阶段 22 通过、3 失败、3 不完整、4 未跑。88/88 Vitest、14/14 Node、格式及两次实际构建通过；完整 lint/typecheck 未通过。12 个选定浏览用例中，仅 7 个有报告（4 过、3 败），1 个已启动但无报告，4 个未运行。[原始包](https://github.com/NAMEWTA/huhu/blob/b858adeb9999f2edbbdf75d6e450ae8e614c31c5/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-491-492/491.zip)｜[逐项结果](https://github.com/NAMEWTA/huhu/blob/b858adeb9999f2edbbdf75d6e450ae8e614c31c5/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-491-492/491-receipt.json)。

[SSH/SFTP #492](https://github.com/NAMEWTA/huhu/actions/runs/51728373003)（产品 ab2c5b05）：普通 Vitest 13/14，一项终端视图断言失败。真实 Electron 回环一次取 5000 项，首帧 35.4 ms、总计 45.6 ms，挂载 24 行、实测可见 3 行；原生旅程仍在第 231 行失败；原 A01 E2 的五个样本均未取得，不能据此声明 p95≤50 ms。[原始包](https://github.com/NAMEWTA/huhu/blob/b858adeb9999f2edbbdf75d6e450ae8e614c31c5/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-491-492/492.zip)｜[真实读数与原始分类](https://github.com/NAMEWTA/huhu/blob/b858adeb9999f2edbbdf75d6e450ae8e614c31c5/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-491-492/492-receipt.json)。两次均非 A24；不改变原门槛。

### Linux #493–497：只记录真正执行的阶段

- [#493](https://github.com/NAMEWTA/huhu/actions/runs/51728790661)：监听驱动在准备阶段被守卫拒绝，原驱动未运行。 [原始 ZIP](https://github.com/NAMEWTA/huhu/blob/5ea9ca5e9b3108ebeb4a43c95898d7f66baa27a1/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-493-497/493.zip)｜[有界逐项回执](https://github.com/NAMEWTA/huhu/blob/5ea9ca5e9b3108ebeb4a43c95898d7f66baa27a1/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-493-497/493-receipt.json)。
- [#494](https://github.com/NAMEWTA/huhu/actions/runs/51729071890)：启动计时的物化准备被守卫拒绝；10 个后续阶段未运行，没有启动时间。 [原始 ZIP](https://github.com/NAMEWTA/huhu/blob/5ea9ca5e9b3108ebeb4a43c95898d7f66baa27a1/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-493-497/494.zip)｜[有界逐项回执](https://github.com/NAMEWTA/huhu/blob/5ea9ca5e9b3108ebeb4a43c95898d7f66baa27a1/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-493-497/494-receipt.json)。
- [#495](https://github.com/NAMEWTA/huhu/actions/runs/51729398048)：真实 Electron DST 用例通过（42/42 个步骤）。Web 在原断言第 461 行失败，6 张预期图仅实得 1 张；两组 Vitest 缺少绑定记者，不能计通过。 [原始 ZIP](https://github.com/NAMEWTA/huhu/blob/5ea9ca5e9b3108ebeb4a43c95898d7f66baa27a1/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-493-497/495.zip)｜[有界逐项回执](https://github.com/NAMEWTA/huhu/blob/5ea9ca5e9b3108ebeb4a43c95898d7f66baa27a1/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-493-497/495-receipt.json)。
- [#496](https://github.com/NAMEWTA/huhu/actions/runs/51729708015)：5 个顶层阶段确实跑完，未修改的原监听驱动内部 11/11 步、2000/2000，无漏重。20ms 心跳最大间隔 917.362ms，扣除 20ms 后最大迟滞 897.362ms，两项严格 <50ms 门槛均未达；不是同机对比。 [原始 ZIP](https://github.com/NAMEWTA/huhu/blob/5ea9ca5e9b3108ebeb4a43c95898d7f66baa27a1/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-493-497/496.zip)｜[有界逐项回执](https://github.com/NAMEWTA/huhu/blob/5ea9ca5e9b3108ebeb4a43c95898d7f66baa27a1/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-493-497/496-receipt.json)。
- [#497](https://github.com/NAMEWTA/huhu/actions/runs/51730110948)：新的守卫实际启动物化器，子进程退出 1；其余 10 阶段未跑，仍没有 E1 产品计时。 [原始 ZIP](https://github.com/NAMEWTA/huhu/blob/5ea9ca5e9b3108ebeb4a43c95898d7f66baa27a1/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-493-497/497.zip)｜[有界逐项回执](https://github.com/NAMEWTA/huhu/blob/5ea9ca5e9b3108ebeb4a43c95898d7f66baa27a1/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-493-497/497-receipt.json)。

以上均不是 A24。根因修复另以实际来源和新回执验证，不追认本次未运行的项目。

### Linux #498–499：完整帧分布与普通 GUI 全部真实返回

- [#498](https://github.com/NAMEWTA/huhu/actions/runs/51730859371)：真实 Electron 回环 SFTP 5000 项且可信滚动通过（24 挂载，首可见帧 29.8ms）；600px 五个独立浏览器样本均真实覆盖 5000项，但 p95 92.1ms >50ms。普通测试 13/14，余下为 terminal-view:339。 [原始 ZIP](https://github.com/NAMEWTA/huhu/blob/19cb997275fc0eb1f007ba75570ac1c47f7fe2dc/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-498-499/498.zip)｜[逐项清单](https://github.com/NAMEWTA/huhu/blob/19cb997275fc0eb1f007ba75570ac1c47f7fe2dc/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-498-499/498-receipt.json)。
- [#499](https://github.com/NAMEWTA/huhu/actions/runs/51731322298)：990c0f0 全部 32 阶段实际到达，22 过、3 败、7 不完整；两个实际构建通过；117 个 Vitest 有 116 过/1 败；14/14 Node。12 个已选浏览旅程均有绑定报告 6 过/6 败。原 Git 工作区后端两项、实时 UI 却13项且两目标缺失；B15 桌面打开和最终关闭有证，桌面操作失败，独立 Web 未到达。格式2文件、lint 1条、TS2379 2条（路径未取得）。 [原始 ZIP](https://github.com/NAMEWTA/huhu/blob/19cb997275fc0eb1f007ba75570ac1c47f7fe2dc/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-498-499/499.zip)｜[逐项清单](https://github.com/NAMEWTA/huhu/blob/19cb997275fc0eb1f007ba75570ac1c47f7fe2dc/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-498-499/499-receipt.json)。

这些通过只归对应源和平台；均非 A24，不构成同一 SHA 39 票验收。

### #500–501：真实冷入口与双平台存储矩阵

- [#500 Linux](https://github.com/NAMEWTA/huhu/actions/runs/51732037932)：98bc36faf 七个实际入口完整观测，三根图均在预算。无库 CSS 118,433 B、登录 119,975 B；冷恢复 Home 193,449 B、Notes 直达 555,625 B CSS / 1,970,311 B gzip JS，仍超预算。八项专项浏览通过；442/444 Vitest、5/6 UI 作者规则。 [原包](https://github.com/NAMEWTA/huhu/blob/b631b4e4b0c9d4e1c96f46eb212e2980754ac0f7/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-windows-500-501/500.zip)｜[逐项回执](https://github.com/NAMEWTA/huhu/blob/b631b4e4b0c9d4e1c96f46eb212e2980754ac0f7/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-windows-500-501/500-receipt.json)。
- [#501 Windows/Linux](https://github.com/NAMEWTA/huhu/actions/runs/51733605581)：61f0b69e7 的 Windows 实际资源检查通过，但工作流拒绝已有私有临时目录内容，未启动任何产品验证。Linux 既有35项通过、新增十个退出恢复用例失败、五个 Windows 特有用例如实跳过，不算双平台通过。 [Windows 原包](https://github.com/NAMEWTA/huhu/blob/b631b4e4b0c9d4e1c96f46eb212e2980754ac0f7/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-windows-500-501/501-windows-2022.zip)｜[Linux 原包](https://github.com/NAMEWTA/huhu/blob/b631b4e4b0c9d4e1c96f46eb212e2980754ac0f7/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-windows-500-501/501-ubuntu-22.04.zip)｜[逐项回执](https://github.com/NAMEWTA/huhu/blob/b631b4e4b0c9d4e1c96f46eb212e2980754ac0f7/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-windows-500-501/501-receipt.json)。

以上不构成同一产品提交的 39 票或 A24 签收。

### #502–503：时间控件与原始基线的独立实测

- [#502](https://github.com/NAMEWTA/huhu/actions/runs/51734388161)：6bac09efb 在真实 Linux 上 11/11 阶段通过；日期 24/24、时间弧 4/4、Chromium/Electron 两个正式旅程；逐张复核六张合成截图原始像素尺寸与 SHA-256。合成实际比例 1（与报告 DPR 2 分列）；不是全部 B13/最终跨平台认证。[原包](https://github.com/NAMEWTA/huhu/blob/8dd8849b016811c5ac49b1ff7cf36f39e6419c9f/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-502-503/502.zip)｜[回执](https://github.com/NAMEWTA/huhu/blob/8dd8849b016811c5ac49b1ff7cf36f39e6419c9f/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-502-503/502-receipt.json)。
- [#503](https://github.com/NAMEWTA/huhu/actions/runs/51734939964)：真正 81ed9dc1d 原构建/校准十阶段通过，200 Notes 单次实际写入的服务回读与磁盘相同，但原 Worker 请求缺少可定界的完成记录；该样本不合资格，metric=null，不以替代时钟或汇总值通过 A01。[原包](https://github.com/NAMEWTA/huhu/blob/8dd8849b016811c5ac49b1ff7cf36f39e6419c9f/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-502-503/503.zip)｜[回执](https://github.com/NAMEWTA/huhu/blob/8dd8849b016811c5ac49b1ff7cf36f39e6419c9f/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-502-503/503-receipt.json)。

### #504–506：原始性能门与真实联合回归

- [#504](https://github.com/NAMEWTA/huhu/actions/runs/51735361889)：611b32c5b：真实 Electron 合成 SFTP 一次列出 5,000 项、正常键鼠旅程通过。独立 600 px 5 样本各遍历 5,000 行/335 个区间、最多 35 项常驻；帧 66.9/74.0/80.1/94.8/74.7 ms，p95=94.8，不满足 50 ms。四份单测官方 reporter 出口 1，不能追认为绿。 [原包](https://github.com/NAMEWTA/huhu/blob/396970cde18e7e6692a5e57e50da546809bae5c9/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-504-506/504.zip)｜[逐项回执](https://github.com/NAMEWTA/huhu/blob/396970cde18e7e6692a5e57e50da546809bae5c9/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-504-506/504-receipt.json)。
- [#505](https://github.com/NAMEWTA/huhu/actions/runs/51736185488)：6adab7ab7：六个完整文件 48/48 零跳过，2,000/2,000 已索引；原 20ms 心跳最大间隔 413.962 ms，扣基准的延迟 393.962 ms，两者均未达严格 50 ms。 [原包](https://github.com/NAMEWTA/huhu/blob/396970cde18e7e6692a5e57e50da546809bae5c9/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-504-506/505.zip)｜[逐项回执](https://github.com/NAMEWTA/huhu/blob/396970cde18e7e6692a5e57e50da546809bae5c9/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-504-506/505-receipt.json)。
- [#506](https://github.com/NAMEWTA/huhu/actions/runs/51736759083)：42204aac7：两个构建通过，工程质量的 lint/typecheck/format 各失败。6 个原生界面入口实跑 1 过 5 失败。原文件测试实际 62/63；其中带字符串参数的十项在旧登记表里缺了标题的引号，均真实运行并通过，但不能以登记错误签收。 [原包](https://github.com/NAMEWTA/huhu/blob/396970cde18e7e6692a5e57e50da546809bae5c9/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-504-506/506.zip)｜[逐项回执](https://github.com/NAMEWTA/huhu/blob/396970cde18e7e6692a5e57e50da546809bae5c9/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-504-506/506-receipt.json)。

### #507：实体子进程终止与 Windows 原生文件占用

- [#507](https://github.com/NAMEWTA/huhu/actions/runs/51737578335)（产品 c69350d72）：两平台的 86 项登记中实选 50 项，另外 36 项明确未选。Linux 44 过、1 失败、5 项 Windows 专用跳过；Windows 49 过、1 失败，真实文件占用 5/5。每平台 8 个强制终止案例获完整源级证明。两系统均仅计划库 before-commit 案例第 53 行失败：真实重开后原计划、执行历史与幂等性已验证，但原期望的 rollback journal 清理未观察到；未删除或改名文件以冒充通过。其余域和已通过子项不替代整票。 [linux 原包](https://github.com/NAMEWTA/huhu/blob/d83be41aef61ff29087f3c4d10e032bcccda0e3b/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-platform-storage-507/507-linux.zip)｜[回执](https://github.com/NAMEWTA/huhu/blob/d83be41aef61ff29087f3c4d10e032bcccda0e3b/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-platform-storage-507/linux-receipt.json)。 [windows 原包](https://github.com/NAMEWTA/huhu/blob/d83be41aef61ff29087f3c4d10e032bcccda0e3b/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-platform-storage-507/507-windows.zip)｜[回执](https://github.com/NAMEWTA/huhu/blob/d83be41aef61ff29087f3c4d10e032bcccda0e3b/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-platform-storage-507/windows-receipt.json)。

### #508：A22 原生验收起跑失败

在同一产品 22572cd4 上，Linux 的冻结安装等 4 步通过，版本探测以 125 退出；Windows 在预检目录检查处中止。两平台均未运行任何产品用例，不属于 A22/A24 签收。[官方运行 #508](https://github.com/NAMEWTA/huhu/actions/runs/51738743578) ｜ [双平台精简回执与原件校验值](source/a22-508/native-preflight.json)。本回执没有日志、环境明细或路径；原始运行产物由 Actions 限时保留。修正后 [#509](https://github.com/NAMEWTA/huhu/actions/runs/51739811721) 独立计数。

### A19、A20、A23：隔离开发回归，不等于终签

A19 外部入口和专用样式原目标 0/2，修复后原两文件 126/126；独立详情会话原目标 0/1，修复后原任务文件 126/126。A20 实际 SFTP 日期计算的旧目标失败，修复后组件/合同 8/8；未将此计作滚动 p95。A23 仅单个 Safe engine 项目用原 TypeScript 5.9.3 完成语义编译、六个产品根文件、零诊断；未运行凭据，也不等于整仓编译或签收。[源 SHA、筛选数及原报告指纹](source/mac-development-regressions/source-bound-ordinary.json)。

### 原生 A22 #509 与联合 R6 #510（均未完整通过）

[两次官方回执的允许字段、源 SHA、启动/跳过与逐阶段统计](source/ci-509-510/scoped-readback.json)。#509 Linux 两项作用域旅程失败、版本阶段无病例回执、账本/MCP 未运行；Windows 作用域 0/2、版本 5/7、账本 29/35、MCP 11 通过/1 原允许跳过/1 失败。两平台各 75 项整文件未运行，不按平台跳过。#510 原 63 项普通测试全部通过；六 GUI 为 2 过、2 红、1 监督超时无逐例回执、1 未运行，三项普通质量门仍未通过。

原始官方 [#509](https://github.com/NAMEWTA/huhu/actions/runs/51739811721) 和 [#510](https://github.com/NAMEWTA/huhu/actions/runs/51742551114) 只使用校验过的附件，不将原日志、ZIP 或运行环境数据加入仓库。

### #511–#513：监听、实机存储与任务轨道仍有未达项

- [#511](https://github.com/NAMEWTA/huhu/actions/runs/51743599242)：原 2,000 文件逐个可检索，48/48 正确性用例通过。原心跳最大间隔 653.103 ms（超出 20 ms 基准 633.103 ms），没有达到 50 ms 目标；独立观测组 708.230 ms 也未达标。
- [#512](https://github.com/NAMEWTA/huhu/actions/runs/51744197443)：Linux 45 过、1 失败、5 原 Windows 专用跳过；Windows 50 过、1 失败。两宿主确认真热日志回滚与提交后重开，新增非热日志用例在现有详情 DTO 校验处中断。不能据此确认后续动作，硬中止完整证明各 8/11。
- [#513](https://github.com/NAMEWTA/huhu/actions/runs/51744945585)：28 项精确选中，26 过、2 个真实几何断言失败；160 项在范围外。构建命令正常退出，但 QA 后检未通过；独立从构建源确认 preload 名称应为 index.cjs，原日志未给出第一个缺失文件名。两个原生窗口旅程均未执行。

[来源提交、原件指纹、固定允许统计字段](source/ci-511-513/scoped-readback.json)。以上均为非发行探针；普通 main CI、39 票和 A24 不是这些凭证的结论。

### #514：Windows 本轮存储宿主通过，Linux 邮件阶段没有逐项回执

同一产品 9a0eea923 的 Linux 和 Windows 都实证了计划库三种边界：已溢写的热日志回滚、已提交事务重开、未溢写的非热日志后由真实所有者写入并再次重开。Windows 在 87 项登记中选 51 项，51 过、0 跳过，11/11 强制中止、邮件 2/2、Windows 文件占用 5/5。Linux 已观测 44 项全部通过，仅有 9/11 强制中止证明；邮件阶段的监督器遇到未按约定退出的子进程，退出 124，无邮件逐项结果；后续文件占用组未运行，并非本轮观测到 5 个跳过。普通 CI 未运行，整轮仍失败。[官方运行](https://github.com/NAMEWTA/huhu/actions/runs/51745976230)｜[两个原件指纹和固定允许统计](source/ci-514/scoped-readback.json)。

### #515–#516：真实 10k 读取重新配对；任务轨道与文档历史普通项通过，GUI 未运行

- [#515 原运行](https://github.com/NAMEWTA/huhu/actions/runs/51748367582)：同一 10,000 笔记／2,000 任务、原 75 次读取在两个版本各 75/75，无失败、超时、跳过或缺证。热单项 p95：笔记 4.563 → 4.666ms，任务 3.102 → 2.921ms。资源采用本批临时准入；不包括受限检索、监听及最终 A12 / A24。原件没有热读逐笔磁盘字节。[固定摘要](source/ci-515/scoped-readback.json)
- [#516 原运行](https://github.com/NAMEWTA/huhu/actions/runs/51749706635)：Linux 主机短套接字实际 97/103 字节；原计划普通项 A19 28/28、B05 150/150，10 个报告选中 178 项全部通过，整文件外项目另记。构建子进程退出 0 并排空；核查器误查未投影的 HTML 路径而令构建阶段失败，五个原生旅程一个也未执行。将复核真实嵌套图入口和发布到运行目录的清单/内容；本次不可据此认领原生流程。[固定摘要](source/ci-516/scoped-readback.json)

### #517：同一产品的两台真实桌面均完成原生阶段，整体仍红

[官方运行](https://github.com/NAMEWTA/huhu/actions/runs/51750625657)的 QA 2a00a4d7 对应产品 f07aceb6（tree a30334cb），不等于普通 main CI 或 A24。Linux 18/18、Windows 17/17 阶段均启动，无前置失败导致的未执行；两宿的原生组均实跑，不能将 Vite 构建成功算作旅程通过。

- [Linux 原件固定归一回执](source/ci-517/linux-readback.json)：593 项登记，566 过、6 红、21 项原规则跳过。Scope 0/2、版本历史 7/7、账本 34/35、MCP 12/13；记录到真实文件包比较的两项普通失败。
- [Windows 原件固定归一回执](source/ci-517/windows-readback.json)：403 项登记，395 过、6 红、2 项原规则跳过。普通 focus 123/125、package 82/82（清单计数不符，阶段仍红）、导航 82/82；Scope 0/2、版本历史 7/7、账本 34/35、MCP 11 过/1 红/1 原平台跳过。
- 全程原资源门保持；两台所列红色进程正常报告失败并排空，无原截图。不推断 Windows 两项选择性接收及 MCP 提示失败的根因；测试清单漂移与产品行为分开核验。
- 后续开发已保全双父整合 f8b6d082（A20 文件表/操作菜单质量、B13 月弧样式、B06 普通笔记和个人技能同会话来回）。A22 正常包进度在原相同来源上实证原 5 秒因测试对两份 2MiB 缓冲逐元素深比较超时；改为完整二进制比较并加入同长末字节差异，真实两例通过，不代表双宿正式重跑。
- 下一个[联合 R7](https://github.com/NAMEWTA/huhu/actions/runs/51755602280)固定不同产品 e8c1d58f 与 QA 7730f053，独立检查 96 项专项及 7 个真实入口；此处没有预先认领结果。当前三项 Change 同一最终产品尚未正式验收、未推 main、未发版。

### #518、#519：正式非发布复验，仍有两类明确失败

- [联合 #518](https://github.com/NAMEWTA/huhu/actions/runs/51755602280)（产品 e8c1d58f、QA 7730f053）：26 个阶段均启动，Desktop、独立 Web 生产构建/嵌套入口/运行时投影成功；目标 96 个普通检查有 92 个实际通过，4 个未被工作区发现不能记过，另有 58 个不在选择范围。7 个真实 GUI 全部执行，5 过、2 红。B10 原图始终连接，桌面关闭图片后内容滚动从 1439 到 62，原图偏移超过 2px；B03 原生 Git index 字节不变断言失败，原件不足以认定三个交互时点中的哪一个。格式通过，lint 和有界串行类型检查均失败。[失败和通过的逐项收据](source/ci-518/scoped-readback.json)。
- [A12 #519](https://github.com/NAMEWTA/huhu/actions/runs/51756578340)（产品 9f08e5c5、QA 1cf62800）：原两个精确红例具备实证，新版本 50/50 功能通过。未插桩原始 2,000 文件负载全部唯一到达并经索引回读，最大心跳迟滞 158.86ms、最大绝对间隔 178.86ms；带归因独立复验分别为 173.42/193.42ms，不能替代原驱动，两套均未过 50ms 门槛。[原/诊断单列、输入及结果摘要](source/ci-519/scoped-readback.json)。
- 开发隔离整合另至 119871b5，保全 A22 同引擎授权视图重开（同一来源旧 8/9→新 9/9）及 A23 四条测试注册/有界质量修正，后者需后续正式复核。上述不同 SHA 各自证明相应局部，不等于普通 main CI、39票同 SHA 或公开发行。

### #520：178/178 普通项再次通过；真实任务和笔记界面本次没有启动

[官方运行](https://github.com/NAMEWTA/huhu/actions/runs/51757715578) QA b3327c3c 仍以 19a9719d 为产品。十组 178/178（A19 28、B05 150）通过；生产构建返回 0 并排空，生成的图和运行时投影已核实，修复了 #516 的前一层误判。首个日期任务 GUI 在下一层原生运行时检查记录 ENOENT；没生成测试源码标识、子进程退出结果或任何用例报告。随后另一任务与 Rich/Source/Read 三个原旅程均未运行。原件不能判定具体哪一个路径缺失，不将本轮当成 GUI 产品缺陷或通过。[固定归一登记](source/ci-520/scoped-readback.json)。

B03/B10 两项普通工作流缺陷已保全到双父开发整合 fc53b56e。B03 修正普通 Git 预览在只还原工作区后写回 index stat 字节，B10 修正仍在同一真实笔记意图的图片退出焦点与滚动。普通专项只证明本身；仍以原 7 条桌面真实旅程、全量质量与最终同 SHA 验收为准。A12 受限检索 [#521](https://github.com/NAMEWTA/huhu/actions/runs/51758591782) 已提交两侧保留的原 255 项，本段不提前宣布结果。

### #521–522：同机受限检索与真实 SFTP 分账；无终验签收

- [#521](https://github.com/NAMEWTA/huhu/actions/runs/51758591782) 原检索旧新各 255/255；两个完整热读向量各 200 次。同机新方 0/1/10/50/100% 授权密度热读 p95 依次 0.603 / 28.548 / 152.097 / 637.608 / 1245.575ms，只有 0% 达到 ≤25ms。后两档比同轮旧方 467.085 / 840.396ms 慢，绝不以单次快样本替代分布。[固定输入、每档分布与资源](source/ci-521-522/521-same-input-pair.json)。
- [#522](https://github.com/NAMEWTA/huhu/actions/runs/51759489945) 18/18 普通项、原 E2 11 个记录有效；每轮实际覆盖 5,000 项有序首中尾及回首。5 次首次可见帧 37.3/39.6/39.1/38.8/51.8ms，p95 **51.8ms**，超过严格 <50ms。末次观察到真实首行提交 23.7ms，此后两帧尚有 28.1ms，不能把原因归为排序或布局。独立真实 Electron 走环回 SFTP，一次请求解码 5,000 项，实际挂 24、可见 4，菜单/键盘与受信滚轮在正确外容器通过；29.9ms 是这一个请求，不是五轮 p95。另组诊断帧 44.4ms 不替代原阈值。[原门、真实原生与分段诊断](source/ci-521-522/522-original-and-separate-traces.json)。
- [独立普通 B03/A23 核验](source/ci-521-522/independent-b03-and-a23-development.json)：B03 原预览在读取时更新 Git index 字节的回归已证旧红新绿，完整 9/9；原 A23 已选自有关闭 3/4，Dot 当前内核不提供该子链读口，不外扫系统且不计绿。更新的开发整合 4cf4634955 保留 B11、A23 fail-closed 子链与 A12 私有投影原双父。A14、联合原生质量、A24、两次 main、patch 发行均不以本登记替代。

### #523–524：分别记录应用断言、QA 收据和启动前拒绝

[#523 A14](https://github.com/NAMEWTA/huhu/actions/runs/51760346542)：43 个固定文件、415 项，414 通过、1 个注册按需导入断言失败，零跳过。开发桌面/Web 构建、三投影结构、发射源清单、UI 作者规则夹具 6/6 均通过；整库格式、lint、类型仍红。widgets 两个原用例真过但 QA 仍要求旧类名；系统页原用例 1/1、根退出 0，但仍有活后代，监督判 124，身份不明。后续首用及七入口预算均未运行，不从静态图推算新的首屏 KB。[固定收据](source/ci-523-524/a14-scope.json)。

[#524 联合](https://github.com/NAMEWTA/huhu/actions/runs/51762058211)：产品 4cf46349 在装工具前即被精确 scope 检查拒绝：新独立 B11 的四个阶段名含数字，超出原允许命名。不代表机器资源不足，也不是 107 个单元或 8 条用户旅程失败；真实执行均为 0，没有工件。修订候选须保留原命名约束、原 102/7 与额外 5/1 分账，实跑完整 scope 正反测试后再启动。[固定运行上下文](source/ci-523-524/joint-preflight-only.json)。

A22 MCP 原读取重挂：已在独立开发整合 0727ca77 保全旧32/34、新34/34，未据此代替双库原生旅程。A19/B05 的 [#525](https://github.com/NAMEWTA/huhu/actions/runs/51762414628) 独立保留 178 个单元与五条原 GUI，只按该轮最终原始回执记数。

### B13 第547次正式检查：未签收

[官方 Actions #547](https://github.com/NAMEWTA/huhu/actions/runs/51804718524)（产品 `a85004c4`，QA `fff4e3e4`）终态失败。11 个阶段中 10 个通过；普通用例 28/28，两个真实入口中 1 个通过，另一个在原始几何校验处失败。未到达后续的强制颜色检查，不能推定其结果。构件 ID `17854954170`，SHA-256 `59ae01e184d77e7266d05a89aca98147b752227787a7ff0d4c9e809b939e16dd`。

### 联合第548次正式检查：一项未过

[官方 Actions #548](https://github.com/NAMEWTA/huhu/actions/runs/51805998911)（产品 `383f89a7`，QA `a34a2a44`）终态失败。41 个阶段通过 40 个；原 19 组普通用例 166/166，原双入口 GUI 8/8，另列补充 3/3。两端构建、lint、format 通过，整仓类型检查在 Engine 包报告两个错误后停止，不能记为整仓或 A24 通过。构件 ID `17856323852`，SHA-256 `2bf60d1537b7622baf2b62bb60e3c92f49e75021098c6b51148ae5377d5c86ec`。

### B13 第549次检查：原 Web 图像尺寸仍不合，Electron 夏令时原旅程通过

[官方 Actions #549](https://github.com/NAMEWTA/huhu/actions/runs/51810628079)（产品 `85905cac`，QA `9f13cd6f`）终态失败，11 个阶段通过 10 个。日期字段 24/24、时间弧 4/4、Electron 夏令时旅程 42 个原步骤通过；Web 在原始校准处首先得到 320×277，要求仍为 320×276。后续原拖动、强制色及完整视觉旅程未签收，不能拿普通测试或屏数替代。构件 ID `17858566755`，SHA-256 `f3fd0769d67b0610f998966ee5a2f595a3111ce85907a1d9dce0a2f2c8236f2e`。本登记只含公开运行与汇总，不转存原截图。

### 联合第550次检查：166 个普通用例和 11 条选定 GUI 通过，整仓类型检查仍未通过

[官方 Actions #550](https://github.com/NAMEWTA/huhu/actions/runs/51811572391)（产品 `4ec2c3b6`，QA `d4a3b36e`）终态失败。41 阶段通过 40 个；原 19 组普通用例 166/166、原 GUI 8/8，另列补充 3/3。桌面与 Web 构建、lint 和 format 均通过。整仓类型检查以 `@huhu/workbench-app` 的两个 TS2345 停止，位置为内置 UI 注册表 377:5、482:58；上一轮报告的两个 Engine 错误不在本轮失败清单。这不证明所有后续工作区或 49 项编译都已通过。构件 ID `17859392434`，SHA-256 `173532fd2b711aff7c6121ff5b58cef6bbc8d6b5dbc152bd5ae03c10566aa37f`。两处组件属性类型的开发修正另存于 `49149130`，仍须真实复验；未推 main、未发正式版本。

### Sync 第551次资格验证：QA 投影代码先失败，未执行产品用例

[官方 Actions #551](https://github.com/NAMEWTA/huhu/actions/runs/51813629238)（源 `061368e6`，QA `ab5b77b0`）在第一个入口的源码元数据检查退出。错误为 `exact .cmd projected source bytes differ`；尚未取宿主资源样本、安装依赖或运行两轮 Sync 用例，正式构件数为零。此轮不能证明产品失败、通过，或宿主资源不足。复核冻结 Git 对象与验证器第 84 行：原文件的 57 个高位字节被 ASCII 解码改写，尽管只应在 9 个 LF 前插入 CR。固定原件正确投影为 424B / SHA-256 `46b0e81011a3a557579f4a4e892254f84e3681f381aa7af206291b8511f4b69b`。应只修唯一投影的逐字节验证，保留其它路径与全部产品门槛；须取得新的实际宿主收据。

### B13 第552次：源码资格通过；界面尺寸与旧新产品仍须上机验证

[官方 Actions #552](https://github.com/NAMEWTA/huhu/actions/runs/51814341360)（产品基线 `85905cac`、专用 QA `3b773f5c`）：唯一 Linux 专项 5/5 阶段通过；预期跳过的普通矩阵不计入本次结果。13 个源工具步骤显示：未格式化候选先报格式不合规，运行锁定格式化后通过；TypeScript 语法树正例和两个负例符合预期，旧新源的 oxlint/stylelint 通过。确认可逐字恢复原测试及 320×276 断言，并实际观测 1 正 12 反资源判定和 43 次严格阶段取样。构件 `17859651473` / SHA-256 `8226c7e5da650de17f6bf8c420b62bf7a4adcc97fcbc64e4709a949d33e3ce74`；真实格式化的独立 test-first 提交 `2ac7c175`。没有执行 Electron、Web、像素或操作验收；不代表第549次的尺寸问题已在实际 UI 修复。

### #553–555：整仓类型仍失败；Sync 卡在监督转换；B13 只取得测试源码资格

[固定、去敏的逐阶段回执](source/ci-553-555/qualification-and-gaps.json)保留每项的产品和 QA SHA、官方运行及原档校验值。不同 SHA 的结果不相加作最终验收。

- [A23 #553](https://github.com/NAMEWTA/huhu/actions/runs/51815100316)：12 阶段 9 过。真实缺失声明旧红、恢复后 15 条覆盖测试通过；锁定 TS 识别全部 3,469 个一方直接输入，另计 545 个上游测试、49 个不同声明工程。原整仓 typecheck 退出 2：三个上游声明构建完成，第一项 supplemental root 就报告 83 文件/568 条（mjs 411、cjs 45、ts 112），后面 20 项 supplemental 及普通工作区未在该命令中执行。另测 automations engine 退出 0 不等于整仓通过。原 format 有两文件不合规，试格式化的第一文件虽 AST 相同但转译字节不同，已复原，未纳入候选。
- [A22 #554](https://github.com/NAMEWTA/huhu/actions/runs/51815611367)：8/8 真实前置通过，随后 create-product 退出 125 且缺监督终态回执；无法判断 checkout 是否启动或完成。原四组 32/72/34/74 都没跑。独立重演发现阶段字典覆盖进程标识函数的实际缺陷；纯合成回归旧红修后绿，不冒称官方堆栈或产品通过。
- [B13 #555](https://github.com/NAMEWTA/huhu/actions/runs/51816492914)：5/5 源码阶段通过；9 项锁定源工具含格式先红后绿、AST 及两反例、lint、实际解析器 6/6。源工件可逆回真实前叶；新测试提交 `a3a6700f`，唯一产品差异是下一提交 `fa52e534` 恢复原型按钮行高 1.45。没有启动 Electron/Web、没有测像素或物理交互；正式新旧对照仍待跑。

### #556：两个 Sync 模块在普通 Linux 宿主通过，保留原生回归门

[官方运行](https://github.com/NAMEWTA/huhu/actions/runs/51816913758)对同一产品源 `061368e6` 的四组固定源码做了真实验证。23/23 阶段通过，含原 8 个前置；两次拆分分别为原 32/32、新 72/72，原 34/34、新 74/74，均零失败、跳过、待办。这些含交叉用例，不能加为互异用户行为总数。两个新模块的锁定格式、lint 和测试回执已核，按四步原样保全（先测试再产品），六个最终文件与官方导出字节一致。双父开发整合 `ff630278`；Sync 主文件 1,309→925 LF。以真实远端 main 为 before、固定 A11、同一规模比较器计算，116 项仍不合规（36 超过 950 行、80 违反增长规则），比上次只减少该一个硬上限问题。该复演不是普通 main CI，亦不替代原生多平台、整仓或 A24。[固定逐阶段和源叶回执](source/ci-556/sync-owner-qualified.json)。

### #557：四域普通旧新对照完整，格式一项未合规

[官方 Linux 运行](https://github.com/NAMEWTA/huhu/actions/runs/51817434152)按 14 个完整测试文件、每侧 298 项对照：旧源 `ada2f957` 295 通过，另有 3 项确切预期失败（Ledger 关闭筛选时不枚举字典及 Safe 两项结构约束）；新源 `213b9a3c` 298/298 通过。两侧均无跳过或未捕获错误。Git 历史 12、Notes 目录 5、Ledger 117、Safe 96、共享业务 68，互不重复。70 个报告器合成控制不计作产品测试。

上游类型声明、7 个真实包类型检查（含 workbench-app）及 lint 通过。这一轮整体仍失败：16 文件范围的原格式检查退出 1，官方回执未指出具体文件，不能说 16 个文件都失败。待用锁定格式化器逐文件复核，再对确实改变的最终候选复测；这不是整仓类型、原生或最终验收。[固定分组回执](source/ci-557/four-owners-ordinary.json)。

## 2026-12-26 01:21 UTC+8 · #558 原生旧证人未完成；#559 完整成员已核，根门仍红

- [#558](https://github.com/NAMEWTA/huhu/actions/runs/51818745468) 在旧候选完整走到原步骤 14。追加测量在真实三个按钮经过几何检查后读到三个 leading 不符；后续 finally 的 42 号关闭开始但未完成，正式分类是用例超时，不是已证明的指定断言失败。原 15–41 未执行，新候选作业按契约跳过。宿主未低于资源门。见[原生数值、阶段和进程收据](source/ci-558/b13-native-old-timeout.json)。
- [#559](https://github.com/NAMEWTA/huhu/actions/runs/51819607234) 的 3481 个第一方源及另列 545 上游、49 配置、26 普通调用者已核；原新 15 项控制及原旧负例通过。三项 vendor 声明已构建，首个补充 tsconfig.json 约 109 秒后非零。1786 字节私有编译日志没有解析到 TS 位置，不据此宣布前次 568 条已清零；20 个后续补充和 26 普通调用未由原命令进入，独立 Automations engine 结果不能代替。宿主资源和 OOM 计数不支持断定系统 OOM，也不能证明嵌套进程的实际退出原因。
- 根 lint 发现两处 finally 中的异常可能覆盖原采样异常；根格式标记 28 个文件。107 个锁格式副本中正好 28 个改变。上次 #557 的 16 项里仅 2 项原检查不合，另分支保全了其真实格式字节，不回填 #557 验收。历史两份输出的专用比较仍未完成，副本通过非整仓通过。见[逐阶段、路径与原哈希](source/ci-559/workspace-types-and-quality.json)。
- 最终 A24、两次 main 推送和正式 patch 发行均未执行；其余样机、原生、整仓及同 SHA 条件仍须分别验证。

## 2026-12-26 01:30 UTC+8 · A14 #560：首个固定上游树已逐字复核，后续未执行

[官方 Linux #560](https://github.com/NAMEWTA/huhu/actions/runs/51821585762) 安装通过，固定 OpenKnowledge 的 12 个 Git 子命令原退出均为 0。重新按固定上游树独立计算，其 358 棵树、1 个 commit、零 blob 的完整输出 SHA-256 与官方输出相同，未出现额外对象。首个带标准输入的批量筛选尚无回执，原来源检查仍失败；固定 Node 24.24.0 源支持字符串输入与输出编码冲突的判断，但原异常未被保存，不回填历史原因。已准备仅修输入字节与诊断的补片，不放宽对象限制。ORCA、原始生成器、全仓质量、三投影及真实冷启动共 25 个后续阶段未跑，不能把历史冷启动数字移作本次通过。[逐阶段及不可替代门槛](source/ci-560/fixed-supplier-source-boundary.json)。

## 2026-12-26 01:39 UTC+8 · #561 / #562：两个前置拒绝，不记功能通过

- [#561 B13](https://github.com/NAMEWTA/huhu/actions/runs/51822359846) 只在创建工作树时返回 125，独立 supervisor 收据未产生，余四段未跑。旧源码守卫仍固定在 #555 的 ref、产品和输入摘要；修订只重绑授权对象、保留资源和子进程所有权。单独以原控制器真实五段映射及 Python 谓词在合成自有路径实跑 5 个正例、69 个负例，旧上下文拒绝已复验。这不等于 Node 资格或 Electron 运行。[原阶段和控制边界](source/ci-561/source-guard-identity.json)。
- [#562 A23](https://github.com/NAMEWTA/huhu/actions/runs/51822771102) 五个输入摘要匹配后在预检报告 ENOBUFS，无上传物；正式作业日志哈希已保全。两侧完整 Git 树实测分别 1,554,023 和 1,552,613 字节，均超过旧 1 MiB 读限，唯一该操作改为固定 2 MiB 后仍须完整匹配固定字节/对象数量/摘要。原编译、两个依赖图及扩展诊断均未进入，#559 的原编译退出原因依然未知。[预检及两侧完整树数值](source/ci-562/compiler-preflight-tree-bound.json)。

## 2026-12-26 01:46 UTC+8 · 四域 Linux 普通资格签回开发，仍非 A24

[#563](https://github.com/NAMEWTA/huhu/actions/runs/51823119231) 在产品 9b1a4119 上真实通过 35/35 阶段。新侧 History 12、Knowledge 5、Ledger 117、Safe 96、共享 68，合计 298/298，零跳过与未处理异常。旧侧 #557 的 295+3 沿用原回执，没有本轮重新测试。16 文件锁定格式与 lint、7 个包的类型检查、vendor 声明通过；78 个工具控制与另外 8 个格式语义控制不计入业务用例。两处格式变动解析和编译语义均合格，其中历史分页测试原始 JS 字节有差异而 Safe 源编译字节相同，不能声称两个都是逐字无差异。

开发整合 504778c3 包含 9 个真实原功能提交、4 次有序双父及两处已验证格式字节；16 个最终文件逐一与官方产品相同。没有夹带另线 32 个未获整仓资格的工具、配置或产品文件，9b1a 的原始引用留存待最终保全。对同一固定 A11 和实时远端 main 重放原比较器，开发文件规模问题 116→111（33 硬帽、78 棘轮），剔除 5 项、无新增。另线三模块仅静态为 104，不计作本开发资格。最终同 SHA 39 票、A24、main 两次验收推送与正式发行仍未执行。[逐阶段、原始双父、规模与明确排除项](source/ci-563/four-owners-ordinary-and-development-integration.json)。

## 2026-12-26 01:52 UTC+8 · A20 SFTP 原五轮与真实 Linux Native 入口通过

[#564](https://github.com/NAMEWTA/huhu/actions/runs/51823832561) 独立前置资格与主作业均完成。原受控浏览器驱动在 601b16f8 测 5,000 行、每轮 335 个范围、600px 视口，首次挂载 28 行、可见 21、全程最多挂载 35。响应到第二动画帧为 **40.3、34.9、35.0、36.0、36.0 ms**，p95 40.3，五次均符合 ≤50ms；这不是物理屏幕扫描时间。真实 Linux Electron 加本地合成 SFTP 一次解码 5,000 项，解码后到第二帧 17.1ms，并通过键盘、选区、唯一菜单和真实滚轮验证。原新 59/59；独立旧定向 2 项 1 过、1 在真实源码 144 行按预期失败；新对应 2/2 合格。两个作业串行但不是同机，A/B 两侧在同一主作业。

配对表头变动的帧差只有 3/5 改善，独立分段的 p95 50.9ms 是诊断，不取代原五轮，也不能将跨宿变化全归于 memo。开发整合 e17992fa 用原双父保留两笔提交，三个最终文件逐字等于通过的独立产品。全 A20 其余终端/远端路径、其他平台与同 SHA A24 仍未签。[原数值、旧红、主作业27阶段和双父](source/ci-564/sftp-native-and-primary-five.json)。

## 2026-12-26 01:58 UTC+8 · A23 root 真实堆耗尽，49 聚合仍未合格

[#565](https://github.com/NAMEWTA/huhu/actions/runs/51824724470) 的 11 个诊断阶段分别留有独立收据。Node 24.24.0、TS 5.9.3、4 GiB 未提高，c33471e0 原 root 语义编译参数 93.845 秒后 SIGABRT/V8 heap fatal；同宿另一个 extendedDiagnostics 93.006 秒同样终止，两次均未产生 TS 诊断。旧 c63e6204 和新 c33471e0 各自真实编译列出的仓库跟踪文件分别 1,294 与 1,786（多 492，无减少）。该范围膨胀不证明某条输入独自导致崩溃。诊断工作流成功仅说明工具取得信号；不推断 #559 没有记录的终止原因，也不代表原 49 项、A23 或 A24 已通过。[固定工件、编译器收据与归属列表](source/ci-565/root-compiler-cause-and-graph.json)。

## 2026-12-26 02:10 UTC+8 · B13 原五阶段门已真实启动，内层源码仍未通过

[#566](https://github.com/NAMEWTA/huhu/actions/runs/51825450228) 实际 4/5 个外阶段通过：不再像 #561 在建产品阶段被旧 ref 拒绝。产品工作树、工具版本与私有 store 及锁定安装均成功；第五个源码资格子进程受真实 supervisor 启动后 exit 1、完整回收。最后阶段 31 次真实资源样本均无磁盘、OOM 计数或硬停证据。工件与官方作业文本没有发布内层失败步、格式化输出或 AST 收据，不能猜具体原断言；合成控制、首四步或资源控制均不算原生/像素通过。后续只加严格失败回执，不移除原 320×276、原真实场景、AST、格式或资源门。[固定回读](source/ci-566/b13-source-only-failure.json)。


## 2026-12-26 · 六组真实普通用例，保留失败与缺证

[#567](https://github.com/NAMEWTA/huhu/actions/runs/51825717318) 在 b1fc440b 的 34 个实际文件注册 498 例：492 过、6 败、0 跳；其中 408 例位于注册、零未处理错误及全文件结果均合格的文件。Mail 7/7、Tasks 145/145、共享 68/68、HomeCLI 107/111、Vault 157/159、缩放 8/8。HomeCLI 临时任务目录的零写断言及三例删除预览失败；两例 Vault 在旧探针取树大小时报错。两个 HomeCLI 相关类型入口各报相同四个诊断；补充 root 编译器外层退出 134，未直接记录内存根因。原 Mail CSS 来源和重复规则已核，旧/新发射图临时测试均实际注册为零，不能算运行；随后九项质量门也未运行。纠正陈旧 HomeCLI 名称和 Vault 探针的源码保存不算复验。详见[原始回执拆分](source/ci-567/six-owners-ordinary-and-quality.json)。


## 2026-12-26 · 保全三次真实资格边界，均未整体验收

- [A14 #568](source/ci-568/scoped-source-and-boundary.json)：原始 ad0 的 8 个新属性 DOM、180 个既有导航/属性、11 个锚点检查独立通过。预提交 5 个格式文件和 3 份确定性供应链产物已在 cd7ff71c 独立保存；R27 指定旧对照只见 outline、无法证明在指定所有权断言失败，全类型和全格式亦红，不等于 cd7 同源或产品首屏验收。
- [B13 #569](source/ci-569/scoped-source-and-boundary.json)：真实锁定格式执行原稿检查 1、写入 0、重查 0。新有界回执把下一处错误定位为实际 AST 检查器第 86 行第 9 列 AssertionError。未得到原生像素、终末 AST 或整票验收。
- [Mail #570](source/ci-570/scoped-source-and-boundary.json)：原 Vite 图在归属项目真正注册，旧/新各 1/1、零未处理错误。最后级联对照实际退出 1，未公布具体不同层级；不能说语义相同，也不能凭此说有哪项 CSS 视觉退化。未重复 #567 的 34 个普通文件。


## 2026-12-26 · A23 严格根编译现可返回七条真实诊断

[#571 实际收据](source/ci-571/actual-manifest-owner-and-original-root.json)：两个真实双父候选中的唯一差异是两份 manifest 所有权源码。旧 owner 命中指定的 TS2322，新 owner 严格返回 0；原 75 与新 2 个完整用例均过。新产品在未改原参数、4 GiB 和锁定 TypeScript 5.9.3 下，经 32.23 秒真实返回 2 而非堆崩溃，五个文件共七诊断仍是红门。较早 #565 的 1,786 个跟踪文件中，1,301 仍在根图、485 只在新 owner 图；另 6 个新根成员共 1,307。比较是不同产品，不据此推断堆崩溃单一根因。根原门未绿，依赖它的完整工作区入口本轮未运行。

## 2026-12-26 · A12 普通回归、B13 同测试源、HomeCLI/Vault 写入定位

- [A12 #572](source/ci-572/product-and-qualification.json)：测试先行旧负例在原第53/53/98行实际失败，新源码9个完整普通文件共43/43、零跳过/未处理异常。两文件联合格式检查非零，未运行后续类型与10k/2k性能。旧结果不替代新计时。
- [B13 #573](source/ci-573/product-and-qualification.json)：原锁格式、TS 5.9.3语法树等价、lint及6＋8个解析控制完成。真实源文件83,451字节固化为同一 Git blob，旧 e212521f 与新 fe0c94cc 仅相差原 time-arc 样式。原生、截图、全票仍未签。
- [HomeCLI/Vault #574](source/ci-574/product-and-qualification.json)：旧84注册只选择1个原失败入口，83个未选择；选中任务前实际发出一次自动准备写入，之后零写。新 HomeCLI 83/84、Vault 6/6，两个类型 owner 与 lint 通过，格式未过。已按测试先行另存8db432f7，保留原84项并加3项；不能将其算入本轮通过数。

## 2026-12-26 · A23 原严格根编译首次零诊断，完整命令推进到第四补充项目

[#575 原始分界](source/ci-575/strict-root-and-stock-typecheck.json)：59cc836d 在同锁 TS 5.9.3、4 GiB、无新增编译参数下 33.14 秒退出 0，原七条诊断归零。真正执行整仓 pnpm typecheck 后，三条匿名 vendor 命令已结束；21 个补充项目中的根、Automations engine/UI 已结束，第四个 HomeCLI engine 退出 2，518 条诊断全部在四个独立 CJS helper（Pi 147、Codex 135、AGY 119、Claude 117），无堆耗尽证据，后续项目及最终工作区整体未运行。三个独立运行组的 8＋1＋1 个真实用例全部 passed、零跳过和未处理错误；其中 editor-lint 组即使进程返回 0，原专用结构报告仍判 incomplete，不将其改记为组资格通过。开发线/同 SHA 全票与发行未动。

## 2026-12-26 · A04 两宿分界、A12 锁定格式与 B13 原生/网页视觉

- [A04 #576](source/ci-576/mail-two-hosts-and-source-scope.json)：Windows/Linux 在同源均发现 9 个格式文件和 1 个 lint 规则，vendor 类型通过；原根编译返回 134，独立监督正常收尾，未取得足以归因堆耗尽的日志。211 个普通与 26 个原生范围皆未实际执行。后续源修正不计作此轮绿。
- [A12 #577](source/ci-577/actual-formatter-and-original-parents.json)：锁定工具只重排 1 个测试文件；两文件格式复检、幂等及 AST、注释、emit AST/字节均相等。knowledge-access.ts 无字节变化。保留旧实现与新实现的真实双父，另合入受监控 watcher 源作下轮候选；此轮无新性能分数。
- [B13 #578](source/ci-578/original-native-web-and-unit-receipt-boundary.json)：旧 Electron 在原物理前置检查后于 1736 行按预期失败，42 号关窗中的 5 个清理步骤完整。相同测试源的新候选真实 Electron 原 42 步、额外 10 个归属细节及新增布局检查通过；Web 原 9 阶段、四时段指针和双端保存回读通过，六张合成图完整。强色模式五个标签及指定截图诊断通过，而非所有环境的无障碍认定。两组普通进程仍退出 1，缺完整真实结构报告，28 项不计通过；专用报告器仍硬绑陈旧产品而排斥实跑 SHA。保留真实界线，不把新 GUI 的绿当整票完成。原始两份 ZIP 的固定提交为 467f71afb5efdc91022e128e1b9c398b54e3e41a；活跃 Change 不携带临时原档，远端 main 在删除最后分支前须覆盖该提交。

## 2026-12-26 · A23 四个运行 helper 严格诊断由 518 降至 26；A04 源准备尚未执行

- [A23 #580](source/ci-580/four-providers-strict-engine-and-ordinary.json) 在 f12cae71 以原 HomeCLI engine 参数、TypeScript 5.9.3、4 GiB、77 个根文件真实执行 8.319 秒退出 2；四原 CJS 与六份显式声明全纳入。对照 #575 原 518 条，现完整 26 条：AGY 119→2、Claude 117→2、Codex 135→0、Pi 147→22。剩余 26 逐文件/行列均有收据；整仓原命令本轮未运行。普通四组共 54 个登记，精确选择的 4 个均过（另 50 个按名未选择），其中前三个实际启动 helper 接合成 provider，Codex 只读历史。其余三个完整消费者文件 8＋1＋1 全过、零未处理异常；不是 64 项全过。后续双父 d2634ce6 仅修两份源，在没有真实新编译之前不记清零。
- [A04 #579](source/ci-579/actual-source-control-boundary.json) 三个 Node 语法入口通过。真实测试进程退出 0 且清退正常，但专用解析器未读到必须的计数，闭门失败；原始输出格式未保留，不能倒推通过。其后 15 阶段全部未运行，211 个普通与两宿原生均不计通过；下一轮仅修精确测试命令而不放弱标题/失败/跳过检查。

## 2026-12-26 · B13 原普通与真实双入口在同产品取得；A12 两个规模门仍红

- [B13 同产品 #582](source/ci-582/exact-ordinary-and-development-integration.json) 原完整 24＋4、零跳过或未处理；12 项报告生命周期正反控制与 8 个阶段通过。[#578 同产品完整 Electron 和 Web 及六张合成截图](source/ci-578/original-native-web-and-unit-receipt-boundary.json)不必重复。产品 fe0c94cc 以原双亲合入开发 80aa86eb，仅两个文件；不是最终主线或 A24。
- [A12 #581](source/ci-581/original-search-watch-and-ordinary.json) 原 10000 条、五档、每侧 255 次实际观测完整。7d43c621 五档热 p95 为 0.839、25.152、160.668、721.442、1425.904 ms；仅 0% 低于 25 ms，B 的内层源锁错绑旧版，不能签正式配对。原 2000 文件全部有事件、索引完全一致、零漏零重，但一次心跳间隔 164.050 ms、超期 144.050 ms，两项严格 <50 均未满足。普通搜索 43 项全部通过；续期两项新断言通过，另有 2 个真实夹具 TypeError、原有分组名称资格未过及格式失败，留待独立修正。此处不把一次跨阶段测试当五次独立配对。
- [范围稽核](source/scope-matrix-e179-05a0-r2/summary.md) 逐项核对三份 README 的 39 票、128 项原验收；其[固定证据矩阵](source/scope-matrix-e179-05a0-r2/ticket-matrix.json)冻结在 e17992fa／05a0eee5，另读 #581，早于 B13 开发整合。最终同一冻结提交为 0/39，不表示没有功能实现。

## 2026-12-26 · 原严格类型边界和 Mail 源码资格有新实证

- [A23 #583](source/ci-583/exact-homecli-project-and-workspace-boundary.json)：77 根文件的 HomeCLI 原严格引擎编译保留 4 GiB、TypeScript 5.9.3，在 13.027 秒零诊断退出，四 helper 的已见诊断 518→26→0。原整仓命令中 21 项补充项目全过、三条 vendor 声明命令完成；26 个工作区阶段仅九条开始、至少八条完成后，真实六条类型诊断令整仓失败，尚不能归属工作区及行号。这不是 49 项整仓通过。
- [A04 #584](source/ci-584/exact-mail-ordinary-and-canonical-format-supply.json)：Linux 19 阶段中 18 通过；全部 199＋2 缓存＋10 独占夹具（211/211）无跳过和未处理，根和 Mail 三组类型、vendor 与 lint 通过。原格式仍有 9 处，独立锁定格式器按 13 份原始输入返回真正 9 份幂等候选，已仅在新隔离产品 e54d68d0 保存。原探针不含任何原生旅程，新产品的 AST、注释、生成代码及两宿各 26 项原生仍须实际验证。开发整合未因此改变，不是正式主线或发布。

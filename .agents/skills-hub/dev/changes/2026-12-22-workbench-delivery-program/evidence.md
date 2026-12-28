# 工作台整批交付证据

## 当前审核入口

[A 的 24 张原票与报告](../2026-12-22-product-perfection-overhaul/evidence.md) · [B 的 15 张原票与报告](../2026-12-22-git-graph-and-vault-files/evidence.md) · [最近一轮验证](handoff.md) · [组合验收](spec.md) · [独立审查](review.md)

## 合并核验

[分支登记表](branches.tsv)仅登记名称、完整提交、合并点及进入主线或整合线的节点。按名称和提交共同识别，重复检出同一提交计一次。用 `git show -s --format="%H %P" <merge>` 检查双亲。早期组合分支应沿第二亲回查原头，不能将祖先关系误报成直接双亲。表内仅作起点的提交用短横标出。

2026-12-28 以实际父链逐行核对 836 个登记头，778 个直接作为第二亲，57 个经后继提交进入第二亲，基点 `92e02850a` 在第一亲链。整合线 `d1e9bf698` 与 12:51 回读的远端整合线 `546575934` 各含 836/836。本地及远端 main 均在 `e39ebed98`，各含 396/836，余下 440 个须在整合线验收、双亲合入及主线推送后再核对。最终刷新远端，逐条执行 `git merge-base --is-ancestor <tip> main` 和 `git merge-base --is-ancestor <tip> origin/main`。

## 两卷图谱与双资料库复验

Windows x64 独立桌面，`639cf5c36c3e42a0873822499be04d6df24bc87b` 干净检出，同版桌面与 Web 构建。沿用下节中 w388 各组的命令与临时卷，各组单 worker、无跳过或重试。总计 16 次执行，含 C 盘再次运行的 3 项。实际临时 Git、资料库、执行身份和读写回执一并核实。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w391-g1 | 6 | 0 | 0 | `6a55a3114bd89985c980e1bfeb0a9ceec887bb524aca3d0f1ab6521a2be18e48` |
| w391-g1c | 3 | 0 | 0 | `fd861bf4c10ab0fa3cbebddb6c5b177141d230935efee3dbbf9e4aeefd8429d5` |
| w391-scopegit | 2 | 0 | 0 | `12b59c81bcd3d1662444c42c885916c90b62de71d24d1c00f477ba72246cb83d` |
| w391-refs | 5 | 0 | 0 | `7dc2b3a214ef6b136a02b1828f78b50499459cf3be594635394a27857e06ac88` |

图谱与工作区的对应动作见 [B01](../2026-12-22-git-graph-and-vault-files/evidences/01-graph-navigation.md)、[B02](../2026-12-22-git-graph-and-vault-files/evidences/02-commit-diff.md)、[B03](../2026-12-22-git-graph-and-vault-files/evidences/03-working-tree.md)、[B04](../2026-12-22-git-graph-and-vault-files/evidences/04-push-and-sync.md)。跨版本的前次失败继续保留。

## 真实构建和操作回读

2026-12-28，Windows x64 独立桌面，干净提交 `f6a692e081fc5834e5f05680f03a9c7614b2779b`。桌面与 Web 同提交重建。w388 采用下节对应的 w384-g1、w385-scopegit、w385-refs 命令。g1 在 D 卷，g1c 在 C 卷，后者筛选中去掉“B04 纯推送”。wp389 两组运行 `pnpm e2e:packaged tests/e2e/packaged/packaged.spec.ts`，分别筛选“看板两张卡片”和“原生监听发现|CLI 版本|通知从顶部中央展开|创建笔记并保存”。均单 worker、无重试或跳过。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w388-g1 | 5 | 0 | 1 | `420d06f4efca8258580430d406187df50bd93d44fc510eae0662ae4628453a86` |
| w388-g1c | 2 | 1 | 0 | `35c09cc63d98d69fba6f59539caf00f61d6e46b3f47aea6576f6ff6754671105` |
| w388-scopegit | 2 | 0 | 0 | `d5767eab979bd898d9bb4e5c13195947309819f26fe4f91de9f9f35c4abae61f` |
| w388-refs | 5 | 0 | 0 | `dcc2a4745f927758b707142723d874532699b5c602366563f453cffdc0280eb8` |
| wp389-card | 1 | 0 | 0 | `da1747284a2db549c3cbd6c5599bfd8d524c725e340b496aac26f79692d12b54` |
| wp389-smoke | 4 | 0 | 0 | `687a615000afda0d2a5f01fd42f0164afa2410545ea1d4be43f98ab0c4672752` |

图谱首次失败和两卷重测分别保留，见 [B04](../2026-12-22-git-graph-and-vault-files/evidences/04-push-and-sync.md)。解包目录首次运行的程序和 ASAR 哈希见 [A14](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md)。安装器、其他平台及正式发布另验。

## 组合旅程复核

Windows x64，2026-12-28。`75c7f1b82ce89ab5556118a6a5d7843ef8788080` 干净检出，桌面与 Web 构建点 `28c4c815c`，两者之间仅六个 E2E 文件有差异。Windows 独立桌面单作业。每行以 `pnpm e2e` 调用，路径省去公共的 tests/e2e/ 和 .spec.ts。筛选表达式整体作为一个参数。各组附加 `--forbid-only --workers=1 --reporter=list,json`。本地原件在 `temp/skills-hub/dev/2026-12-26-delivery-0948/` 同名前缀下。只用合成资料与本地 Git 远端。w384-g1 的临时目录在 D 卷，其余在 C 卷。

| 批次 | 路径和筛选 | 过 / 败 | Playwright JSON 的 SHA-256 |
| --- | --- | ---: | --- |
| w384-g1 | workflows/versioning-graph-integration workflows/versioning-ux11 -g B01–03 从窄屏图谱&#124;B04 只推送&#124;B04 纯推送&#124;B03 部分暂存和提交基线漂移 | 3 / 3 | `495b466bd67f928b6cdbc86af2cf323b4d876af5ead44106d182df1d9aa407d4` |
| w385-refs | workflows/versioning-graph-content workflows/versioning-graph-edges workflows/versioning-write-receipt workflows/git-discard-worktree | 5 / 0 | `30aedc5eedc51c0cddc9dc7f78d781cdbc371027a93553bfd1762429fa81753f` |
| w385-scope | knowledge/agents-display-scope knowledge/agents-files knowledge/attachment-authority workflows/notes-web-display-tags | 8 / 0 | `68deab86496c339164c1b5e567d1fd48178e9c511c1e5b4edf32b6cac52b3396` |
| w385-paths | knowledge/explorer-keyboard knowledge/attachment-viewer knowledge/attachment-retry -g B08 标签浮层&#124;B09 五项路径&#124;B09 Web&#124;B06 根技能&#124;B10 | 7 / 0 | `f9e4d13bfc63c3cffd0998d1d5a2d4263c373ee51b6acdc3911d7ba833ae2092` |
| w385-doc | knowledge/note-timeline knowledge/timeline-authority | 8 / 0 | `8060492ead2245a74f10c0ded099cbb988876a34bbfe17e99b8a907419219a16` |
| w385-links | workflows/task-journey workflows/task-reference-create workflows/task-reference-revoke workflows/task-web-links-and-reminders -g B11 | 5 / 0 | `7eadd51cdcfbe2cb7e5ecb2648af043bdf9aab8e399be1f3ab1acc2596ca10a1` |
| w385-time | workflows/tasks-layout workflows/tasks-motion-combo workflows/automation-tasks-chain -g B12&#124;B13&#124;组合 3 | 6 / 0 | `4a944a302ac370d09216c2a1d8f0e07c9d1b1344ef74d746b7a8dbcdadfa694b` |
| w385-scopegit | workflows/versioning-explicit-scope | 1 / 1 | `9df11a7611b5a46de40fbf7db29c5f84cf66dd7259a95f9c1617c7c37b94e6ac` |
| w385-looks | workflows/versioning-graph-appearance knowledge/vault-files-appearance | 2 / 0 | `ead21ac568da97f0d497e28977555de7a980b28e80171d7a42c8c34127271d5b` |
| w385-rules | knowledge/display-rule-scale | 1 / 0 | `a10a44f7908cbdcd18a418f3478c9eff7f04c20083f7b1c0a32c0a95c58dc1f0` |
| w385-graph | workflows/versioning-graph-viewport，HUHU_GRAPH_PERF=1 | 2 / 0 | `72d37cb23e4bc7b85f03f984a63d9d2408b5810681c148c6268fcf9bfcc79487` |

以上 52 项中 48 过、4 败，无跳过、重试或整例超时。四处首次断言均在 5000 ms 时仍未得到目标结果。图谱、推送及部分暂存见 [B04](../2026-12-22-git-graph-and-vault-files/evidences/04-push-and-sync.md)。账本显式范围见 [A22](../2026-12-22-product-perfection-overhaul/evidences/22-versioning-explicit-git-sync-and-backup-polish.md)。另有 [B14](../2026-12-22-git-graph-and-vault-files/evidences/14-storage-layout.md) 和 [B15](../2026-12-22-git-graph-and-vault-files/evidences/15-card-settings.md) 的同版 8 项全部通过。独立分项记录与 A24 全量终验分开。

## 39 票开发核对

勾选数按原票更新。A14 的冷启动对照已采集，性能指标仍未达标。以下为各提交的分项结果，统一候选尚未终验。首次失败及补验以成员报告和最新交接为准。

| 票 | 原票勾选 | 分项证据与待办 |
| --- | --- | --- |
| [A01 采集冷启动、大库热操作与交互空闲性能基线（E1–E3）](../2026-12-22-product-perfection-overhaul/tasks/01-perf-baselines-e1-e3.md) | 4/4 | 已采样。旧端 81ed9dc1d 长文与 eaf77a8f0 两级目录对照各 20/20。72e459533 深目录回读超时已复跑通过。保留历史超时和取消跳过。 |
| [A02 桌面渲染器开启压缩与 Babel 编译精准过滤](../2026-12-22-product-perfection-overhaul/tasks/02-desktop-minify-and-babel-scope.md) | 4/4 | 部分。cad96c923 双构建成功，实取分宿主登记。待最终同版。 |
| [A03 前置最小共享 UI 原语、清零过时 CSS 基线与迁出 git-history](../2026-12-22-product-perfection-overhaul/tasks/03-shared-ui-primitives-and-css-baseline.md) | 3/3 | 部分。六个文件 21/21，生产 lint 及移除规则反证通过。待同版终验。 |
| [A04 邮件富文本双轨发信、大信占位按需拉取与 K06 未知发信回查](../2026-12-22-product-perfection-overhaul/tasks/04-mail-richtext-oversized-and-outbox-recovery.md) | 4/4 | 定向通过。f02392ae8 两处分栏、K06 原版本回查与大信断网重试 4/4。UI09 两个 H5 窄宽、Web 和 Electron 4/4。已解除 mail.accounts.save 对系统凭据的依赖。3e50732e0 附邮件测试差异，账号、凭据宿主、外部工具和重试共 12/12。 |
| [A05 保险箱改密双框校验、移除 legacyRing、安全对象 GC 与代次清敏](../2026-12-22-product-perfection-overhaul/tasks/05-safe-master-pw-gc-and-legacy-removal.md) | 4/4 | 部分。两项真实首败均已修，工作台 16/16、个人 101/101、职责 3/3，dbb40d82c 真实 10/10。待最终同版。 |
| [A06 知识库三视图统一内联查找、纯文本视图补齐与编辑器稳定性修复](../2026-12-22-product-perfection-overhaul/tasks/06-notes-inline-find-plaintext-and-editor-fixes.md) | 3/3 | 分项。9301c344e 目录及首次列举 6/6，空树与标签筛选的临时命名已补测。6f9a7f95e 编辑器往返 256/256，82be8685b 真实 Wiki 保存和回读成功。1c59f72fa 及 5bd222264 补跨版本撤销、恢复、重连与遗忘，ea742a711 就绪 36/36 及精确遗忘 1/1。aadc16aa4 大文档、属性与字节 6/6。 |
| [A07 待办任务可视化冲突对比、保存分域与按宿主隔离离线草稿](../2026-12-22-product-perfection-overhaul/tasks/07-tasks-visual-conflict-and-host-drafts.md) | 3/3 | 部分。真实草稿重开、断线与未决写入 5/5，关系图与撤权组合原时限复跑通过。待同版终验。 |
| [A08 账本跨页 5 秒单删撤销持有者与 Q8-A 派生读模型索引](../2026-12-22-product-perfection-overhaul/tasks/08-ledger-cross-page-undo-and-q8a-derived-index.md) | 3/3 | 部分。3 项换连接回查旧夹具失败，真实输入修复后删除 58/58，工作台跨连接 15/15。实际回执与撤销仍需最终同版。 |
| [A09 MCP 脱敏 stderr、按源网络策略、配置指纹重授与三页签精修](../2026-12-22-product-perfection-overhaul/tasks/09-mcp-redacted-stderr-policy-and-reauth.md) | 3/3 | 定向通过。f02392ae8 桌面回环 OAuth、窄窗和大字号 2/2，工具目录、停用与恢复 5/5。分享和显式同步已核对，待同版。 |
| [A10 内核、Vault 与传输底座等价加固](../2026-12-22-product-perfection-overhaul/tasks/10-engine-vault-and-transport-hardening.md) | 3/3 | 部分。d3ba3add8 连续创建崩溃与回放 4/4、操作 98/98、技能 1/1。首次安装 11 份文件，日志刷盘 50→39，数据刷盘仍为 11，耗时未证明改善。 |
| [A11 应用层内置插件统一登记契约、离线清单校验与 120 列格式基线](../2026-12-22-product-perfection-overhaul/tasks/11-builtin-plugin-registry-and-format-baseline.md) | 4/4 | 部分。注册、清单和启动 108/108。10 插件 684 能力无漂移。待全量门禁。 |
| [A12 受限检索可见语料 BM25 等价索引、读模型与安全边界缓存](../2026-12-22-product-perfection-overhaul/tasks/12-restricted-search-bm25-and-read-models.md) | 3/4 | 部分。72e459533 大树首筛分片和检索 7/7，深目录输入 20/20，双路读回通过。3c69901c8 及相应差异检索与内核 58/58，bf5bf9e07 五档热查结果 200/200 一致，非空四档 p95 超额，90ea9fad0 监听 2000 文件无遗漏，最长心跳间隔 1162.108 ms 未达标。5cfd063ca 监听原子性八文件复测 32/32，进程崩溃 6/6。4c79d56a5 续期，989f9aac9 暂扣与改名，定向 53/53，另 3 项按平台跳过。989f9aac9 诊断 2000 项通知和检索均无遗漏，最长心跳间隔 840.046 ms，未达标。0bd051b9b 正式 watch 为 11/11，2000 项无重复或遗漏，心跳间隔 p95 为 93.81 ms，最大 1367.08 ms，仍超标。28c4c815c 外部插件 34 过、1 项按平台跳过。a4c391594 监听 70 过、3 跳过，跨批删除已复验。639cf5c36 五档热查 200/200 正确，非空档超标。2,000 项均收齐，最大心跳 821.7 ms 超标。14a6b8eaa 存储故障定向 50/50。 |
| [A13 首连 WS 订阅先行去重、细粒度订阅与 4 槽安全保活 LRU](../2026-12-22-product-perfection-overhaul/tasks/13-ws-subscribe-first-and-safe-keepalive.md) | 3/3 | 定向通过。d3ba3add8 四槽、SSH 与 HomeCLI 和保险箱快返 11/11，e22cac033 清敏、换身份等单测 13/13。六态桌面工作集仍超限，归入 E3 继续处理。 |
| [A14 单构建图双薄入口、10 插件全量按需分包与 ASAR/CSP 核验](../2026-12-22-product-perfection-overhaul/tasks/14-single-graph-dual-entry-and-lazy-chunks.md) | 2/4 | 部分。0bd051b9b 的 E1 六次成功，三档恢复就绪分别 11486.7、36202.9、31825.9 ms，均超额。28c4c815c 复验 7 个请求时点及启停，未启用插件独占为 0。恢复 Home 的 JS gzip 422469、CSS 146462，Web 直达 Notes 的 JS gzip 1309971、CSS 416444 字节，CSS 另有注入。两条路径仍超预算。H10.2 3/3。cffaf924d 五个桌面模块隔离，414 个实取响应复核。双端首页 CSS 与直达笔记 JS、CSS 超标。 |
| [A15 Design System v2 七级字阶、Q3-A 四主题材质色温与 Q3-Mono-A 等宽字体](../2026-12-22-product-perfection-overhaul/tasks/15-design-system-v2-themes-and-typography.md) | 3/3 | Windows 定向通过。c516846b8 主题 79/79、生成一致、250 份 CSS 审计、两端三字号与 SSH 回环，桌面与 Web 构建和样式检查通过。 |
| [A16 CSS 零债务拆解、活重复/死类核实收敛与 1920px 外缘滚动修复](../2026-12-22-product-perfection-overhaul/tasks/16-css-architecture-cleanup-and-outer-scroll.md) | 3/3 | 分项。dfe301542 修复 15 处控件职责冲突，CSS 重复为 0，职责、层、类名与归属通过。待同版全量。 |
| [A17 壳层 Q1-A/Q5-A/Q6-A/Q7-A、启动页 Q4-A、独立 Web 登录、无桥接恢复页与首页工作室](../2026-12-22-product-perfection-overhaul/tasks/17-shell-chrome-q1a-q5a-q6a-q7a-and-launch-home.md) | 4/4 | 定向。桌面标题栏、受管示例、Web 登录与身份隔离、恢复和工作室按分项回查。93e78b192 恢复 6/6、示例与浏览器草稿 24/24。bc65aa2a9 窄窗工作室和十二标签 2/2。cffaf924d 修复设置无目标切库，切库、启动、Web 导览及路由 13/13。待同版。 |
| [A18 命令面板 Q2-A、通知灵动岛手势修正与 12 类裁剪微动效及 Wave 3 视觉实机复核](../2026-12-22-product-perfection-overhaul/tasks/18-command-palette-q2a-dynamic-island-and-motion.md) | 2/3 | 部分。5c00656c8 菜单回调隔离，双端固定轮各 16/16，单轮 INP 96 和 40 ms 均超标。b6a436b95 减少重复聚焦与布局读取。f1f3213a4 的 mo11 四组共 400 次通过，5185096e6 两端 16/16，单轮 INP 为 96 和 48 ms，待同口径分位。819673249 首页快照与草稿 15/15。aadc16aa4 空扩展响应与排序 26/26，类型复查通过。该版两端各 16/16，单轮 INP 112、64 ms。 |
| [A19 知识库、待办任务与自动化体验精修、性能治理及 11 个超大文件拆解](../2026-12-22-product-perfection-overhaul/tasks/19-flagship-notes-tasks-automations-polish-and-split.md) | 2/3 | 部分。73cfca816 树和标签、关联栏、任务千条轨道、自动化暂停和审批等 6 项实际旅程及定向单测通过。db68a3d85 慢桥、点击属性及逆序保存 3/3，组合输入与空档案语言各 1/1。42bb45d44 普通打开与技能复核 41/41。a81263c06 原 11 个入口均低于 950 LF，自动化 205/205。任务 697 过、1 断言失败、2 超时、2 跳过。笔记 853 过、5 失败、2 跳过。606ccf68c 至 9e83176b3 已逐项定向复验，F11 已另启用，47780cfab 的任务 701 过、2 跳过，自动化 205 过。笔记 857 过、1 败、2 跳过。943b9a174 拆开 CLI 启动依赖，真实客户端定向复验两次通过。28c4c815c 的 CLI 启动依赖守卫 1/1，显式 F11 三档热读均最多 8 次。639cf5c36 大库编辑 37/37，打开和回读仍各等数十秒。 |
| [A20 HomeCLI 与 SSH 严格隔离精修、5,000 行虚拟 SFTP 及 10 个超大文件拆解](../2026-12-22-product-perfection-overhaul/tasks/20-terminals-homecli-and-ssh-virtual-sftp-split.md) | 2/3 | 部分。639cf5c36 五次各覆盖 5,000 项，首屏 p95 154.9 ms 超标，已重新打开。692473640 补放核对保留状态。68b364e8d 超时冲突不重复启动及 SSH 真实窄窗通过。87247535e HomeCLI 和历史 5/5，SSH 5/6。99df00d27 监控菜单复验 1/1。双机测试另有超时后通过记录。3e50732e0 随库凭据 4/4，d06579da7 独立桌面恢复跳板和逐跳确认 1/1。 |
| [A21 邮件、账本、保险箱与插件中心体验精修、K06 开关收口与超大文件拆解](../2026-12-22-product-perfection-overhaul/tasks/21-daily-plugins-mail-ledger-safe-plugins-center.md) | 3/3 | d6dcebef4 卸载绑定安装实例。68b364e8d 开关、到期交付等 6/6，粗指针及邮件 2/2。首次邮件进程超时，二次 216/218，77e05923d 修复回调端口及取消。47780cfab 八个入口均低于 950 LF，三插件 549/549，中心 23/23。 |
| [A22 版本与备份：K02 显式 Git 同步预览勾选、受控历史还原与文件拆解](../2026-12-22-product-perfection-overhaul/tasks/22-versioning-explicit-git-sync-and-backup-polish.md) | 3/3 | 分项核对齐备。真实遗忘、二进制冲突、日志保护、计划库排除、同名拒绝和导入字节进度有记录。03bdba6eb 空分支首次提交定向 4/4。75c7f1b82 显式范围真实双库复测 1 过、1 败，f6a692e08 同路径复验 2/2，图谱边界与撤权等 5/5。 |
| [A23 全仓 TypeScript 覆盖收口、行数 Ratchet 门禁、合规校验整合与 CI 4 分片提速](../2026-12-22-product-perfection-overhaul/tasks/23-repo-gates-ts-coverage-and-ci-sharding.md) | 1/3 | 部分。大清单与类型项目检查 16/16、分片 21/21，68b364e8d 八包类型及源码规模通过。截至 82be8685b，Windows 历史用例按最近定向结果 126/126，M09a 已核对真实保存、生成区和回读。c5a898458 根类型首败 TS7006，d8fa61d70 复验通过。d06e73112 修正真实富文本测试项目，aadc16aa4 工作台类型复验通过，原 28 个文件逐个核对达标。0bd051b9b 修复行数超限，a81263c06 根测试项目和主线原失败的三条路径定向通过。77e05923d 邮件会话文件超限 8 行、召回测试类型失败，47780cfab 原上限与两包类型复验通过。全仓门禁待验。28c4c815c 规模、三包及根测试类型、桌面和 Web 与 CLI 构建通过。f6a692e08 投影、规模、样式与清单夹具 126/126，实际 Windows 解包目录通过。cffaf924d 四组类型检查通过，规模 465 > 462。025bfa988 待重验。 |
| [A24 公开文档与随包技能同步及单一验收工作树全量三平台整合验收](../2026-12-22-product-perfection-overhaul/tasks/24-docs-skills-sync-and-final-acceptance.md) | 0/4 | 分项。02d0e5692 替换旧版标签和日期截图，更新手册。db71d2e6e 更新文件树、图谱及随包指南。目录包与离线手册 3/3，CLI 另 17 项未选。待同版全套、平台和发行。 |
| [B01 进入项目提交图并浏览拓扑](../2026-12-22-git-graph-and-vault-files/tasks/01-graph-navigation.md) | 2/3 | 分项。aa1cab194 桌面千条双档和受邀 Web 八组可达，含 320 窄窗首行。d06579da7 实际 10000 提交 32/32 轮，1001 提交第 16 轮复位超时。d8fa61d70 两档复测各 32/32，复位共 128/128。75c7f1b82 两档拓扑、265 次视口与 32 个缩放控件均通过，639cf5c36 两卷均完整通过后段推送与冲突取消。 |
| [B02 从提交选文件和比较父版本](../2026-12-22-git-graph-and-vault-files/tasks/02-commit-diff.md) | 2/3 | 分项。受限改名、换行、空文件有双端证据。aa1cab194 补八组切父、选文件、回焦及不写校验。d06579da7 差异首行两档 16/16 及 32/32，另有对照文件复位超时。868220fc5 合并元数据读取，d8fa61d70 差异 64/64。639cf5c36 切父与受限改名通过。待同版合验。 |
| [B03 在图和右栏暂存并提交](../2026-12-22-git-graph-and-vault-files/tasks/03-working-tree.md) | 2/3 | 分项。42f069a1e 确认后请求前撤权、真实提交响应及自动回查丢失后的显式查回 2/2。仅新增一项提交，暂存和后续编辑读回通过。639cf5c36 两卷复验均通过。待同版矩阵。 |
| [B04 分清纯推送和受控同步](../2026-12-22-git-graph-and-vault-files/tasks/04-push-and-sync.md) | 2/3 | 分项。42f069a1e 临时裸仓拒收和成功后丢回执、401 认证失败 3/3，实际引擎发送次数与审核边界 3/3。ea742a711 组合 1 首次 4/6，改用另一临时卷 6/6。d06579da7 发送授权及批读修复后 30/30，重建后组合 1 复验 6/6。639cf5c36 两卷共 9 次执行全过。待同版矩阵。 |
| [B05 在原编辑器比较当前文件](../2026-12-22-git-graph-and-vault-files/tasks/05-note-timeline.md) | 2/3 | 分项。82be8685b 时间线权限四例 4/4，含桌面在途遗忘、禁止旧检查点恢复与受邀 Web 在途撤权换主体。9416cb6ac 组合 3 的同页比较、相关资源保稿与隐藏清除 1/1。待同版矩阵。 |
| [B06 在文件树访问根 .agents](../2026-12-22-git-graph-and-vault-files/tasks/06-agents-tree.md) | 2/3 | 分项。89b593d64 八组触控通过，含受邀 Web 的同名前缀点目录 API、树可见性与 .agents 限制。待同版组合。 |
| [B07 在插件设置维护逐行忽略规则](../2026-12-22-git-graph-and-vault-files/tasks/07-display-ignore.md) | 2/3 | 分项。89b593d64 八组触控通过，含规则取消、暂显和持久值核对。d06579da7 万文件 28 对完成，第 29 轮保存超时。d8fa61d70 保存及清空 64/64，5200 和 10000 项分别核对。75c7f1b82 万项与 200 规则、跨窗和八组触控通过。 |
| [B08 标签按需上浮并精简工具栏](../2026-12-22-git-graph-and-vault-files/tasks/08-tree-tools.md) | 2/3 | 分项。89b593d64 八组触控通过，含长标签滚动、精确筛选与回焦。待同版组合。 |
| [B09 复制整个选区并定位原件](../2026-12-22-git-graph-and-vault-files/tasks/09-batch-paths.md) | 2/3 | 分项。89b593d64 八组触控通过，含抽屉内主菜单和子菜单、父子选区复制。待同版组合。 |
| [B10 直接弹图并居中无预览操作](../2026-12-22-git-graph-and-vault-files/tasks/10-attachment-viewer.md) | 2/3 | 分项。89b593d64 八组触控通过，含原图与适应、信息栏、返回目录与无预览。82be8685b 关联跳转和受邀 Web 在途、离线撤权 3/3。待同版组合。 |
| [B11 修复任务正文的假缺页](../2026-12-22-git-graph-and-vault-files/tasks/11-task-links.md) | 2/3 | 分项。5e1288cc2 改名重载通过。42f069a1e 准备后收紧目录权限，旧确认拒写、两入口仅显示获准候选、任务修订和文件均未改。待同版矩阵。 |
| [B12 让贴边提醒浮层完整可用](../2026-12-22-git-graph-and-vault-files/tasks/12-reminder-layout.md) | 2/3 | 分项。13602d6f4 补 390×568 受邀 Web 末行触控和取消回焦，原失败已复验通过。待同版矩阵。 |
| [B13 一次拖动覆盖全天](../2026-12-22-git-graph-and-vault-files/tasks/13-time-arc.md) | 4/5 | 分项。63626bb69 含断线、午夜及 DST。13602d6f4 单次拖过四时段，一次写入和双端重开通过。待同版矩阵。 |
| [B14 修正数据与存储四个分区](../2026-12-22-git-graph-and-vault-files/tasks/14-storage-layout.md) | 2/3 | 分项。7f80b880d 双端重建权限边界。75c7f1b82 实际缩放 100% 与 200% 四区重排、受邀撤权、重建恢复和重开回读均通过，另与 B15 共验八组外观。待同版合验。 |
| [B15 卡片设置分组和草稿回读](../2026-12-22-git-graph-and-vault-files/tasks/15-card-settings.md) | 2/3 | 分项。42f069a1e 取消、保存刷新及冲突回读，eaf77a8f0 宽高核验。75c7f1b82 两端整板事务、桌面 200% 回焦与取消、受邀撤权、八组外观通过。f6a692e08 的解包目录 1/1，仍需正式安装包和同版合验。 |

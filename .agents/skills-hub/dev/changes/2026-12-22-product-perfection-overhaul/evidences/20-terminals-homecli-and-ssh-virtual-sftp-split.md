# A20 · 20 HomeCLI 与 SSH 严格隔离精修、5,000 行虚拟 SFTP 及 10 个超大文件拆解 · 验证进展（未签收）

原票：[同名任务](../tasks/20-terminals-homecli-and-ssh-virtual-sftp-split.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation missing（非当前已通过）。原要求：HomeCLI/SSH分离、SFTP5000首屏≤50ms、书签/滚动菜单/续传、10大文件拆解。
- 当前具体收口：后续 SSH native sizing、terminal ownership 候选不在 f542，已由5ebc继承的实际祖先见下。未获得本票同源真实终端/原输入 SFTP/E2 性能证据，不由旧 A13 或 B13 时间组件替代；下一轮有限源码样式、font 和真实SSH原入口仍待正式回执。

## 实际来源与分支边界
- 实际本机 remote-tracking fix/a20-ssh-native-cell-sizing-20261225 → [2672fc7c097b240031103b6647aeb37cf5b48aad](https://github.com/NAMEWTA/huhu/commit/2672fc7c097b240031103b6647aeb37cf5b48aad)；tree 4afb3ebe991b92b9eced007493d216109df7416d；Git原始父链顺序 7336bdd8199b701615abd38d50951b268329a5cc；非 f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [7336bdd8199b](https://github.com/NAMEWTA/huhu/commit/7336bdd8199b701615abd38d50951b268329a5cc) 的普通测试登记：plugins/ssh/test/terminal-display-preferences.test.tsx, tests/e2e/ssh/settings.spec.ts；登记不代表执行。
- 实际本机 remote-tracking fix/a20-terminal-style-owners-20261225 → [6b2f68f20b80755389242ac9fdc096d8d0e5303d](https://github.com/NAMEWTA/huhu/commit/6b2f68f20b80755389242ac9fdc096d8d0e5303d)；tree 881071858b11337d9aedc9c1fcedbd89c8d698b9；Git原始父链顺序 252f5c094c7c1448f8346be260df966aa450bbfb；非 f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [6b2f68f20b80](https://github.com/NAMEWTA/huhu/commit/6b2f68f20b80755389242ac9fdc096d8d0e5303d) 的普通测试登记：plugins/homecli/test/workbench-motion.test.tsx；登记不代表执行。
  - 叶/直接前置提交 [252f5c094c7c](https://github.com/NAMEWTA/huhu/commit/252f5c094c7c1448f8346be260df966aa450bbfb) 的普通测试登记：packages/ui/test/style-sheet-architecture.test.ts；登记不代表执行。

## 已执行与未执行的真实入口
- #483 无本票独立真实阶段；其它票 scoped pass 不能补齐本票。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：普通 SSH FileTable/FilesPanel 与 tests/e2e/ssh/client-files.spec.ts；HomeCLI普通工作区与现有SFTP E2。
- 原后续缺口（历史记录，不替代已知新事实）：独立Terminal/SFTP owner；性能走同输入专门E2；无需运行特殊安全复现。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-26 · Windows 实机与故障复核

[Windows 对照](../../2026-12-22-workbench-delivery-program/source/windows-journeys-bf55d3a90.json) 的 SSH 分隔条触控可用，原 404 断言与实际默认 350 不符。4927f0662 补初值与每步核对。e67894e5a 在独立桌面运行 tests/e2e/workflows/ui09-professional-tracks.spec.ts 的 SSH 连接面板用例，[实测九组记录](../../2026-12-22-workbench-delivery-program/source/windows-a20-e67894e5a.json) 覆盖面板、列边缘及邻区。拖动 32，ArrowRight -16，最后为 366。[两处维护入口更新](../../2026-12-22-workbench-delivery-program/source/windows-journeys-b5af551d7.json)与 HomeCLI 双机分别见前项和[双机与图谱](../../2026-12-22-workbench-delivery-program/source/windows-journeys-e67894e5a.json)。同机 Git 目录归属单测首次 5 秒超时后原时限单跑 2257 ms 通过。待同候选完整复验。

## 2026-12-26 · Windows 双宿主构建 cad96c923 与首败记录

[SFTP 独立远端表格](../../2026-12-22-workbench-delivery-program/source/windows-sftp-cad96c923.json) Windows 无头 Chromium，旧版 81ed9dc1d 和 cad96c923 都固定 600px、5000 项、6 列。新端原入口打包失败，改当前菜单后又因锁定字体缺失失败。接入随包字体后 60vh 将视口压成 480px，5 次全判失败。仅修正独立测试视口回原尺寸，原覆盖断言不变。5/5 成功，每次 335 个窗口全序覆盖，28 行挂载、21 行可见。首屏 p95 61.3 ms 仍超 50 ms。真实宿主网络与单独组件分列。 分段诊断显示首次设置滚动位置等待 27.6–41.7 ms。仅在临时入口省略新挂载自滚动区归零，等待转移至首次布局测量，未改产品。又发现强制合并 CSS 会同时加载 Noto 回退表，按生产分包只挂入口静态依赖后，每轮实查 101 个 Noto 字体面，五轮逐项全序通过，首屏 p95 70.4 ms，2/5 在 50 ms 以内。

## 2026-12-26 · 正文写权限、首开样式与故障回读 af29cfd2e

[Windows 分段验证](../../2026-12-22-workbench-delivery-program/source/windows-unit-af29cfd2e.json)。6841d8971 将重复窗口测量的比对前移到入队前。修复前的同尺寸触发多 29 次格式化，修复后窗口 11 项、表格 7 项通过。5,000 项实机与 p95 另核。

## 2026-12-26 · 独立桌面与 L3 逐项回读 af29cfd2e

[Windows 真实回环](../../2026-12-22-workbench-delivery-program/source/windows-journeys-af29cfd2e.json) 5000 项首屏、键盘跨窗口、菜单和原选区 1/1。[原生产字体首屏](../../2026-12-22-workbench-delivery-program/source/windows-e2-sftp-af29cfd2e.json) 5 成 0 败，54.9、48、41.5、44.3、46.4 ms。p50 为 46.4 ms，p95 为 54.9 ms，仍未通过 50 ms。没有剔除首次样本。

## 2026-12-26 · 目录与恢复机制 a0de99d2e

[文件表](../../2026-12-22-workbench-delivery-program/source/windows-unit-a0de99d2e.json) 旧实现 28 项无拖柄行都保留额外布局壳。a0de99d2e 列头与选择 3/3，批量指针 8/8，窗口生命周期 11/11，虚拟表 7/7。首末屏、跨窗口和键盘选择均保留。仍需实机与 5000 项五次首屏。

## 2026-12-26 · Windows 整合版 62aff085f

[Windows 回环](../../2026-12-22-workbench-delivery-program/source/windows-journeys-62aff085f.json) 5000 行、跨窗口选择与菜单 1/1。[5000 项首屏](../../2026-12-22-workbench-delivery-program/source/windows-e2-sftp-62aff085f.json) 整组 11 成 0 败 0 超时 0 跳过。首次可见 21、挂载 28，五轮均全序核对，47.3、60.6、52.6、44.8、50.8 ms。按升序第 3 和第 5 个计，p50 50.8、p95 60.6 ms，未达 50 ms。

## 2026-12-26 · Windows 实机与边界复验

失败。f02392ae8 实机上传、列宽和 5000 行 3/3，跨副本 SSH 保存与解锁 1/1，独立 CLI 两态 2/2。SFTP 首屏成功 5/5，p95 88.8 ms 超过 50 ms。 见[回环尾延迟](../../2026-12-22-workbench-delivery-program/source/windows-e2-sftp-f02392ae8.json)。

## 2026-12-27 · Windows 工作台定向复核

[fc5c6590f 首屏](../../2026-12-22-workbench-delivery-program/source/windows-e2-sftp-fc5c6590f.json) 5/5，p95 49.1 ms，未跳过。字体回退和最终候选仍需复测。

## 2026-12-27 · 首建与独立桌面 e300ddd1b

[九组截图和位置对照](../../2026-12-22-workbench-delivery-program/source/windows-font-variants-1c8b83d02.json)一致。诊断脚本的计时跳过，退出 1。[独立原始采样](../../2026-12-22-workbench-delivery-program/source/windows-e2-sftp-1c8b83d02.json) 5000 项首屏 5/5，p50 37.6 ms，p95 52.5 ms，超 50 ms，实际入口 3/3。

## 2026-12-27 · Windows 进程恢复、来源和界面复验

`0690ece67` [列偏好与窗口行为](../../2026-12-22-workbench-delivery-program/source/windows-unit-0690ece67.json) 26/26。[原驱动](../../2026-12-22-workbench-delivery-program/source/windows-e2-sftp-0690ece67.json) 5000 项 5/5，p95 71.7 ms。[真实上传、列宽](../../2026-12-22-workbench-delivery-program/source/windows-journeys-0690ece67.json)过，虚拟表首屏 55.9 ms 超出 50 ms，后续键盘与菜单未执行。插桩未替代正式测量。

## 2026-12-27 · Windows 回程、SSH 与 Git 复验

失败。SFTP 列偏好和窗口 26/26。独立桌面文件抽屉、回环传输、主机信任和密码、Exec、终端、SFTP 通过。复制库带密码且不带设备信任。5000 项首屏 55.9 ms 超出 50 ms，原驱动成功 5/5，p95 71.7 ms。 [本机分轮实录](../../2026-12-22-workbench-delivery-program/source/delivery-20261226.md)。

## 2026-12-27 · 同步确认与跨进程存储回读

[整库复制换机](../../2026-12-22-workbench-delivery-program/source/windows-unit-821c6bd49.json)重新打开 SSH 凭据通过。[桌面真实 SFTP](../../2026-12-22-workbench-delivery-program/source/windows-journeys-821c6bd49.json)首屏、键盘和单一菜单通过 1/1。单次结果不替代 p95。

## 2026-12-27 · 09:04 桌面六态、技能安装与同步反例

部分。d3ba3add8 回环 5000 项 5/5，p95 48.4 ms，桌面首帧 30.9 ms。原 71.7 ms 及 55.9 ms 超限保留。复制库带 SSH 密码，指纹信任只在本机。待最终复验。 [原驱动](../../2026-12-22-workbench-delivery-program/source/windows-e2-sftp-d3ba3add8.json) [独立桌面](../../2026-12-22-workbench-delivery-program/source/windows-journeys-d3ba3add8.json)

## 2026-12-27 · 09:45 凭据迁移、派遣与界面验收

[宿主和派遣](../../2026-12-22-workbench-delivery-program/source/windows-unit-c516846b8.json)新增测试在 6bf1401a4 缺少控制目录时失败。fdec6f2a9 让四种派遣使用独立实例运行目录，派遣 2/2、模块 3/3，Linux 依赖外部二进制一项未选。[真实副本与终端](../../2026-12-22-workbench-delivery-program/source/windows-journeys-c516846b8.json)验证 SSH 密码随库解锁，主机指纹独立，SSH 与 HomeCLI 保活。

## 2026-12-27 · 10:24 派遣目录、上传回执、看板与外部操作

独立复核发现选择设备目录的 homecli 子目录作为资料库，会使设备控制文件落入普通内容区。同一物理库在设备目录恢复后重开，旧四个控制根又全部不可见。[首败及复验](../../2026-12-22-workbench-delivery-program/source/windows-unit-1f8d822b5.json)。9b827c6d8 经 1f8d822b5 合入，始终使用 vault.runtimeDir、提供方和物理实例定位控制目录。宿主 4/4，包含四类 launch 夹具跨重开可读。两次派遣筛选各 1/1。未实跑 Linux 受控 CLI。持久登录凭据仍由库内凭据保护实现管理。

## 2026-12-27 · 10:41 样式清理、审批与书签、图谱边界

[双主机书签](../../2026-12-22-workbench-delivery-program/source/windows-journeys-07d5913e7.json)两个独立回环服务分别有 5000 项目录。只信任本次，点菜单添加并核对库内文件，切换、重开后按反序重连，逐台回读。该场景验证书签隔离，首屏计时仍以专门探针为准。

## 2026-12-27 · 11:07 原生标题栏、崩溃恢复和检索停放

[预挂载与标签隔离](../../2026-12-22-workbench-delivery-program/source/windows-unit-07d5913e7.json) HomeCLI 15/15，SSH 书签、目录跟随与流量 8/8。结合 07d5913e7 实机反序重连场景。5k 绘制计时独立判定。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

[HomeCLI 生命周期、交互、提供方与 SSH](../../2026-12-22-workbench-delivery-program/source/windows-unit-supplement-93e78b192.json)分别通过 8、5、8、5，另有 88 项未选。双检出预览两次超过 5 秒。5k 首屏以 d3ba3add8 的 48.4、30.9 ms 及[实机行为](../../2026-12-22-workbench-delivery-program/source/windows-journeys-d3ba3add8.json)判定，书签另见 07d5913e7。两插件 src 最长源码 941 和 947 行，样式首行核对层序，[样式检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-549f95498.json)通过。

## 2026-12-27 · 12:48 树返回、历史分页与受阻回执

[真实 Git 再测首败](../../2026-12-22-workbench-delivery-program/source/windows-unit-real-git-93e78b192.json)后，c6f07bc75 减少无须快照的状态与选择阶段写树，补查主工作区草稿、索引和提交父关系。仅两个真实多进程集成场景从默认 5 秒改为 30 秒。[HomeCLI 4/4](../../2026-12-22-workbench-delivery-program/source/windows-unit-ea1aabcba.json)，两例实测约 15.93 和 7.73 秒。不能由超时调整推断提速。另核 [SSH 可见标签、面板与文档轮询](../../2026-12-22-workbench-delivery-program/source/windows-unit-07d5913e7.json)、[两主机与重开](../../2026-12-22-workbench-delivery-program/source/windows-journeys-07d5913e7.json)，保留早期 5k 计时和续传记录。

## 2026-12-27 · 13:29 历史授权、附件重试和解包字节

[HomeCLI 5 组定向](../../2026-12-22-workbench-delivery-program/source/windows-unit-3aca0383a.json)核对空态、观察状态、预附着队列、关闭与 Provider，另验[观察标记](../../2026-12-22-workbench-delivery-program/source/windows-unit-supplement-482d949e7.json)。结合[四 Provider 调度与模块](../../2026-12-22-workbench-delivery-program/source/windows-unit-c516846b8.json)和[四槽跨 SSH 与 HomeCLI](../../2026-12-22-workbench-delivery-program/source/windows-journeys-1c1fae42d.json)的状态隔离，签收本项。全量另计。

## 2026-12-27 · 17:25 · 编辑器样式实取与随库 SSH 复验

d8030cae4 经 103a24c50 合入。单删、批量删除和凭据不可用提示明确当前资料库的范围。凭据随库，主机指纹继续按设备隔离。本机代理批准依赖 Linux 桌面、可写库和设备状态目录。临时认证、外部 SSH Agent 和外部私钥路径不承诺跟随资料库复制。

[定向测试和检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-103a24c50.json)首次保存 5 秒超时，跨设备备份 1/1 通过。相同提交、原时限，临时目录由 D 盘改到系统临时目录，复跑首次保存 1410 ms，完整备份 5084 ms，2/2 通过，11 项未选。未归因于单一因素。[Windows 独立桌面 3/3](../../2026-12-22-workbench-delivery-program/source/windows-journeys-103a24c50.json)，覆盖无系统钥匙串保存与异副本解锁、排序和部分删除保留在用主机、单项引用阻断、取消与确认。未向真实资料库或外部设备写入。

## 2026-12-27 · 17:48 · 文件树抽屉菜单、界面职责和手册

[5,000 项合成回环 SFTP](../../2026-12-22-workbench-delivery-program/source/windows-sftp-dfe301542.json)在 dfe301542 单次请求解码 5000 项，首个可见帧 42.3 ms。实际键盘跨窗口、唯一菜单、选区与可信滚轮通过，不作多轮性能判断。共用字重轴仅用于字体已载入、可变字重受支持且列头或 ASCII 文件名符合条件的虚拟表格。

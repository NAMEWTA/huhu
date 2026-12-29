# B15 · B15 卡片设置分组和草稿回读 · 验证进展（未签收）

## 2026-12-29 · 移除后保存、空布局与原任务

独立复核发现原有两次移除均取消，保存路径未覆盖实际移除。`71151b81c` 在 Windows D 盘独立桌面加入重开用例。`76fdda92d` 加该单一测试文件差异，使用先前 `q657-build` 的桌面产物，构建输入一致。`w659-card` 运行 `pnpm e2e tests/e2e/workflows/b15-dashboard-card-settings.spec.ts -g "B15 保存移除" --workers=1`，1 过、0 败、0 跳过。格式和 lint 通过。

创建真实任务和同名的两张任务卡，两张卡分别显示今日和全部任务。按实例移除第一张，保存并重开，核对仅留下第二张且配置不变。再移除并保存空看板，重开后从空态重新添加，获得新实例。每次重开核对 `home.dashboard.get`、`.huhu/home/widgets.json`、`tasks.read` 和原任务文件全字节。日志 SHA-256 `817fbd848c57a94dffe2bbc0aa6f8c1ec5b6bddce8c01a8e5187aa187a2ae3b2`。该路径只覆盖桌面。

## 2026-12-29 · 读写撤回与应用身份

`673bc5915`，Windows 非发布解包版。沿用下节 W05–W06，两种权限退化 2/2，常规打包 9/9，无跳过或重试。包内版本与完整 SHA 各比对两次。仅将预期提交末位从 b 改为 1，负例在进入卡片操作前按预期拒绝。见 [A24](../../2026-12-22-product-perfection-overhaul/evidences/24-docs-skills-sync-and-final-acceptance.md)。

## 2026-12-29 · Windows 候选包的浏览器卡片读写权限

`73989d0eb`，Windows x64 独立桌面启动同版解包应用与无头 Chromium。先验运行程序、资源目录、宿主、架构、版本和打包提交。`HUHU_PACKAGED_EXE` 指向本轮 `win-unpacked/HUHU.exe`，`HUHU_CANDIDATE_GIT_SHA` 为完整提交，`HUHU_WEB_TERMINAL_WIDGET_ACCEPTANCE=1 pnpm e2e:packaged -g W05-W06 --workers=1`。只在本地 Windows 解包任务注册两例，与原候选 Web 套件共用邀请、观察、清理和业务断言。首次列举 `u560-widget-list` 在 describe 内配置 trace 等被拒绝。改在文件作用域按该任务关闭录制。`u561` 根 TypeScript 项目、定向格式和 lint 通过。复核三份清单分别是候选 Web 3、常规打包 9、额外选择 2，来源文件保持不变。

- 读能力。在真实邀请的能力发现响应中过滤 `home.notes.recent`。笔记卡片显示无权且未请求该能力。另一张卡片可完成，撤销窗口结束后恰好一次 `tasks.setStatus`，桌面回读 completed。1/1，20.936 s。
- 写能力。先核可完成，重载后过滤 `tasks.setStatus`，任务可读且完成按钮禁用。强制点击未发送写请求，能打开任务详情，桌面回读原状态和版本。1/1，12.062 s。
- 未伪造业务响应。覆盖前端按能力目录退化，服务端主体撤权需独立验证。常规打包 9/9，含双卡取消与整板保存。无跳过或重试。构建信息见 [A24](../../2026-12-22-product-perfection-overhaul/evidences/24-docs-skills-sync-and-final-acceptance.md)。Linux 候选、安装后、跨平台同版仍未验。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w562-widgets | 2 | 0 | 0 | `11c37d8774f7253235b92d705407462371e07b56106f1a32e750b68932771e7b` |
| final562-packaged | 9 | 0 | 0 | `9469cba9000669ff48237f36b023ae6d2745437aedb020f8be897f20081e274a` |

## 2026-12-28 · Windows 解包目录双卡回读

`5aa8f86bc`，Windows x64 独立桌面。`pnpm e2e:packaged --forbid-only --workers=1 --reporter=list,json`，同批 9/9，无跳过和重试。其中 `packaged.spec.ts` 的看板双卡移除取消、整板保存和回读 1/1，11.6 s。构建身份与摘要见 [A24](../../2026-12-22-product-perfection-overhaul/evidences/24-docs-skills-sync-and-final-acceptance.md)。前次 W05–W06 两个浏览器权限案例仍须在指定包装器执行。

## 2026-12-28 · 看板首次打开与安装包边界

`b261ed80c`，Windows 独立桌面和无头 Web。w466-b15 卡片设置和整板撤销 1/1，w466-home 通过 10/10。w466-cards 选择 `web-terminal-widgets.spec.ts` 的 W05–W06，2 跳过，0 实跑。需通过安装包包装器验证撤回读写能力后的降级与不发写请求。未手动绕过包装器。

## 2026-12-28 · 延迟加载调整控件后的整板复验

Windows 独立桌面，`9f94be6e9`，使用 `pnpm e2e <spec> --workers=1 --forbid-only` 逐项核对。b15-dashboard-card-settings 1/1，workbench-baseline 筛选 UX18 与 UX19 为 2/2，以上三项均在 Electron 和独立 Web 操作。acceptance 筛选首页看板 10/10。a14-deferred-skin 中第一轮样式失败、重试中取消、再次进入及窄屏键盘用例 1/1。包含同名卡片、移除取消、保存版本、拖缩、恢复、触摸中断和其他会话先保存。没有重试或跳过。[A14](../../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md) 记录同批原始 JSON 摘要。仍须最终安装包及跨 Change 验收。

## 2026-12-28 · Windows 解包目录中的整板事务

干净提交 `f6a692e08` 的 Electron Windows x64 解包目录。独立桌面用 `HUHU_PACKAGED_EXE` 指向本次 win-unpacked/HUHU.exe。wp389-card 执行 `pnpm e2e:packaged tests/e2e/packaged/packaged.spec.ts -g "看板两张卡片" --workers=1 --forbid-only`，1/1。核实两张卡片的移除、取消、整板保存和重开回读。wp389-smoke 另 4/4。没有重试、跳过或实际设备安装。文件身份见 [A14](../../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md)。正式安装包和同候选完整矩阵仍待核对。

原票：[同名任务](../tasks/15-card-settings.md)。

## 2026-12-28 · 独立桌面与受邀 Web

Windows 独立桌面，干净检出 `75c7f1b82ce89ab5556118a6a5d7843ef8788080`。相对于构建点 `28c4c815c`，只改动六份 E2E 文件。type384-tests 退出 0。以下为 `pnpm e2e tests/e2e/workflows/<名称>.spec.ts --forbid-only --workers=1` 的分项结果。w384-zoom、w384-storage、w384-combo4 共 2、5、1 项，合计 8 项均首次通过，无跳过或重试。B14 和 B15 共享外观用例，整批按一项计。原始 list、JSON 和起止提交及日志摘要保存在本机 `temp/skills-hub/dev/2026-12-26-delivery-0948/` 同名前缀文件。

- b15-dashboard-card-settings 1/1。真实 Electron 与独立 Web 分别走整板编辑、取消、保存及重载。另在桌面设置实际 200% 缩放并确认 320×568 视口，核对分组尺寸、改标题、完成、触发器回焦、整板取消，恢复 100% 检查已保存结果。整段仅一次提交。
- board-authorization 1/1。编辑时及保存途中撤权，同页更换主体后只显示已提交的整板。
- storage-appearance 1/1。受邀 Web 八组外观，触控、滚动、回焦与取消后回读。两处安装包入口同步使用新版测试辅助函数。已核对调用和类型，尚未执行安装包内用例。空板、冲突、关窗等另按终验对象检查。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation incomplete（非当前已通过）。原要求：标题/尺寸/复制/移除分组、窄屏及取消整板、保存回读。
- 当前具体收口：冻结含同一看板草稿按实例分组。#483和#484 dashboard unit10项9过1红480；#484真实category为null-or-undefined-access且symbol=open，已证实原测试在原生Dialog卸载后误解引用。新候选修原退出语义并继续原真实焦点/草稿断言，未跑新完整10及两宿、安装包实际case。A23 Node 26项dashboard报告身份检查不是实际包通过。

## 实际来源与分支边界
- 实际本机 remote-tracking feat/b15-dashboard-card-settings-20261225 → [f7ed0eb1583f55e57e0a08c6da4825eef32c27d6](https://github.com/NAMEWTA/huhu/commit/f7ed0eb1583f55e57e0a08c6da4825eef32c27d6)；tree 584be3d14975f6f0aa20e61fbb405dd424276320；Git原始父链顺序 44fa9f2a44918c87a8213ade5b70bdbbcc7a5ff9；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [44fa9f2a4491](https://github.com/NAMEWTA/huhu/commit/44fa9f2a44918c87a8213ade5b70bdbbcc7a5ff9) 的普通测试登记：packages/workbench/test/dashboard-draft.test.tsx, tests/e2e/workflows/b15-dashboard-card-settings.spec.ts, tests/e2e/workflows/dashboard-appearance-package.spec.ts；登记不代表执行。
- 实际本机 remote-tracking feat/b15-native-settings-close-20261225 → [75ae32d64b9b39b9d538a7074e8f4fd2cd2e0f70](https://github.com/NAMEWTA/huhu/commit/75ae32d64b9b39b9d538a7074e8f4fd2cd2e0f70)；tree 2fd53c1697d6eede28b96e80feda5c6ab4ec9bce；Git原始父链顺序 f542d45abaeb841534f616477c29c57863d7afee；非 f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [75ae32d64b9b](https://github.com/NAMEWTA/huhu/commit/75ae32d64b9b39b9d538a7074e8f4fd2cd2e0f70) 的普通测试登记：packages/workbench/test/dashboard-draft.test.tsx；登记不代表执行。
  - 叶/直接前置提交 [f542d45abaeb](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee) 的普通测试登记：plugins/versioning/test/workbench-motion.test.tsx；登记不代表执行。

## 已执行与未执行的真实入口
- [官方 Linux #483](https://github.com/NAMEWTA/huhu/actions/runs/51720414022)，QA 526486dd5745cb92e7d181973c7b38085b427cd8，真产品 f542，官方 incomplete，原件 SHA256 d15b6da2ecc35f58d3183fd08853a2c730bbb8708137b6015bc9c3f232a43b9d。下列真实 scoped 记录不等价整票：
  - unit-dashboard-draft：incomplete；total=10，passed=9，failed=1，skippedOrOther=0；packages/workbench/test/dashboard-draft.test.tsx（源码 SHA256 3c77b651794b43b678aaa599452c28c497533cabcbd0c3378ac00d0a15e582a0）；失败 ID 7829c0adb92551ab6cafea10cbe8d235bef2c755151efd48c67180dfdfc29b0e，源行 480，类别 other。
  - node-dashboard-manifest：passed；tests=26，pass=26，fail=0，cancelled=0，skipped=0，todo=0；scripts/check-candidate-report-dashboard.test.mjs（源码 SHA256 975f5bfe18c8bdd77a0579d2f993ce0c5b4c166f89ea58caccc433571505fe18）。
  - browser-dashboard-native-web：not run；原选择 1 项，实际0；workflows/b15-dashboard-card-settings.spec.ts（源码 SHA256 b62e7bb38814804f5306d26bec25300b0619bdb84e4a525bc3abca208688cedb）。

- [同源原正式诊断 #484](https://github.com/NAMEWTA/huhu/actions/runs/51721646134) QA 816e40e75c3bb4ab35723e950a014ce653c77762，同 f542，原件 SHA256 638866035cac7fa6332aa06bb0bb2ff0dbfeca26eb8f13beb1e838a8bdb295c3。unit-dashboard-draft 实际再次 9/10，1失败，0skip；原源行 480；类别 null-or-undefined-access；固定源码符号 open, dialog, expect。一切后续补片需新的真实运行。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：packages/workbench/test/dashboard-draft.test.tsx；dashboard-appearance-package 原两个候选用例仅包模式；新增精确普通原生/候选。
- 原后续缺口（历史记录，不替代已知新事实）：与A17首页绑定，一次候选真实产品普通case + 最终包，保留取消后恢复业务对象。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-26 · Windows 目录规模、跨页撤销和入口回归

Windows 工作室及卡片 通过。覆盖窄屏重开、冲突、停用占位、零卡恢复、桌面与 Web 分区及整板撤销。构建 dbb40d82c。候选安装包未验证。

## 2026-12-27 · Windows 回程、SSH 与 Git 复验

部分。8f4a691b2 桌面与 Web 卡片、整板撤销、工作室冲突和关窗保存或放弃草稿通过。待冲突中关窗组合及同候选。 本机分轮实录。

## 2026-12-27 · 同步确认与跨进程存储回读

独立桌面关窗 1/1，验证关闭中另一端改板时保留当前输入和焦点，采用新布局后再关窗，重新核对笔记与面板修订。

## 2026-12-27 · 10:24 派遣目录、上传回执、看板与外部操作

两项反例在冲突后继续编辑时丢失对照入口，在没有本库快照时仍调用保存。125137cbd 统一保存、继续编辑和关窗条件，保留原修订冲突与原意图。草稿文件 13/13。失权与重新授权只在组件层验证。

实机首轮卡片设置和工作室通过，关窗冲突定位器同时匹配页面状态栏和退出中的提示段落。bac09e21b 直接断言可见状态栏，继续编辑后再次验证对照提示和禁用保存。保持原修订、未结算笔记与采用最新后关窗的检查。同一构建复验 3/3，含桌面和 Web 复制、编辑标题与尺寸、取消和回读。候选安装包、同版矩阵留待终验。

## 2026-12-27 · 14:39 短窗与回焦复验、存储权限首败

受邀 Web 验证通过。编辑中撤销、送达前撤销返回 401、落盘后延迟返回 200，核对同库不同主体、新标题和筛选草稿、修订、布局及磁盘字节。新主体凭证独立签发，原密钥不复活。

## 2026-12-27 · 16:23 · 工作区和推送回查、目录撤权与实包看板

桌面、Web 与关窗冲突和Windows 非发布包通过。编辑两张原有卡片后移除概览，取消后整板未改。重做两项编辑，仅一次整板保存，刷新并重开两卡读回。独立关窗用例由另一端制造修订冲突，保留看板草稿和未结算笔记。 独立审查指出只核宽度可能漏掉窗口限高，8f5ba26df 同时核实宽高。1280×900、390×568 和 320×568 见工作台复测、实包复测和检查。

## 2026-12-27 · 17:11 · 提交图和存储规则的窄屏复验

0cab6fd60 触控结果及Windows 旅程逐组核对看板和未执行写入。Windows 独立桌面启动宿主，合成资料库。八组取样覆盖四主题明暗、320 至 1920 六档宽度、568 和 800 高度、字号 12/14/18、三密度和降动效。仅证明这些组合及所跑操作，同版的 U、P 与跨场景验收仍开放。

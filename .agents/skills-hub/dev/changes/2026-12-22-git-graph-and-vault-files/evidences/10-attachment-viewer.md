# B10 · B10 直接弹图并居中无预览操作 · 验证进展（未签收）

原票：[同名任务](../tasks/10-attachment-viewer.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation missing（非当前已通过）。原要求：图片一步进入/右侧完整信息/原图/焦点、一处无预览操作、其他查看器回归。
- 当前具体收口：冻结含同层图片/metadata、正文 overlay；#483和同源#484 图viewer23项22过1红525，routing scoped通过。真实 Electron/Web自有图片、原目录/正文未跑。后续 stale intent、稳定 EngineSession与必需consume、两宿在途/普通ZIP/TAR键盘、host结果与Web相对路径回读在新候选，不能靠静态补片算复测。PDF/文本/HTML原普通能力仍需回归。

## 实际来源与分支边界
- 实际本机 remote-tracking feat/b10-attachment-workbench-20261225 → [59770168e871a4d0b2ffc32371aee664e2a5fc93](https://github.com/NAMEWTA/huhu/commit/59770168e871a4d0b2ffc32371aee664e2a5fc93)；tree 50c4f9471512470fc18fa7794b7cc9044d858693；Git原始父链顺序 0ce432af55a9c0437b3dc62580aa5de353093927；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [0ce432af55a9](https://github.com/NAMEWTA/huhu/commit/0ce432af55a9c0437b3dc62580aa5de353093927) 的普通测试登记：tests/e2e/knowledge/attachment-viewer.spec.ts, tests/e2e/knowledge/attachments.spec.ts；登记不代表执行。
- 实际本机 remote-tracking feat/b10-stale-attachment-intents-20261225 → [9482cb2009bc83090b52035ec4801847c66eed67](https://github.com/NAMEWTA/huhu/commit/9482cb2009bc83090b52035ec4801847c66eed67)；tree 35d754b69267040af8ab7acc6a7ff82318248f52；Git原始父链顺序 c4279613bdb10402c253d94b9a7d2cbd6628bbfd；非 f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [c4279613bdb1](https://github.com/NAMEWTA/huhu/commit/c4279613bdb10402c253d94b9a7d2cbd6628bbfd) 的普通测试登记：plugins/notes/test/image-view.test.tsx；登记不代表执行。

## 已执行与未执行的真实入口
- [官方 Linux #483](https://github.com/NAMEWTA/huhu/actions/runs/51720414022)，QA 526486dd5745cb92e7d181973c7b38085b427cd8，真产品 f542，官方 incomplete，原件 SHA256 d15b6da2ecc35f58d3183fd08853a2c730bbb8708137b6015bc9c3f232a43b9d。下列真实 scoped 记录不等价整票：
  - unit-image-view：incomplete；total=23，passed=22，failed=1，skippedOrOther=0；plugins/notes/test/image-view.test.tsx（源码 SHA256 14cd094421ab0265960431c63e08c44c24740c2832f9345dc1a11dd44b58f289）；失败 ID f1342107ba20507d10bf77a9477c96b8c52e3f531a5534bdfde1fb9b9f0cba98，源行 525，类别 assertion。
  - unit-file-viewer-routing：passed；total=11，passed=11，failed=0，skippedOrOther=0；plugins/notes/test/file-viewer-routing.test.tsx（源码 SHA256 a4b77de22e3ef27c84f5adab7f3ca58fcc7a55e2968a625266f19a1db908d25e）。
  - browser-attachment-native-web：not run；原选择 1 项，实际0；knowledge/attachment-viewer.spec.ts（源码 SHA256 ccd34a914afbaee43bbb83eb497a6c1042c7c1233a47fc52cf15de2e13359848）。
  - browser-attachment-existing：not run；原选择 1 项，实际0；knowledge/attachments.spec.ts（源码 SHA256 9e1c98413ebee92b8cec49803c77cbe52c512654c3730de5e67fb5de5fb30f0c）。
  - browser-attachment-original-viewer：not run；原选择 1 项，实际0；workflows/viewers.spec.ts（源码 SHA256 af67dfc6809f5f0d95b269e4a5e3c38483a3a06340e881627d70a0ac125381e6）。

- [同源原正式诊断 #484](https://github.com/NAMEWTA/huhu/actions/runs/51721646134) QA 816e40e75c3bb4ab35723e950a014ce653c77762，同 f542，原件 SHA256 638866035cac7fa6332aa06bb0bb2ff0dbfeca26eb8f13beb1e838a8bdb295c3。unit-image-view 实际再次 22/23，1失败，0skip；原源行 525；类别 assertion；固定源码符号 open, expect, querySelectorAll。一切后续补片需新的真实运行。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：plugins/notes/test/image-view.test.tsx；viewers.spec.ts:750、48、172旧普通图片/TXT/PDF入口。
- 原后续缺口（历史记录，不替代已知新事实）：独立媒体 owner，补 attachment-viewer 原生/独立Web；不构造特殊防御复现。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-27 · 10:24 派遣目录、上传回执、看板与外部操作

[d84f7b3a4](../../2026-12-22-workbench-delivery-program/source/windows-journeys-d84f7b3a4.json)覆盖 TXT/PDF/HTML、超限及资源释放，[fc5c6590f](../../2026-12-22-workbench-delivery-program/source/windows-journeys-fc5c6590f.json)覆盖两端原图、焦点与在途换图。仍需核对同版换库、删除和解码失败重试。

## 2026-12-27 · 11:07 原生标题栏、崩溃恢复和检索停放

[新一轮图片组件](../../2026-12-22-workbench-delivery-program/source/windows-unit-views-806b95900.json) 50/50，核对原图读取、撤权、迟到结果和回收。原 TXT/JSON 实机首败记录仍保留。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

[窄屏信息和无预览操作](../../2026-12-22-workbench-delivery-program/source/windows-journeys-1c8b83d02.json)、[附件入口与文本预览](../../2026-12-22-workbench-delivery-program/source/windows-journeys-d84f7b3a4.json)、[原图与焦点](../../2026-12-22-workbench-delivery-program/source/windows-journeys-fc5c6590f.json)分别核对。新增[路由复验](../../2026-12-22-workbench-delivery-program/source/windows-unit-supplement-93e78b192.json) 9/9，另有 10 项未选。

## 2026-12-27 · 13:29 历史授权、附件重试和解包字节

[重试与解码首败](../../2026-12-22-workbench-delivery-program/source/windows-unit-boundary-4c5c5cf2e.json)后重新列出超限文件，保留原对话框和焦点。[初验](../../2026-12-22-workbench-delivery-program/source/windows-unit-33a3b7759.json)后又发现[停放与撤权](../../2026-12-22-workbench-delivery-program/source/windows-unit-boundary-33a3b7759.json)的旧请求可能重新打开。补验[路由 26、图片 51](../../2026-12-22-workbench-delivery-program/source/windows-unit-19bb9ec06.json)，[真实损坏 SVG、键盘重试、缩放与回焦](../../2026-12-22-workbench-delivery-program/source/windows-journeys-482d949e7.json)通过。 B06 的连续路径补验 PDF 与 HTML，PDF 首次就绪超时与复跑分别记录。

## 2026-12-27 · 14:34 图谱短窗、计划回焦和直达笔记实取

694d9a9aa 的[受邀 Web 用户与未知文件](../../2026-12-22-workbench-delivery-program/source/windows-journeys-694d9a9aa.json)复核撤权移除 Blob、重新授权时不挂载旧图片、无预览文件的属性。该回执中的首页超时单列在 A16，不计入图片验收。

## 2026-12-27 · 17:48 · 文件树抽屉菜单、界面职责和手册

[触控矩阵](../../2026-12-22-workbench-delivery-program/source/windows-vault-files-appearance-89b593d64.json)及[工作台旅程](../../2026-12-22-workbench-delivery-program/source/windows-journeys-89b593d64.json)通过。首败、测试修订和未覆盖组合见[B09 证据](09-batch-paths.md)。

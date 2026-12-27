# B07 · B07 在插件设置维护逐行忽略规则 · 验证进展（未签收）

原票：[同名任务](../tasks/07-display-ignore.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation missing（非当前已通过）。原要求：逐行显示规则、预览/保存/清空、移动跟随、10k+200只编译一次。
- 当前具体收口：冻结含有序matcher和普通偏好/字面路径移动；#483/484 matcher scope与偏好4项3过1红（line636），实际设置树未取得本轮真入口。后续叶进入5ebc不代表当前已过；配置/迁移/真实树仍待验证。

## 实际来源与分支边界
- 实际本机 remote-tracking feat/b07-display-ignore-ordered-rules-20261225 → [d10be1e0c83b639fa562197c404bd4e90afb7f5f](https://github.com/NAMEWTA/huhu/commit/d10be1e0c83b639fa562197c404bd4e90afb7f5f)；tree 5864418dd8cc615038b1587ec860538099716c50；Git原始父链顺序 3add51a41ff10ca05c246544bea69c41b0060c1c；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [3add51a41ff1](https://github.com/NAMEWTA/huhu/commit/3add51a41ff10ca05c246544bea69c41b0060c1c) 的普通测试登记：plugins/notes/test/display-literal-actions.test.ts；登记不代表执行。
- 实际本机 remote-tracking feat/b07-notes-settings-tree-20261225 → [07abef11627571325301fd075c380dd4dff42a6e](https://github.com/NAMEWTA/huhu/commit/07abef11627571325301fd075c380dd4dff42a6e)；tree b9aeaffcf3224f8bf11dc342e87ee136ce26f233；Git原始父链顺序 e9e286fda56e027377e660ccc0c676318898f69a；非 f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。

## 已执行与未执行的真实入口
- [官方 Linux #483](https://github.com/NAMEWTA/huhu/actions/runs/51720414022)，QA 526486dd5745cb92e7d181973c7b38085b427cd8，真产品 f542，官方 incomplete，原件 SHA256 d15b6da2ecc35f58d3183fd08853a2c730bbb8708137b6015bc9c3f232a43b9d。下列真实 scoped 记录不等价整票：
  - unit-display-ignore：passed；total=1，passed=1，failed=0，skippedOrOther=0；plugins/notes/test/display-ignore-ordinary-rules.test.ts（源码 SHA256 90a4570df7239e961939a75016440bb18d84a2adf6cf659c2b0ecfc201db3870）。
  - unit-display-ignore-preferences：incomplete；total=4，passed=3，failed=1，skippedOrOther=0；plugins/notes/test/service.test.ts（源码 SHA256 20b8a88888b665ca650c6bc2189cf63274e0cedbfdb6d8fc0ad14dcb0e7a94f4）；另 45 个原登记未选中/未执行；失败 ID f14202d39d7e2321d796a28642c896899047907ae244e99bfc83f2c865127534，源行 636，类别 other。

- [同源原正式诊断 #484](https://github.com/NAMEWTA/huhu/actions/runs/51721646134) QA 816e40e75c3bb4ab35723e950a014ce653c77762，同 f542，原件 SHA256 638866035cac7fa6332aa06bb0bb2ff0dbfeca26eb8f13beb1e838a8bdb295c3。unit-display-ignore-preferences 实际再次 3/4，1失败，0skip；原源行 636；类别 other；固定源码符号 expect, setDisplayRules, rejects, toThrow。一切后续补片需新的真实运行。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：plugins/notes/test/service.test.ts；tests/e2e/knowledge/journey.spec.ts:292为旧hiddenPaths旅程。
- 原后续缺口（历史记录，不替代已知新事实）：和B06共享树、B08视图，先确规范再同一真实窗口测试。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-26 · Windows 实机与故障复核

Windows eef63659a，独立桌面，tests/e2e/knowledge/agents-display-scope.spec.ts 的[组合 2](../../2026-12-22-workbench-delivery-program/source/windows-journeys-eef63659a.json) 通过。之前 c3f2d73f2 的反例确认草稿已写、原件不变，返回时却出现恢复按钮。90e1a5460 对仍挂载的技能编辑器保留编辑状态，离开时仍交付草稿。逐次核验隐藏、暂显、撤回暂显、清空和保存，含随包字节、原主体工具集合和受限检索。另有[定向单测](../../2026-12-22-workbench-delivery-program/source/windows-unit-25e453fa3.json) 覆盖隔离 Git 对照、10000 项的 200 行规则单实例匹配及授权边界。合成投影匹配不代表真实 10000 文件宿主的延时。

## 2026-12-26 · Windows 目录规模、跨页撤销和入口回归

[Windows 真实目录](../../2026-12-22-workbench-delivery-program/source/windows-journeys-cae23bc33.json) 初版实测按 5 页各 2000 个普通文件核对全树路径，200 行规则与独立 Git 结果一致。展开、保存、刷新、重开、清空分别 10000、5200、5200、5200、10000 项，整个观察窗口的峰值挂载行为 41、40、40、40、41。时长含 Playwright 检查，单轮不作 p95。刷新相同内容无法排除沿用旧树，d79524125 已补末页中断及手动恢复，待复测。

## 2026-12-26 · Windows 双宿主构建 cad96c923 与首败记录

[首次失败](../../2026-12-22-workbench-delivery-program/source/windows-display-failure-cad96c923.json) cad96c923 桌面，一万文件、200 条规则，初次五页成功。保存返回时有六次请求，第一条 net::ERR_ABORTED，另一条重复首查，第六条在断言时尚未结束。保留失败，未通过的后续末页注入、重试和重开须重跑。初步定位保存后的无路径结构通知和显示规则回填两次触发。原始回执与失效不得省略。

## 2026-12-26 · 实际百页、目录中断与长文保存复核 9bec8ab27

[单测](../../2026-12-22-workbench-delivery-program/source/windows-unit-9bec8ab27.json) 两次各 3 败后，合入 46ab3919e 的三文件复测 46/46。[实机附件](../../2026-12-22-workbench-delivery-program/source/windows-journeys-9bec8ab27.json) 证实设置回来只发五次，展开、保存、刷新、末页中断、再试、重启和清空均核对全序。原断言通过，但中断时真实列表 5200，aria-description 写 10000。已加强原断言并检查根目录失败、子树排队、父子混合刷新及撤权。未以原脚本通过签收。

## 2026-12-26 · 正文写权限、首开样式与故障回读 af29cfd2e

[Windows 分段验证](../../2026-12-22-workbench-delivery-program/source/windows-unit-af29cfd2e.json)。3b3038f3a 保留展开目录的直系计数和子目录边，成功子树按最新列表计算。末页失败、根失败与父子部分成功均有旧实现失败证据，资源树事件 21/21。612322e11 对两份有意变更的文件更新回放补丁，1594 和 13 文件均逐字节吻合固定来源。待实机五页和故障计数。

## 2026-12-26 · 独立桌面与 L3 逐项回读 af29cfd2e

[Windows 实机 w30-tree](../../2026-12-22-workbench-delivery-program/source/windows-journeys-af29cfd2e.json) 200 行规则、一万真实文件、五页每页 2000。按路径逐行扫描并核对计数，打开 10000、保存 5200、刷新 5200、末页受阻保留 5200 及错误说明、重试 10000、重启 5200、清空 10000。最多挂载 41 行。此轮为功能测试，30 次热操作成本另验。

## 2026-12-26 · 显示规则实测成本 af29cfd2e

[Windows 一万文件成本](../../2026-12-22-workbench-delivery-program/source/windows-display-cost-af29cfd2e.json)，真实独立桌面，HUHU_DISPLAY_RULE_PERF=1，单 worker 执行 tests/e2e/knowledge/display-rule-scale-cost.spec.ts。操作从点击保存计到回到知识库、展开目录计数和前两项一致且首行可命中。首次保存/清空 613.2/522.9 ms，预热各一次单列，热操作各 30 成、0 败、0 超时、0 跳过。保存 p50/p95 为 517.8/682.8 ms，清空为 442.0/895.2 ms。取升序第 15/29 个。两组最长帧间隔 131.2 和 53.5 ms。每次另查五页、逐窗核对全部路径和磁盘偏好，最多同时挂载 41 行。文件和 Git 可见路径摘要前后一致。

## 2026-12-27 · 10:24 派遣目录、上传回执、看板与外部操作

[大树与规则](../../2026-12-22-workbench-delivery-program/source/windows-journeys-af29cfd2e.json)对应当时的一万项两百行。外部目录删除传入授权的实际类型，但旧实现只找带尾斜线的目录写法，导致 /out 仍生效且版本未变。移除首行还会使后行字面 BOM 变成文件头。[三个反例与复验](../../2026-12-22-workbench-delivery-program/source/windows-unit-5156453d2.json)。e4ce76f75 区分文件、链接和目录，保留否定、同前缀、通配和字面行首。纯函数 4/4，服务层筛选 5/5，另 45 项未选。

## 2026-12-27 · 10:41 样式清理、审批与书签、图谱边界

[首次与重跑](../../2026-12-22-workbench-delivery-program/source/windows-journeys-549f95498.json)均在 journey.spec.ts 第 592 行失败。树已显示 B07-renamed.TMP，偏好仍为 /B07-case.TMP。需同时确认物理改名、规则、隐藏和恢复。

## 2026-12-27 · 11:07 原生标题栏、崩溃恢复和检索停放

ed2f483ed 对照树内部先投影、后端先写入显示规则再改名。保留原断言，先核对真实新路径、旧文件消失和原字节，再读偏好、暂显、隐藏、恢复和清空。[c92bc4939](../../2026-12-22-workbench-delivery-program/source/windows-journeys-c92bc4939.json)首次复验与[806b95900](../../2026-12-22-workbench-delivery-program/source/windows-journeys-806b95900.json)重建后复验均通过，另有[资源树、规则设置与编译](../../2026-12-22-workbench-delivery-program/source/windows-unit-views-806b95900.json) 39/39。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

[真实树](../../2026-12-22-workbench-delivery-program/source/windows-journeys-af29cfd2e.json)与[规则及视图](../../2026-12-22-workbench-delivery-program/source/windows-unit-views-806b95900.json)核对万条路径、编译次数与树计数。移动、暂显、保存重开另见既有实机记录。[在 93e78b192 仅追加测试](../../2026-12-22-workbench-delivery-program/source/windows-unit-boundary-93e78b192.json)后 4 项全败，默认同步和数据包可带入显示规则。

## 2026-12-27 · 12:48 树返回、历史分页与受阻回执

db7952547 排除 .huhu/notes/ui-preferences.json 进入应用暂存、差异、同步及数据包。外部已暂存时明确处理，不改系统 Git 忽略和历史，不删除本地文件。[正常路径及回归](../../2026-12-22-workbench-delivery-program/source/windows-unit-f5984a5e6.json)。[同名目录反例 3 败](../../2026-12-22-workbench-delivery-program/source/windows-unit-boundary-ea1aabcba.json)后，797e36382 同时保留路径本身和后代，邻接普通路径和 SSH 凭证仍可同步。[数据包 62/62、B07 同步 4/4](../../2026-12-22-workbench-delivery-program/source/windows-unit-1ea5c16e5.json)。

## 2026-12-27 · 13:29 历史授权、附件重试和解包字节

[实际规则与万项目录](../../2026-12-22-workbench-delivery-program/source/windows-journeys-calendar-fa82b337f.json)各 1/1，覆盖反选、移动、冲突、暂显与清空。[外部主体及只读库](../../2026-12-22-workbench-delivery-program/source/windows-unit-52290eca1.json) 3 过，拒绝伪造、越界和无权路径，原文与版本不变。应用 Git、默认同步与包排除本地树偏好，不改用户仓库已有外部 Git 文件。完整操作旅程的旧根目录断言见 B06。 [原标签、搜索、双链、重启](../../2026-12-22-workbench-delivery-program/source/windows-journeys-1558a7300.json)及[隐藏后引用与保存](../../2026-12-22-workbench-delivery-program/source/windows-journeys-reading-1558a7300.json)通过。

## 2026-12-27 · 17:48 · 文件树抽屉菜单、界面职责和手册

[触控矩阵](../../2026-12-22-workbench-delivery-program/source/windows-vault-files-appearance-89b593d64.json)及[工作台旅程](../../2026-12-22-workbench-delivery-program/source/windows-journeys-89b593d64.json)通过。首败、测试修订和未覆盖组合见[B09 证据](09-batch-paths.md)。

# B09 · B09 复制整个选区并定位原件 · 验证进展（未签收）

## 2026-12-29 · 矮窗笔记抽屉与桌面长名称

`cc94288d2`，产物 `7a0fc76b7`。Windows x64 D 盘独立桌面，`pnpm e2e tests/e2e/knowledge/explorer-keyboard.spec.ts -g "B09 五项路径复制|A06 行内" --workers=1`。`w723-locate` 1 过 1 失败，桌面默认最低高度 600。`w727-locate` 1 过 1 失败，窗口收窄后侧栏改为笔记列表抽屉，继续找旧树失败。`q728-write` 收集前发现测试声明多一个调用前缀，已去掉。

`w729-locate` 独立运行 1000 × 720 与 820 × 568 两条完整路径，加 A06 菜单共 3 过、0 失败、0 跳过。矮窗仅在测试进程临时调整最小尺寸，按实际尺寸打开抽屉再选择。165 个合成文件与父子项跨虚拟滚动区域五选。相对路径、完整路径各写一次，长中文锚点右键和 Shift+F10 均保留完整名称，实际截断、提示、方向键、焦点和菜单边界通过。Enter 只向系统发出一次锚点定位，随后核对选区外单项及拒绝后副作用。未单独证明 Esc 自动回焦或菜单本身发生纵向滚动。格式、lint、根测试类型检查通过。日志 SHA-256 `acb003065e31051fd2089f9b7545b1396f5893b015e8e5c477fefb2ffaa7395f`。

## 2026-12-29 · 多选定位的名称与实际目标

`q654-menu-red` 暴露原固定文案不能区分选区内锚点和选区外单项。`76fdda92d` 在菜单打开时保留定位范围，文案包含当次文件名。长名称可截断并保留全文提示，系统定位和复制走原来的权限复核路径。[构建和单测](07-display-ignore.md)使用同一份差异。

Windows D 盘独立桌面，`85bce091e` 加该 11 个文件差异，Playwright 单 worker。`w657-anchor` 的 `explorer-keyboard.spec.ts -g "B09 五项路径复制|B09 Web 无可信宿主根"`，2/2。桌面核对复制内容、锚点标题、选区内和选区外实际系统定位参数。受邀 Web 没有系统定位或完整路径入口，撤回授权后整批复制未发生。`w658-scale` 跨五页选区 1/1。`w658-view` 的 `vault-files-appearance.spec.ts` 1/1，受邀 Web 八组外观下触控、多选、规则、标签和附件均回读，原文件和规则未改变。未单独度量桌面超长文件名的截断与矮窗口滚动。

定位与 Web 外观日志 SHA-256 分别为 `011c054a1a17a1fb85b397a530df4853db8096121fd65b70fd4e90e18cc6a9f9` 和 `2db7feacb1e094adf6b123761b8c9ba1b4b15101000d0d52ab983472f3595641`。

## 2026-12-29 · 整批套件分项回读

Windows x64，`c9c7952d4`，`final488-e2e`，独立桌面和无头浏览器，Playwright 单 worker。`explorer-keyboard.spec.ts` 第 223、224、226 项通过。实际跨虚拟视口的父子五项、复制与锚点定位，Web 无可信宿主根时只列相对路径与回查中撤权拒绝，及稳定中段点击诊断分别有结果。相邻第 222、225 项覆盖触控标签、授权技能目录与移动后整批拒绝。不能以配对诊断代替跨视口用例。本轮其他失败和后续修改见[批次接续](../../2026-12-22-workbench-delivery-program/handoff.md)。

## 2026-12-28 · 文件树真实操作

`a61ed78b0`。Windows 独立桌面和无头 Web。w464-tree 12/12，w464-journey 3/3，0 重试。覆盖跨可视区多选、锚点、五项复制、撤权与系统定位边界。命令和两份运行结果摘要见 [A14](../../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md)。授权矩阵和同候选组合按原票继续核对。

## 2026-12-28 · 五页之间的选择

`75c7f1b82` 的 w385-rules 核对万文件下的跨页父子五选。完整输入、命令和重试后回读见 [B07](07-display-ignore.md)。

## 2026-12-28 · 跨虚拟视口复制

Windows 独立桌面 `75c7f1b82`，命令、筛选、计数和原件摘要见[组合旅程复核](../../2026-12-22-workbench-delivery-program/evidence.md#组合旅程复核)。w385-paths 五项父子选区、键盘与右键一次写入、定位和拒绝通过。独立 Web 无可信主机路径时只复制相对路径，选区回查中撤权拒绝整批。移走一项后也拒绝整批。w385-looks 另验八组触控。

原票：[同名任务](../tasks/09-batch-paths.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation missing（非当前已通过）。原要求：五项跨视口选区复制，锚点目录定位不启动文件，普通无权限/失败不假成功。
- 当前具体收口：冻结含授权整选五项路径复制及定位；tree path actions和native队列选定scope通过，真实桌面及独立Web入口未运行。后续需一次写、父子保留、正确相对/绝对与失权反馈；不写真实用户剪贴板。

## 实际来源与分支边界
- 实际本机 remote-tracking feat/b09-selected-path-menu-20261225 → [b790b2f81246d1601bbc89ca7f7dc0f9e717d59d](https://github.com/NAMEWTA/huhu/commit/b790b2f81246d1601bbc89ca7f7dc0f9e717d59d)；tree aba7e65b0405565c94de251ea73fb4e9993c31c1；Git原始父链顺序 b54dd2a38516d9527c569313b2073c5eedabe26f；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [b54dd2a38516](https://github.com/NAMEWTA/huhu/commit/b54dd2a38516d9527c569313b2073c5eedabe26f) 的普通测试登记：apps/desktop/test/clipboard-ipc.test.ts, plugins/notes/test/tree-path-actions.test.ts, tests/e2e/knowledge/explorer-keyboard.spec.ts；登记不代表执行。

## 已执行与未执行的真实入口
- [官方 Linux #483](https://github.com/NAMEWTA/huhu/actions/runs/51720414022)，QA 526486dd5745cb92e7d181973c7b38085b427cd8，真产品 f542，官方 incomplete，原件 SHA256 d15b6da2ecc35f58d3183fd08853a2c730bbb8708137b6015bc9c3f232a43b9d。下列真实 scoped 记录不等价整票：
  - unit-tree-path-actions：passed；total=2，passed=2，failed=0，skippedOrOther=0；plugins/notes/test/tree-path-actions.test.ts（源码 SHA256 7b7085b36d8b06ef3273f58cd3ab5cf5cca4611d7b55e77f555173d3fae134d5）。
  - unit-clipboard-queue：passed；total=1，passed=1，failed=0，skippedOrOther=0；apps/desktop/test/clipboard-ipc.test.ts（源码 SHA256 f1bd027323ea174a24b3e3d1c41f4857e5e35471eff00d93bc7a7867845c29ac）；另 3 个原登记未选中/未执行。
  - browser-tree-desktop-paths：not run；原选择 1 项，实际0；knowledge/explorer-keyboard.spec.ts（源码 SHA256 f1e1ce9e4bf2f06f0f0bed147a6f5e74c0494780c2d8635b64203b41601d91fc）。
  - browser-tree-web-paths：not run；原选择 1 项，实际0；knowledge/explorer-keyboard.spec.ts（源码 SHA256 f1e1ce9e4bf2f06f0f0bed147a6f5e74c0494780c2d8635b64203b41601d91fc）。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：packages/editor/test/file-tree-feedback.test.tsx；explorer-keyboard原普通入口。
- 原后续缺口（历史记录，不替代已知新事实）：同 Notes tree owner+host adapter 普通路径回读，Web只相对。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-27 · 10:24 派遣目录、上传回执、看板与外部操作

d84f7b3a4覆盖定位、Web 与拒绝，两个首败在 bed9c957b复验。仍需检查换库撤权、触控、取消删除与页签入口。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

跨屏五项、锚点、原目录与父子同选和批量失败保留选区语义。93e78b192 路径动作 3/3。

## 2026-12-27 · 12:48 树返回、历史分页与受阻回执

修复虚拟树节点后跨屏选择、同选父子、拒绝剪贴板、真实 Web、根技能目录和中段控制键通过，仍需核对在途换库、多选删除与单项标签。

## 2026-12-27 · 13:29 历史授权、附件重试和解包字节

撤权与剪贴板首败后分开检查相对与绝对路径授权，第一轮复验。定位撤权后，核对每次调用所属会话，树 39 过。首次真实批选有就绪超时和滚动偏差。原版复验覆盖触控、单标签、批删取消和确认。滚动现场显示按下前滚动还未结束。5277c7359 在虚拟列表停止后取起点，4/4。

## 2026-12-27 · 14:34 图谱短窗、计划回焦和直达笔记实取

bb108dedc 定向检查及跨页复制与定位通过。482d949e7 构建，10000 文件、200 条规则，跨五页乱序选四个子项及父目录，分别核对相对路径和完整路径。选区外右键仅定位锚点，原文件和显示规则未变。真实 IPC 到宿主边界截获，未操作用户剪贴板或打开目录。

## 2026-12-27 · 16:23 · 工作区和推送回查、目录撤权与实包看板

桌面和受邀 Web 2/2。五项选区内、选区外行分别右键定位，每次仅一项目标。Web 截住实际目录回查后撤回一项授权，释放旧成功响应时整批复制失败，无新增剪贴板写入和成功提示。授权恢复后原受限项未选中，重选才复制两项。沿用截获的宿主定位与剪贴板接口。

## 2026-12-27 · 17:48 · 文件树抽屉菜单、界面职责和手册

Windows 探测在 320×568 受邀 Web 上超时。区分已展开抽屉与打开按钮，区分同名前缀点目录的引擎授权和界面隐藏后复测。键盘唤出的“复制路径”菜单挂在原生抽屉外，画面有矩形，中心命中的却是抽屉内元素。2063c530e 经 191269eb4 合入，文件树把本树作用域节点提供给菜单和子菜单。宽窗保留公共浮层。定向单测 13/13 及构建、类型、宽屏选区通过。

修后窄屏第一组菜单与子菜单可用，第二组长目录可见性报告 0.9856。比较观察器和元素矩形后，18px 三组父级与行起点在同一小数坐标，观察器仅将行顶取整，顶边差 0.375px。8ebe00814 经 89b593d64 合入，保留 99% 断言，只有树行与父级实际齐顶、可见区上界等于行顶、观察器按整像素取整且仅顶边至多半像素差时按真实矩形核对。脚本检查、重跑及八组实测通过。逐组核对点目录授权、规则草稿取消与暂显、长标签滚动、键盘菜单、目录与子项选区、原图、无预览、焦点、存量文件和规则。多选用修饰键，剪贴板只截获本页写入。未覆盖纯触摸建立选区、系统剪贴板和 200% 缩放。

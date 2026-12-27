# A18 · 18 命令面板 Q2-A、通知灵动岛手势修正与 12 类裁剪微动效及 Wave 3 视觉实机复核 · 验证进展（未签收）

原票：[同名任务](../tasks/18-command-palette-q2a-dynamic-island-and-motion.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation incomplete（非当前已通过）。原要求：四前缀CommandPalette，通知抽屉真实手势、减少动效12类、E3。
- 当前具体收口：f542 含实际动态岛顶层把手实现，#483 两个原选择 Grip 单测通过，只说明54px把手、实际胶囊边界；其余原型视觉/菜单/焦点/宿主与E3不签。新菜单 dialog 叶见后续5ebc祖先。

## 实际来源与分支边界
- 实际本机 remote-tracking fix/a18-island-handle-and-origin-20261225 → [7ea8d639f024b8ac2bee7c3bb7dc46bb88207eac](https://github.com/NAMEWTA/huhu/commit/7ea8d639f024b8ac2bee7c3bb7dc46bb88207eac)；tree 5adc60cabe22798d513149577340330ed39b7a5c；Git原始父链顺序 786ca3fb78b6d896b6bfad941f4728aa1c050ddd；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [786ca3fb78b6](https://github.com/NAMEWTA/huhu/commit/786ca3fb78b6d896b6bfad941f4728aa1c050ddd) 的普通测试登记：packages/ui/test/slide-drawer.test.tsx；登记不代表执行。
- 实际本机 remote-tracking fix/a18-menu-dialog-dispatch-20261225 → [482d294c559abac364b8a6398883b223d47e2ef3](https://github.com/NAMEWTA/huhu/commit/482d294c559abac364b8a6398883b223d47e2ef3)；tree 0e366df98946be93adf0fce45532834fa5d419ff；Git原始父链顺序 a0a52eea445a15b802e59823b6a918aad5ec1e82；非 f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [a0a52eea445a](https://github.com/NAMEWTA/huhu/commit/a0a52eea445a15b802e59823b6a918aad5ec1e82) 的普通测试登记：packages/ui/test/anchored-popover.test.tsx, packages/ui/test/dialog-motion.test.tsx；登记不代表执行。

## 已执行与未执行的真实入口
- [官方 Linux #483](https://github.com/NAMEWTA/huhu/actions/runs/51720414022)，QA 526486dd5745cb92e7d181973c7b38085b427cd8，真产品 f542，官方 incomplete，原件 SHA256 d15b6da2ecc35f58d3183fd08853a2c730bbb8708137b6015bc9c3f232a43b9d。下列真实 scoped 记录不等价整票：
  - unit-drawer-grip：passed；total=2，passed=2，failed=0，skippedOrOther=0；packages/ui/test/slide-drawer.test.tsx（源码 SHA256 109dd58973e03bdd5ad88f13f725e6446686f841454db48a89410b5857f50cb2）；另 19 个原登记未选中/未执行。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：packages/workbench/test/command-palette-search.test.tsx；现有motion-perf及原通知/command普通入口。
- 原后续缺口（历史记录，不替代已知新事实）：先补入口与真实交互，之后单次 E3；与B08工具栏共享。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-27 · Windows 进程恢复、来源和界面复验

`0690ece67` [真实交互](../../2026-12-22-workbench-delivery-program/source/windows-journeys-0690ece67.json) 7/7，含桌面和触控 Web 的命令定位、通知手势与刷新、减动设置和任务提示。见[主题、弹层和动效](../../2026-12-22-workbench-delivery-program/source/windows-wave3-0690ece67.json) 10 文件合计 234/234。

## 2026-12-27 · 11:07 原生标题栏、崩溃恢复和检索停放

[命令与通知](../../2026-12-22-workbench-delivery-program/source/windows-unit-views-806b95900.json)检索 24、快捷键 2、通知意图 3 项通过。比对[双端 375px 实机与桌面](../../2026-12-22-workbench-delivery-program/source/windows-journeys-0690ece67.json)和[本轮通知及降动效](../../2026-12-22-workbench-delivery-program/source/windows-journeys-806b95900.json) 4 项。E3 单轮 88/40 ms 仍超过原目标。

## 2026-12-27 · 11:31 计划导航、文档时间线与双仓库回程

四前缀、输入法、旧响应和撤权由[面板定向](../../2026-12-22-workbench-delivery-program/source/windows-unit-views-806b95900.json)覆盖。另核对[双端实际输入](../../2026-12-22-workbench-delivery-program/source/windows-journeys-0690ece67.json)、[IME 与焦点](../../2026-12-22-workbench-delivery-program/source/windows-journeys-62aff085f.json)、[邮件输入与离开后让位](../../2026-12-22-workbench-delivery-program/source/windows-journeys-830360898.json)。保留动效与性能独立结论。

## 2026-12-27 · 18:09 · 末行提醒、编辑器回焦和批注路由

b8f099d28 经 5c00656c8 合入。连接、路径和会话代次隔离回调，菜单与弹窗改用已提交的动作，保留原文、撤权、选区和端口。旧实现中菜单切到弹窗再关闭，子树渲染四次，挂起草稿也会拿到新回调。[单测与构建](../../2026-12-22-workbench-delivery-program/source/windows-unit-5c00656c8.json)10/10。Windows [首轮实机](../../2026-12-22-workbench-delivery-program/source/windows-journeys-5c00656c8.json)文件树八组通过，三条笔记旅程两过一败。新建后可编辑的正文未获焦点。独立审查还发现重命名挂起时旧批注提前指向新文件。[回归与焦点时序](../../2026-12-22-workbench-delivery-program/source/windows-editor-boundary-5c00656c8.json)保留了两类反例。

[双端固定轮次](../../2026-12-22-workbench-delivery-program/source/windows-e13-5c00656c8.json)与[d3ba3add8](../../2026-12-22-workbench-delivery-program/source/windows-e13-d3ba3add8.json)探针摘要相同。Windows 独立桌面，忙机，电源和刷新率未知。桌面和 Web 每端一轮、16 步、23 次可信输入，全成功。首次反馈超过 16 ms 的步骤分别有 11 和 7 个，打开编辑器分别 296.6 和 383.6 ms，菜单转弹窗 34.9 和 32.6 ms。单轮 INP 为 96 和 40 ms，均超过 35 ms。样本不能证明提速或整轮 p95 达标，后续修复未计入这次测量。

三次请求均早于原生弹窗解除模态，早了 90、108 和 55 ms。44a06c05a 经 bee0697fb 合入，等 open 移除并确认正文获得焦点。新建操作检查实际表单关闭，保留正文焦点断言。[10 项通过，行数 859 超过 856](../../2026-12-22-workbench-delivery-program/source/windows-unit-bee0697fb.json)。981d7e0bc 经 b21f263db 合入，批注、页面和文档列表使用同一批已提交路径和保存回调。[单测 7 过 1 败](../../2026-12-22-workbench-delivery-program/source/windows-unit-b21f263db.json)，挂起期路径已正确，测试尚未等到 React 恢复新稿。6f7bd658f 经 ccebc2cfd 合入，等待渲染及恢复，聚焦和取消观察放入现有新建操作模块。[18 项、行数、类型与双构建](../../2026-12-22-workbench-delivery-program/source/windows-unit-ccebc2cfd.json)通过。[Windows 独立桌面](../../2026-12-22-workbench-delivery-program/source/windows-journeys-ccebc2cfd.json)新建、撤销、菜单、批注、只读、切库等 10/10。[原时序复测](../../2026-12-22-workbench-delivery-program/source/windows-editor-focus-ccebc2cfd.json)3/3，均在解除模态后请求正文焦点。

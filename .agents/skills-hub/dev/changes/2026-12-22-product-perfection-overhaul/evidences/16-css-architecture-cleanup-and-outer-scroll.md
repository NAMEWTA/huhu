# A16 · 16 CSS 零债务拆解、活重复/死类核实收敛与 1920px 外缘滚动修复 · 验证进展（未签收）

## 2026-12-26 Windows 定向复验 · d84f7b3a44f833b7e6be5757fed1ef92dd63831c

Windows 独立桌面运行 tests/e2e/workflows/css-cascade-ownership.spec.ts 与 workbench-outer-scroll.spec.ts。13 个断点的页头、外壳、存储与笔记样式夹具和双端设置、健康外缘滚动均通过。前一组为 CSS 夹具，后一组为桌面和 Web 工作台，保留 16 组视口、区域尺寸、滚动与恢复数据。[原始测量](../../2026-12-22-workbench-delivery-program/source/windows-a15-a16-d84f7b3a4.json)。图形样式输出归属仍有 A14 的重复来源待复跑。

原票：[同名任务](../tasks/16-css-architecture-cleanup-and-outer-scroll.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation missing（非当前已通过）。原要求：shell及7混杂CSS拆解、27旧重叠逐项复核、真实1920右外缘滚动。
- 当前具体收口：f542 已含组件 CSS ownership 与 settings/health outer-scroll 候选；#483 真实外缘滚动入口未运行（两构建前置失败）。勿以 A14 首屏字节或 A15 单测替代 A16 文件拆解及真实两宿滚动；需原1920、窄宽、真实滚动容器及动态 CSS 守恒。

## 实际来源与分支边界
- 实际本机 remote-tracking fix/a16-component-css-ownership-20261225 → [76eb8143c140edcd6b2420e74937dff6c34211ff](https://github.com/NAMEWTA/huhu/commit/76eb8143c140edcd6b2420e74937dff6c34211ff)；tree 8e252e38d565bd2799414d61a587b24bc32a2ce6；Git原始父链顺序 f28a9dac725657835d992001fc790e4da67b0e54；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [76eb8143c140](https://github.com/NAMEWTA/huhu/commit/76eb8143c140edcd6b2420e74937dff6c34211ff) 的普通测试登记：apps/desktop/test/retired-renderer-css.test.ts, packages/ui/test/theme.test.ts；登记不代表执行。
  - 叶/直接前置提交 [f28a9dac7256](https://github.com/NAMEWTA/huhu/commit/f28a9dac725657835d992001fc790e4da67b0e54) 的普通测试登记：packages/ui/test/style-sheet-architecture.test.ts；登记不代表执行。
- 实际本机 remote-tracking fix/a16-settings-health-outer-scroll-20261225 → [97c2e86f20fdb7c19f10428f3116757d3d231482](https://github.com/NAMEWTA/huhu/commit/97c2e86f20fdb7c19f10428f3116757d3d231482)；tree 7d238e0a8a936312060e21fe701a1b0673b0c733；Git原始父链顺序 3f09a76731a70375f250dd25d3a86ff5b64cc0d6；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [3f09a76731a7](https://github.com/NAMEWTA/huhu/commit/3f09a76731a70375f250dd25d3a86ff5b64cc0d6) 的普通测试登记：tests/e2e/workflows/storage-layout.spec.ts, tests/e2e/workflows/workbench-baseline.spec.ts, tests/e2e/workflows/workbench-outer-scroll.spec.ts；登记不代表执行。

## 已执行与未执行的真实入口
- [官方 Linux #483](https://github.com/NAMEWTA/huhu/actions/runs/51720414022)，QA 526486dd5745cb92e7d181973c7b38085b427cd8，真产品 f542，官方 incomplete，原件 SHA256 d15b6da2ecc35f58d3183fd08853a2c730bbb8708137b6015bc9c3f232a43b9d。下列真实 scoped 记录不等价整票：
  - browser-outer-scroll：not run；原选择 1 项，实际0；workflows/workbench-outer-scroll.spec.ts（源码 SHA256 8fec1503584e6c14e57d5f42281ce9bca6fd4a60bdbda3c9f3e13be8bb6c3d15）。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：shell/shell.css、7 `*-etc.css`、scripts/check-css-{classes,duplicates}.mjs、设置及健康真实入口。
- 原后续缺口（历史记录，不替代已知新事实）：先按所有权拆CSS、普通窄宽滚动实证；与A17依赖组，禁止盲删动态样式。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-26 · Windows 目录规模、跨页撤销和入口回归

[本机门禁](../../2026-12-22-workbench-delivery-program/source/windows-unit-067bc9379.json) 首次发现日历日与圆形提交在基础和任务样式中各有一条重复。067bc9379 将最小尺寸放回任务控件，日历日保留 36px 下限并服从 44px 触控密度。重复 0/登记 0，类 1773、历史例外 55，归属登记 33，control-feedback 14/14。尚需双构建及真实粗指针复验。

## 2026-12-26 · Windows 双宿主构建 cad96c923 与首败记录

[Windows 复验](../../2026-12-22-workbench-delivery-program/source/windows-unit-cad96c923.json) 6 个文件 35 项通过，样式类与归属通过，重复 0。cad96c923 双宿主构建成功，桌面编辑器样式冲突 0，含 1920 和断点的真实层叠检查通过。[触控与按需入口](../../2026-12-22-workbench-delivery-program/source/windows-journeys-cad96c923.json) 限于实际运行场景，完整 UI09 另验。

## 2026-12-26 · 实际百页、目录中断与长文保存复核 9bec8ab27

[实机](../../2026-12-22-workbench-delivery-program/source/windows-journeys-9bec8ab27.json) 320 和 390 像素触控通过。Web、Electron 1280 初轮都在任务导航分隔条失败。起点 220，向左 28 得到下限 200，旧断言 192。待从真实默认值向右增加空间后再回拖复测，保留方向、命中、相邻和回读断言。

## 2026-12-26 · 正文写权限、首开样式与故障回读 af29cfd2e

[Windows 分段验证](../../2026-12-22-workbench-delivery-program/source/windows-unit-af29cfd2e.json)。33 个脚本和样式文件首检 3 处格式差异，校正后通过。258 个样式文件分层、1773 个类、归属与重复检查通过。触控和首用另测。

## 2026-12-26 · 独立桌面与 L3 逐项回读 af29cfd2e

[Windows 独立桌面](../../2026-12-22-workbench-delivery-program/source/windows-journeys-af29cfd2e.json) w30-touch 4/4。320 和 390 H5，1280 Web 和 Electron，粗指针边缘命中、相邻操作和键盘焦点通过。原分隔条失败在本轮复测通过。邮件控件仍受凭据宿主影响，未包含在内。

## 2026-12-26 · Windows 整合版 62aff085f

[壳层实机](../../2026-12-22-workbench-delivery-program/source/windows-journeys-62aff085f.json) w32-main 7 过 2 败。U02 与 U16 检查裁剪框的颜色，实得透明。源码和实际示例中背景画在内部 .shell-rail-track。复核常驻栏着色层是否覆盖可见范围，同时保持抽屉底色、对比度、焦点和主题断言。待原限复测。

## 2026-12-26 · Windows 实机与边界复验

部分。92d56b457 的两条功能栏绘制原失败已过，f02392ae8 两端首用及 CSS 套件通过。待候选几何与视觉全覆盖。 见[功能栏绘制](../../2026-12-22-workbench-delivery-program/source/windows-journeys-92d56b457.json)。

## 2026-12-27 · Windows 工作台定向复核

[三份清单与两端首用](../../2026-12-22-workbench-delivery-program/source/windows-journeys-02cae4bb5.json)不再合并计算正文和档案样式。另验真实加载失败；[单测](../../2026-12-22-workbench-delivery-program/source/windows-unit-b093ad7e6.json)覆盖原位重试与跨页要求。

## 2026-12-27 · 09:45 凭据迁移、派遣与界面验收

[样式检查](../../2026-12-22-workbench-delivery-program/source/windows-a12-a16-c516846b8.json) A/B/C 均 0，1762 类、50 历史豁免，250 份 CSS 有 1 项分层例外，33 项归属，现存及登记重复均 0。需逐条追溯原清单。[首败](../../2026-12-22-workbench-delivery-program/source/windows-journeys-c516846b8.json) Web 健康页 1920×360 在 Home 后仍距顶部 201px，可滚 565px。原断言在 PageDown 首次非零时即发 Home。[原限复跑](../../2026-12-22-workbench-delivery-program/source/windows-outer-scroll-f6c15c09b.json)通过。c00dbd3db 逐键等原生 scrollend，检查最终偏移与焦点，未强制滚动或放宽超时。[复跑](../../2026-12-22-workbench-delivery-program/source/windows-journeys-f6c15c09b.json)使用 c516846b8 构建与 f6c15c09b 测试，两端设置和健康页由 1920×1080 经矮窗、窄屏再恢复，两轮各 16/16，外缘偏差限 1px。每轮 8 个可滚动场景均下移后回到 0。

## 2026-12-27 · 10:41 样式清理、审批与书签、图谱边界

[逐项核对](../../2026-12-22-workbench-delivery-program/source/windows-css-audit-549f95498.json)确认历史 27 项移除位置与拆分路径。[清理前](../../2026-12-22-workbench-delivery-program/source/windows-journeys-87ba06ff3.json)实际备份出入和完成任务使用现行样式。清理后 [17 项与前缀、层次](../../2026-12-22-workbench-delivery-program/source/windows-unit-549f95498.json)通过，1757 类、24 项使用中的豁免。[清理后](../../2026-12-22-workbench-delivery-program/source/windows-journeys-549f95498.json)样式 5/5 含 OK 编辑器和减动 Toast。断点构造 DOM 核对与实际工作台分别计，仍需逐项确认所有历史候选的实际使用。

## 2026-12-27 · 12:48 树返回、历史分页与受阻回执

[旧布局 AST 反例](../../2026-12-22-workbench-delivery-program/source/windows-unit-boundary-f5984a5e6.json)发现阅读、源文和分栏的旧选择器。f36f66a0d 同步删除 5 份笔记样式及导航无主规则，保留现役容器、焦点和 testid。[AST 2/2 与 CSS 检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-1ea5c16e5.json)通过，检查仍报告 24 条已登记历史例外。[双构建](../../2026-12-22-workbench-delivery-program/source/windows-unit-fa82b337f.json)后，[13 个断点及字号组合、真实长文稿三种模式](../../2026-12-22-workbench-delivery-program/source/windows-journeys-fa82b337f.json) 2/2，检查滚动、焦点与原文。未据此签收所有重复规则。

## 2026-12-27 · 13:29 历史授权、附件重试和解包字节

[断点、实际三种编辑模式与首页样式分块复查](../../2026-12-22-workbench-delivery-program/source/windows-journeys-reading-1558a7300.json) 4/4。使用 482d949e7 构建，测试 1558a7300。仍需对齐逐项渲染证据。

## 2026-12-27 · 14:34 图谱短窗、计划回焦和直达笔记实取

[旧标记反例](../../2026-12-22-workbench-delivery-program/source/windows-unit-boundary-480551510.json)后逐项查对[27 处冲突和豁免](../../2026-12-22-workbench-delivery-program/source/windows-css-map-694d9a9aa.json)。17 处保留在用行为，10 处已退役，清除 11 个无用豁免。694d9a9aa 的[结构测试、CSS 门禁和两端构建](../../2026-12-22-workbench-delivery-program/source/windows-unit-694d9a9aa.json)通过。[桌面和 Web](../../2026-12-22-workbench-delivery-program/source/windows-journeys-694d9a9aa.json)首轮 8 过 1 超时，[重跑](../../2026-12-22-workbench-delivery-program/source/windows-journeys-repeat-694d9a9aa.json)在习惯检查处超时，[再跑](../../2026-12-22-workbench-delivery-program/source/windows-journeys-69e4d81a6.json)在启动时超时。保持 694d9a9aa 构建、原断言与时限，仅换系统临时目录，[同场景通过](../../2026-12-22-workbench-delivery-program/source/windows-journeys-system-temp-69e4d81a6.json)。未断言慢因。通知点击另见 B12。

## 2026-12-27 · 15:45 · 桌面包原生文件监听、编辑器样式重放与项目历史撤权

[生成器和来源检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-6741545b7.json)与[独立重放](../../2026-12-22-workbench-delivery-program/source/windows-unit-db65c20b0.json)。保留运行时生成的画布和批注选择样式。第一次测试发现独立重放环境没有 postcss、作用域包装使断言不匹配，清单亦待刷新。按固定源摘要校验后还有一处未挂载布局。4cd5e8bc0 删除余下 45 行，按实际选择器核对。 [构建、CSS 2/2、归属 4/4 与来源检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-dde45812b.json)通过。

## 2026-12-27 · 17:48 · 文件树抽屉菜单、界面职责和手册

[首个职责检查](../../2026-12-22-workbench-delivery-program/source/windows-control-style-boundary-66d7925e9.json)在 66d7925e9 报出 15 处，覆盖 6 类功能。103a24c50 上仅覆盖[突出开关反例](../../2026-12-22-workbench-delivery-program/source/windows-unit-boundary-prominent-103a24c50.json)失败，36cbac135 经 dfe301542 合入。进度环、锁梁动效、突出开关 44px 点击区与已确认状态动画、可变字重按钮、截断徽标交由共享控件处理。删除插件中心局部封装和覆盖样式，账本金额复用容器数字等宽设置。

[本地单测和检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-dfe301542.json)共 7 个文件、39 项通过，保险箱只选 2 项，另 99 项未选。职责、分层、归属、类名、重复、改动文件样式、格式、行数、五个子工程类型与桌面和 Web 构建均通过。[Windows 独立桌面](../../2026-12-22-workbench-delivery-program/source/windows-journeys-dfe301542.json)实际通过看板、账本 L2、MCP 三项、SFTP 一项。P7 两项因未启用取证跳过，设 HUHU_P7_CAPTURE=1 和全新目录后账本及插件中心两项均过。未计为整套通过。

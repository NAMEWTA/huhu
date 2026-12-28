# A16 · 16 CSS 零债务拆解、活重复/死类核实收敛与 1920px 外缘滚动修复 · 验证进展（未签收）

## 2026-12-29 · 工作台与正文的样式归属

Windows 独立桌面 `c9c7952d414e9198f74b49ed0788e6fa7110d9e2`，完整 `pnpm e2e --forbid-only --workers=1` 的 `workflows/css-cascade-ownership.spec.ts` 第 832、833 项均通过。断点两侧检查页头、外壳、存储和笔记，实际文稿在实时预览、阅读与源码之间切换后正文可滚动，焦点留在活动编辑器。仅为两项实测，整轮仍有失败。

## 2026-12-28 · 窄栏实际模式名

Windows x64 独立桌面。先用 `36729f124` 的新增测试运行 `14bc0a652` 产物，两者仅差测试及验收记录。过去仅要求总宽 44 px 的合成控件检查通过，无法发现模式名已被截断。300 px 桌面和 320 px 粗指针 Web 的真实工具栏扣除边框、留白与箭头后仅 6 px，两个字实测需要 26 px。两端断言均失败。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w440-narrow | 0 | 1 | 0 | `650fa7d44f2a0ac0d13d0ade4ac3a77b594e42c8dc77df9bab4e8b7461eb4bf1` |

`4d18fef49` 改用容器给两字预留空间，保留 44 px 最小宽度。相同窗口实测宽 72、可用 34 px，桌面高 28、触屏高 44 px。无横向溢出或按钮中心遮挡。键盘依次切到阅读、源码和实时预览，控件值、标题及当前模式均一致。该次 Web 采用触控配置，切换通过键盘完成。w441-select 核对实际容器与回退。w441-toolbar 核对 480 到 1440 px 五种宽度、125% 到 200% 三个缩放和 800 px 下 16 种缩放与详情、批注组合。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w441-narrow | 1 | 0 | 0 | `d435fb879e59e4587aefadab43d06811c06b789b3e97322baacaede1ca5a68af` |
| w441-select | 1 | 0 | 0 | `b3afbab8c1b1cb94541dfe243f7e7bc7053f036e586218422005e6b8acf2586a` |
| w441-toolbar | 9 | 0 | 0 | `c465a387527fc99cc157e661603441db1ee7edda43ad0d9d03a0ab8710048372` |

`pnpm e2e` 单 worker 无重试、跳过。knowledge/narrow-note-mode、workflows/window-chrome-select 的 P01 选择框、knowledge/editor-s3-toolbar 的 S3 与 F07 800px。两端构建、行数、根测试类型、`check:ok-css`、控件归属、层、CSS 归属、重复、类名、颜色和工具栏 stylelint 均通过。

## 2026-12-28 · 通知与选择框复验

`4fdc8d2c3` 改用工作台反馈入口，仅原编辑宿主仍有效时显示失败。窄屏笔记工具栏改由容器行尺寸约束，撤掉对共享选择框最小高度的覆盖。

- Windows x64 独立桌面，单文件 Vitest 单 worker。`e85c0060b` 加测试，u435-links-red 12 过、1 败。`956a54915` 加修复，u436-links 的 `page-list-indexes` 13/13，u436-wiki 的 `wiki-suggestion-scope` 5/5。`node scripts/ok-patches.mjs` 的目录、清单、补丁检查通过，固定上游重放 1597 文件，集合和字节一致。
- 干净检出 `1b6138f57`，c436 的 check-ui-authors、check-css-layers、check-css-ownership、check-css-duplicates、check-css-classes、check-ui-colors 及工具栏 stylelint 通过。`pnpm e2e tests/e2e/workflows/window-chrome-select.spec.ts -g "P01 选择框" --workers=1`，无重试或跳过。该例验证选择框几何、月年导航和原生回退，真实窄屏笔记工具栏的模式可辨识性待查。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w436-select | 1 | 0 | 0 | `20840c73635272267e3db14763b4c25f249d240c7b81ab3f52b91d9651634741` |

## 2026-12-28 · 两个后续变更重新触发控件检查

`af3f34f96`，Windows x64 隔离桌面。c432 中 `check-css-layers`、`check-css-ownership`、`check-css-duplicates`、`check-css-classes`、`check-ui-colors` 和两份编辑器宿主样式的 stylelint 均通过。`node scripts/check-ui-authors.mjs` 退出 1。

- `7bd548c7c` 新建链接页的 `use-create-linked-page.ts` 直接使用 sonner。应走核心反馈入口，保持原宿主有效性和写入状态检查。
- `99351a754` 的 `notes-toolbar-and-tree.css` 跨控件修改选择框最小高度。应由窄屏容器保证高度，复验宽度、点击范围和键盘。

## 2026-12-26 Windows 定向复验 · d84f7b3a44f833b7e6be5757fed1ef92dd63831c

Windows 独立桌面运行 tests/e2e/workflows/css-cascade-ownership.spec.ts 与 workbench-outer-scroll.spec.ts。13 个断点的页头、外壳、存储与笔记样式夹具和双端设置、健康外缘滚动均通过。前一组为 CSS 夹具，后一组为桌面和 Web 工作台，保留 16 组视口、区域尺寸、滚动与恢复数据。原始测量。图形样式输出归属仍有 A14 的重复来源待复跑。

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

本机门禁 首次发现日历日与圆形提交在基础和任务样式中各有一条重复。067bc9379 将最小尺寸放回任务控件，日历日保留 36px 下限并服从 44px 触控密度。重复 0/登记 0，类 1773、历史例外 55，归属登记 33，control-feedback 14/14。尚需双构建及真实粗指针复验。

## 2026-12-26 · Windows 双宿主构建 cad96c923 与首败记录

Windows 复验 6 个文件 35 项通过，样式类与归属通过，重复 0。cad96c923 双宿主构建成功，桌面编辑器样式冲突 0，含 1920 和断点的真实层叠检查通过。触控与按需入口 限于实际运行场景，完整 UI09 另验。

## 2026-12-26 · 实际百页、目录中断与长文保存复核 9bec8ab27

实机 320 和 390 像素触控通过。Web、Electron 1280 初轮都在任务导航分隔条失败。起点 220，向左 28 得到下限 200，旧断言 192。待从真实默认值向右增加空间后再回拖复测，保留方向、命中、相邻和回读断言。

## 2026-12-26 · 正文写权限、首开样式与故障回读 af29cfd2e

Windows 分段验证。33 个脚本和样式文件首检 3 处格式差异，校正后通过。258 个样式文件分层、1773 个类、归属与重复检查通过。触控和首用另测。

## 2026-12-26 · 独立桌面与 L3 逐项回读 af29cfd2e

Windows 独立桌面 w30-touch 4/4。320 和 390 H5，1280 Web 和 Electron，粗指针边缘命中、相邻操作和键盘焦点通过。原分隔条失败在本轮复测通过。邮件控件仍受凭据宿主影响，未包含在内。

## 2026-12-26 · Windows 整合版 62aff085f

壳层实机 w32-main 7 过 2 败。U02 与 U16 检查裁剪框的颜色，实得透明。源码和实际示例中背景画在内部 .shell-rail-track。复核常驻栏着色层是否覆盖可见范围，同时保持抽屉底色、对比度、焦点和主题断言。待原限复测。

## 2026-12-26 · Windows 实机与边界复验

部分。92d56b457 的两条功能栏绘制原失败已过，f02392ae8 两端首用及 CSS 套件通过。待候选几何与视觉全覆盖。 见功能栏绘制。

## 2026-12-27 · Windows 工作台定向复核

三份清单与两端首用不再合并计算正文和档案样式。另验真实加载失败；单测覆盖原位重试与跨页要求。

## 2026-12-27 · 09:45 凭据迁移、派遣与界面验收

样式检查 A/B/C 均 0，1762 类、50 历史豁免，250 份 CSS 有 1 项分层例外，33 项归属，现存及登记重复均 0。需逐条追溯原清单。首败 Web 健康页 1920×360 在 Home 后仍距顶部 201px，可滚 565px。原断言在 PageDown 首次非零时即发 Home。原限复跑通过。c00dbd3db 逐键等原生 scrollend，检查最终偏移与焦点，未强制滚动或放宽超时。复跑使用 c516846b8 构建与 f6c15c09b 测试，两端设置和健康页由 1920×1080 经矮窗、窄屏再恢复，两轮各 16/16，外缘偏差限 1px。每轮 8 个可滚动场景均下移后回到 0。

## 2026-12-27 · 10:41 样式清理、审批与书签、图谱边界

逐项核对确认历史 27 项移除位置与拆分路径。清理前实际备份出入和完成任务使用现行样式。清理后 17 项与前缀、层次通过，1757 类、24 项使用中的豁免。清理后样式 5/5 含 OK 编辑器和减动 Toast。断点构造 DOM 核对与实际工作台分别计，仍需逐项确认所有历史候选的实际使用。

## 2026-12-27 · 12:48 树返回、历史分页与受阻回执

旧布局 AST 反例发现阅读、源文和分栏的旧选择器。f36f66a0d 同步删除 5 份笔记样式及导航无主规则，保留现役容器、焦点和 testid。AST 2/2 与 CSS 检查通过，检查仍报告 24 条已登记历史例外。双构建后，13 个断点及字号组合、真实长文稿三种模式 2/2，检查滚动、焦点与原文。未据此签收所有重复规则。

## 2026-12-27 · 13:29 历史授权、附件重试和解包字节

断点、实际三种编辑模式与首页样式分块复查 4/4。使用 482d949e7 构建，测试 1558a7300。仍需对齐逐项渲染证据。

## 2026-12-27 · 14:34 图谱短窗、计划回焦和直达笔记实取

旧标记反例后逐项查对27 处冲突和豁免。17 处保留在用行为，10 处已退役，清除 11 个无用豁免。694d9a9aa 的结构测试、CSS 门禁和两端构建通过。桌面和 Web首轮 8 过 1 超时，重跑在习惯检查处超时，再跑在启动时超时。保持 694d9a9aa 构建、原断言与时限，仅换系统临时目录，同场景通过。未断言慢因。通知点击另见 B12。

## 2026-12-27 · 15:45 · 桌面包原生文件监听、编辑器样式重放与项目历史撤权

生成器和来源检查与独立重放。保留运行时生成的画布和批注选择样式。第一次测试发现独立重放环境没有 postcss、作用域包装使断言不匹配，清单亦待刷新。按固定源摘要校验后还有一处未挂载布局。4cd5e8bc0 删除余下 45 行，按实际选择器核对。 构建、CSS 2/2、归属 4/4 与来源检查通过。

## 2026-12-27 · 17:48 · 文件树抽屉菜单、界面职责和手册

首个职责检查在 66d7925e9 报出 15 处，覆盖 6 类功能。103a24c50 上仅覆盖突出开关反例失败，36cbac135 经 dfe301542 合入。进度环、锁梁动效、突出开关 44px 点击区与已确认状态动画、可变字重按钮、截断徽标交由共享控件处理。删除插件中心局部封装和覆盖样式，账本金额复用容器数字等宽设置。

本地单测和检查共 7 个文件、39 项通过，保险箱只选 2 项，另 99 项未选。职责、分层、归属、类名、重复、改动文件样式、格式、行数、五个子工程类型与桌面和 Web 构建均通过。Windows 独立桌面实际通过看板、账本 L2、MCP 三项、SFTP 一项。P7 两项因未启用取证跳过，设 HUHU_P7_CAPTURE=1 和全新目录后账本及插件中心两项均过。未计为整套通过。

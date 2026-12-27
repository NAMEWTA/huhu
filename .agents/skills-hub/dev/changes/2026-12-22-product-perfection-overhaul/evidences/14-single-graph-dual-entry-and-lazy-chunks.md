# A14 · 单构建图双宿主投影（阶段证据，不签整票）

## 2026-12-26 Windows 定向复验 · d84f7b3a44f833b7e6be5757fed1ef92dd63831c

Windows 独立桌面实际执行 pnpm build、独立 Web 构建及 tests/e2e/workflows/home-route-style-first-use.spec.ts，七次入口与转场观测均取得回执。见[清单及用量](../../2026-12-22-workbench-delivery-program/source/windows-a14-d84f7b3a4.json)。每条资产保留原始字节、gzip 9、网络计数和清单归属。原生样式文字计入 CSS。区分独立打开与同一会话内累计请求。

| 新进程或新页面 | JS gzip 9 | CSS 含注入 | 字体原始字节 | 预算 |
| --- | ---: | ---: | ---: | --- |
| 桌面无库 | 311483 | 85855 | 542320 | 通过 |
| Web 登录 | 315170 | 88186 | 428668 | 通过 |
| 桌面恢复首页 | 439800 | 179284 | 549820 | CSS 超限 |
| Web 直达笔记 | 1555126 | 489802 | 612220 | JS、CSS 超限 |

同次 feature-widgets-css 两条中，私有表格、分栏和图片资产归属通过。日历组合在桌面清单检查 .hu-view-content 失败，settings 与 inputs 两个输出都声明了这个选择器。acf5c39c4 在单独分支去掉冗余源，并补验 .hu-module-layout，需整合和双构建复跑。Windows 真实合成 ASAR 正向用例通过，待补包外清单、同内容链接反例及真实安装包，不用目录夹具抵扣安装包。

**2026-12-25 · 原 d788 的 Linux 实际三投影与 CSS 私有归属。** [正式回执及两份官方原报告](../../2026-12-22-workbench-delivery-program/source/linux-renderer-448/README.md)。双宿主和独立 Web 构建成功，原 CSS 数据表等归属用例1/1。三图必要CSS依次209436/210881/210866字节，超120KB，完整首用/真网络未验；不据此签全票。

2026-12-24 Dot Linux，用户已确认 A 原型与 39 票，但本票只完成宿主投影独立实际构建子切片。原 [A14 任务](../tasks/14-single-graph-dual-entry-and-lazy-chunks.md) 和 [总交接](../../2026-12-22-workbench-delivery-program/handoff.md) 门槛不变。

- 首败 `257f36312fc1780d56ce0ecf49f19130fbe2239b` 使用真实 Hono route 和普通合成文件：旧首页返回不登记 index，未登记 desktop JS 和旧 index 均200。复验原清单隔离正确。正式宿主 12 文件 130/131，唯一旧 IPv6 实际 host bind 后fetch timeout；不将失败改 skip。
- 真实 `pnpm build` 首次因 Vite/Rolldown 三个真实 NUL 虚拟运行时被 cwd 错标记为 desktop 来源而明确拒绝。仅允许精确三个生成 runtime ID；原独审再次指出缺失、库外、任意虚拟、嵌NUL、跨平台大小写边界，新增真实常规文件和负例首败6过1失 `missing.ts` 被认作来源，最终 canonical realpath+regular root内路径、unknown fail-closed、casefold只比较宿主前缀。独立静态复审 APPROVE。真实正式架构夹具7/7（实际 ASAR 和真实 tar 夹具、负向、共享所有权、无旧文件），`pnpm build` 原生生产投影、`pnpm --filter @huhu/web run build` 独立 Web exit0，全部CSS A/B/C=0。六直接包严格typecheck 150.05s exit0，首次入口索引类型错误已实修；完整 lint、2302文件format、knip exit0，真实 .d.mts sidecar 登记精确入口、未新增 ignore。产品 `6862db9c36ec3b47a1ed6536e101dce9b5e8191d` 提交后原 `pnpm build` 再实跑 21.124s exit0，build-info 完整同 SHA、0.0.23，树干净；原来双宿主投影实际逐SHA文件653/654，共651份/36.826MB合法共享，打包桌面投影仅2个专属文件+manifest。独立Web物理632文件、无任何 desktop/unknown来源；仍未实际制作三个安装器或Linux服务端最终archive。
- 结构性 required 入口 JS gzip约1.412/1.415MB、CSS557/559KB，**超过 A14 目标600/120KB**，实际浏览器四条路径尚未验。这是 A14 host graph 子切片，后续 10插件+系统页懒分包与真实路径预算、E1冷启动/native CSP、A15 Mono/A16 CSS仍必须完成；不可将架构夹具算真机包验收。

## 2026-12-24 17:37 追加：懒分包、安全接续及 Noto（不签整票）

- tests-only `cc87e91dc5df522d844b4f1f8537e9c36d9ec6eb` 旧 Noto eager CSS assertion 首败、compiler不存在，53项其余绿。`52728ba605ac2bc8e727f44094c930a70e78261b` 将原未被 vitest workspace 发现的字体策略测试移动到实际 desktop/test；再次真实未实现红。实现 `529bfd6709ecca3328dff2cfc18eacd821c42628` 同锁 Fontsource 101 faces 根据独立原 CSS每个 Unicode 字符、顺序/URL/字体权重/风格/显示策略验证；实际 4 文件58/58。运行时先真实构造 descriptor 并全组成功才注册，不预载字形；缺 API/描述符/manifest/解码时加载原字体CSS；若CSS自身失败，保正常 Vault 打开及系统 sans-serif、仅固定无敏感告警。真实首构 Vite 在晚阶段去掉仅CSS动态模块的JS，投影严格 lstat ENOENT；新增真实 `noto-fallback.ts` 样式拥有模块并返回真实安装结果，不扩大图白名单/不吞缺资产，复验双宿主21.02s和standalone12s左右 exit0，CSS A/B/C=0。构建时真实字体编译检查完整，Fontsource两族仅WOFF2关闭inline，其余默认不变。
- 实际构建存在最终格式/精确工具入口修订前的 working-source 投影：desktop771/Web771/standalone747，101 Noto外部真实字体均manifest可达，同源fallback 101 faces、raw95718非required。静态 required JS gzip desktop582753/Web582034/standalone573947，CSS raw253038/254483/254468（仍**不达120KB**，对应270结构性实际减110566；综合gzip约净减31KB不是仅延后同字节）。旧固定 E1 数据 Desktop rawCSS695099 / JS gzip2018131，Web556729 / 1362592；与新静态图方法不能直接宣布真实首屏提速。真机四路径网络/第一可用/真实glyph/字形fallback仍未跑。实际 Notes `host-fetch-BOU2jb3a.css` 325006 raw/43206 gzip 是非根静态但 Notes真实依赖的 vendor scope，不能从实际直达预算扣除或猜purge；需要合格原生/浏览器验证及受控上游可达性，无真证据不删vendor。
- lint首次严格指向已不需要的 triple-slash 类型引用与两个startsWith等价规则，修后实际全绿；format定位先前 source-fence return 纯格式；knip报告运行时新原始fallback CSS Fontsource dependency未被发现，登记精确 `src/fonts/noto-fallback.css` 真入口（不忽略依赖），实际knip全绿。实际三直接包（UI/Desktop/Web）严格typecheck 93.065s exit0；Playwright正常任务发现一条，`--list`不是实际浏览器运行。精确提交后同产品构建和实际Linux服务端包待结束后更新。本地系统Node 24.24.0 路径缺原正式 LICENSE；实际从 nodejs.org 官方 v24.24.0 获取对应Linux x64 31MiB archive SHA-256 `e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17` 与官方manifest一致，仅隔离提取原bin/node及LICENSE、真实v24.24.0/linux/x64；原服务器非发行包留待同安全候选本机构建，不改系统/发布。继续真正私有 CSS owner（terminal/review/tree/graph/status）、同组件loader迁移等冻结候选，并保证真实Notes草稿/错误重试/样式恢复与所有视觉路径，不以静态预算替代验收。

- 前序懒分包实际同270构建、319/319、严格same-provider policy源修复和86/86+15/15，见[总交接](../../2026-12-22-workbench-delivery-program/handoff.md)首节。

## 2026-12-24 17:41 真实同产品服务包子片

`bb32d50a1805203f33a8d0030ef4813bcecfe270` 与529产品树相同、实际干净构建及官方Node24.24 Linux x64/pnpm12.10.1，实际完整build24.017s/CSS A/B/C=0，原 package:linux 33.072s exit0，64MiB tar SHA256 `71626c47101434ddb5a42dfa5fedb77af2994dc1f5b5f4bd52226ad7b0f76ad2`，独立原checker完整747文件、真实打包后的node和CLI `--version` exit0输出0.0.23。严格非发布，不是A24最终、仍缺三安装器与真实服务端旅程、四路径冷启及CSS预算。[总交接](../../2026-12-22-workbench-delivery-program/handoff.md)。

## 2026-12-25 09:14 UTC+8 · 私有控件CSS切片跨电脑保全（尚未签收）

原 A14 父 `57dd8ef3ffd29563630a21188aab2163c24ac8d6`。tests-only `505a66b105359571b732d6393ed6c0663eb85713` 真2/2失败，私有六种控件CSS和所有业务真实子入口、共享controls不删除的候选后ownership5/5。第一次完整UI249/348；98旧测试仍从已移除根entry导入，1旧同源tokens格式换行。fixture `a14878971a8c81d9dfd2d6ffc8f23842160e6a40` 改真实子entry/同原PostCSS语义token值，没改曲线数值或放宽行为；复验原UI34文件348/348及Notes image-view21/21，0未捕获异常。生产build实际暂停exit130、standalone、feature-widget实际manifest静态图、严格类型、全质量、新CSS bytes及原四路浏览器性能均未验。

2026-12-25 实际恢复原全66文件并原样提交 `d7889f244c45f0e81d02344efd393dc1488a7103`，tree `2d068a7ecef69b83dd80f2058f68cc956992ca6b`。此为独立叶保全而非A14通过。原完整三提交、父和tree经独立bare Git恢复实证，跨电脑通过[接续包](../../2026-12-22-workbench-delivery-program/reproduction/cross-computer-2026-12-25/README.md)恢复原SHA，不用旧分支覆盖。原57dd artifact raw CSS227553/228998 >120KB，JS gzip约497/496KB，勿误报新测量。恢复后按原节点真实build、Web standalone、实际graph、type/quality及E1四真实首用。后续date-controls仅在目前切片真实过后叠，A15/A16需逐hunk适配，原型/字体/其他门禁保持。

09:18 官方已实际正常推送并回读 [fix/a14-feature-widget-css](https://github.com/NAMEWTA/huhu/tree/d7889f244c45f0e81d02344efd393dc1488a7103)，原d788/tree/父均未重写；保全提交无CI运行，仍非签收。

## 2026-12-26 · Windows 补充实测

b5af551d7 通过 pnpm build 与 pnpm --filter @huhu/web run build。独立桌面执行 tests/e2e/workflows/home-route-style-first-use.spec.ts 的 A14 用例，通过入口实取断言，[七条路径](../../2026-12-22-workbench-delivery-program/source/windows-a14-b5af551d7.json) 中无库与 Web 登录符合两项预算，恢复 Home 的 CSS 与直达笔记的 CSS、JS 超限。下表 CSS 含注入，JS 使用 gzip 9。转场累计与独立进入分开。可用性时点及字节不等于解析耗时，剩余解析与禁用项归因须保留。

| 宿主和入口 | CSS B | JS B | 字体 B |
| --- | ---: | ---: | ---: |
| 桌面无库 | 85896 | 311601 | 542320 |
| 桌面恢复 Home | 179597 | 439961 | 549820 |
| Web 登录 | 88227 | 315284 | 428668 |
| Web 直达笔记 | 477849 | 1541697 | 612220 |

档案样式按需拆分后，Web 首轮三个请求失败。[cf1aff59b 复验](../../2026-12-22-workbench-delivery-program/source/windows-journeys-cf1aff59b.json) 仍未重试。实际 error 事件后可存在有效 sheet，8c37360f3 改为捕获真实 load/error。独立运行 notes-archive-styles、notes-archive-gate 和 notes-feature-ownership 三个 Vitest 文件 8/8，浏览器断网重试须在新构建通过。

## 2026-12-26 · Windows 双宿主构建 cad96c923 与首败记录

cad96c923 Windows 入口和按需样式 [6/6 功能](../../2026-12-22-workbench-delivery-program/source/windows-journeys-cad96c923.json)。[同次资源附件](../../2026-12-22-workbench-delivery-program/source/windows-a14-cad96c923.json) 桌面无库/恢复首页、Web 登录/直达笔记实际 CSS（原始字节含注入）分别 85727/175470、88058/475782，JS gzip 分别 311601/440234、315286/1542873。恢复首页 CSS 与直达笔记 CSS、JS 超出目标。连续转场另计，保留字体与每项资源名、字节和来源。两宿构建与样式检查通过，仍缺预算收敛与最终制品确认。

## 2026-12-26 · 正文写权限、首开样式与故障回读 af29cfd2e

[Windows 分段验证](../../2026-12-22-workbench-delivery-program/source/windows-unit-af29cfd2e.json)。模块行、树行和开关按使用位置加载，外壳持有快捷新建。原两份针对性测试共 11 败，整合后六文件 106/106，冷开邮件补定时吸附开关。双端构建已通过，仍需按宿主和路径列出实取。

## 2026-12-26 · 独立桌面与 L3 逐项回读 af29cfd2e

[Windows 实机](../../2026-12-22-workbench-delivery-program/source/windows-journeys-af29cfd2e.json) w30-skins 5/5，覆盖通知、任务、系统页首次进入、失败重试及分包。[七段实取](../../2026-12-22-workbench-delivery-program/source/windows-a14-af29cfd2e.json) 含注入的原始 CSS 与 gzip 9 JS 依次为桌面无库 81826/311647、恢复首页 170423/441697、Web 登录 84157/315331、直达笔记 478446/1522509 字节。首屏目标仍有三项超限，直达笔记中单项 host-fetch 样式 287800 字节。字体、三段累计转场另列，未用累计数代替独立入口。

## 2026-12-26 · Windows 两宿主六十秒与入口 af29cfd2e

[E1 无缓存入口](../../2026-12-22-workbench-delivery-program/source/windows-e13-af29cfd2e.json) 桌面无库和 Home、Web 登录和 Home 各成 1。另三项入口对相应宿主不适用。Web 直达笔记首败 incomplete-loaded-assets，唯一未入账项为 179 字节专用 Worker。原响应逐字节符合构建，但 Resource Timing 为 −7.8 ms，父、子请求均无可核实的结束时钟。未以文件长度、响应或已解析脚本代替完成时刻。前述路由观察以独立方法统计，不与该样本混用。

## 2026-12-26 · Windows 增补回执 af29cfd2e

[Windows Web 直达笔记追加观测](../../2026-12-22-workbench-delivery-program/source/windows-e13-diag-af29cfd2e.json) 不改断言。子目标本轮收到 loadingFinished，265 项实取入账。JS gzip 1522509、CSS 原字节 462201、字体 612220。就绪 4282.8805 ms，首次有效操作 4340.3889 ms。首败保留。与另一次路由统计分列，不能据此宣称资产减少，原预算仍未满足。

## 2026-12-26 · 目录与恢复机制 a0de99d2e

[首屏布局与来源](../../2026-12-22-workbench-delivery-program/source/windows-unit-a0de99d2e.json) 拆除八份废弃样式前装配断言失败。a0de99d2e 布局 8/8、样式架构 7/7。OK 从固定上游回放 1593 个文件、ORCA 回放 13 个文件，目录及字节一致，额外定时 Worker 已移除。入口仍需按实取核对，源码与文件数不能代替体积。

## 2026-12-26 · Windows 整合版 62aff085f

[Windows 双端重建](../../2026-12-22-workbench-delivery-program/source/windows-build-62aff085f.json) 和[七段实取](../../2026-12-22-workbench-delivery-program/source/windows-a14-62aff085f.json) 按脚本 gzip 9、CSS 含注入。桌面无库、独立恢复首页、Web 登录、Web 直达笔记分别实取 CSS 81094、168823、83425、476846 字节，JS gzip 311650、441695、315333、1522502 字节。切库到首页、登录到首页和笔记到首页是同次转场累计。两端首用与分包成功不豁免直达笔记和首页的预算。

## 2026-12-26 · Windows 计划和入口 62aff085f

[Windows 入口载荷](../../2026-12-22-workbench-delivery-program/source/windows-e13-diag-62aff085f.json) 冷启动与测量模式分开。原先缺少的独立 Worker 时序没有再引发失败。适用 5 项全过，3 项按宿主不适用。按 E1 的网络口径桌面无库、恢复、Web 登录、恢复、直达笔记 CSS 原字节为 66178、152385、68509、154716、460601。注入样式另见[路由实取](../../2026-12-22-workbench-delivery-program/source/windows-a14-62aff085f.json)，两者不能混用。

## 2026-12-26 · Windows 实机与边界复验

失败。f02392ae8 双构建通过。桌面恢复首页含注入 CSS 168423 字节，Web 直达笔记 CSS 476446、JS gzip 1522928 字节。样式顺序修复后通过。待预算和制品。 见[各入口实取](../../2026-12-22-workbench-delivery-program/source/windows-a14-f02392ae8.json)。

## 2026-12-27 · Windows 工作台定向复核

[fc5c6590f 七路径](../../2026-12-22-workbench-delivery-program/source/windows-a14-fc5c6590f.json)与[双构建](../../2026-12-22-workbench-delivery-program/source/windows-build-fc5c6590f.json)显示恢复首页与直达知识库仍超限。独立样式归属和两端首用已过，[故障注入](../../2026-12-22-workbench-delivery-program/source/windows-journeys-02cae4bb5.json)另有 1 败。

## 2026-12-27 · 首建与独立桌面 e300ddd1b

目标目录安装竞争和缺失入口用例已补。[反例与重试](../../2026-12-22-workbench-delivery-program/source/windows-unit-1c8b83d02.json)和[写流结束后校验](../../2026-12-22-workbench-delivery-program/source/windows-unit-e300ddd1b.json) 19/19。[实际主进程模块的 ASAR 读取](../../2026-12-22-workbench-delivery-program/source/windows-reader-asar-e300ddd1b.json)已过。待完整包及实取预算。

## 2026-12-27 · Windows 进程恢复、来源和界面复验

`0690ece67` [桌面与 Web 构建](../../2026-12-22-workbench-delivery-program/source/windows-build-0690ece67.json)通过。首屏预算仍未通过，本次启动插桩只对引擎进程，不能代表四路径实取。

## 2026-12-27 · 10:41 样式清理、审批与书签、图谱边界

[同版构建](../../2026-12-22-workbench-delivery-program/source/windows-build-549f95498.json)首次替换 Web 目录失败，原样复跑两端通过。[隔离桌面七条入口和转场](../../2026-12-22-workbench-delivery-program/source/windows-a14-549f95498.json)记录样式、字体与脚本。恢复首页 CSS 含注入 168230 字节，独立 Web 直达笔记 CSS 476253、JS gzip 1475703，超标。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

[93e78b192 两端构建](../../2026-12-22-workbench-delivery-program/source/windows-build-93e78b192.json)与[七段实取](../../2026-12-22-workbench-delivery-program/source/windows-a14-93e78b192.json)。CSS 含注入，桌面无库 80636、恢复首页 168230，Web 登录 82967、直达笔记 476253。后者 JS gzip 1475821。复核样式 35、60、80 仍有共享入口，首页依赖工作台标签、设置行和反馈。不得简单后移整个文件或漏算编辑器请求。

## 2026-12-27 · 14:34 图谱短窗、计划回焦和直达笔记实取

[首个等待反例](../../2026-12-22-workbench-delivery-program/source/windows-unit-boundary-694d9a9aa.json)在语法包返回前多做了一次普通段落扫描。3f05a0237 让带语言的代码块按需取语法包，等待期间仍走快路。[单测及上游补丁核对](../../2026-12-22-workbench-delivery-program/source/windows-unit-ce63a3313.json)覆盖延迟、切换、卸载与失败重试。[重建两宿主](../../2026-12-22-workbench-delivery-program/source/windows-unit-ee07e31c9.json)后[桌面首轮](../../2026-12-22-workbench-delivery-program/source/windows-journeys-ee07e31c9.json)已着色，资源计时却计零次。f133e1a04 改从渲染进程协议观察响应，[两端真实操作](../../2026-12-22-workbench-delivery-program/source/windows-journeys-f133e1a04.json)在普通正文、首次命名代码块、再次打开三处各累计 0、1、1 次，关键词着色正确，磁盘原文不变。[七段实际请求](../../2026-12-22-workbench-delivery-program/source/windows-a14-ee07e31c9.json)中 Web 直达笔记 JS gzip9 从 1475821 到 1425270 字节，CSS 472780 字节。桌面恢复首页 CSS 167490 字节。入口预算未达，仍需拆分及同版实测。

## 2026-12-27 · 15:29 受限索引、同步观察与 Windows 目录包

[34a815b94 双构建与宿主映射](../../2026-12-22-workbench-delivery-program/source/windows-unit-34a815b94.json)通过。真实 Desktop、Web [七段加载](../../2026-12-22-workbench-delivery-program/source/windows-a14-34a815b94.json)和[运行用例](../../2026-12-22-workbench-delivery-program/source/windows-journeys-34a815b94.json)核对两端脚本策略与控制台。恢复首页 CSS 167490 B，Web 直达笔记 JS gzip9 为 1425263 B、CSS 472780 B，仍超标。ASAR 四个反例通过，Windows x64 `--dir --publish never` 的[实包摘要](../../2026-12-22-workbench-delivery-program/source/windows-asar-34a815b94.json)版本 0.0.23，54629 个条目，870 个共享资源。原检查通过，但包内仍有 `@huhu/editor`、Mermaid、PDF.js 和前端依赖源码副本，508100433 B。不能据此勾选无冗余。

6c07a4480 把编入主进程和渲染器的 10 个工作区包移至构建依赖。启动时加载的 watcher、邮件协议、koffi 和 SSH 库仍随包交付。通过[双构建与锁文件校验](../../2026-12-22-workbench-delivery-program/source/windows-unit-3f7ecf09e.json)。旧包实际被新检查拒绝，首轮收集脚本误判了 PowerShell 的错误前缀。修正取证后 ASAR 五例通过。[新包](../../2026-12-22-workbench-delivery-program/source/windows-asar-3f7ecf09e.json)仍有 870 个共享资源，1043 个条目，17103079 B，SHA-256 `ae1efc2df4c33420f9caa1fbb8e6c0b5283f5171dc4339cef6daa0db902066d2`。两次都为同机 Windows x64 的目录包，数字仅指 app.asar。[新包操作](../../2026-12-22-workbench-delivery-program/source/windows-journeys-3f7ecf09e.json)通知、创建笔记与任务并导出、CLI 与 Vault 内分发技能、SSH 回环四项通过。Linux 服务端、正式包和最终同版范围另验。

## 2026-12-27 · 15:45 · 桌面包原生文件监听、编辑器样式重放与项目历史撤权

[桌面与 Web 构建和检查](../../2026-12-22-workbench-delivery-program/source/windows-unit-dde45812b.json)、[真实路由](../../2026-12-22-workbench-delivery-program/source/windows-journeys-dde45812b.json)与[入口字节](../../2026-12-22-workbench-delivery-program/source/windows-a14-dde45812b.json)。桌面无库、Web 登录两项均在预算内。桌面恢复首页的 JS gzip 424171、CSS 原文 167490 字节。Web 直达笔记的 JS gzip 1425272、CSS 467421 字节。对照 34a815b94 同一入口，后者 CSS 减少 5359 字节，首页与直达仍未通过。未豁免后续请求和字体。

## 2026-12-27 · 17:25 · 编辑器样式实取与随库 SSH 复验

f2c51803f 经 66d7925e9 合入。生成器按三段源码摘要排除未挂载的工作头像、窗口外壳与整页横幅，保留属性行图标和封面、协作光标、文件树与弹层。[生成、来源与单测](../../2026-12-22-workbench-delivery-program/source/windows-unit-66d7925e9.json)分别 7/7 和 3/3。双端构建通过。[真实入口与编辑器 5/5](../../2026-12-22-workbench-delivery-program/source/windows-journeys-66d7925e9.json)。[同一入口口径](../../2026-12-22-workbench-delivery-program/source/windows-a14-66d7925e9.json)中，受邀 Web 直达 Notes 外链 CSS 445702 字节，注入 16245，合计 461947。对照 [dde45812b](../../2026-12-22-workbench-delivery-program/source/windows-a14-dde45812b.json) 合计 467421，净减 5474 字节，包含期间其他功能变动。JS gzip 1425285 字节。桌面恢复 Home 仍为 152574 + 14916，JS gzip 424176。均按单次请求计，不能代作 E1 时延分位数，CSS 与笔记 JS 仍超标。

[全仓界面职责检查 15 处失败](../../2026-12-22-workbench-delivery-program/source/windows-control-style-boundary-66d7925e9.json)，分别涉及专注计时、插件开关、账本、MCP、保险箱与 SFTP。修复在独立分支进行。

## 2026-12-27 · 18:38 · 文件树启动探测与目录删除缺口

[旧入口三项反例](../../2026-12-22-workbench-delivery-program/source/windows-tree-probe-4bfaa66ee.json)均失败。文件树恢复时仍请求 /api/installed-agents 或调用桌面协议探测，实际依赖图带入了已无菜单消费的外发模块。688f5b99c 经 0666ce5e0 合入。去掉树上的请求和外层提供者，保留分享、系统定位、复制与批注独立发送入口，取消无主的安装探测豁免。同步窄屏抽屉菜单 2063c530e 的重放差异。独立审查未发现已删模块的运行时引用。[文件树 15 项、批注 1 项、样式 3 项和上游刷新 2 项](../../2026-12-22-workbench-delivery-program/source/windows-unit-0666ce5e0.json)通过。1,592 个上游文件重放字节一致，OK 与 ORCA 来源目录、清单、双构建和编辑器类型检查通过。

[Windows 独立桌面 6 项](../../2026-12-22-workbench-delivery-program/source/windows-journeys-0666ce5e0.json)含文件树八组触控和三项批注。[路由实取](../../2026-12-22-workbench-delivery-program/source/windows-a14-0666ce5e0.json)直达笔记没有 useHandoffDispatch 独立请求。对照[此前构建](../../2026-12-22-workbench-delivery-program/source/windows-a14-66d7925e9.json)，JS gzip9 从 1,425,285 到 1,402,493 字节，CSS 含注入从 461,947 到 462,327 字节。恢复 Home 的桌面 CSS 含注入 167,802 字节。两次间还有其他更改，不能归因于单一改动。预算仍未通过。

对 0666ce5e0 产物执行 check-host-endpoints --assert，38 个签名初检 12 个未识别。压缩后静态 POST 使用反引号，浏览器上传是 EngineClient.uploadBrowserTransfer 的 PUT。[检查器反例](../../2026-12-22-workbench-delivery-program/source/windows-host-boundary-c8e9198d3.json)复现。d42694072 经 c8e9198d3 合入，识别无插值方法和特定的引擎上传形态，拒绝无法判断的动态方法、展开、错误接收者、错误方法和缺失路由。[投影 21 项及传输 4 项](../../2026-12-22-workbench-delivery-program/source/windows-unit-c8e9198d3.json)通过。同一产物复核剩余 /api/delete-path 与 /api/trash/cleanup 两项未接入。文件树有一条新建目录预写后尝试删除的真实路径，另有未使用的上游删除逻辑，不能通过放宽检查移除这两项。

## 2026-12-27 · 19:13 · 已切至独立检出，目录提交时机与分片前提复验

[本机两端构建与宿主签名](../../2026-12-22-workbench-delivery-program/source/windows-unit-f6ff2aad9.json)已重新核验。[知识视图和原始 MDX](../../2026-12-22-workbench-delivery-program/source/windows-journeys-f6ff2aad9.json)实跑 3/5，详情关闭按钮未聚焦、真实组字未落盘。

## 2026-12-27 · 19:51 · 首次打开、组字和新一轮 Windows 分片

[原始选区诊断](../../2026-12-22-workbench-delivery-program/source/windows-input-investigation-8125fba52.json)与[真实首用 5/5](../../2026-12-22-workbench-delivery-program/source/windows-journeys-9301c344e.json)。冷开详情在挂载后聚焦，历史恢复后同步嵌套源码区选区。未关闭预算及额外边界。

# UX01 原型签收与产品实屏对照

沿用用户已确认的 G01–G03。冻结原型指纹为 `59901219851b04f2c920eb636f8f7492cb2994ab52225d5181ae904aef01f2e1`，原型的桌面和移动交互断言已通过 23/23。动效曲线、180ms 入场、140ms 退场、80ms 减动淡变、中文称谓和 820px 分界均按该版本实施。[签收记录](../prototype-review.md#用户反馈与确认) · [实施票](../tasks/01-prototype-alignment.md)

## A09 / G04 原型与候选实屏对照入口

七个成员共用六份签收原型。以下是取证路线，候选 SHA 的采集和逐图结论由 Lead 填入当轮证据。首页结构、模块能力服从既有产品和四份业务原型；UX 校准壳层、动效、公共部件和局部操作。核心 UI 的 P1–P4 按各自确认边界叠加。[原型导航](../../process_2026-12-05-program-issues-21-24-25/prototypes.html) · [G04 与恢复记录](../../process_2026-12-05-program-issues-21-24-25/program.md)

## 从签收态到产品态

每行从全新打开的本地原型开始，先走左侧操作，再在同尺寸的真实窗口走右侧。链接中的走查文件含完整指纹、入口和其余操作。四份业务原型使用批次冻结 ZIP 解压的成员目录。尤其 #24 的许可证在 Git 检出中可能被转为 LF，冻结目录指纹才是签收指纹。UX 使用本 Change 的 prototype 目录，UI 使用其 recovery ZIP。用仓库的 `node .agents/skills/dev-prototype/scripts/fingerprint.mjs <原型目录> --expect <走查记录中的完整指纹>` 核对。

| 成员与签收指纹前缀 | 原型操作与截取时刻 | 产品操作与复现入口 | 现有证据与待采集项 |
| --- | --- | --- | --- |
| [#21 P1/P2](../../feature_2026-12-05-issue-21-web-h5-unified-host/prototype-review.md) · 9ea7d6ddbf62 | 1360×840 的「设置 → Host 与访问」启用浏览器访问，应用后截监听地址和 Key 元数据。390×844 用演示 Web Key 进入手机工作台，打开 SSH 会话详情并展开终端控制条。 | 桌面设置启用测试 Vault 的公开访问，建立测试 Key，关闭明文展示后截桌面；获邀 Web 在手机视口选 SSH 会话并展开输入条。用 workflows/web-host.spec.ts 的「两把 Key 与三个会话」和 h5-navigation.spec.ts 的「手机主从与终端控制条」准备身份与会话。 | 历史原型 21-host-desktop.png、21-ssh-mobile.png；两种宿主的对应实屏待拍。 |
| [#24](../../feature_2026-12-05-issue-24-automations-refactor/prototype-review.md) · 2bcb489c7590 | 打开 index.html#tasks/T2/reminders，核对 A/a1 的 T2、16:30，点「在自动化中管理」，在 plan-task-t2 详情截第二张。 | 使用 workflows/tasks-layout.spec.ts「T2 详情正文草稿跨来源改期保留，进入中心先处理草稿」的同一任务与提醒；来源页截计划，处理草稿后进中心截同一计划。以计划身份与修订对应两页。 | visual-template-second/ux-automation-template.app.png 是模板态。T2 来源和中心两个对应态待拍。 |
| [#25](../../feature_2026-12-05-issue-25-plugin-default-enabled/prototype-review.md) · 9f6ebd0ae2d2 | 演示设置载入 normal，选 Tasks，核对「跟随插件默认」和已开启；在 1360×840 交叉切换浅/深与默认/紧凑/触摸。 | 同一 Vault 在外观选择 Claude、相同明暗和密度，进插件中心选择 Tasks，确认详情开关已开。按历史 plugin-capture.spec.ts 两侧步骤复拍。 | plugin-desktop-9c32/{prototype,desktop}-{light,dark}-{default,compact,touch}.png 六组已有。候选重拍；依赖确认另从签收走查的双向依赖路线打开影响列表，截确认前。 |
| [#27](../../feature_2026-12-05-issue-27-task-tree-and-detail/prototype-review.md) · 811a1dc4561e | 1440×840 选父分类 A，截含子类的聚合列表，再打开 T2，截同页详情正文。 | 按 tasks-capture.spec.ts 准备 A/a1 与 T2，在任务导航选 A，再点 T2 行，等 task-detail 可见；另见 workflows/tasks-layout.spec.ts「父分类聚合与批选」。 | tasks-desktop-dc8158/{prototype,desktop}-{a,t2}.png 两组已有，候选重拍。 |
| [#28](../../refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/spec.md) | 此项无独立签收 HTML。以既有 HomeCLI 工作区和「启动选项」定骨架，UX S10 校准局部操作。 | agents/homecli-ordinary-environment.spec.ts「桌面键盘选择普通启动环境，版本冲突保留原工作区」：打开「新建会话」，选 Shell，在启动前截已选环境；启动后截原工作区、活动标签和终端。 | homecli-name-matrix-results 中 W1-homecli-menu.png 等留有历史工作区画面。候选启动选项与启动后画面待拍，HC 回执和重启重读结果另附。 |
| [UX](../prototype-review.md) · 59901219851b | 左栏系统设置选密度，拖动字号，截松手后的预览；恢复默认后截带撤销的提示。动效实验室切「减少动态」，连续触发曲线对比以观察中断。其余模块按同页 S01–S10 复原。 | workflows/ux-system-settings.spec.ts「UX05 Electron 外观实时预览、保存回滚和撤销」复现相同设置、预览及撤销；中断另用 ux-motion-extra.spec.ts 的三模块连续切换留时间序列。 | ux02-visual-results 有设置外观、命令面板历史图。此处设置组合和候选实屏待拍；动画中断需对应 trace 或录屏。 |
| [UI](../../architecture_2026-12-07-core-ui-plugin-contract/prototype-review.md) · aceeaddf9a42 | P1 加宽焦点环后 Tab 到任务、邮件、设置。P2 拖邮件分栏；390px 选联系人再返回。P3 选账本月份、切暗色，回访笔记草稿与终端输出。P4 走查设置依次选四个作者规则样例。 | P1 用 workflows/ui09-focus-token.spec.ts 聚焦三页同控件；P2 用 mail-ux10.spec.ts 的手机往来详情与返回；桌面另拖分隔条。P3 在真实账本、Notes 编辑器、运行中的终端保留上述内容后切相同主题。P4 对照 UI08 作者规则的正反夹具输出，产品侧保留合法布局和专业画布，诊断归门禁日志。 | 原型目录外已有 desktop.png、mobile.png、ledger-dark.png；真实输入法记录在 ime-desktop/results。P1–P3 同候选对应画面待采；P4 附四类门禁结果。 |

## 取图与拼图

本机历史文件位于主检出 `/home/wta/projects/huhu/temp/dev/`。四业务原型历史图在 `issue27-batch-preview/`，UI 原型历史图在 `2026-12-07-core-ui-plugin-contract/`。上表产品文件和两个历史 capture 夹具位于 `2026-12-10-seven-release/`。这两个夹具含当时的检出和输出配置，复用场景时把输出指向本次候选的新目录，避免覆盖历史记录。

产品现有自动截图入口是 tests/e2e/visual-audit.spec.ts。例如在候选检出设置 HUHU_SHOTS_DIR 为新目录后，Lead 可运行下列定向入口。其他表中列出的行为用例供复用场景；在对应断言满足时，用该用例的产品 page 截图，或在同一产品入口手动走到该状态截屏。失败附件须保留失败标记。

```sh
HUHU_SHOTS_DIR="$candidate_dir" pnpm e2e tests/e2e/visual-audit.spec.ts -g 'ux-automation-template'
```

统一左原型、右实屏，复用历史 `2026-12-03-homecli-persistent-spaces/visual/pair.mjs` 的 ImageMagick 横拼方式。旧脚本限定 1280×800 和历史状态 ID；其他尺寸用下面的同尺寸拼图命令。保留原尺寸 PNG，不缩放以掩盖断点差异。在新目录记录候选 SHA、原型指纹、宿主、视口、DPR、主题/密度/字号、场景名及实际差异；同一对固定这些设置。原型和产品的数据标识可能不同，检查同一选中对象、表单阶段与遮罩状态。

```sh
(
  set -eu
  proto_size=$(magick identify -format '%wx%h' "$proto_png")
  app_size=$(magick identify -format '%wx%h' "$app_png")
  test "$proto_size" = "$app_size"
  magick "$proto_png" "$app_png" +append "$pair_png"
)
```

每个候选场景交回两张源图和一张并排图；遇到无法到达的状态，记录操作停点和缺失证据。系统输入法、动效时序、作者规则及 HC 进程行为沿用各自专项记录。本清单未运行候选 E2E、截图或视觉签收。

## 12 月 11 日开发制品走查

已按六个固定指纹还原签收材料。Linux Electron、独立 Chromium 与 H5 的 24 条取证用例中，首轮 18 条通过，六条插件默认选择用例同时匹配到出场的 MCP 详情。按当前「任务」标题限定真实面板后，在同一制品上六条全部通过。原件保留截图、状态身份、视口、密度和字号。#28 交付启动选项与原工作区终端的两张实屏。[首轮与配对原件](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/a09.K7PjhYRu/) · [插件明暗三密度复验](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/a09-plugin-focus.log)

逐图复核发现两处影响阅读的问题。邮件详情页首在整行有余量时仍将参与者地址折为单字符列。`65b107780` 将工具栏宽度查询移到整行，桌面拖动分栏、390px 阅读与返回均通过，地址文本实际只占一行。[修复后两端实屏](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/a09.K7PjhYRu/mail-geometry-results/) · [几何及返焦结果](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/a09-mail-geometry.log)

自动化中心显示相同的来源计划，但固定技术字段和修订标识占据详情首屏，目录排期过窄。该处仍待产品修复和重拍。#27 父分类聚合与 T2 详情、#25 依赖确认、#21 网页访问设置及窄屏 SSH、暗色工作记录及普通终端均已按真实状态与原型并排核对。最终归档以冻结制品的复验为准。

`b1f75b3a3` 的计划目录与检查器已在 Linux Electron 和独立 Web 通过 2/2。两张实屏均能从首屏读到任务标题、一次性排期、工作台时区、启停与来源按钮。技术字段由键盘展开，窄屏返回后保留所选计划；现行组件单测 13/13。[两端新图](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/a09.K7PjhYRu/readable-plan-results/) · [旅程](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/readable-plan-a09.log)

旧版本 `f6c41e22` 的 Electron 已取到全部 288 个外观组合。独立 Web 和 H5 分别取得 8 个登录画面；用同一版服务成功建立会话（204），随后前端拒绝只有三个字段的 bootstrap（200），无法到达设置。该版本实际可配对的画面为 304 个。两个浏览器宿主的候选设置画面各按 288 格单边取证，保留这一历史限制。[旧 Web 实跑](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/a09-old-historical-web.log) · [旧 H5 实跑](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/a09-old-historical-h5.log)

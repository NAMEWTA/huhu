# #27 任务分类与详情原型走查

## 入口与版本

用 Chromium 直接打开 [prototype/index.html](prototype/index.html)。默认进入样例 Vault 的 A 分类。页脚「场景控制」可切换样例与空白 Vault、四套主题、三档密度和只读状态，也可为下次详情保存注入故障或复位当前 Vault。两个 Vault 各自保存任务、分类、色号和主题。刷新回到当前 Vault 的默认浏览入口。

资源目录 `prototype/` 共 14 个文件，SHA-256 为 `811a1dc4561eedfefba1f5d71d6f19e7e8883fb0e71d0b630d63ffba207e7fc3`。HTML、CSS、JavaScript、字体和图标随目录交付。可恢复快照及解压方法见[批次版本](../2026-12-05-program-issues-21-24-25/program.md#原型版本与恢复)。

形态沿用 Tasks 的侧栏、紧凑任务行、快速录入、筛选、详情、日期和分组。本地复用 #22/T3 的共享按钮、图标、文字、间距和主题变量，以 820px 为工作台抽屉分界。宽屏保留任务详情侧栏，中间尺寸在左树旁切换列表和详情。默认主题是 Claude 浅色。[Issue 原文](source/issue-27.md) · [规格](spec.md) · [设计](design.md) · [Tasks 组件](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/plugins/tasks/src/ui/TasksModule.tsx) · [#22/T3 原型基线](../../archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/prototype-review.md)

## 操作路线

| 场景 | 操作与预期 | 对应实现 |
| --- | --- | --- |
| 父类、根、叶子和空分类 | 默认 A 无 `null` 文本，中央未完成 T1、T2、T4，A 计数 3。T2 徽标显示 `a1`，普通标签为 `#待审`。点「已完成 1」见 T3。用 Tab 聚焦 A 的折叠箭头并按 Enter，A 子树行收起，中央任务不变。展开 A，分别点 A/a1、deep、A/a3 和 C。A/a1 的范围为 T2/T3，deep 仅 T3，A/a3 和 C 有空态。根计数 5，展开已完成组后有 T1–T6，T2 与 T5 的徽标显示不同完整路径，T6 为「未分类」。 | [树及任务范围](prototype/model.js#L80) · [树行](prototype/views.js#L107) · [同屏消歧与完整定位名](prototype/views.js#L80) · [组选与命中](prototype/views.js#L196) · [页头](prototype/app.js#L206) |
| 关系图、完成项和批选 | 默认 A 点「关系图」。T1、T2、T3、T4 为内部节点，虚线 T5 为外部依赖，画布关联 T3/T5 → T4。「隐藏已完成」隐藏 T3 和相应连线，再次开启恢复。进入「批量选择」，外部 T5 没有复选框。只勾 T2，从关系图切回列表仍保留 T2，点「移动」选 C 后确认。A 计数变 2，C 有 T2，T4 和 T5 的归属保持原样。另测切分类或折叠已完成时剔除范围外选择。 | [图作用域](prototype/model.js#L170) · [图及可滚动区域](prototype/views.js#L244) · [选择候选与提交](prototype/app.js#L129) · [批量操作](prototype/app.js#L524) |
| 移分类和改任务归属 | 样例 Vault 复位。从 A/a1 右键或更多打开「移到另一父分类」，选 C 并确认。连同 deep 一起迁移，A 剩 T1、T4，C 有 T2 和完成组 T3，计数分别为 2 和 1。选择同父重名会显示错误，自身与后代从父级候选中排除。打开 T2，改直属分类并保存。核对路径、卡片和树计数同步。检查分类菜单与表单无手工排序入口。 | [分类菜单与表单](prototype/app.js#L426) · [任务保存](prototype/app.js#L691) · [侧栏与路径](prototype/tasks.css#L179) |
| 独立配色场景 | 样例 Vault 的八个分类用内部色号 0–7，下一分类用 8。到「场景控制 / 演示 Vault / 空白 Vault」，复位该 Vault 后从根连续创建「色样 01」至「色样 09」。新建表单只填名称，检查树图标 `data-color-slot` 依次为 0–8，前八个映射主题 1–8 号标签色，第九个使用扩展色。给第一及第九分类各新增一条任务。对照树、卡片、详情的同号色，切浅/深并刷新，改名或移动后仍保持色号。切回样例 Vault，样例与空白 Vault 的数据相互独立。 | [初始化](prototype/model.js#L16) · [主题色与扩展算法](prototype/model.js#L130) · [新建分配](prototype/app.js#L442) · [切换与复位](prototype/app.js#L895) · [徽标样式](prototype/tasks.css#L380) |
| 复用列表与筛选 | 复位样例 Vault。先查「接下来」只有可做的未完成任务，T4 仍在 A 列表；再查搜索「核对 分类」、「已完成」及日历 12 月 5 日的任务行。点击 T2 的徽标定位自身分类，点标题才开详情。用滑杆按分类、任务类型和标签筛选，多个分类取并集，多个标签要求全部匹配。试给 T2 填入 `#QA,qa,café,café`，保存后显示 `QA`、`qa` 和一个 `café`，再用筛选验证大小写。标签按 NFC 去重，单个上限 40，最多 20 个。 | [可做与日期分组](prototype/model.js#L93) · [标签规范](prototype/model.js#L107) · [筛选](prototype/app.js#L412) · [日历](prototype/views.js#L299) · [生产标签契约](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/packages/contracts/src/tags.ts) |
| Plus 和快捷录入 | 在 A 快速栏填标题。点 Plus「新建任务」，确认只打开一份详细表单、保留输入和直属 A。取消仍保留原输入。再点 Plus 正常创建，列表只出现一次。另输入两条标题分别用 Enter 和右侧箭头提交，核对没有重复创建。用中文输入法确认候选时观察原生表单未提前提交。 | [快捷录入 DOM](prototype/index.html#L58) · [入口与详细新建](prototype/app.js#L494) · [输入栏样式](prototype/tasks.css#L293) |
| 桌面与窄屏直接编辑 | 在 1440px 从 A 打开 T2，在右侧直接改标题、描述、分类、标签、开始及截止。保存后仍在 T2，关闭重开核对新值。在 390px 重试，拉开左抽屉切分类、打开单份右抽屉，返回列表保留位置。用长标签检查折行及完成按钮。试详情「取消」，以及三选框的「继续编辑」「放弃改动」「保存并离开」；宽屏通过切到 T1 或关闭触发，窄屏用返回或 Esc 触发。 | [详情 DOM](prototype/index.html#L72) · [详情表单](prototype/views.js#L332) · [布局与抽屉](prototype/app.js#L293) · [离开草稿保护](prototype/app.js#L599) · [窄屏 CSS](prototype/tasks.css#L650) |
| 校验、重试、冲突与只读 | 提交空标题会保留输入并提示。分别在详情和详细新建使用早于开始日的截止日期，表单可正常保存。打开 T2 前先把「下一次保存详情」设为「写入失败」，编辑并保存，提示失败、草稿不清空，点「重试保存」成功。再演练「版本冲突」，核对已保存版本与本人草稿，点「基于最新版继续编辑」，显式再保存。直接打开 T6 验证来源只读，另将 Vault 改为只读，核对 T2 字段、快捷录入、状态与批量入口。 | [保存与故障](prototype/app.js#L691) · [冲突对读](prototype/app.js#L651) · [只读与评论、依赖、提醒及 Agent 记录](prototype/app.js#L729) |
| #24 提醒来源 | 打开 T2 至「提醒计划」。同一 `plan-task-t2` 可在详情和模拟自动化中心核对计划名、下次时间、状态及最近发生记录。在正文里留下未保存的修改，点提醒区「快捷改期」并保存。提醒时间和修订立即更新，正文仍为未保存，任务版本原样。点「在自动化中管理」时可继续编辑、放弃或保存任务。进中心核对同一计划的新修订，再改期或暂停并从 T2 来源返回。只读模式保留查询与跳转。跨原型以 T2、`plan-task-t2` 和发生记录 `occ-task-t2-01` 为对应标识。 | [来源投影](prototype/views.js#L374) · [自动化中心](prototype/views.js#L390) · [来源改期](prototype/app.js#L829) · [保存同一计划](prototype/app.js#L843) · [#24 的 T2 来源入口](../2026-12-05-issue-24-automations-refactor/prototype/index.html#tasks/T2/reminders) · [#24 的同名计划夹具](../2026-12-05-issue-24-automations-refactor/prototype/model.js#L119) |

## 模拟和验证

原型以浏览器 `localStorage` 隔离保存数据，受 file URL 下的浏览器存储设置影响。正文以纯文本编辑，日期以固定的演示时区和当天计算，版本递增、保存失败及冲突为模拟。图画布和相关记录展示代表性 Tasks 信息。评论演示时间线，产品票另验评论提交与「评论并关闭」的只读权限。真实 Vault、富文本 flush、CAS 与队列、并发创建与复制、产品跨分类排序拒绝、宿主会话及 #25 停用、真实自动化触发和跨原型状态同步交由产品验收。两个原型的计划 ID 与演示资料对齐，各自使用本地存储。Modern Web Guidance 用于原生对话框、输入法表单、焦点、主题和安全文本渲染。

工作者完成三份 JS 的 `node --check` 及静态核对。入口匹配 11 个本地资源引用，静态 HTML ID 无重复，检查到的静态 SVG 图标调用都有本地定义。Lead 的初次 Chromium 走查指出页头 `null`、A 内徽标过长及 390px T2 评论下出现 `[object HTMLElement]`。本候选已修正。用本机装好的 JSDOM 渲染同一入口脚本，复核 A 页头、A 与根目录的 T2/T5 徽标、T2 评论和提醒、T4 两条前置、T1 的 Codex 执行文字。检查未出现字符串化 DOM 节点。Lead 在 Chromium 158.0.8127.18 直接打开本地文件，实走 A 三条未完成、根与叶、T5 外部节点、勾选、移分类、T2 正文/标签/日期保存与离开、失败重试和版本核对、T6 只读、快速与详细新建，以及空白 Vault 九个色号跨主题与刷新保留。1360×840 与 390×844 的详情、1440×840 的父分类聚合截图留在 `temp/dev/issue27-batch-preview/`。全部四项在 360、819、820、1440 像素宽度的首屏无横向溢出，#24 的 T2 来源深链可访问同一计划样例。工作者未运行浏览器、服务、单测或构建。

修订后的候选在 Chromium 的 1360px 和 390px 两个视口复验。T2 正文留作草稿时，来源改期仅将提醒从 r1 更新至 r2，存储中的任务版本与正文原样。跳中心试过继续编辑和放弃，中心收到新排期，返回仍为 T2。两个视口分别以截止早于开始的组合新建及保存成功，切只读后来源只保留查询与跳转。

## 用户确认

此资源版本待用户确认。待看范围包括默认 A 的聚合及同屏消歧、关系图内外节点和批选、空白 Vault 的九色、复用任务行、直接编辑与草稿恢复、只读及提醒来源。用户反馈以实际看到的版本和操作场景记录。

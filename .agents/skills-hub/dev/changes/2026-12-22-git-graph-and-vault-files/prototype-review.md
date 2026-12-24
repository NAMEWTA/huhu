# 离线原型走查 · B2

[直接打开 index.html](prototype/index.html)，无需服务器和联网。使用右下角“走查路线”和“重置”，右上角“…”切换模拟宿主、只读、无仓库、分叉、故障、密度和主题。全部修改仅在内存中。刷新恢复。

- 2026-12-22，B2 共 14 份资源存放在 [prototype/](prototype/)，SHA-256 为 `60eba7ee23bf905c95878a49f0a54a5000430a8b75bd9c0b4905ae5a4767ab30`。在根目录执行 `node .agents/skills/dev-prototype/scripts/fingerprint.mjs .agents/skills-hub/dev/changes/2026-12-22-git-graph-and-vault-files/prototype --expect 60eba7ee23bf905c95878a49f0a54a5000430a8b75bd9c0b4905ae5a4767ab30`。交接须带整个目录。
- [index.html](prototype/index.html)、[app.js](prototype/app.js) 负责外壳、演练选项和焦点，[studio.css](prototype/studio.css) 与 [theme.css](prototype/theme.css) 控制布局和 A 原型的主题变量。图标来自本库 Lucide React [选用节点](prototype/icons.js)。[匹配器](prototype/ignore.js) 为带本地封装的 ignore 7.0.14。标志和海岸样图从本库 `feature_2026-12-02-workbench-interaction-motion/prototype/assets` 复用为 [标志](prototype/huhu-mark-128.png)和[海岸](prototype/jungle-coast.jpg)。无用户照片或真实仓库数据。
- **本批放行**　2026-12-23 接续时，用户确认采用上述 B2 版本覆盖的体验，含时间图、读数与快捷区。B 的实施与验收依照总编排，冲突按 A 处理。
- **B1 走查时的确认范围**。用户在阅读 B1 后明确认可交互方式，单独指出日期选择的图过于粗糙，指定 [sunrise-time-picker](../../../../skills/dev-ui-motion/assets/components/date-time/sunrise-time-picker/guide.md)。保留这次认可，B2 的时间图、读数反馈与快捷区细节另待查看。没有据此推定 A 整套原型、产品写入或实施已放行。
- **B1 原件**。[旧版完整快照](source/prototype-B1.zip)只供追溯。解到空目录后对根目录运行同一指纹脚本，12 份资源的预期值为 `83d229a0e95f99b98f63eb4efd11921cab0d163d48a6440b973ce8d2dfb06606`，本次已实际解压复验。压缩文件本身 SHA-256 为 `1f34cc854859c5c057ecda39b5fcc3f67f4f40670baadf66567397b5e4174155`。

## B2 修订走查

[从 19:00 直接进入提醒](prototype/index.html#time)，也可从任务 → 提醒 → 添加提醒进入。点数字输入 07:15，拖过 12:00、17:00 和 19:00，松手后查看刻度与下方目标时间。关掉五分钟吸附，在 18 时主刻度点按，用方向键微调。保存并重新打开或按 Esc 逐层返回。

[四时段对照图](source/time-arc-B2.png)来自 1340 × 840 的 B2 离线原型，四个 468px 宽的控件按上午、下午、傍晚和夜间排列。13:30 处于调节反馈中，其余三张为静止状态。日期由当前演示表单处理。生产日历、时区和分段输入须按[设计](design.md)保留。

Windows 系统，无头 Chromium 151.0.7922.34。直接打开本地 HTML。脚本位于 `temp/skills-hub/dev/2026-12-22-git-graph-and-vault-files/`，依次用 Node 运行，属于本机原型走查。

- `reference.cjs` 打开技能原件，实看静止与拖动，核对弧形滑块、逐位读数、辉光和底部联动。
- `arc-check.cjs` 初次发现关吸附点 18 时返回 17:59。改为等分 1440 分钟后再限幅。窄屏键盘焦点框曾压住刻度，已向外移开。复测通过八个时段边界、方向键与翻页、首末分钟、快速反向、越界、取消、五项快捷操作、无效输入拦截及正常保存。重开回读 2026-12-25 19:03 每周，再取消编辑，原值仍在。降动效、强制颜色、闲置停帧与两次 Esc 回焦通过。320 × 568 下复核四主题 × 明暗 × 三密度 × 三字号共 72 组指定容器的横向尺寸。
- `time-touch.cjs` 在 320 × 568 的 Chromium 模拟触摸环境中连续拖过四段至 20:55，验证取消第二次拖动后恢复、吸附切换、触控区域和保存重开。首次拼图时误把截图字节当作文本，改为显式转换后核对四张宽度及实际图像。触屏结果限浏览器模拟。
- `all.cjs` 最终重跑原型全流程通过。连续拖动依次显示 06:40、14:40、18:55、21:35，原有 Git 图等 24 种组合回归通过。此次无真实资料库、通知、跨时区或 Electron 产品验证。

## 路线和源码定位

| 条款 | 从初始状态如何走查 | 入口 |
| --- | --- | --- |
| S01–02 | 选“合并海岸调查笔记” → 第二父 → 潮汐观测.md → 返回。切引用、查“采样”、加载更早记录、选根提交 | [history.js](prototype/history.js) gitRows、gitView、commitPane、diffView |
| S03–04 | 点图的工作区或右侧更改，暂存一项、取消再暂存、写多行说明并提交。推送后看余项，再在同步里改勾选、取消重开或确认 | [history.js](prototype/history.js) changesPane，[commands.js](prototype/commands.js) publishLocal、remoteView、gitAction |
| S05 | 打开知识库“潮汐观测.md”，改正文，点版本历史，选 Git 或保存版本，比较并回文稿 | [files.js](prototype/files.js) notePane、filesView、compare 和 [history.js](prototype/history.js) diffView |
| S06–09 | 展开 .agents 读自建和受管示例。显示规则填入示例、保存，回文件树显示隐藏项、清空。标签列表上浮。Ctrl/⌘ 点文件切换选中，Shift 连选或右键、Shift+F10 查看两类路径与锚点 | [files.js](prototype/files.js) rulesFor、treeHtml、treeMenu、clip，[workspace.js](prototype/workspace.js) settingsView |
| S10 | 点海岸照片进弹层，切原图、Esc。再点刷新目录.cmd 看中央操作。切换 Web 比较 | [files.js](prototype/files.js) showPhoto、notePane |
| S11–12 | 任务正文或相关资源进入同一文稿。提醒 → 添加提醒，重开编辑、删除 | [workspace.js](prototype/workspace.js) taskView、reminders、editTime |
| S13 | 进入全天日弧，拖动和键盘微调，切换吸附，编辑精确时间并核对目标值 | [time-arc.js](prototype/time-arc.js) timeCard、horizon、mountTimeArc、rollDigits。[time-arc.css](prototype/time-arc.css) #sky、.orb、.sky-beam、.sky-shortcuts、强制颜色与降动效 |
| S14–15 | 设置 → 数据与存储四页。工作台 → 编辑看板 → 卡片设置，调整宽度、恢复、移除、取消整板，再改名保存 | [workspace.js](prototype/workspace.js) settingsView、homeView、card、workAction |

## B1 首轮验证记录

Windows，Playwright 驱动本机无头 Chromium 151.0.7922.34，直接读取 file URL。脚本及截图留在 `temp/skills-hub/dev/2026-12-22-git-graph-and-vault-files/`，本机 `node temp/skills-hub/dev/2026-12-22-git-graph-and-vault-files/all.cjs` 依赖已缓存的 chromium_headless_shell-1234，其他机器可按上表重走。检查结果限本版本。

1. 初次桌面流程在返回“设置”后查找文件结构超时，实际仍位于上次打开的知识库设置。改为显式选“数据与存储”，保留设置页面记忆。初次 390px 截图发现右侧详情盖住首屏图，修正初始布局并在任何导航前断言工作区行可见。合并脚本时出现重复声明，隔离脚本变量作用域后重跑。
2. 最终整轮通过。1440×856 经过合并第二父、文件和根提交差异、查找、暂存/撤销、提交、纯推送保留两项、范围取消与同步、分叉阻断、只读和无仓库。核对 .agents 两种文本、草稿比较、规则错误和清空、键盘标签回焦、五项相对路径与完整路径、图片解码及 Esc 回焦、Web 操作替代。提醒新增、修改到 01:15、删除，四个存储分区、重建取消、卡片取消与保存均走通。
3. 390×844 复核首屏、详情、工作区、比较、图片、提醒、设置和卡片。双 Esc 从编辑回提醒再回按钮。320×650 触摸密度检查五个模块的容器。降动效下图页四主题 × 两模式 × 三密度共 24 种组合，所测容器未见意外横滚。一次连续拖动依次显示上午 06:40、下午 14:40、傍晚 18:50、夜间 21:30。图片失败重试回列表，额外检查 .agents 子目录显隐。整轮未捕获页面脚本异常。
4. 限制。演示数据有固定父边、固定差异样例和复用照片。图分页、索引、认证、权限、剪贴板、文件管理器、冲突处理、提醒、系统时间与持久化仅演示入口或状态。没有真实导航栈、十万行性能、原生 IME、触屏、桌面包或其他浏览器验证。A 原型负责完整壳层及 A22 的同步、恢复、冲突和备份。真实产品仍按[验收矩阵](verification.md)验证。

# Huhu 工作台（总体）

模块自动数据只写入 .huhu 下各自子目录。资源管理器隐藏每层点目录，保留普通点文件和用户自建的 Tasks、Archives、Wiki。索引和监听按 [受管文档目录](../../../../../packages/vault/src/paths.ts) 放行。增加模块落点时同步核对索引、删除、历史、包和 Git。整棵 .huhu/local 只供当前副本，导出、导入、同步均排除。

**验证受管路径**　用全新库同时创建同名普通目录和模块记录，断言两者的磁盘内容及界面入口。对修改过的目录名逐条辨别存储路径、用户可见标题和测试样本。命令面板按标题排序，不能用磁盘路径替换模块标题。Windows 与 Linux 的独占创建方式不同。在 Linux 的 OperationLog 提交前，目标可能仍与临时项共享文件身份。核对临时回执、设备号、inode 与链接数，保持外部别名拒读。回归见 [事务路径校验](../../../../../plugins/notes/src/engine/vault-path.ts) 和 [档案事务](../../../../../plugins/notes/test/archives.test.ts)。

## 这部分负责什么

Huhu 是以本地资料库（文档保存在文件中，计划与运行回执由 SQLite 保存）为根的桌面工作台：统一知识库（原文/Wiki/长期记忆）、任务、档案、账本、邮件、保险箱、SSH、homecli、自动化、版本与同步，外加 CLI 和 MCP 入口。0.0.1 的完整规格、决定和实施记录归档在
[`feature_2026-11-09-huhu-workbench-definition`](../../archive/changes/implemented/feature_2026-11-09-huhu-workbench-definition/README.md)；
其中 `decisions.md` 是 D-01…D-43 的完整台账（理由与否决做法），下面只列仍会约束后续开发、且容易踩错的部分。

## 从哪里读代码

| 问题 | 入口 | 需要知道的约束 |
| --- | --- | --- |
| 业务调用怎么进来 | [Dispatcher](../../../../../packages/kernel/src/dispatcher.ts)、[公开服务](../../../../../apps/engine/src/public-host.ts)、[桌面入口](../../../../../apps/desktop/src/renderer/main.tsx)、[浏览器入口](../../../../../apps/web/src/main.tsx) | 业务走 Engine 能力。桌面通过 `window.huhuHost` preload 调用宿主功能；浏览器入口使用 Web 宿主与已受理的共享会话。CLI/MCP 的工具开放、授权与撤销在引擎中落实。 |
| 桌面窗口标题栏与窗控（P01） | [window-chrome.ts](../../../../../apps/desktop/src/main/window-chrome.ts) | 桌面 `titleBarOverlay` 底色固定透明（`#00000000`），仅随主题与失焦切换 `symbolColor`，防止原生物理遮挡模态遮罩；若用户实机反馈透明叠加对比度或命中异常，按 R1 决策启用二号方案。 |
| 工作台单一全局时区（P02） | [settings.ts](../../../../../packages/contracts/src/settings.ts)（`dateTime.zone`）、[boot.ts](../../../../../apps/engine/src/boot.ts) | 全工作台任务、提醒、自动化计划与所有账本业务日动态读取同一 Vault 时区，删除所有分散的规则级/账本级时区设置（仅第三方 CSV 与 HomiBook 导入保留来源时区参数）。 |
| 知识库/Wiki/长期记忆（#18） | [knowledge-memory.md](knowledge-memory.md) | 原文、Wiki、记忆三层统一经 `knowledge.*`/`memory.*` 提供；仅 YAML `tags` 生效；受管属性只读；删除走系统回收站，遗忘墓碑跨还原持续拦截。 |
| 插件怎么贡献界面、命令和首页卡片 | `packages/workbench/src/contributions.ts`，各 `plugins/*/src/ui/index.tsx` | `homeWidgets` 卡片 id 形如 `widget:<插件>:<卡片>`；内置卡片仍由首页渲染（D-37）。 |
| 列表为何不刷新 | `packages/workbench/src/engine-client/query.ts` 的 `ENTITY_CAPS` | 引擎发 `entity.changed`（kind）→ 失效哪些查询前缀由这里映射；新增实体种类必须同时发事件并登记，否则 5 秒 staleTime 内是旧数据 |
| 版本号 | 根 `package.json` + `scripts/sync-version.mjs --check` | 单一来源；release 工作流要求标签等于该版本，rc 后缀可用（D-32/D-35） |
| UI 样式与组件 | [共享样式入口](../../../../../packages/ui/src/styles/index.css) · [设计系统](design-system.md) | 共享控件、外壳、插件样式各有归属。数据列表使用 `DataTable`，笔记正文的阅读表格保留编辑器语义。OK 的 Tailwind 限定在编辑器作用域。[编辑器决定](../decisions/2026-11-15-knowledge-editor-ok.md) |
| 全文索引 | `packages/vault/src/index/vault-index.ts` | `node:sqlite` FTS5 内存库（D-34）；“清除搜索索引”只清 FTS（D-41） |
| 状态目录 | `Vault.stateDir` | 通常 `<vault>/.huhu`；只读且不可写时在系统临时目录。插件状态路径一律用 `vault.stateDir`，不要手拼 `<root>/.huhu` |

## 后续修改必须知道的事实

- **被取代的决定**：D-07“不用 SQLite”被 D-34 取代（内存常驻要求 ≤ 600 MiB，Orama 做不到）；D-17 里的 Tailwind/shadcn 被 D-31 取代；D-06 里的 `health` 插件被 D-40 取消（健康检查在 kernel `capabilities/health.ts`，界面在外壳 `packages/workbench/src/health`）；“首版 1.0.0”被 D-32 取代为 0.0.1。知识库编辑器：D-08 / D-09 / D-31 在编辑器与样式上的结论被 [2026-11-15 决定](../decisions/2026-11-15-knowledge-editor-ok.md) 取代。读 `decisions.md` 时先看这些后继。
- **有意不做**：多窗口/“在新窗口打开 Vault”（D-36，单实例锁 + 一 Vault 一 Engine）；应用级数据库与跨会话最近 Vault 列表（D-26）；签名/公证/自动更新（D-25）；多语言（D-28）。
- **写入**：单 Vault 单写者锁；单文件原子写；多文件操作走 `.huhu/operations/` 日志，数据页“未完成操作”读 `vault.pendingOperations`，关闭/切换 Vault 前有未完成操作必须先备份。
- 单元测试在各包的 `test/`，端到端测试在 `tests/e2e/`。标签发布要等三个平台的打包作业通过，合并并校验安装包摘要后创建草稿。带预发布后缀的标签生成预发布草稿。[常规 CI](../../../../../.github/workflows/ci.yml) · [发布工作流](../../../../../.github/workflows/release.yml)

## 启动与工作台导航

v0.0.19 部分替代 D-26。桌面端在 Electron 用户配置中只记住上次主动打开成功的目录、资料库 ID 和只读标志。目录列表仍限本次运行。正常退出后[恢复](../../../../../apps/desktop/src/main/startup-vault.ts)必须校验身份，禁止新建或升级写权限。目录失效或换库回到选择页。主动关闭资料库清除记录。设置了 `HUHU_VAULT` 的进程忽略个人选择且不更新它。

有常驻[图标栏](../../../../../packages/workbench/src/shell/ModuleRail.tsx)时原位显示文字，保留节点和焦点，工作区和原生标题栏共用偏移。窄屏及专注模式没有常驻栏，才使用左侧抽屉。验收时同时核对 Esc、未保存守卫、通知居中、原生窗控和宽窄互切。

## Vault 自带的 Agent 技能

Huhu 发行的操作指南 `huhu-guide` 和插件开发指南 `huhu-dev` 在仓库根目录 `skills/` 维护。需要改指南时改这里，Vault 里的 `.agents/skills/<技能名>/` 是安装位置。离线命令 `huhu --skill` 直接读取 `huhu-guide/SKILL.md` 和该技能 `references/` 下的 Markdown，不包含 `huhu-dev` 或根 `skills/README.md`。公开截图放在仓库 `docs/screenshots/`，只由用户文档和技能索引跨目录引用。[技能源目录](../../../../../skills/README.md) · [CLI 入口](../../../../../apps/cli/src/main.ts)

新建或打开可写 Vault 时，Engine 先恢复写入事务，再按随包清单补齐缺失文件、覆盖清单内已修改的文件。桌面重新连接常驻 Engine 也触发同步。每个技能独立写入，清单外的文件保留，失败项进入健康中心。维护这条路径时需同时核对首次打开和重新连接。首次同步时核对清单内的文件字节，桌面重连另看[常驻 Engine 用例](../../../../../apps/cli/test/engine-lifecycle.test.ts)。[同步实现](../../../../../apps/engine/src/bundled-skills.ts) · [启动顺序](../../../../../apps/engine/src/boot.ts) · [重连接口](../../../../../apps/engine/src/local-control.ts) · [取代指南插件的决定](../../archive/changes/implemented/refactor_2026-12-03-vault-bundled-skills/evidence.md)

## 独立 Web 构建

桌面通过 preload 获取私有 Engine，浏览器由网页访问密钥建立同源会话。两者使用[共享工作台](../../../../../packages/workbench-app/src/workbench.tsx)。[Web 构建](../../../../../apps/web/vite.config.ts)产出 `apps/web/dist`。桌面开发态从该目录加载，打包后从资源目录中的 `web` 加载。Linux 服务用[服务入口](../../../../../apps/engine/src/serve.ts)决定资源根。调试深链时先核对实际监听器返回的静态文件和会话身份。[桌面资源选择](../../../../../apps/desktop/src/main/engine-supervisor.ts) · [密钥边界](mcp-gateway.md)

## 插件发现与启停

插件中心和导航共用 `packages/workbench/src/plugins/plugin-order.ts`。当前设备按资料库保存显示顺序，筛选时只替换可见项的槽位。顶部固定工作台和有入口的活动插件，底部放系统模块，展开时还可进入导览。MCP 管理由[插件独立提供](mcp-gateway.md)。排序不应触发启停、调整依赖顺序或放宽工具权限。

[插件中心](../../../../../packages/workbench/src/plugins/PluginCenterModule.tsx)的行选择和启停是两个独立的焦点。列表及详情的开关都显示 `desiredEnabled`，共用写入保护、授权确认与错误处理。运行中断或启用未就绪时另列状态。切换其他行的开关保留当前详情，筛选移除当前行时按原规则重新定位。

内置插件共 10 项。每个插件在 `plugins/<id>/` 维护独立清单、引擎、界面和测试。参见 [MCP 管理清单](../../../../../plugins/mcp/huhu-plugin.json) 与[两端边界](../../../../../skills/huhu-dev/references/builtin-plugins.md#约束插件边界)。[显示顺序](../../../../../packages/workbench/src/plugins/plugin-order.ts)由插件中心与左栏共用，按资料库保存的排序优先。新库默认启用 `notes`、`tasks`、`automations`、`mcp`，默认关闭 `homecli`、`ledger`、`mail`、`safe`、`ssh`、`versioning`。[默认集合断言](../../../../../packages/kernel/test/builtin-plugin-defaults.test.ts)

清单未指定 `defaultEnabled` 时按关闭处理。资料库内的明确选择优先于缺省值。插件可被发现，不代表其后台、命令或工具应当运行。检查启停问题时分别核对清单、持久选择、依赖、运行时及实际调用方可见的能力。停用后再启用时检查原计划与来源身份，避免重复创建。[偏好](../../../../../packages/kernel/src/plugin-preferences.ts) · [运行态](../../../../../packages/kernel/src/plugin-manager.ts)

共享构建选项接受调用者显式传入的仓库根目录。Babel 插件从根工作区解析，PDF.js 从 Notes 插件解析。Vite 与 electron-vite 各自加载入口配置以核对依赖和本地资源。[构建选项](../../../../../scripts/workbench-vite-options.ts)

## 通知灵动岛

Windows 的原生拖动矩形会先于页面接收点击。左右拖动区在通知按钮边缘结束。调整布局后，用 [Windows 原生命中测试](../../../../../tests/e2e/window-chrome.spec.ts)核对胶囊左、中、右均为 HTCLIENT，两侧空白仍可拖动。

引擎就绪后，[工作台装配](../../../../../packages/workbench-app/src/workbench.tsx)按库挂载[通知入口](../../../../../packages/workbench/src/notifications/NotificationBell.tsx)。展开本身不写入，单条点击只标记该 ID，邮件和计划仍由原来源导航处理。批量操作针对当前库，通知中心直接进入健康中心的通知分区。系统通知和新信的产生条件独立于这个入口。

居中以窗口为准。侧栏、系统窗控和库名会改变[标题栏](../../../../../packages/workbench/src/shell/WindowTitleBar.tsx)可用空间。调整布局时，用[无头 Web 旅程](../../../../../tests/e2e/workflows/notification-island.spec.ts)分别量触发器和面板的中心，再看触屏展开图上缘是否残留原胶囊。桌面端另查[打包窗口](../../../../../tests/e2e/packaged/packaged.spec.ts)的坐标、回焦和写入回执。触发器、未读标记和底部操作使用主题的强调色，弹层与面板共用底色。切换明暗时检查八套配色、关闭焦点与高对比度。在展开前测入口底色，切换主题时等待按钮的颜色过渡结束。触屏点击后隐藏的入口可能还带有悬停色。等字体加载完成后，用 Chromium 读取中文标题、混合数字的正文和时间所用字形，确认来自随包字体。

## 全局新建与派遣资源

[AppShell](../../../../../packages/workbench/src/shell/AppShell.tsx) 在工作台右上角挂载[快捷新建](../../../../../packages/workbench/src/home/HomeQuickActions.tsx)。`+` 通过 `FloatingActionMenu` 向下展开，在各模块都可用。[QuickActions](../../../../../packages/workbench/src/shell/QuickActions.tsx) 按资料库写权限、已启用模块、注册命令及对应能力筛选「新建任务」「新建笔记」「记一笔」。没有可用动作时隐藏入口。菜单中的「新建笔记」默认选中空白模板。打开功能标签的加号仍只负责导航。

[命令面板](../../../../../packages/workbench/src/command-palette/CommandPalette.tsx) 和全局 `Mod+Shift+N` 以 `quick-note` 预选「速记收集」。用户确认后由笔记模块创建普通笔记，正文结构见[知识库模板](knowledge-memory.md#速记收集)。

[健康中心](../../../../../packages/workbench/src/health/HealthModule.tsx) 的 `DispatchCapacity` 在任务能力可用时读取 `tasks.dispatch.resources`。任务执行卡提供跳转，容量数据在健康中心手动刷新。刷新失败时保留上次成功读数并标明错误。

| 范围 | 指标 |
| --- | --- |
| 本机与当前库占用 | 本机活动名额、本机保留名额、当前库活动运行、当前库保留进程 |
| 当前库等待情况 | 排队积压、最早排队、待核实积压、最早待核实、等待原生回答、最早等待原生回答 |

## 看板与关窗

默认看板保留四张卡，习惯卡需主动添加。在默认布局中它与专注卡并排。自定义布局只有在末行右侧放得下且无碰撞时才补位，避免移动用户的已有卡片。取消自定义不得写入布局。[布局计算](../../../../../packages/workbench/src/home/dashboard-layout.ts) · [实测](../../archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/evidences/17-integration.md)

桌面和 Web 读取同一份 Vault 看板布局 `.huhu/home/widgets.json`。各工作台编辑各自的草稿，提交带基础 revision 和幂等键，收到保存回执后才接受新的布局。旧查询需在发布回执前结算，防止迟到的读取覆盖保存结果。桌面原生关窗结算看板和文档，保存失败或回执未确认时用户可保留窗口重试，也可按提示退出。 [看板能力](../../../../../packages/kernel/src/capabilities/home-dashboard.ts) · [工作台看板](../../../../../packages/workbench/src/home/useDashboard.ts) · [桌面退出](../../../../../apps/desktop/src/main/index.ts)

2026-11-23 同条件四候选对照后采用 `react-grid-layout@2.3.0`：公开传感器、坐标与尺寸约束负责手势，Huhu 保留草稿、提交修订与碰撞让位。键盘和指针共用布局变换；宽窄视图保持同一实例节点。RGL 的格位没有变化时可能跳过活跃卡渲染，公开 onDrag/onResize 回调负责刷新像素反馈；放置预览复用同一 compactor 结果，不能只依赖上游滞后一拍的占位节点。Escape 与 touchcancel 先标记领域回滚，再通过正常 stop 清理手势监听，不能靠重挂载销毁卡片。源码鼠标、触摸取消、单次跨格停住与键盘回归通过。[生产画布](../../../../../packages/workbench/src/home/DashboardGrid.tsx) · [选型及冻结夹具](../../archive/changes/implemented/feature_2026-11-19-issue-10-widget-dashboard/evidences/W01-01-grid-comparison.md)

## 模块凭据与邮件通知

- Safe 保存个人网站与应用账号，由主密码保护。Mail、Git HTTPS、Agent CLI、Automations 分别拥有运行凭据。Safe 锁定不阻断模块正常认证。桌面凭据宿主的本机密文在 Vault 之外，绑定本机 Vault 实例，通过系统凭据后端保护密钥，Linux 使用 Secret Service。Vault 包可恢复新版 Safe 密文和模块配置，模块认证须按所属模块重新配置。旧版从 Safe 引用运行凭据的约定已被替代，旧格式迁入不在本批范围。 [Safe 个人记录](../../../../../plugins/safe/src/engine/personal.ts) · [桌面凭据宿主](../../../../../apps/engine/src/module-credential-host.ts) · [模块装配](../../../../../apps/engine/src/boot.ts)
- Graph 中旧邮件回到邮件接收文件夹时更新列表，用户不会再次收到新信通知。新信通知需要非首扫增量中的到达证据和未读状态。观察身份、待确认与延后通知随同步状态保存，翻页、缓存窗口替换和重启仍可区分旧信回流与新信到达。独立补列可更新列表，通知判断仍以增量为准。 [Graph 增量](../../../../../plugins/mail/src/engine/graph-mail.ts) · [邮件缓存与通知](../../../../../plugins/mail/src/engine/message-cache.ts)
- Mail 账号行未读与联系人列表使用相同的邮件副本选择规则；可重建缓存损坏时保留账号定义和管理入口，不能把缓存故障显示成账号消失。账号栏和联系人栏宽度保存在 Vault settings 中，窄屏只改变显示投影。[副本选择](../../../../../plugins/mail/src/engine/mail-copies.ts) · [账号摘要](../../../../../plugins/mail/src/engine/message-cache.ts)
- 模块只注册一个导航离场守卫，Mail 在其中依次结算草稿和分栏偏好。分栏写入必须等待写权限查询，离场时排空包括等待期间新增的写入；失败保留原目标值供重试。成功回执取消同 Vault 的旧设置读取后再更新缓存，避免重挂载恢复旧宽度。2026-11-23 的延迟与失败桌面回归已验证这条约束，最终发布包仍单独验收。[保存协调](../../../../../plugins/mail/src/ui/useMailPaneWidths.ts) · [模块守卫](../../../../../plugins/mail/src/ui/MailModule.tsx) · 本次证据（本机原件 `temp/skills-hub/dev/feature_2026-11-23-closeout-preview-release/integration/legacy-7984bff4/mail-lifecycle.json`）

## 历史验证范围（f6c4e0d5）

应用与驱动固定在 `f6c4e0d5` 的 Linux AppImage 验过关窗、Web、看板、任务、Agent 历史和邮件认证恢复等路径。Graph 通知有真实 Engine 集成证据。真实线上 Gmail/Microsoft/IMAP/SMTP、第二台 LAN 设备、Windows/macOS 安装与系统凭据后端、完整 GNOME 窗口操作、真实 OS 输入法与读屏矩阵仍待实机核验。#7 SSH 暂停，#11 与 #12 超出本次收尾范围。

## 0.0.1-rc.2 留下的历史验证说明

- 三平台真机验证（Windows/macOS 实机，仅 CI 与 Linux 本机跑过）；8 小时 soak；KN-03 / SF-07 / AG-06 手动记录；VS-05 / VS-08 真实远端。
- 编辑输入延迟 p95 ≤ 16 ms：非空闲机器上 13.0–16.4 ms，负载下 43.9 ms；需在空闲机器上正式测一次。
- rc.2 草稿 Release 未发布；之后的两个提交（清除搜索索引等）未推送，不在 rc.2 中。

相关历史交付见[归档验收](../../archive/changes/implemented/feature_2026-11-19-huhu-issues-3-10/evidence.md)。

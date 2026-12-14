# Wave 7 七项变更冻结候选独立终审报告

**放行意见：暂缓放行（HOLD）。**

本轮候选修复了上轮点名的 Versioning、Notes 控件重绘，补齐了邮件分隔条、档案展开按钮、标签和任务圆形控件的触控验证，也补齐了命令面板及账本图表的动效测量窗口。第二台实体电脑按用户最新决定豁免。

仍有两项可以从生产实现确认的 P1 问题，以及一项 UX12 验收证据缺口。另发现自动化旧查询名仍有残留。未发现证据充分的 P0。

## 一、审查身份与范围

| 项目 | 记录 |
|---|---|
| Herdr Core 终端 | `t2ph` |
| 派发模型与档位 | `gpt-6.3-astra`，`xhigh` |
| 审查方式 | `dev-review` 两轴独立只读复审 |
| 工作目录 | `/home/wta/projects/huhu-qa7` |
| 远端基线 | `origin/main@c38e8c9443a3d79f3da9ec7da5ef9b243beccef8` |
| 全量验证基准 | `758a21e44f124156a35f8b345d07e142fe7f44f2` |
| **本次最终候选** | **`4dd548fe348335774c415177152b738d995b0886`** |
| 版本 | `0.0.4` |
| 派发单 | `.agents/system/herdr-core/2026-12-12-seven-independent-review/t2ph/task01.md` |
| 上轮报告 | `.agents/system/herdr-core/2026-12-12-seven-independent-review/t2n3/report01.md` |
| 本轮回执 | `.agents/system/herdr-core/2026-12-12-seven-independent-review/t2ph/report01.md`，由 CLI 写入 |

下文采用以下路径简称。

- `E/` 为 `/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/frozen-4dd548fe348335774c415177152b738d995b0886/`。
- `O/` 为 `/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/frozen-758a21e44f124156a35f8b345d07e142fe7f44f2/`。
- `C/` 为 `.agents/dev/changes/`。
- `P/` 为 `C/2026-12-05-program-issues-21-24-25/`。
- `F/` 为 `tests/e2e/`。
- 其他源码路径相对于工作目录。

正式范围采用 `P/goal.md`、`P/program.md` 及本轮派发单。核对七份规格、六份原型签收、#28 最新决定、七张最终验收票和七成员根目录下的 61 份实施记录，按具体行为追查生产调用者及验证原件。

基线到冻结提交共有 1,299 个差异文件，增加 57,305 行、删除 43,085 行。全量基准到最终候选共有 42 个差异文件，增加 1,478 行、删除 622 行。

实际重点审查了权限和事件协议、任务与计划身份、HC 启动及重启、公共组件及作者检查、触控可达性、动效采样、视觉矩阵、Linux 实包以及发布工作流。逐项核对历史回归映射和实包报告，直接复算部分 trace，抽看签图、输入联系表、放大文字截图和正常播放连续帧。

没有逐行审阅全部差异或逐帧观看全部录像。未将 Lead 的人工观察登记为本人亲测。本次为独立会话，仍有同模型家族可能共享判断盲点的限制。

未派发、未运行测试或新探测、未构建、未改动文件、未操作远端或发布。

## 二、两轴独立结论

| 审查轴 | 结论 | 主要依据 |
|---|---|---|
| 规格符合性 | **不通过** | UI09 AC6 仍有生产反例，粗指针命中区存在明确缺口。UX12 布局成本对照及端到端亲手走查证据尚不完整。 |
| 工程规范 | **不通过** | 公共控件状态归属仍可被业务祖先及原生展开控件绕过，作者检查未拦截实际生产写法。自动化旧查询名称清理尚未完成。 |
| 发布准备 | **暂缓** | Linux 实包及部署已有成功原件。修订后仍需影响重验和最终 SHA 独立复核。远端 CI、正式资产及发布后回读待执行。 |

## 三、冻结身份与影响重验

### 3.1 源码和制品

`git rev-parse HEAD`、本地 `origin/main`、合并基点、`E/candidate.sha` 与 `E/build-info.json` 对应派发范围。最终构建元数据时间为 `2026-12-12T18:01:42.867Z`。

核对 `E/linux.sha256`、`desktop/SHA256SUMS-linux-x64.txt`、`server/SHA256SUMS-server-linux-amd64.txt`、`verified-desktop-sums`、`verified-server-sums`、`desktop-package.log`、`desktop-sums.log`、`server-build.log` 和实包验收报告。

| Linux 制品 | 已有记录中的 SHA-256 |
|---|---|
| `HUHU-0.0.4-linux-x64.AppImage` | `b513dfc0c3e613cbb9a5018511616108d7b7c77618774dde473f903100cc45e1` |
| `HUHU-0.0.4-linux-x64.deb` | `e99355e6aa5dec88b95f80389a6418e0dec73470c9989a6dc66f0bf508bc031b` |
| `HUHU-0.0.4-server-linux-amd64.tar.gz` | `64095f4a8a2cd5d8b9fd663e8ca0fd246da3459b318b585cec0c6e921ada6808` |

已有摘要及校验记录相符。本次没有重新计算二进制摘要。AppImage 和 Server 均有真实执行记录，DEB 只确认构建及摘要。

### 3.2 全量基准和最终 SHA 分账

| 原件 | 实际结果 |
|---|---|
| `O/tests.log` | 主单测 4,122 通过、9 跳过、2 失败。Wiki 发布轮询仍为 `running`，并发重建遇到 `NOT_FOUND`。 |
| `O/recheck-1-knowledge-wiki.engine.test.ts.log`、`O/recheck-2-knowledge-wiki.engine.test.ts.log` | 同一基准 SHA 整文件两轮各 6/6 通过。 |
| `O/vendor-tests.log` | 参考实现单测 9,148 通过、4 跳过，独立计数。 |
| `O/jammy-desktop/run.log`、`O/native-suite/run.log`、`O/journeys.json` | Ubuntu 组 1,180 通过、63 跳过、4 失败。本机 Linux 5 通过。合计 1,185 通过、63 跳过、4 失败。两个实际运行组均为单 worker。 |
| `O/integrated-rechecks/run.log` | 原四条失败用例定向复测 4/4 通过。 |
| `E/commands`、`E/status.tsv`、`E/artifact-commands`、`E/artifact-status.tsv` | 最终 SHA 的版本、证据检查、lint、格式、knip、串行类型检查、领域形式核验、参考实现目录及补丁重放检查成功。动效和视觉首轮存在非零退出码。 |
| `E/tests.log` | 最终 SHA 定向单测 16 文件、195/195 通过。另有 `unit.log` 9 文件、118 通过，及 `unit-{ssh-cert,cli-headless,hc-machines,hc-runtime}.log` 等专项，存在重叠，不合并计数。 |
| `E/collection.json` | 收集 1,259 条 E2E。该数字只表示收集结果。 |
| `E/journeys.json`、`E/affected/run.log` | 最终 SHA 关联复验 74/74 通过，0 跳过、0 flaky。包含基准四条失败用例。 |
| `E/archives-recheck/journeys.json`、`E/keyboard/journeys.json` | 档案 E04 与 SSH 键盘专项分别连续 5 次通过。 |
| `E/qualified/journeys.json`、`E/signed-desktop/journeys.json` | 桌面专项 15 通过，签收原型专项 24 通过。 |
| `E/historical-regressions.tsv`、`O/journeys.json`、`E/journeys.json` | 118 条历史记录对应 72 个不同用例，均能在全量基准定位通过结果。其中 5 个不同用例直接出现在最终 SHA 的 74 条关联复验中。 |

基准四条失败包括 1 MiB Markdown 可编辑时间、5,000 行文档编辑延迟、P04 首次扫描和 `1280×800 DPR 1.5 light text 100%` 键盘聚焦。最终候选对应性能记录为 450ms 和 80 次输入 P95 12.9ms，扫描及键盘路径恢复通过。

历史表的 `current_sha` 仍为 `758a21e44…`。不能据此填报最终 SHA 全量通过，也没有发现本轮把这张表重新标成最终候选的依据。

### 3.3 影响范围判断

`E/impact.txt` 与实际 Git 差异相符。本轮修订集中在共享控件、Notes、Versioning、Mail、账本、标签菜单、自动化查询失效映射、作者检查、视觉和动效测量。未见调度器、领域存储、统一 Host 服务端实现或参考实现发生对应变更。

按 `P/goal.md` 的影响重验规定，未受影响的基准结果可以保留出处。本次没有仅因 SHA 改变要求重复所有未受影响套件。

以下边界仍须保留。

- `TabStrip.tsx:410` 按 `popup.kind` 分离浮层生命周期。已有旧版失败、单测复现及本轮五次专项恢复记录。
- `F/workflows/archives-tabs.spec.ts:275–287` 增加字段与正文合并读回等待，仍检查磁盘及重开结果。该记录能证明合并读回完成后的关闭行为，未独立证明保存后立即关闭时出现的模态一定已经消失。
- 公共 CSS、交互规则与作者检查影响多个实际入口。以下 P1-01、P1-02 说明现有影响重验没有覆盖全部同类生产写法。

## 四、上一轮六项发现逐项复核

| 上轮编号 | 本轮判定 | 复核结果 |
|---|---|---|
| P1-01 公共控件及作者门禁 | **点名路径关闭，同类问题仍阻塞** | Versioning 文件行与 Notes 列表、大纲、档案行已转共享控件。HomeCLI 历史和机器管理仍存在同类生产反例。 |
| P1-02 粗指针命中区 | **点名路径关闭，同类问题仍阻塞** | 档案展开、短标签、邮件两处分隔条、任务圆形操作及窄屏底栏已有修订与专项。壳层、任务分隔条及 320px 任务月历仍有缺口。 |
| P1-03 动效测量窗口 | **原问题关闭** | 命令面板正常完成、反向、减动及账本期间改变均进入正式采样，显式呈现延后时已扩展成本窗口。剩余证据问题另列 P1-03。 |
| P1-04 A01 跨电脑 | **当版豁免关闭** | 12 月 12 日用户明确免除第二台实体电脑，同机独立 LAN 客户端证据保留。未将其登记为跨物理机器实测。 |
| P2-01 旧自动化失效映射 | **点名分支关闭，清理仍未完成** | `automation-activation` 和 `automations.activations` 生产映射已删除，尚有退役的 `automations.preview`。 |
| P2-02 Notes 废弃按钮样式 | **关闭** | `plugins/notes/src/ui/notes.css` 中 `.notes-text-button` 及对应悬停、危险状态已清除，生产使用范围未见残留。 |

## 五、本轮阻塞及其他发现

### P1-01　HomeCLI 普通控件仍由插件绘制交互状态，作者门禁漏检

**性质为生产实现和开发门禁缺陷。**

依据核心 UI `spec.md:26–34,42–48,54–59` 的 Q01、Q02 和 AC6。插件可以组织业务布局，普通操作的外观、悬停、展开、焦点和交互热区由核心负责。

上轮指定路径的修订有效。

- `plugins/versioning/src/ui/VersioningModule.tsx:240–252,606–620,652–668` 已使用共享行布局。
- `plugins/notes/src/ui/NoteExplorer.tsx:76–112`、`NoteInspector.tsx:56–76`、`archives/ArchivesSidebar.tsx:49–65` 已改用共享按钮和图标按钮。
- `packages/ui/src/styles/components/btn.css:212–232,253–273,302–322` 承担相应控件状态。
- `scripts/ui-author-fixtures.test.mjs:380–423` 增加实际组合的正反夹具。`E/guard.log` 和 `E/signed-author-fixtures.log` 均有通过记录。

仍保留以下生产反例。

| 实际入口 | 代码及复现条件 |
|---|---|
| HomeCLI 历史记录 | `plugins/homecli/src/ui/HomecliModule.tsx:1967–1984`，`history/HistoryPanel.tsx:105–141`。打开历史列表，悬停记录、键盘聚焦固定按钮或展开记录。`homecli.css:307–316` 的 `.homecli-history-list-row:is(:hover, :focus-within, :has([aria-expanded="true"]))` 直接绘制整行背景。共享 `Button layout="history"` 与独立固定按钮共同受业务祖先状态影响。 |
| HomeCLI 机器管理 | `plugins/homecli/src/ui/HomecliSettingsPage.tsx:161`，`HcMachinesDialog.tsx:266–288`。打开机器列表，悬停或展开机器。原生 `details > summary.homecli-machine-summary` 由 `workbench-tools.css:704–718,789–791` 定义最小高度 38px、圆角、指针、悬停与展开背景及箭头方向。 |

这两个入口均位于 xterm 专业内容根之外。机器状态、目标地址、历史信息和固定动作属于普通工作台业务界面。

门禁漏检路径可以从实现解释。

- `scripts/check-ui-authors.mjs:228–258` 对含兄弟节点的祖先收集依赖 `fullRow`。共享 `Button` 的判断只包括 `layout="item"`，遗漏 `layout="history"`。
- 历史行的尾部 `span` 携带独立动作，祖先收集在该处停止。
- `scripts/check-ui-authors.mjs:182` 的原生控件集合只含 `button`、`input`、`select`、`textarea`。
- `scripts/check-ui-authors.mjs:276–293,383–400` 的状态绘制检查依赖上述归属识别。现有生产 lint 和夹具通过时，两个实际入口仍然存在。

这些路径部分沿用旧实现，属于本批全仓控件清理范围。本轮没有据此认定它们全部由最新修订引入。

**放行要求**

将历史行和机器展开操作的普通交互状态交给共享行、展开控件或对应业务无关变体。保留插件的列结构与业务信息。以含独立尾部按钮的历史行、原生 `summary` 展开行为补充违规夹具，同时保留合法布局及专业适配反向样例。验收生产门禁和键盘、指针、展开状态。

### P1-02　粗指针命中区仍未覆盖全部共享分隔条及月历日期

**性质为生产 DOM 和 CSS 可确认的尺寸缺口。以下新增入口未进行现场命中测试。**

依据核心 UI `spec.md:30` 和 UX `spec.md:130`，粗指针可交互控件至少需要 44×44 CSS px 的命中区域。

#### 已修复入口

`packages/ui/src/styles/tokens.css:40–41,83–87`、`components/content-controls.css:93,211–239,314–317` 已补齐短标签、圆形控件、展开按钮和邮件分隔条的公共尺寸。

`plugins/mail/src/ui/MailPaneSeparator.tsx:6–39` 观察实际分隔轨宽度，`MailModule.tsx:1280–1284` 与 `mail.css:51–64,97` 使用共享轨道尺寸。壳层底栏通过 `packages/workbench/src/shell/shell.css:2523–2529,2781` 留出粗指针及焦点空间。

`E/touch.log` 记录 H5 320、390、Web 1280 和 Electron 1280 四组全部通过。`F/workflows/ui09-touch-targets.spec.ts:11–95,97–219,222–284` 包含边缘命中、触摸输入、键盘焦点、邮件拖动与保存、圆形操作及底栏四角检查。

底栏部分使用 `elementFromPoint` 判定命中对象。原件中未找到可单独复核的全部逐角 JSON 附件，因此只按代码断言和运行日志确认覆盖。

#### 尚未覆盖的实际入口

| 入口及条件 | 实现结果 |
|---|---|
| 宽屏粗指针 Web，打开设置或健康中心，展开模块侧栏并退出专注模式 | `packages/workbench-app/src/workbench.tsx:251–262,318`，`packages/workbench/src/shell/AppShell.tsx:617,647–663` 使用 `AdjustableSeparator variant="divider"`。`content-controls.css:297–313` 主体宽 1px，伪元素左右各扩 3px，合计约 7px。 |
| 宽屏粗指针，Tasks 容器至少 980px，显示分类侧栏或详情 | `plugins/tasks/src/ui/columns.ts:10–19`、`TasksModule.tsx:959–981`、`ColumnSeparator.tsx:29–44` 使用 `variant="edge"`。`tasks.css:436–443` 的宿主轨宽 8px，未见对应 44px 扩展。 |
| 320px 触摸视口，任务月历选择日期 | `TasksModule.tsx:746–749`、`TaskPages.tsx:48–65`、`TaskCalendar.tsx:44–73`。`tasks.css:612–618` 左右至少各 14px 留白，日历另有边框，`tasks.css:261–266,279–292` 为七列固定布局。日期按钮 `content-controls.css:129–137,211–226` 取格宽，仅统一最小块尺寸。按 320px 总宽计算，单格最多约 41.43px。 |

`packages/ui/src/components/AdjustableSeparator.tsx:42–72` 的分隔条实际接收指针和键盘事件，并非装饰线。粗指针规则只给 `pane` 变体提供完整分隔轨处理，不能由 Mail 专项推导另外两种变体达标。

**放行要求**

由核心统一解决 `divider`、`edge` 的粗指针有效区域及相邻入口冲突。调整 320px 月历布局或提供完整可达的日期选择方式。补录宽屏粗指针和窄屏日期按钮的实际边界、四角命中、拖动、邻接操作与键盘焦点，保留 819/820px 切换及阅读区域检查。

### P1-03　UX12 动效成本对照及全流程走查证据未闭合

**性质为验收证据缺口。已有正式动作预算可以成立，没有据此判定候选必然存在性能退化。**

依据 UX `guide.md:112–125`、`spec.md:126–136` 和 `tasks/12-integrated-verification-gpt-review-and-release.md:16–21`。

#### 1. 上轮测量窗口问题已关闭

核对 `F/helpers/ux-motion-journeys.ts:103–267,269–327`、`ux-motion-trace.ts:178–272,297–344,366–395` 及 `plugins/ledger/src/ui/LedgerCanvas.tsx:18`。

直接解析以下目录的明暗两套原始 trace，共 8 份、320 个正式动作样本。

- `E/motion-metrics/electron-shell-1797099285968-1397166/`
- `E/motion-metrics/electron-palette-reverse-1797099344378-1397166/`
- `E/motion-metrics/electron-palette-reduced-1797099369185-1397166/`
- `E/motion-metrics/electron-ledger-1797098681761-1397166/`

| 动作 | 原件复算结果 |
|---|---|
| 命令面板正常播放 | 40/40 次展开均在真实 `shell-search-expand` 结束后才记录稳定状态，随后才发出 Escape。展开窗口约 201.203–237.748ms。另有 40 次关闭。 |
| 命令面板快速逆转 | 40/40 次 Escape 发生在展开期间，另有 40 次关闭，已与正常完成分组。 |
| 命令面板减动 | 40 次打开均未检出该展开位移动画，另有 40 次关闭。 |
| 账本期间改变 | 80/80 次均有真实图表渲染与完成标记，业务反馈早于完成，完成不晚于稳定标记。完成时间约为输入后 397.100–429ms。 |

例如浅色正常面板样本 `mo11:palette-open:be49d875-a1a2-465d-b642-159b3bee68f6`，输入 `142768110120µs`，动画 `142768116174–142768306450µs`，稳定 `142768323939µs`，Escape `142768341421µs`。

浅色账本样本 `mo11:ledger-chart-period-february:47bdc548-1605-40d5-8589-ff1c8a17bf89`，输入 `142210513698µs`，渲染 `142210535604µs`，反馈 `142210555286µs`，呈现 `142210562918µs`，完成 `142210929998µs`，稳定 `142210963094µs`。

抽查这些样本的对应渲染主线程，未发现覆盖动作窗口的超过 50ms `RunTask`。另抽看 `light-command-palette-filmstrip.trace.json` 与 `light-ledger-chart-period-change-filmstrip.trace.json` 连续截图，所看片段可辨认正常展开及图表分阶段更新。

#### 2. 最终预算及首次失败必须同时保留

| 条件 | 实际结果 |
|---|---|
| 60Hz 正式入口 | `E/recut-60.json`、`motion-actions.tsv`。92 组 × 20 次，共 1,840 个入口样本。显式呈现全部可定位，业务反馈 P95 最大 50.7ms，显式呈现 P95 最大 86.626ms，慢帧占比最大 2.5%，GC 和其他长任务均为 0。 |
| 延后呈现 | 60Hz 有 178 个窗口扩展到相应呈现。独立 Event Timing 记录 1,750/1,840，不能将其写成全部输入均有浏览器 Event Timing。 |
| 任务完成后 5 秒退场 | `E/motion-departure.tsv`。浅色 20 次、190 帧、慢帧 2.6316%、时长 P95 187.246ms。深色 20 次、193 帧、慢帧 0.5181%、时长 P95 178.707ms。非 GC 长任务均为 0。 |
| 120Hz 对照 | `E/display120.txt`、`motion120.log`、`120-metrics/*/metrics.json`。Mutter 虚拟 1920×1080@120，Electron 任务详情三条开关、明暗共 240 次，120 个扩展窗口。反馈 P95 最大 33ms，显式呈现 P95 最大 47.037ms，超过 8.3ms 帧占比最大 57.442%，长任务为 0。 |
| MO11 独立专项 | `E/mo11-evidence/metrics.json`、`lead-summary.json`。另有 400 次，P95 34.5ms。测量窗口不同，独立计数。 |

60Hz 原件采用 Apple 明暗主题和任务、收件箱、账本各 1,000 条夹具。覆盖 Electron 44.9.1／Chromium 152、独立 Chromium Web 及 H5 触摸仿真。120Hz 仅覆盖所列任务详情动作，未形成全部模块的 120Hz 矩阵。

`E/motion.log` 首轮有 9 通过、2 失败。Web 1280 深色收件箱调整出现 8.5% 慢帧，图片展开出现呈现标记缺失、歧义及顺序异常。

`E/whole-run-rechecks.tsv` 显示两个完整场景分别由 `repeat-wheel.log` 和 `stable-web.log` 复验替换，未发现按单个样本拼接通过结果。

Web 1280 仍有明显重复性风险。

- 首轮及 `quiet-web.log`、`repeat-web.log`、`steady-web.log`、`alone-web.log`、`calm-web.log` 六轮均有失败。
- 中间轮次涉及收件箱慢帧、任务开关长任务及账本弹窗呈现校验。可见慢帧超过 11%、12% 及 15% 的记录。
- 第七轮 `stable-web.log` 完整场景通过。

最终完整场景的成功证据有效。现有原件不足以把前六轮全部归因于其他进程，也不足以证明这些失败在正常资源条件下一定复现。

#### 3. Layout 和 Recalculate Style 仍缺完整可比基线

`E/compare-status` 和对应 JSON 记录如下。

| 对照 | 当前工具结果 |
|---|---|
| `layout-before-ux.json`，对 `f6c41e22…` | 12/12 组不可完整比较，退出码 126 |
| `layout-60.json`，对 `2772cebf4…` | 94 组中 86 组不可完整比较，退出码 126 |
| `layout-120.json`，对 `2772cebf4…` | 12/12 组不可完整比较，退出码 126 |

旧 trace 缺少新反馈标记。使用 `758a21e44` 的旧工具复算后，`legacy-layout-before-ux.json` 的 12 组任务详情没有上升项。`legacy-layout-60.json` 有 12 组缺配对、66 组存在一项或多项上升，`legacy-layout-120.json` 的 12 组均有上升项。

批内候选与改造前基线需要分开解释。现有数据可以支持有限任务详情对照，不能签署全动作布局及样式重算成本无回归。

#### 4. 亲手走查与输入覆盖

`E/walk.log` 和 `E/inputs/*/inputs.jsonl` 能核对 120 个不同的宿主、宽度、输入方式与模块组合，即 10 个模块 × 3 种输入 × 4 个环境。

`F/workflows/ux-module-inputs.spec.ts:33–83` 实际检查模块进入、页面内容、尺寸及动画稳定。`E/signed-pair-review/lead-observations.md` 明确说明输入由 Playwright 驱动，部分空库画面只证明入口。

专项业务 E2E 提供了进一步覆盖，但本轮未找到能逐项证明 Lead 在四个环境亲手完成十模块关键业务流程、连续打断及跨断点操作的完整记录。

**放行要求**

保留正常、逆转、减动、图表更新及延迟退场的有效结果。对 Web 1280 失败动作保留可复验环境条件和归因，按完整场景复核。对布局成本补充同口径可比窗口，明确不能回溯的范围及仍需判断的上升项。按 UX12 补足关键业务走查记录，区分自动输入、人工操作与人工读图。

### P2-01　自动化旧预览查询仍有生产及测试残留

`packages/workbench/src/engine-client/query.ts:8` 仍包含以下生产映射。

```ts
task: ["tasks.", "automations.plans.", "automations.preview"],
```

该映射由同文件 `:192,213` 等任务事件失效路径消费。

当前真实能力和调用者已经统一为 `automations.plans.preview`。

- `plugins/automations/src/engine/plan-management.ts:57`
- `plugins/automations/huhu-plugin.json:28`
- `packages/workbench/src/PlanPreviewSave.tsx:31`

当前 `automations.plans.` 前缀已经覆盖真实预览能力。旧名称仍在 `packages/workbench/test/engine-client.test.ts:599,607` 被正向构造并断言失效，`packages/contracts/src/dto/task.ts:74` 仍有旧注释。

上轮点名的 `automation-activation` 映射已经删除。`plugins/automations/src/engine/plan-changes.ts:17–19,32–46` 使用当前计划和发生事件，`packages/workbench/test/engine-client.test.ts:768–771` 的退役事件反证应保留。

依据 #24 `tasks/07-legacy-removal-and-lint-gate.md:19–21` 及项目零兼容要求，移除旧预览前缀与正向测试，改为验证真实计划预览查询的失效，更新契约注释。

## 六、七项 Change 分项结论

| 成员及最终票 | 独立结论 | 主要依据 |
|---|---|---|
| #25 插件默认启停，07 | **所审主要行为通过** | 冷启动三项默认开启、八项可发现且停用、公开目录、全关恢复及 Mail 跨入口拒权已有原件。 |
| #24 通用定时重构，09 | **主要行为通过，清理未完成** | 来源计划、指定版本邮件、重启对账、固定命令及规模基线成立。P2-01 仍需处理。 |
| #21 Web/H5 统一 Host，10 | **按当版豁免口径，所审主要行为通过** | 服务实包、同端口主体、MCP 生命周期、独立 LAN 客户端和窄屏交互已有证据。实体电脑及两类手机限制单列。 |
| #27 任务分类与详情，06 | **业务主链通过，触控仍阻塞** | 子树、配色、来源提醒、正文保留、评论完成及失效冻结可追查。分隔条与 320px 月历见 P1-02。 |
| #28 HomeCLI 统一 HC，08 | **终端主链通过，完整交付待验** | Linux 普通环境、真实 HC 进程、重启重读及实际固定命令成立。HomeCLI 普通 UI 受 P1-01 影响。Windows 包内容和 A7 发布材料待 CI。 |
| 全仓 UX 与 Apple 动效，12 | **不通过** | 原测量窗口问题已解决。粗指针、布局成本及走查证据见 P1-02、P1-03。 |
| 核心 UI 与插件前端契约，09 | **不通过** | AC1–AC5 有实质专项覆盖，AC6 仍有生产反例。共享分隔条命中区未完整统一。 |

已签原型采用 `E/a09-source/fingerprints.log` 与各成员签收记录核对。#21 `9ea7d6ddbf62…`、#24 `2bcb489c7590…`、#25 `9f6ebd0ae2d2…`、#27 `811a1dc4561e…`、UX `59901219851b…`、核心 UI `aceeaddf9a42…`。#28 采用最新决定及规格。

G01–G03 沿用 `Snappy / Smooth / Settle`、共享入场 180ms、退场 140ms、减动淡变 80ms 和保留加载提示。保留 HomeCLI 名称、中文术语、桌面最小宽 820px 及 Web/H5、Versioning `<820px` 断点。G04、Q01/Q02、UX D17/D18 继续有效。

## 七、11 条组合旅程逐项核对

依据 `P/program.md:353–370`。`E/program-journey-coverage.tsv` 在最终 74 条关联复验中为旅程 1–9 分别列出 1、1、2、5、2、0、11、2、5 个代表用例。专项、基准及实包结果另行核对。

### 旅程 1　全新 Vault 默认启停

**所审路径通过。**

原件为 `E/cross-proof/journeys/cold-start.json`、`public-directory.json`、`plugin-recovery.json` 和 `E/journeys.json` 中 `workflows/plugin-cold-start.spec.ts:169`。

桌面及 Web 首屏仅 `tasks`、`notes`、`automations` 默认运行，其余八项可在插件中心发现。已停用插件未取得对应调度和公开工具入口。MCP 未开启时返回 404，按需启用后目录按授权出现。全部十一项关闭后可恢复指定插件。

核对 `packages/kernel/src/plugin-manager.ts:153–197,292–329,365–389` 及 `apps/engine/src/boot.ts:332–343,797,881,933–934` 的默认选择、运行态和能力消费。

### 旅程 2　停用恢复、来源计划与公开入口

**所审路径通过。**

原件为 `E/cross-proof/journeys/mail-disabled.json`、`mail-restored.json`，以及 `F/workflows/mail-public-schedule.spec.ts:51` 的最终执行结果。

同一草稿 `51ee0b16…`、版本 `251caa86…`，同时建立 Tasks 扫描、提醒、Mail 同步和定时发信。停用 Mail 后 HTTP 与 MCP 立即拒权，到期仍被拒，状态为 `blocked`，对应插件不可用，SMTP 零投递。

恢复后原计划身份保留，未自动重复投递。改期后发信计划 `7abb2cbc…` 修订变化，重启后仍只有一条发生、一条 outbox 及一次 SMTP DATA。

结合 `plan-scheduler.ts:335–411,420–429`、基准 `automation-center.spec.ts`、`automation-mail-chain.spec.ts` 及 Web Host 专项，支持停用、恢复、身份和幂等行为。

### 旅程 3　统一 Host、稳定身份与重启对账

**Linux 发行服务路径通过。**

原件为 `E/cross-proof/journeys/journey-3.json`、`E/journeys.json` 中 `workflows/linux-server-package.spec.ts:85,341`。

服务地址 `127.0.0.1:34899`，进程由 16008 变为 16241。原 Web 主体、任务、发生、派遣及回执可以关联。重启前请求 1 次，扫描后仍为 1 次，派遣 1 次、交付 1 次。

公开 MCP 授权扫描可用。停监听后原公开句柄失效，私有通道保持可用。检查 `apps/engine/src/public-host.ts:66–79,143–153` 及发行包 `host init-credentials`、`0600` 断言。

该路径使用真实 Server 和受控 Codex provider，响应由合成服务提供。不能外推为真实外部模型服务可用性。

### 旅程 4　HTTP LAN、非安全上下文与 H5

**按当版 A01 和 G05 豁免口径通过所审路径。**

原件为 `E/lan-client.log`、`E/lan-client.json`、`E/journeys.json` 中 `workflows/h5-navigation.spec.ts:36,114,143,174,206`。

同一物理机器中使用独立 Docker 网络命名空间，服务端 `172.18.0.3:42145`，客户端 `172.18.0.2`。真实 Headless Chromium 158，`isSecureContext=false`。

已核对以下结果。

- 非安全上下文缺少原生剪贴板、UUID 和保存选择器能力，手工选择及对应降级路径可用。
- Notes 中文写入、附件、隔离 HTML 预览及 Safe 解锁有原件。
- 浏览器修改任务后桌面可见，桌面离线期间的写入可在浏览器恢复时重新对账，事件恢复约 467.764ms。
- Ledger 和 SSH 标识生成、分片上传和下载可追查。两份下载分别为 4,194,321 和 41,943,057 字节，重复使用授权返回 404。
- 15 个模块在 320px、390px 两组深链及刷新结果有记录。
- F05 有十阶段资源与耗时记录，每阶段只有一个样本，不能据此推导性能分布。

**A01 未运行项**为第二台实体电脑的真实网络链路和跨机器访问。用户于 12 月 12 日豁免，保留同机独立客户端的验证边界。

**G05 未运行项**

| 设备 | 未运行场景及对应验收 |
|---|---|
| Android Chrome 真机 | F01 竖横屏、导航及详情返回，F02 中文输入法、软键盘、选区、安全区及文字缩放，F03 终端触控与恢复，F04 锁屏、后台及移动网络切换。 |
| iPhone Safari 真机 | F01 竖横屏、导航及详情返回，F02 Safari 软键盘、选区、安全区与字体缩放，F03 终端输入及恢复，F04 锁屏、后台及 Wi-Fi／移动网络切换。 |

两类手机均按当版豁免登记。Chromium 仿真不计作真机通过。

### 旅程 5　任务子树、正文、来源提醒和手机返回

**业务主链通过，触控存在 P1-02。**

原件为 `O/journeys.json` 中 `workflows/tasks-layout.spec.ts`、`knowledge/compact-submit.spec.ts`，以及 `E/journeys.json` 中 `workflows/tasks-ux06.spec.ts:7`、`h5-navigation.spec.ts:174`。

- `tasks-layout.spec.ts:764` 的 T1–T6 样本覆盖父分类聚合、跨类依赖、稳定配色及扩展色。
- `tasks-layout.spec.ts:973–1013` 核对 T2 正文未提交、来源提醒改期、任务版本不变和草稿保留。
- `compact-submit.spec.ts:47–91` 的发表并关闭路径校验最新正文只发送一次，撤销期间任务仍为 open，到期完成，重载后只有一条评论。
- `plugins/tasks/test/tasks-module.test.tsx:1606–1645` 覆盖评论发送后撤销及防重复。
- 最终 H5 专项验证原 Key 恢复和会话失效后的草稿保护。延迟离场成本见 `E/motion-departure.tsv`。

未将上述不同层次的测试组合描述成一次完整的人工连续操作。

### 旅程 6　HC 统一终端、普通变量与无人值守

**Linux 核心主链通过。**

本轮 74 条代表用例中该旅程为零，直接证据来自专项及实包。

原件包括：

- `E/qualified/journeys.json` 中 `agents/linux-environment.spec.ts`。
- `E/cross-proof/desktop/` 和 `E/cross-proof/appimage/` 下的 `hc-default-shell.json`、`hc-ordinary-agent.json`、`hc-session-output.json`、`hc-shell-exit.json`。
- `E/cross-proof/appimage/hc-scheduled-shell.json`。
- `E/packaged-runs.tsv` 对应 `rule.rbu6U0/result.json`、`homecli`、`external-agent`、`gateway`、`tasks` 等模式。
- `O/journeys.json` 中 `agents/homecli-candidate.spec.ts`、`agents/homecli-machines.spec.ts`、`workflows/task-journey.spec.ts`、`automation-center.spec.ts`。

AppImage 的普通 Agent 为真实 HC 承载的合成 Node 进程，终端 `t2`、进程 1455821。Engine 从 1455571 重启至 1455841，存活会话、代次与输出保持对应。直接 HC、工作台和授权 MCP 可核对同一组普通环境、输入及粘贴合成值。Shell 记录另有原生回显、关闭回显、中断及退出证据。

无人值守计划 `28ae2b7a…`、发生 `1cc46712…`、会话 `sess-mxksq986t1wn`、进程 1456369，真实启动目标为 `/usr/bin/dash`，可关联实际 `argv` 与命令行。基准自动化中心用例覆盖批准、重复请求只启动一次及撤销后原回执保留。

`plugins/automations/src/engine/terminal-plan.ts:86–146` 与 `plugins/homecli/src/engine/index.ts:344–345,370–372,511` 支持请求身份查询、启动前审批、准入及外部权限控制。

按 12 月 10 日定案，普通变量可以直接传入并按原程序回显。专用凭据启动入口已经退出。未发现本次需要从 Safe 提取变量、迁移或删除已有凭据的依据。

远端机器证据包含隔离 Core 和本机 relay。真实 HC 进程、合成 Agent、受控 Codex 与实际外部生产账号需要分开登记。`live-units.log` 为空且阶段状态为 0，支持当时检查未报告残留，最终资源回收仍需发布收尾复核。

### 旅程 7　全仓 UX、动效与规模基线

**性能主预算有成功原件，完整 UX12 验收暂缓。**

动效及走查详见 P1-03。

`E/scale.json`、`scale-summary.tsv` 的 SQLite 样本为 1,000 计划、100,000 发生，每项 20 次。全局核对 100,000 条，单计划核对 100 条，重开恢复 2 条，重复恢复 0 条。

| 操作 | 冷态 P95 | 热态 P95 |
|---|---:|---:|
| 目录 | 14.760ms | 8.580ms |
| 组合筛选 | 9.628ms | 8.940ms |
| 全局第 4,999 页 | 0.518ms | 0.444ms |

重开及恢复 P95 约 19.634ms。

#### 视觉矩阵

原件为 `E/a09-{electron,web,h5}.json`、`visual.log`、`visual-baseline.log`、`visual-review.md`、`footer-diff.tsv`、`visual-replay.tsv`、`visual-comparison.json`、`zoom.tsv` 和 `text200-{electron,web,h5}.json`。

每端 288 个外观组合，覆盖四主题、明暗、三密度、12/14/18 字号、正常及减动。Electron 与 Web 采用 820/1280px，H5 采用 320/390px。Web、H5 各另有 8 个登录视图。

首次对旧视觉基线执行时退出码为 1。桌面和 Web 通过，H5 设置页面 288 格出现底栏变化。粗指针底栏由约 26px 增至 53px，属于本轮明确修订。另建独立基线，未放松 40 像素容差。

| 复拍宿主 | 同口径结果 |
|---|---|
| H5 | 296/296 |
| Web | 296/296 |
| Electron | 286/288 |

Electron 两格差异分别为 `a09-electron-820-claude-light-touch-12-full` 的 414 像素和 `a09-electron-820-apple-light-compact-14-reduced` 的 481 像素。原件指向顶栏搜索及资料库入口位置变化。保留时序敏感项，不能写成复拍全绿。

文字放大采用 14px 到 28px，每端 48 格，共 144 格。`tests/visual/a09-matrix.spec.ts:178–201` 主要检查外观面板关键按钮及整页横向溢出。不能覆盖所有业务内容的裁切、遮挡和对比度。

本人抽看 `E/signed-pair-review/pair-{1,4,5,6}.jpg`、`inputs-h5-320.jpg`，以及 `.visual/seven-h5-replay-d4d2ee4a/a09/text-200/4dd548fe348335774c415177152b738d995b0886/` 下的 H5 320 Apple 深色和 Electron 820 Claude 浅色触摸样本。所看画面未发现整页主内容被遮挡。其余组合按原始结果和 Lead 读图记录分账。

### 旅程 8　Linux 实包、零 Helper 和无 Go 链路

**Linux 实包及部署通过所审路径。**

`E/packaged-runs.tsv` 逐条追到 `temp/candidate-acceptance/*/result.json`。17 个模式合计 31 通过、0 跳过、0 flaky、0 失败，各报告关联同一 AppImage 摘要。

其中 `temp/candidate-acceptance/package.u5g7rx/result.json` 为规定的精确六项实包验收。另有独立 Web、Web 终端、网关、固定计划、外部 Agent、SSH、Git、凭据等专项。

`F/workflows/linux-server-package.spec.ts:85–112` 包含发行包解开、CLI `--skill` 和旧 Helper 缺席检查。结合 `E/server-build.log`、`desktop-package.log`、`appimage-package.log`、`server-deploy.log`，可核对精简 PATH、无 Go 构建、Linux Server 启动及部署。

服务部署原件覆盖 Compose、Debian/systemd 的 SIGTERM 和同 Vault 重启，以及 Nginx HTTPS、WSS 和流式传输。

`E/checksum-matrix.log` 属于模拟校验矩阵。Windows/macOS 实际包内容、运行及平台摘要仍需发布 CI。

### 旅程 9　UI09 AC1–AC6

| 验收项 | 独立判断 | 原件及边界 |
|---|---|---|
| AC1 核心值传播 | **专项通过，整体受 P1-02 影响** | `E/affected/results/*/*-focus-width.json`，Electron、Web 各 15 条观察，五类控件焦点宽度 2→4→2。任务圆形控件另有 `touch.log`。 |
| AC2 跨输入操作 | **所审专项通过** | `E/journeys.json`、`keyboard/journeys.json`、`touch.log` 及基准共享浮层用例支持键盘、Esc、回焦、触摸和快速重开。 |
| AC3 业务 UX | **所审专项通过** | `E/ime.log`、`ime-results/*/linux-ibus-composition-and-retry.json`。Linux IBus libpinyin 输入“你好”，合成期间零提交，注入首次失败后同一意图重试，两次请求只产生一条任务。记录中 `compositionend.trusted=false`，保留该事件边界。Mail 分栏拖动、保存、失败重试和窄屏返回有独立 E2E。 |
| AC4 专业内容 | **代表组合通过** | `E/journeys.json` 中 `ui09-professional-content.spec.ts:49,110,138`。ECharts 图例、画布、表格对应同一笔流水，OK 已打开文档跨主题可编辑，xterm 保持原会话及输出。主要专业连续操作为 Electron，Web 账本另有专项。 |
| AC5 十插件覆盖 | **主要贡献覆盖成立** | `E/qualified/results/*/ui09-contributions.json`，111 条观察、88 张画面。同一 Vault 在 Electron、Web 1280/390/320 进入十模块、五设置和七卡片，含 Versioning 停用恢复。未据此外推所有辅助窗口和交互状态逐一实测。 |
| AC6 作者门禁 | **不通过** | `E/guard.log`、`signed-author-fixtures.log`、`lint.log` 有正反夹具和生产执行结果。HomeCLI 实际生产反例仍能通过，见 P1-01。 |

### 旅程 10　独立终审

本报告构成本次独立两轴复审。目标 SHA 为 `4dd548fe348335774c415177152b738d995b0886`。

上轮六项均已逐条复核。仍需处理 P1-01、P1-02、P1-03 和 P2-01。修订后依 `P/program.md` C10 复核实际最终提交，避免继续引用已经失效的局部证据。

### 旅程 11　发布、归档与回收

**发布流程可追查，尚未执行的远端步骤不计通过。**

本地可核实条件包括版本 `0.0.4`、冻结构建来源、Linux 制品摘要、Linux 实包和部署、CI 配置及发布脚本。

检查 `.github/workflows/ci.yml:21–98`、`.github/workflows/release.yml:40–153`、`scripts/checksums.mjs` 和 `.agents/dev/deploy/github/runbook.md`。

发布工作流包含 Windows x64、macOS arm64、Linux x64 桌面矩阵及独立 Linux amd64 Server。标签版本需与项目版本相符。草稿创建前合并平台摘要并校验文件。

`linux-server-package.spec.ts:341–349` 的受控派遣旅程依赖 `HUHU_CODEX_DISPATCH_BIN` 和宿主 HC。当前发布工作流未显式提供该变量，后续应回读 CI 的具体通过与跳过结果，不能仅凭 Server job 成功推导重跑了该旅程。

正式放行后仍需依次完成以下事项。

1. 重新核对远端 `main`、最新正式 Release 和 `v0.0.4` 标签可用性。若远端前进或版本被占用，整合后重新冻结并影响重验。
2. 保留本批全部实施提交历史，将验收候选合入本地 `main`，核对实际提交后推送 `origin/main`，再打正式标签。
3. 回读标签指向、CI 实际构建 SHA、各平台检查和实包结果，核对零 Go、零旧 Helper 及 #28 Windows/Linux 包内容。
4. 核对 Windows EXE、macOS DMG、Linux AppImage、DEB、Linux Server/Web 压缩包及 `SHA256SUMS.txt`。核验实际资产大小、下载内容和摘要。
5. 满足发布条件后公开，回读正式 Release、标签、非草稿状态及实际资产。
6. 七成员和父批次共八个根 `evidence.md` 记录同一发布 SHA、真实结果、复现条件和未验证项。逐目录归档，修复跨成员及长期知识引用，另推归档提交。
7. 仅关闭 #21、#24、#25、#27、#28，逐一回读 `CLOSED`。
8. 核对本批分支末端已进入本地及远端 `main`，再回收归属明确的本批额外检出、分支、HC 会话、进程、生成物和临时目录。复核磁盘与 inode，保留无法安全回收项的路径、占用和原因。

上述远端结果及收尾动作均不属于本次只读终审的实测成果。

## 八、工程规范专项判断

### 架构、接口与唯一数据源

插件启停沿用内核管理和 Engine 能力协议，公开目录与执行入口均有实际拒权验证。统一 Host 保持 Web 主体和 MCP 注册表生命周期。任务来源计划、自动化发生及邮件投递可以依现有身份关联。

HC 普通终端及固定命令使用统一服务和原会话回执。未发现需要恢复旧 PTY、保护 Helper 或专用凭据启动入口的依据。

公共组件方面，调用接口和共享样式已明显收窄，但仍存在插件决定普通交互状态以及共享变体尺寸不一致的问题。P1-01、P1-02 阻止该部分签收。

### 权限、重启与并发

重点核对了插件停用即时拒权、公开与私有 MCP 分离、同 Web Key 对账、发送幂等、HC 普通环境传参权限、会话重读和批准撤销。

原始记录支持所审主要路径。未发现本轮新增的明确越权、重复发信、重复派遣或凭据库变量泄露反例。合成 SMTP、受控 provider、隔离 HC 及真实发行入口的证明范围分别保留。

### 旧实现与依赖退出

旧 PTY、保护 Helper、对应环境变量、旧 activation 事件映射及 Notes 废弃样式已有清理依据。负向夹具中的旧字符串具有验证用途。

`automations.preview` 仍存在生产失效映射、正向测试和契约注释残留，按 P2-01 清理。

### 实现与验收证据对应

本轮能够将主要运行证据绑定最终 SHA 和 Linux 制品。全量基准、受影响复验、专项、历史记录、仿真、真实入口和未来发布步骤可以区分。

仍需避免以下结论扩大。

- 将 1,259 条收集结果登记为最终 SHA 全量 E2E 通过。
- 将历史回归表的 72 条基准结果登记为全部在最终 SHA 重跑。
- 将输入矩阵登记为所有业务流程已亲手走查。
- 将 120Hz 任务详情对照登记为全模块 120Hz 验证。
- 将视觉复拍两格差异或布局对照不可比登记为零差异、零退化。
- 将模拟校验矩阵或 Linux 实包结果登记为三平台正式资产验证完成。

## 九、最终放行条件

建议按以下顺序处理。

1. 修复 HomeCLI 历史行、机器展开控件及作者门禁漏检，补齐真实结构对应的正反夹具。
2. 修复壳层和 Tasks 分隔条、320px 月历日期的粗指针可达性，补足实际命中及键盘验证。
3. 清除 `automations.preview` 旧映射、正向测试和注释。
4. 补齐 UX12 布局成本可比性、Web 1280 异常场景解释和关键流程亲手走查记录。保留全部首次失败及复验原件。
5. 按实际差异重验共享控件、插件业务路径、视觉及动效。凡修订影响发行内容，重新绑定最终构建 SHA、Linux 制品摘要及对应实包结果。
6. 对修订后的真实最终 SHA 再做独立两轴复核，通过后进入远端发布及归档流程。

第二台实体电脑、Android Chrome 和 iPhone Safari 真机按用户当版决定继续豁免，无需作为本轮解除阻塞的附加条件。

**最终审查 SHA 为 `4dd548fe348335774c415177152b738d995b0886`。规格符合性不通过，工程规范不通过。当前建议 HOLD。**
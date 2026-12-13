# Wave 7 七项变更冻结候选独立终审报告

**终审结论：暂缓放行（HOLD）。** 未发现有充分证据支持的 P0。确认 1 项 P1 生产实现缺陷、3 组 P1 验收证据缺口，以及 2 项 P2 清理问题。规格轴和工程规范轴均未通过终审。

## 一、审查身份与范围

| 项目 | 记录 |
|---|---|
| Herdr Core 终端 | `t2k4` |
| 审查模型 | `gpt-6.3-astra`，high |
| 审查性质 | 首轮独立只读终审，采用 `dev-review` 两轴方法 |
| 工作目录 | `/home/wta/projects/huhu` |
| 远端基线 | `origin/main@c38e8c9443a3d79f3da9ec7da5ef9b243beccef8` |
| 最终候选 | `2772cebf47b865a15b17b0605852a8e15ce20159` |
| 派发单 | `.agents/system/herdr-core/2026-12-12-seven-independent-review/t2k4/task01.md` |
| 回执 | `.agents/system/herdr-core/2026-12-12-seven-independent-review/t2k4/report01.md`，由 CLI 写入 |

下文 `E/` 代表原件目录 `/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/frozen-2772cebf47b865a15b17b0605852a8e15ce20159/`。`C/` 代表 `.agents/dev/changes/`。未特别标明的源码路径均相对于仓库根目录。

以 `C/2026-12-05-program-issues-21-24-25/goal.md` 和 `program.md` 为范围，核对七个成员的规格、决定及签收、终验票与根目录 `evidences/`，检查 61 张票的实施记录与对应关系。审阅基线到候选的 Git 差异清单，重点追查生产调用、权限与数据流、门禁及实际测试入口。差异共 1,262 个文件，其中产品、测试、脚本和工作流范围涉及 874 个文件。

实际逐项核对历史回归记录、实包结果和动效汇总，抽查截图、计算样式、原始 trace、合成场景及相关代码。未逐行审阅全部差异，未逐帧检查全部录制，也未把既有 Lead 的人工走查计作本人亲测。

本轮未派发、未运行测试或新探测、未构建、未修改仓库或证据、未操作远端。过程文档中的开发期状态均以冻结候选重新判断。

## 二、两个轴的独立结论

| 审查轴 | 结论 | 主要依据 |
|---|---|---|
| 规格符合性 | **不通过** | UI09 AC6 有生产反例。#28 A3、UX 动效完整测量窗口及若干跨入口组合旅程缺少规定的直接证据。 |
| 工程规范 | **不通过** | 公共控件仍存在宽接口和真实越界调用，作者门禁未能阻止。旧自动化事件协议与 HomeCLI 已废弃判断仍有残留。 |

现有证据支持大量实际功能已经落地，Linux 构建与部署链可运行。上述结论不推翻已取得的单项结果，也不能由套件总体通过率抵消。

## 三、候选身份与原件可信度

`git rev-parse HEAD`、`E/candidate.sha`、`E/build-info.json` 一致。版本 `0.0.4`，构建时间 `2026-12-11T19:24:01.083Z`。

### 3.1 Linux 制品

核对 `E/linux.sha256`、`desktop-sums.log`、`server-build.log`、`server/SHA256SUMS-server-linux-amd64.txt`、`verified-desktop-sums`、`verified-server-sums` 及实包报告中的摘要。

| 制品 | 记录的 SHA-256 |
|---|---|
| AppImage | `b1487133309efafdcbfbb2a913041c5a5e417cd93c8caf68887217e418791938` |
| DEB | `429ba6c1daffb758010e7a91de17ae0225848b16731dde7b58ce4b7f18d16fc6` |
| Linux amd64 Server | `df8ed9fe6e38c80c0b79a2d659c388b15c079414c084556e2d46b6dd598cce82` |

摘要记录相符。本轮依据已有校验原件，未另行计算哈希。AppImage 有实际执行记录，DEB 只确认构建与摘要，没有据此认定已完成安装运行。

### 3.2 套件与历史结果

| 原件 | 核对结果 |
|---|---|
| `E/commands`、`status.tsv`、`lint.log`、`formal.log`、`types.log` | lint、格式、knip、逐包类型检查、领域形式核验及故障注入后恢复检查均有成功记录。 |
| `E/tests.log`、`vendor-tests.log` | 主单测 4,114 通过、9 跳过。参考实现单测 9,148 通过、4 跳过。两者分列。 |
| `E/e2e.log`、`jammy-desktop/run.log`、`native-suite/run.log`、`journeys.json` | 共收集 1,248 例，Ubuntu 22.04 承担 1,243 例，本机 Linux 5 例。合计 1,186 通过、62 条件跳过、0 失败、0 flaky。 |
| `E/qualified/run.log`、`qualified/journeys.json` | 13 通过。其中涉及 Linux 普通环境及 HC 的是一个专项，其余包含知识库、删除恢复、视觉、自动化表单、收件箱、任务和 UI09。 |
| `E/signed-desktop/run.log`、`signed-desktop/journeys.json` | 已签原型专项 24 通过。 |
| `E/historical-regressions.tsv`、`journey-index.tsv`、`journeys.json` | 118 条历史记录对应 72 个不同的用例标识，本轮均找到通过结果。历史重复记录未计作新增测试。 |

历史来源包括 `04a71205`、`08836acc`、`4e6153dd`、`a7b7f2ed`。原失败及中间提交记录保留作回归依据。`2772cebf4` 的收件箱选择与迟到错误修复已检查对应单测及专项，未沿用开发期失败结论。

`E/model-only-head-diff.tsv` 所列 `d073eb419` 与冻结源码的偏差为团队模型文档。`documentation-head-metrics/` 内三组数据单列，最终以 `motion-aligned.log` 对应的同 SHA 重测结果为准。

`E/artifact-status.tsv` 保留了初次打包网络中断及十个实包模式准入失败。恢复后相应模式均有成功结果。未将初次失败抹去，也未把准入失败解释为产品用例失败。

## 四、必须处理的发现

### P1-01　公共控件仍可被插件改写，生产门禁漏检

**性质：已确认的生产实现与规范缺陷。**

违反 `C/2026-12-07-core-ui-plugin-contract/spec.md:26–28,34–48,54–59` 及 UI08 的生产路径清理要求。

核心新入口 `packages/ui/src/controls.ts:5–37` 已限制普通控件的 `style`、`className`。但 `packages/ui/src/index.ts:1,26` 仍公开导出原始组件与底层 Popover，`packages/ui/src/components/ui.tsx:13–30` 的 `ButtonProps` 继续继承完整原生按钮属性，实际渲染透传 `...rest` 和调用方类名。

冻结候选存在以下真实调用。

| 入口 | 生产代码与可观察结果 |
|---|---|
| 保险箱 | `plugins/safe/src/ui/PersonalWorkspace.tsx:3,464–470,544–551` 从根入口取得 Button，传入私有行类名。`safe.css:69–86,122–140` 控制按钮悬停、选中、边框、颜色和圆角。选择账户或悬停密码行即可进入这些规则。 |
| 邮件 | `plugins/mail/src/ui/MailModule.tsx:681–697,908–913,930–936` 与 `mail.css:339–349,375–376` 通过业务祖先下的按钮选择器改写共享控件选中态。`MailPaneSeparator.tsx:30` 与 `mail.css:485–498` 又由插件决定共享分隔条视觉反馈。 |
| 任务 | `plugins/tasks/src/ui/TaskQuickAdd.tsx:135–152` 的快速录入输入框由 `tasks.css:680–695` 设置私有外观和固定 `2px` 焦点轮廓。沿 AC1 的方法将核心 `--focus-width` 改为 `4px`，该声明仍写死 `2px`。 |
| 收件箱 | `plugins/inbox/src/ui/inbox.css:100–110,196–199` 存在私有焦点及共享滑动操作内部样式。对应共享节点见 `packages/ui/src/components/SwipeActionRow.tsx:249`。 |

` scripts/ui-author-policy.mjs:50` 的已知控件类名匹配、`scripts/check-ui-authors.mjs:230–263` 的选择器归属判断，以及 `scripts/lint-ui-authors.mjs:93–108,129–140` 的导入与 JSX 判断，未覆盖上述真实私有类名和业务容器下的元素选择器。

原件 `E/lint.log`、`E/signed-author-fixtures.log` 显示门禁和已有正反夹具成功。夹具中的诊断及合法样例能够成立，同时生产反例依然存在。AC6 要求的零未归属重绘未达成。

**放行要求。** 收窄公开入口，移除已经替换的宽接口和底层转出。将行选择、分隔条反馈、焦点和控件外观交给共享具名变体，业务容器只负责布局。用上述生产模式补作者规则反例及合法反向样例，重验 AC1、AC2、AC5、AC6 和受影响模块的实际状态。

### P1-02　#28 A3 缺少同一存活终端的授权外部读取闭环

**性质：强制验收证据不足。暂未发现实际明文读取失败。**

`C/2026-12-06-issue-28-homecli-unified-hc-terminal/spec.md:64–73,141` 明确要求直接 HC、工作台与获授权 CLI/MCP 对同一会话读取同一合成明文，并在 Engine 重启后重读。

`tests/e2e/agents/linux-environment.spec.ts:181,247–290,312–332` 确实连接真实 Core，核对终端 PID、创建时间、启动参数、主动回显、关回显、粘贴、中断及 Engine 替换后的同会话输出。但 `engineOutput()` 使用桌面页的能力调用。

`plugins/homecli/test/tool-exposure.test.ts:275,492–517,549–550,573–579,594–595` 分别覆盖真实私有 Core、外部工具权限和代次检查。外部读取成功分支使用固定的 `fixture terminal output`，不能证明读取了上述真实终端的同一输出。

原件见 `E/qualified/run.log`、`E/appimage-native.log`、`E/appimage-homecli.log`、`E/hc-process-proof/native.json`、`E/tests.log`。

**放行要求。** 保持原 Core、会话及进程代次，分别使用手工输入与普通环境合成标记，记录三入口读值。重启 Engine 后由真实获授权 CLI 或 MCP 再读，保留绑定信息、`complete`、正常退出及代次不符结果。同步更正索引中对 13 个专项的描述。

### P1-03　UX12 的首次呈现及延迟退场预算缺少完整测量窗口

**性质：性能验收证据不足。尚无依据认定实际性能超标。**

`C/2026-12-06-whole-project-ux-and-apple-motion/guide.md:112–125` 要求每个动作 20 次、Input-to-Next-Paint P95、慢帧及动效长任务，并明确包括完成任务后的延迟折叠。

`tests/e2e/helpers/ux-motion-evidence.ts:96–119` 的业务反馈基于 rAF。`ux-motion-trace.ts:59–91,94–143` 另行匹配 `pointerdown` 的显式呈现，但性能窗口截止在 `settled`，延迟 `followUpMark` 仅记录时间差。

直接抽查 `E/motion-metrics/electron-task-completion-1797028441434-2397894/` 下的 `metrics.json`、`light-task-completion.trace.json`、`dark-task-completion.trace.json`。

- 40 个正式样本的勾选窗口约为 154–166.2ms，实际移除标记在输入后 6,508.903–7,951.792ms。
- 首个浅色样本约 162.293ms 结束预算窗口，移除标记约在 6,872.153ms。原始 trace 含退场，汇总预算没有纳入该段。
- 以移除前 140ms 作辅助抽查，同一渲染主线程相邻 `AnimationFrame::Render` 间隔超过 33.4ms 的浅色为 3/144、深色为 1/140。对应窗口最大 `RunTask` 约 10.097ms、22.296ms，两份原始 trace 未发现该渲染主线程超过 50ms 的 `RunTask`。这项辅助切片没有精确的动画开始标记，不能替代正式退场测量。

完整呈现覆盖及其他条件见第七节。缺少全样本显式呈现、滚轮动作相应的呈现关联、退场独立预算及可比 Layout/Recalculate Style 回归基线。

**放行要求。** 将开始折叠至实际移除作为独立可复验窗口，分别报告入口与退场。按输入类型关联实际呈现，保留缺失原因和逐样本帧、长任务及布局数据。优先复用现有原始 trace，无法可靠定位的动作再补录。

### P1-04　组合旅程 2–4 的关键跨入口条件尚未闭合

**性质：批次端到端验收缺口。分项功能有实际成功证据。**

1. `tests/e2e/workflows/automation-mail-chain.spec.ts:127,145,199,233–250` 分别覆盖模拟投递和双账户同步计划停用恢复。停用时被断言为 blocked 的是同步计划。`web-host.spec.ts:602,612,682–747` 的公开工具生命周期主要验证 Inbox。未找到同一指定版本 Mail 草稿在停用、到期零投递、HTTP/MCP 即时拒权、恢复后无重复计划的连贯记录。
2. `linux-server-package.spec.ts:89–161` 有真实发行包及凭据、重启会话证据。`automation-tools.spec.ts:132–147` 的 Tasks 扫描使用桌面私有 Engine 地址。`plugins/automations/test/plan-journal-recovery.test.ts:60–93` 使用合成 Web 主体。未找到发行服务中由同一 Web Key 发起实际派遣、重启后对账不重复，以及同端口公开 Tool Key 完成授权扫描的完整记录。
3. `http-lan-capabilities.spec.ts:29` 使用本机非回环地址，符合非安全上下文验证条件。`web-file-transfer.spec.ts:41,70–126,184,234` 分别验证合成 SSH 流式下载与隔离预览。未找到另一台客户端完成组合旅程及 #21 F05 固定设备、数据、启动、编辑、事件恢复、传输的完整资源与响应基线。

**放行要求。** 按原清单补齐同一场景内可连接的身份、计划、发生、请求、投递计数和重启结果。真实 LAN 客户端及 F05 单列。不得用 G05 真机豁免覆盖这些缺口。

### P2-01　旧自动化事件与消费分支残留

`C/2026-12-05-issue-24-automations-refactor/tasks/07-legacy-removal-and-lint-gate.md:20–21` 要求注销旧种类并同步处理前端映射。

当前仍保留以下生产引用。

- `packages/contracts/src/events.ts:45–46` 的 `automation.activated` 及旧规则标识。
- `packages/workbench/src/engine-client/query.ts:185–208` 新计划失效映射之外的旧事件分支，`packages/workbench/test/engine-client.test.ts:761–768` 仍构造旧事件。
- `packages/kernel/src/event-log.ts:86–112` 的旧规则标签及“自动化规则已激活”。
- `plugins/tasks/src/engine/index.ts:1087` 针对 `automation-rule`、`task-follow-up` 的旧唤醒判断。

新生产者见 `plugins/automations/src/engine/plan-changes.ts:17–19`、`plan-management.ts:69`，使用 `automation-plan`、`automation-occurrence`。旧规则事件日志分支不能描述新计划事件。另有实际派遣恢复路径，未据此判定调度失效。

应删除废弃契约、消费者和旧测试，按当前计划与发生协议确认仍需保留的日志、失效及唤醒语义。

### P2-02　HomeCLI 普通环境判断仍保留废弃例外

`plugins/homecli/src/engine/index.ts:370` 仍判断 `!("approval" in launch.environment)`。

`plugins/homecli/src/engine/capabilities.ts:53–54` 的实际公开输入已是仅有 `id` 和 `revision` 的严格对象。当前可达路径未证实存在越权，旧例外已无对应合法输入。

按 12 月 10 日决定删除该判断，保留明确的桌面环境选择限制与独立的工作区、固定命令批准机制。

## 五、七项成员分别结论

| 成员及原件目录 `C/` | 独立结论 |
|---|---|
| `2026-12-05-issue-25-plugin-default-enabled` | **主体成立，组合验收未闭合。** `packages/contracts/src/plugin-status.ts:44–45`、`packages/kernel/src/plugin-manager.ts:153–197` 使用 manifest 与用户选择决定启用状态。全新 Vault、贡献撤下恢复有实际记录。仍需补齐冷启动跨入口及旅程 2。 |
| `2026-12-05-issue-24-automations-refactor` | **暂缓。** 新计划、发生、来源与审批路径已可达，规模基线成立。P1-04、P2-01 未闭合。 |
| `2026-12-05-issue-21-web-h5-unified-host` | **暂缓。** 真实服务部署、统一入口、Key、LAN 非安全上下文和移动端仿真有直接证据。稳定主体的组合对账、另一客户端与 F05 尚缺。 |
| `2026-12-05-issue-27-task-tree-and-detail` | **核心行为抽查通过，联动验收有缺口。** 父分类、关系图、来源改期、草稿、版本与窄屏恢复有证据。完成退场预算和快速输入框归属受 P1-03、P1-01 影响。 |
| `2026-12-06-issue-28-homecli-unified-hc-terminal` | **暂缓。** Linux 进程链、真实 Core、批准命令、禁用 Safe 后执行及非桌面环境拒权有证据。A3 及 Windows 包内容仍待核实，另有 P2-02。 |
| `2026-12-06-whole-project-ux-and-apple-motion` | **暂缓。** 三端视觉矩阵、正常动效 trace、减动以及打断场景均有实测，P1-03 未闭合。 |
| `2026-12-07-core-ui-plugin-contract` | **不通过。** 核心传播样本与贡献清点成立，生产路径可直接绕过外观归属要求，AC6 明确不满足。 |

原型指纹见 `E/a09-source/fingerprints.log`。核对 #21 `9ea7d6ddbf62`、#24 已签 `2bcb489c7590`、#25 `9f6ebd0ae2d2`、#27 `811a1dc4561e`、UX `59901219851b`、核心 UI `aceeaddf9a42`。#28 沿用其已定入口和决定。

采用已签 G01–G03 的 Snappy/Smooth/Settle、180ms 入场、140ms 退场、80ms 减动与保留加载提示，保留 HomeCLI 名称及中文术语，桌面下限 820px，Web/H5 与 Versioning 使用 `<820px`。按 G04 保留既有功能和页面骨架。

按 12 月 10 日定案，交互终端及固定命令使用普通变量，不要求凭据专用启动、旧数据迁移或输出脱敏。既有凭据继续由原凭据库持有。

## 六、11 条组合旅程

下表第 1–9 条的共同原始运行记录为 `E/jammy-desktop/run.log`、`E/native-suite/run.log`、`E/journeys.json`。通过与跳过数来自 `E/program-journey-coverage.tsv` 所选代表用例，允许交叉覆盖，不累计为完整验收数。

| 编号 | 实际结果与专项原件 | 结论 |
|---|---|---|
| 1 | 3 通过、0 跳过。`shell.spec.ts:4073,4143`、插件中心布局及 `ui09-contributions.spec.ts:74–157` 证实默认三插件及按需启停。未见同一冷启动 Web 场景同时核对首帧、全部后台调度、CLI 和公开 MCP 目录的记录。 | 部分闭合 |
| 2 | 14 通过、0 跳过。`automation-center.spec.ts:1134`、`automation-mail-chain.spec.ts`、`automation-registration.spec.ts:20,58` 有 Tasks、Mail、扩展登记及停用恢复记录。指定版本草稿与双入口拒权缺口见 P1-04。 | 未闭合 |
| 3 | 8 通过、1 跳过。`E/appimage-tools-web.log`、`server-deploy.log`、`linux-server-package.spec.ts`、`public-host-routing.spec.ts:32–127` 支持服务包、0600 凭据、登录、旧会话失效与重新登录、监听生命周期。公开授权扫描和同主体派遣对账缺口见 P1-04。 | 未闭合 |
| 4 | 9 通过、0 跳过。LAN、Notes、UUID、剪贴板降级、隔离预览与 `h5-navigation.spec.ts:114,143,174` 的 15 模块深链有证据。大文件样本 41,943,057 字节，记录增长 1,752,183 字节。另一客户端与统一资源基线未证实。 | 未闭合 |
| 5 | 20 通过、0 跳过。`tasks-layout.spec.ts:749,879,973–1013` 核对任务版本与草稿，`h5-navigation.spec.ts:174–202` 核对过期冻结，`knowledge/compact-submit.spec.ts:46–82` 核对单次提交与撤销窗口，状态单测另有撤销结果。延迟离场见 P1-03。 | 功能主体成立 |
| 6 | 17 通过、3 跳过。`E/appimage-{native,rule,homecli,tasks,workspace,external-agent}.log`、`hc-process-proof/`、`task-journey.spec.ts` 支持真实 Core、启动目标、重挂、受控任务及批准执行。缺同会话授权外部重读，详见 P1-02。 | 未闭合 |
| 7 | 155 通过、30 跳过。`E/scale.log`、`scale.json`、`motion.log`、`motion-aligned.log`、`motion120.log`、`visual.log`、签图原件。三端、减动、SQLite 及实际帧情况见第七节。 | 未闭合 |
| 8 | 1 通过、10 跳过。另核对实包 17 种模式 31 通过、桌面精确 6 例及服务部署 3 例。`E/minimal/`、`formal.log`、`lint.log` 有无 Go 和负向护栏记录。 | Linux 本地前提成立 |
| 9 | 6 通过、1 跳过。`E/ime.log`、`ime-results/`、`signed-author-fixtures.log`、`jammy-desktop/results/`。六项结果见第八节。 | AC6 不通过 |
| 10 | 本报告即独立两轴审查。 | 已执行，需复审 |
| 11 | 已核对发布手册、候选版本、本地制品、远端快照及工作流。正式 CI、上传、发布、归档和关单尚未发生。 | 待执行 |

### #28 强制证据专项

`E/packaged-runs.tsv` 指向 `/home/wta/projects/huhu/temp/candidate-acceptance/` 下 17 份 `result.json`，逐份核对共 31 通过。其中 `package.RyrWug/result.json` 为 `packaged.spec.ts` 精确 6 例，另有 `native.7uA5jt/result.json` 和 `rule.uDD5FO/result.json`。

`E/hc-process-proof/targets.json`、`native.json`、`rule.json` 中记录如下。

| 路径 | HC 实际目标及进程 |
|---|---|
| 默认交互 | `/bin/sh`，PID 2430029，实际可执行文件为 `/usr/bin/dash` |
| 普通环境交互 | `agent.mjs --fixture-check "ordinary theme"`，PID 2430040，由 Node 直接执行合成 Agent |
| 批准固定命令 | `sh -c` 执行合成命令，PID 2435094，有计划、发生及操作引用 |

上述运行目标未见旧 PTY 或保护启动 Helper。进程取证扩展见 `instrument.py`，为观察短命令增加 2 秒等待，首次漏导入的失败保留在 `missing-import.log`。该扩展只用于观察进程。

`plugins/automations/src/engine/terminal-plan.ts:62–82,113–150`、`terminal-approvals.ts:72–116` 和 `plugins/homecli/src/engine/sessions.ts:399–448,679,1343` 支持命令与工作区绑定、批准修订、重复请求及恢复判断。`automation-center.spec.ts:326–378` 验证 Safe 停用、批准运行与撤销后原会话可读。

四样强制证据中，Linux 包内容、实际 argv 与进程、真实 Core 交互、真实无人值守运行已有原件。带环境 Agent 使用合成程序，不能据此声称全部真实第三方 Agent 已完成同等测试。Windows 包内容待发布构建核对。任务结束后的全机 `hc-serve-*`、`hc-hold-*` 残留仍需 Lead 最终回收时确认。

## 七、UX 性能与视觉矩阵

### 7.1 实际测量

原件为 `E/motion-actions.tsv`、`motion-metrics/*/metrics.json`、`120-metrics/*/metrics.json`、`display120.txt` 及相应 trace。

60Hz 环境记录为 Linux、i7-12700、8 vCPU、Electron 44.9.1、Chromium 152.0.7977.167、DPR 1、Apple 浅深色。宽屏 1280×800，H5 为 390×844。任务、收件箱、流水采用各 1,000 条夹具。

| 指标 | 60Hz | 120Hz |
|---|---:|---:|
| 动作与主题组合 | 76 | 12 |
| 正式样本 | 1,520 | 240 |
| 最高业务反馈 P95 | 61.90ms | 48.00ms |
| 已匹配显式呈现 | 1,422/1,520 | 239/240 |
| 已匹配呈现的最高组 P95 | 41.185ms | 39.002ms |
| 最高慢帧占比 | 2.174%，阈值 33.4ms | 58.155%，阈值 8.3ms |
| 已计入窗口的 GC／非 GC 长任务 | 0／0 | 0／0 |

60Hz 最高业务反馈来自 Web 浅色 `task-detail-open-0`，最高慢帧比例来自 Web 浅色 `inbox-open-while-resizing`。现有窗口内业务反馈、慢帧及长任务符合对应阈值。

60Hz 的 98 个显式呈现缺失中，图片折叠和展开的浅深色四组均为 0/20，其余九组共缺 18 次。另有 869 次显式呈现早于业务反馈标记。120Hz 缺 1 次，105 次早于业务反馈。不能将较早的呈现直接认定为业务变化首次可见。

120Hz 使用 Mutter 虚拟 1920×1080@120，覆盖 Electron 任务详情开关。最高超过 8.3ms 的比例来自深色 `task-detail-open-0`。这是单独报告的高刷新率样本，未覆盖完整三端动作矩阵，也不用于判定 60Hz 门槛失败。

`E/mo11-evidence/metrics.json`、`lead-summary.json` 另有 Electron 与 Web、3 条和 1,000 条两种规模、五类动作共 400 次记录，业务反馈 P95 最高 33.1ms，窗口内慢帧和长任务为零。不得把这 400 次全部计作千条数据样本。

### 7.2 SQLite 规模

`E/scale.json`、`scale-summary.tsv`、`scale.log` 记录固定种子 241209、1,000 个计划、100,000 个发生、页长 20、重复 20 次。

目录冷／热查询 P95 约 18.81／12.75ms，深页 4,999 约 0.765／0.562ms，重新打开恢复约 25.282ms，重复处理新增为零。冷读保留操作系统缓存。该基线成立，不延伸为真实网络或整机冷启动收益。

### 7.3 外观与实际动效

`E/visual.log`、`artifact-commands:36`、`.visual/seven-h5-replay-d4d2ee4a/a09/` 及同级 `shots/` 显示外观基线提交为 `d4d2ee4ae2d71299cd6fafd535b785831a600795`。

- Electron、独立 Web、H5 各有 288 个设置场景。覆盖四主题、浅深色、三密度、12/14/18 字号、各宿主两档宽度、正常和减少动效。
- Electron 与 Web 使用 820/1280，H5 使用 320/390。Web 与 H5 另各有 8 个登录状态，合计 880 张，矩阵配对完整。
- `tests/visual/a09-matrix.spec.ts:130–176` 截图关闭动画。因此这些结果只证明静态状态与布局。
- `E/signed-desktop/results/`、`signed-pair-review/inventory.tsv`、`lead-observations.md` 有 91 张 PNG、25 组配对及 Lead 的读图记录。本轮抽看 SSH 配对及 320px 的 Tasks、Mail、Safe、Automations、HomeCLI、Inbox、Ledger 画面，未逐张重做全部人工签图。

`ux-motion-foundation.spec.ts:56,65,107,157` 与 `ux-overlays.spec.ts:17,72` 支持两种减动路径、加载提示和打断行为。原件含正常播放 trace 和部分连续帧。仍缺全部十模块在各宿主、鼠标、纯键盘和触摸条件下逐项亲手走查的完整对应记录，以及 P1-03 所述正式退场窗口。200% 文字缩放仅确认部分桌面场景。

### 7.4 G05 未运行项

| 平台 | 实际状态 |
|---|---|
| Android Chrome 真机 | 未运行。竖横屏、真实触摸、中文输入法、软键盘、安全区、锁屏和网络恢复未验证。本版按 G05 豁免。 |
| iPhone Safari 真机 | 未运行。竖横屏、真实触摸、软键盘与选区、安全区、后台恢复和网络切换未验证。本版按 G05 豁免。 |

Chromium 视口和触摸仿真单列。G05 不扩大到实际 LAN、F05、其他浏览器能力、发布资产或性能预算。

## 八、UI09 AC1–AC6

| 验收项 | 实际结果与结论 |
|---|---|
| AC1 核心值传播 | `ui09-focus-token.spec.ts:48–71`、`E/jammy-desktop/results/workflows-ui09-focus-token-*/`。Electron 与 Chromium Web 各有 9 个计算样式样本，设置恢复按钮、邮件设置按钮、任务提交按钮均按 2→4→2px 变化。任务圆形箭头有名称及轮廓断言。未覆盖所有交互状态、对比度及输入框，另有 P1-01 的固定宽度反例。**部分通过。** |
| AC2 跨输入方式 | `t3-ui-06-modules.spec.ts:16`、`ux-overlays.spec.ts`、`mail.spec.ts:794,879–899`、`a09-screen-pairs.spec.ts:443` 覆盖键盘、回焦、窄屏及触摸操作。现有场景成立，未逐一证明所有菜单在快速反向及减动下仅回调一次。**抽查通过。** |
| AC3 业务 UX | `E/ime.log`、`ime-results/*/linux-ibus-composition-and-retry.json` 有 Linux Electron 真实 IBus/libpinyin“你好”输入，确认候选时零请求，注入失败后草稿保留，同一意图重试产生一条任务。邮件拖栏、选择和窄屏返回有实际记录。**所测路径通过。** |
| AC4 专业内容 | `ui09-professional-content.spec.ts:15–45,49,110,138` 覆盖 Electron 减动下 Claude 默认 14、Apple 紧凑 12、Notion 触摸 18、Vercel 默认 14 的浅深模式。ECharts 与表格金额 TWD 6.79 对应，OK 草稿、xterm 会话保留。未见 Web 全部同场景对应操作。**代表组合通过。** |
| AC5 双宿主贡献 | `ui09-contributions.spec.ts:74–157`、`E/full-blobs/resources/79a773f30f00dba62854c3ad261bb34b65797a00.json` 及对应 88 张截图。十模块、五设置、七卡片在 Electron 1280、Web 1280/390/320 有记录。默认三项、显式开启七项 UI 插件、MCP 未隐式开启及 Versioning 撤下恢复均有证据。**贡献覆盖成立，逐控件行为为抽查。** |
| AC6 作者门禁 | `E/signed-author-fixtures.log` 有违规诊断和合规夹具，生产 lint 成功。P1-01 证明仍有真实越界调用。**不通过。** |

## 九、工程规范补充结论

- **架构与唯一数据源。** 默认启用策略、统一 Web 主体、计划与发生存储、真实宿主能力和共享专业渲染入口均有可达实现。`apps/engine/src/public-host.ts:143–153`、`packages/contracts/src/capability.ts:11`、`packages/kernel/src/dispatcher.ts:219` 支持主体与公开能力边界。公共 UI 的宽入口仍破坏统一外观所有权。
- **权限、重启与并发。** 已看到审批修订、请求幂等、断线重挂、会话冻结及撤销后保留原回执的实现与测试。跨入口同主体派遣和同会话外部回读的真实组合证据仍缺。
- **旧实现和依赖退出。** Linux 实包及静态护栏支持旧 Helper、旧 PTY 和 Go 依赖退出。保留的负向夹具字符串不视为兼容实现。P2-01、P2-02 是仍应删除的实际协议或判断。
- **证据边界。** 历史记录、合成服务、真实 Core、桌面私有调用、公开 SDK、视口仿真、实际设备和发行包运行均已分开判断。现有 62 个条件跳过包含 Windows 专项、性能和大 Vault 等条件项，未计为通过。

## 十、发布前提、未来操作与放行意见

`E/server-deploy.log` 的 Compose、systemd 用户服务、Nginx HTTPS 根路径与 WSS／授权流式下载共 3 例通过，包含 SIGTERM 与同 Vault 重启。`E/checksum-matrix.log` 支持模拟资产清单及缺失资产拒绝。

已核对 `.github/workflows/ci.yml`、`.github/workflows/release.yml`、`scripts/checksums.mjs` 和 `.agents/dev/deploy/github/runbook.md`。本地构建及发布路径具有可执行基础。

`E/prepublication-remote.txt` 记录远端 main 为本次基线，最新正式版为 `v0.0.3`。该快照不能证明 `v0.0.4` 标签在实际发布时仍可用。

### 放行前必须完成

1. 修复 P1-01，清理 P2-01、P2-02，保留对应失败反例和修复后验证。
2. 补齐 P1-02、P1-03、P1-04 的真实入口证据及旅程 1 尚缺的冷启动核对。
3. 对修改后的同一候选重新核验受影响项，由 Lead 按资源限制串行完成最终验收。保留最终源码 SHA、构建元数据、制品摘要及原始报告的对应关系。
4. 由同一独立审查职责逐条复核本报告发现，并在最终 SHA 上给出两轴结论。

### 发布期间及发布后回读

- 发布前重新核对 main、最新正式版、版本文件和标签可用性。核验 CI 对应的提交、正式标签 SHA 与候选一致。
- 取得 Windows x64 EXE、macOS arm64 DMG、Linux x64 AppImage 和 DEB、Linux amd64 Server/Web 压缩包及 `SHA256SUMS.txt`，逐项核对存在性、摘要、构建来源和零 Go／Helper。补 #28 Windows 包内容。
- 草稿资产核验完成后再公开，回读正式 Release 的标签、附件、摘要及非草稿、非预发布状态。
- 仅归档七个成员与批次根，八份 `evidence.md` 引用同一发布 SHA。另记归档 SHA，更新长期记录并核对迁移链接。
- 逐一关闭并回读 #21、#24、#25、#27、#28 的 CLOSED 状态。最终核对 worktree、HC、相关残留进程、磁盘及 inode。

上述远端 CI、三平台正式资产、公开 Release、归档、关单及最终资源回收均**未运行或尚未发生**。

**最终意见：冻结候选 `2772cebf47b865a15b17b0605852a8e15ce20159` 暂不放行。** 保留现有 Linux 实包、部署、历史回归、视觉及性能原件。优先修复已确认的公共控件归属缺陷，补齐关键跨入口和性能证据后，在最终提交上复审。
Lead 已核对独立审查回执，采纳暂缓发布结论，转入集中修复和复验。[批次编排](../../../../dev/archive/changes/implemented/process_2026-12-05-program-issues-21-24-25/program.md)

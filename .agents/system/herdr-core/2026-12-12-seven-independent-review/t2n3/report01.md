# Wave 7 七项变更冻结候选独立复审报告

**放行意见：暂缓放行（HOLD）。** 本次候选修复了上轮多项实质问题，包括 HomeCLI 授权读取闭环、指定版本邮件的跨入口拒权、统一 Host 重启对账和任务延迟退场测量。仍有公共控件归属、触控命中区、动效测量完整性及跨设备验收问题。全量验证也保留了首次失败记录。

未发现证据充分的 P0。规格符合性与工程规范两轴均未通过终审。

## 一、身份与实际审查范围

| 项目 | 记录 |
|---|---|
| Herdr Core 终端 | `t2n3` |
| 派发模型与档位 | `gpt-6.3-astra`，`xhigh` |
| 审查方式 | `dev-review` 两轴独立只读复审 |
| 工作目录 | `/home/wta/projects/huhu-qa7` |
| 远端基线 | `origin/main@c38e8c9443a3d79f3da9ec7da5ef9b243beccef8` |
| 上轮候选 | `2772cebf47b865a15b17b0605852a8e15ce20159` |
| **本次最终候选** | **`758a21e44f124156a35f8b345d07e142fe7f44f2`** |
| 派发单 | `.agents/system/herdr-core/2026-12-12-seven-independent-review/t2n3/task01.md` |
| 上轮回执 | `.agents/system/herdr-core/2026-12-12-seven-independent-review/t2k4/report01.md` |
| 本轮回执 | `.agents/system/herdr-core/2026-12-12-seven-independent-review/t2n3/report01.md`，由 CLI 写入 |

下文使用以下路径简称。

- `E/` 为 `/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/frozen-758a21e44f124156a35f8b345d07e142fe7f44f2/`。
- `C/` 为 `.agents/dev/changes/`。
- `P/` 为 `C/2026-12-05-program-issues-21-24-25/`。
- `F/` 为 `tests/e2e/`。
- 其他源码路径相对于工作目录。

正式范围取自 `P/goal.md` 和 `P/program.md`，特别是后者第 352–370 行的 11 条组合旅程。按最新派发单采用本轮模型和档位。

核对七成员的规格、决定、六份原型签收、七张最终验收票及根目录 `evidences/` 中的 61 份实施记录。检查基线到冻结提交的差异清单，共 1,292 个文件，增加 56,211 行、删除 42,847 行；另查上轮送审后的修订和最终保留的代码。

实际审查重点包括生产调用者、事件与权限协议、共享组件、门禁脚本、测试入口、原始结果、实包记录、截图和 trace。逐项核对历史回归映射及实包结果，复算部分动效窗口，抽看签图联系表 `pair-1.jpg`、`pair-4.jpg`、`pair-5.jpg`、`pair-6.jpg` 和连续帧。未逐行审阅全部差异，未逐帧核对所有录像，未将 Lead 的人工走查登记为本人亲测。

本轮未派发、未运行测试或新探测、未构建、未写入文件、未操作远端或发布。

## 二、两轴独立结论

| 审查轴 | 结论 | 主要依据 |
|---|---|---|
| 规格符合性 | **不通过** | UI09 AC6 有生产反例，粗指针命中区存在实现缺口。UX12 部分规定动作缺少完整测量，#21 A01 仍缺另一台电脑的直接证据。全量验证首次失败尚不能记为全绿。 |
| 工程规范 | **不通过** | 已收窄大量公共组件接口，但插件仍可通过共享控件的业务祖先和子节点自行绘制交互状态，作者门禁存在漏检。旧自动化查询失效映射尚有残留。 |
| 发布准备 | **暂缓** | Linux 实包和部署链已有可信成功证据。远端 CI、三平台实际资产及发布后回读均尚待执行。 |

## 三、冻结身份与原始验证记录

### 3.1 源码及 Linux 制品

`git rev-parse HEAD`、本地 `origin/main`、合并基点、`E/candidate.sha` 和 `E/build-info.json` 对应本轮指定范围。候选版本 `0.0.4`，元数据构建时间 `2026-12-12T09:41:50.472Z`。

核对 `E/linux.sha256`、`desktop-sums.log`、`server-build.log`、`desktop/SHA256SUMS-linux-x64.txt`、`server/SHA256SUMS-server-linux-amd64.txt`、`verified-desktop-sums`、`verified-server-sums` 和实包验收报告。

| 制品 | 已有记录中的 SHA-256 |
|---|---|
| Linux x64 AppImage | `4f21c91df1348af5289fa9213840caebd6e2377ee179c83d5815972209b31c82` |
| Linux x64 DEB | `7f03144bcdbbcadd40b0fba7f4e1623cfeee084f0913c760c6fb3eaeeef7921a` |
| Linux amd64 Server | `8806661397589a85a3cd793ba6d7d28939e73592ef36392731f9f0354d277105` |

已有校验原件相符。本轮未重新计算二进制摘要。AppImage 和 Server 有真实执行记录，DEB 仅确认构建及摘要。

### 3.2 全量、专项与历史回归

| 原件 | 实际结果 |
|---|---|
| `E/commands`、`status.tsv`、`lint.log`、`formal.log`、`types.log` | 证据检查、版本一致性、lint、格式、knip、逐包类型检查和领域形式核验有成功记录，主单测退出码为 1。 |
| `E/tests.log` | 主单测 4,122 通过、9 跳过、2 失败。Wiki 发布轮询仍为 `running`，并发重建遇到 `NOT_FOUND`。 |
| `E/recheck-1-knowledge-wiki.engine.test.ts.log`、`recheck-2-knowledge-wiki.engine.test.ts.log` | 同一 SHA、原测试文件两轮各 6/6 通过。 |
| `E/vendor-tests.log` | 参考实现单测 9,148 通过、4 跳过，独立计数。 |
| `E/collection.json`、`e2e.log`、`jammy-desktop/run.log`、`native-suite/run.log`、`journeys.json` | 收集 1,252 例。Ubuntu 组 1,180 通过、63 跳过、4 失败，本机 Linux 5 通过。合计 1,185 通过、63 跳过、4 失败、0 flaky。 |
| `E/integrated-rechecks/run.log` | 相同四条失败用例复测 4/4 通过。1 MiB 文档可编辑时间 518→485ms，80 次输入 P95 19.7→16.0ms，首次扫描及 SSH 键盘聚焦恢复通过。 |
| `E/qualified/run.log`、`signed-desktop/run.log` | 15 个桌面专项通过，已签原型专项 24 个通过。 |
| `E/historical-regressions.tsv`、`journey-index.tsv`、`journeys.json` | 118 条历史记录对应 72 个不同用例，按文件及标题逐一找到本轮通过记录。 |
| `E/host-comparison.tsv`、`host-conditional.log` | 前次 1,248 例对本次 1,252 例，未发现此前通过的用例本次改为跳过。 |

历史来源 `04a71205`、`08836acc`、`4e6153dd`、`a7b7f2ed` 只用于追踪回归。`E/../diagnose-eff4b4a62/ticket-evidence.tsv` 用于实施记录导航。上述旧版本结果不计入本候选通过数。

**共同门禁仍需处理。** 同 SHA 定向复测提供了有效恢复证据，但原全量单测和 E2E 均发生失败。尤其是输入 P95 复测恰好达到 16ms 上限。现有原件不足以将全部失败归因于机器负载，也不足以确认存在稳定可复现的产品退化。按 `P/program.md:352–355`、UX `spec.md:132–136` 和 #28 `tasks/08` 的退出码要求，在最终修订候选上完成串行整体验收并保留首次及复验记录。

## 四、上一轮六项发现逐项复核

| 上轮编号 | 本轮判断 | 核实结果 |
|---|---|---|
| P1-01 公共控件及作者门禁 | **部分关闭，仍阻塞** | 上轮点名的宽 Button、底层 Popover、Safe、Mail、Tasks、Inbox 路径已整改。另有 Versioning 和 Notes 的生产重绘反例，见第五节。 |
| P1-02 HC 三入口明文及重启 | **关闭** | 桌面和 AppImage 均有同一存活 Core、终端、进程代次及授权 MCP 的重启前后读值。 |
| P1-03 UX 首次呈现及延迟退场 | **原问题主要关闭，仍有测量缺口** | 显式呈现、滚轮关联及 40 个退场独立窗口已补齐。CommandPalette 动画计时提前结束，Ledger 图表更新仍缺规定采样。 |
| P1-04 组合旅程 2–4 | **2、3 关闭，4 部分关闭** | 同一邮件草稿与计划、同一 Web 主体与重启对账均有直接证据。独立网络客户端和 F05 已补齐，A01 的另一台电脑仍缺。 |
| P2-01 旧自动化事件 | **点名分支已修，清理未完全关闭** | 原事件、旧规则种类及 Tasks 唤醒判断已处理，尚有 `automation-activation` 的废弃查询映射。 |
| P2-02 普通环境废弃例外 | **关闭** | 非桌面传入 `environment` 已直接拒绝，未保留 `approval` 的旧例外。 |

### 已确认的修复路径

公共接口见 `packages/ui/src/index.ts:1–2,29`、`controls.ts:1–4`、`components/ui.tsx:7–35,69–94,122`。普通调用者的 `style`、`className` 已在类型和渲染处收窄。

- Safe 的账户及密码行转为共享 `preview`、`choice`，见 `plugins/safe/src/ui/PersonalWorkspace.tsx:468,545`。
- Mail 的行状态与分隔条改由共享组件处理，见 `plugins/mail/src/ui/MailModule.tsx:691,920,942`、`MailPaneSeparator.tsx:31–32`。
- Tasks 快速录入采用核心表单及输入，见 `plugins/tasks/src/ui/TaskQuickAdd.tsx:135–185`。
- Inbox 的滑动行、选中反馈及回焦改用共享入口，见 `plugins/inbox/src/ui/InboxModule.tsx:169–179,837`、`packages/ui/src/components/SwipeActionRow.tsx:237–280`。

#28 环境权限见 `plugins/homecli/src/engine/index.ts:369–374`、`capabilities.ts:53–54`。按 12 月 10 日决定，普通变量可以用于交互共享终端，固定命令经过工作区与命令批准，不从凭据库提取启动变量。未要求恢复旧保护入口或迁移已有凭据。

## 五、仍需处理的发现

### P1-01　普通控件仍由插件绘制交互状态，生产作者门禁漏检

**已确认的实现及工程规范缺陷。**

依据核心 UI `spec.md:26–34,42–48,54–59` 的 Q01、Q02 和 AC6。

| 可复现入口 | 生产代码与结果 |
|---|---|
| Versioning，Git 变更文件列表，悬停或选择文件 | `plugins/versioning/src/ui/VersioningModule.tsx:661–682` 使用 `ContentButton variant="row"`，按钮内放满宽 `.version-path-content`。`versioning.css:307–326` 决定其高度、留白、圆角、字号、悬停背景和 `[aria-pressed="true"]` 的选中背景。 |
| Notes，搜索或标签结果列表，悬停并选择笔记 | `plugins/notes/src/ui/NoteExplorer.tsx:76–96` 使用共享行按钮，外层 `.hu-knowledge-tree-line.is-selected` 与内层 `.notes-tree-item` 共同决定反馈。`notes.css:694–729` 设置悬停背景、选中背景、边框、字号、颜色和固定高度。 |
| Notes，文档详情大纲 | `plugins/notes/src/ui/NoteInspector.tsx:58–61` 将共享按钮放入 `.notes-outline-entry`，`notes.css:415–425` 仍由私有容器处理相应外观与悬停。 |

这些入口属于普通导航、选择和列表操作。Git 文件行位于差异画布之外，笔记列表位于 OK 编辑内容根之外，不能按专业绘图适配放行。

`packages/ui/src/styles/components/content-controls.css:1–25,241–256` 已具备通用行及 `selectable` 变体。当前调用仍能在其祖先或子节点上重新绘制控件状态。

` scripts/ui-author-policy.mjs:49–52`、`scripts/check-ui-authors.mjs:168–204,256–272,285–300` 的标签、控件类和归属识别未覆盖上述组合。`E/lint.log` 通过，`E/signed-author-fixtures.log` 的五组规则验证也通过，说明现有夹具尚不能挡住这些生产写法。

**放行要求**

将行选择、悬停、焦点和可交互区域归还共享具名变体，保留树深、列宽和业务内容布局。使用上述真实调用结构补充违规与合法反向夹具，验证共享控件内外的状态重绘，同时避免误伤专业画布和正常业务布局。

### P1-02　粗指针命中区仍有缺口

**由生产 DOM 和 CSS 可以确认的实现问题。实际浏览器命中边界尚未测量。**

核心 UI `spec.md:30` 和 UX `spec.md:130` 要求粗指针交互控件至少拥有 44×44 CSS px 的命中区域。

1. `plugins/notes/src/ui/archives/ArchivesSidebar.tsx:75–83` 的档案类型展开操作，将 `onClick` 放在 `ContentButton variant="text"`，按钮内只有 12px 图标。`notes.css:760–767,912–924` 将最小宽度设在无点击处理的外层 `span.notes-tree-chevron`，且使用网格居中。`packages/ui/src/styles/components/content-controls.css:1–15,211–226` 对普通内容按钮仅统一最小块尺寸，未保证该按钮的 44px 行内尺寸。打开档案树后点击箭头外围留白，不能依靠外层尺寸保证触发展开。
2. `plugins/notes/src/ui/NoteExplorer.tsx:155–165` 的已选标签使用 `chip` 与 `accent`。`content-controls.css:93–98` 的三项选择器设置 `min-block-size:26px`，优先级高于 `211–216` 行的粗指针通用规则。默认单行短标签存在达不到 44px 的路径。
3. Mail 宽屏分栏的分隔条仍需核实粗指针有效区域。`plugins/mail/src/ui/mail.css:58–64,97–103` 的分隔轨为 12px，`MailPaneSeparator.tsx:31–32` 和核心 `content-controls.css:228–239,283–308` 未见对应的粗指针扩展。现有拖动成功记录只能证明已命中后的调节行为。

**放行要求**

由核心保证实际交互节点的有效区域。在 320/390px 触摸仿真及可显示分栏的宽屏粗指针条件下，记录真实按钮边界、边缘点击、相邻操作冲突及键盘焦点。补录 #27 圆形提交与完成控件的同类证据。

### P1-03　UX12 部分动作没有覆盖完整动效窗口

**验收证据不足。没有据此认定产品性能必然超标。**

依据 UX `guide.md:112–125` 和 `spec.md:129–136`。

#### CommandPalette

`F/helpers/ux-motion-journeys.ts:139–159` 将动画观察对象设为 `[data-testid="command-palette"]`。`F/helpers/motion-perf.ts:64–73` 调用该元素自身的 `getAnimations()`，连续两帧未检测到运行动画就结束记录。

实际入场动画位于其子节点 `.hu-palette-search`，见 `packages/workbench/src/command-palette/CommandPalette.tsx:333–335`、`packages/workbench/src/shell/shell.css:878–888`。

直接核对以下原件中的输入标记、动画标识、结束时间和 Escape 输入。

`E/motion-metrics/electron-shell-1797083869070-773724/{light,dark}-command-palette.trace.json` 及同目录 `metrics.json`。

- 40/40 个打开样本均在 `shell-search-expand` 动画结束前记录 `settled`，后续 Escape 也均早于该动画结束。
- 打开窗口仅约 18.437–34.360ms，窗口结束至 Escape 输入之间另有约 17.157–51.954ms 未被该动作预算覆盖。
- 浅色首样本 `mo11:palette-open:ce4fe992-43a8-4d3d-8acd-93b5e8f8431d` 输入时间为 `127351878107µs`，反馈约 +19.884ms，显式呈现 +24.951ms，结束标记 +30.130ms，Escape +48.901ms。对应动画 `0x23` 约 +7.023ms 开始，+195.192ms 结束。

抽查缺口中没有发现新开始的超过 50ms 主线程任务。现有结果可以支持快速反向打断场景，不能完整证明正常展开全过程的慢帧及长任务预算。

#### Ledger 图表更新

`F/helpers/ux-motion-journeys.ts:103–136` 对“查看收入明细”弹窗开关执行正式采样。实际报表期间改变位于后续 `filmstrip()`，通过画布像素变化确认更新。

`E/motion-metrics/electron-ledger-1797079585511-510923/{light,dark}-ledger-chart-period-change-filmstrip.trace.json` 分别有 16、18 张连续截图。未找到该动作的正式 `mo11` 采样标记。对应 `metrics.json` 记录的是 `ledger-chart-drill-open/close`。

因此缺少每主题连续 20 次实际图表更新的输入、首次业务呈现、完成时间、慢帧、长任务及布局数据。

#### 其他窗口边界

`F/helpers/ux-motion-trace.ts:188–230,250–285` 将布局和主线程工作裁剪到动作结束标记。逐样本对照发现，60Hz 有 113/1,600 个样本的显式呈现晚于结束标记，最大约 4.718ms；120Hz 有 120/240 个，最大约 10.891ms。首次呈现延迟已有独立记录，成本统计窗口仍应解释或延伸至相应呈现。

**放行要求**

优先从原始 trace 按真实子节点动画和相应呈现重新切窗。缺少正常播放或有效输入标记的动作另行采样。分别报告正常完成、快速逆转和减少动效，并为账本期间改变补齐规定样本。

### P1-04　#21 A01 的另一台电脑仍缺直接证据

**跨设备验收缺口。组合旅程 4 的独立网络客户端与 F05 数据已有实质补充。**

`C/2026-12-05-issue-21-web-h5-unified-host/spec.md:113` 和 `tasks/10-integration-cleanup-and-acceptance.md:23` 明确包含另一台电脑与手机访问桌面 Vault。

`E/lan-client.json` 明确记录 `Linux Docker internal bridge, no traffic shaping, shared physical machine`。客户端 `172.18.0.2` 与服务端 `172.18.0.3` 处于不同网络命名空间，确实验证了独立客户端、真实非安全 HTTP 和跨端读写。两者共用一台物理机器。

G05 对 Android Chrome 与 iPhone Safari 的真机证据作了当版豁免，未覆盖另一台电脑。

**放行要求**

由另一台电脑通过实际 LAN 地址访问同一桌面公开 Host，保留设备身份、公开地址、同一 Vault 及双向写入可见的证据。沿用现有 F05 数据并注明其设备和采样边界。

### P2-01　旧自动化查询失效映射仍有残留

`packages/workbench/src/engine-client/query.ts:29` 仍保留：

```ts
"automation-activation": ["automations.activations", "automations.plans."],
```

基线 `plugins/automations/src/engine/index.ts:180,298,384` 曾注册该能力并发布对应事件。本候选实际生产者 `plugins/automations/src/engine/plan-changes.ts:17–19,32–46` 已转为 `automation-plan`、`automation-occurrence`。当前生产范围的旧能力和旧种类仅剩上述映射。

原 `automation.activated` 及 `automation-rule` 的生产分支已删除，`plugins/tasks/src/engine/index.ts:1085–1090` 也已按 `sourcePlugin` 与新计划事件唤醒。负向测试里的旧格式样本应保留。

依 #24 `tasks/07-legacy-removal-and-lint-gate.md:19–21` 和未发布阶段零兼容要求，删除第 29 行旧映射并补当前查询失效协议的反证。

### P2-02　Notes 存在无调用的旧按钮样式

`plugins/notes/src/ui/notes.css:478–491` 仍有 `.notes-text-button`、`:hover`、`.danger`。候选生产源码检索只找到这些样式定义。该残留在基线已有，属于本批公共控件清理范围。

建议清除，并对同类已替换类名作一次实际调用检查。

## 六、七项成员结论

| 成员及最终验收票 | 独立结论 |
|---|---|
| `2026-12-05-issue-21-web-h5-unified-host`，10 | **部分通过，暂缓。** 统一 Host、稳定主体、公开工具、Linux 服务部署、非安全 HTTP 和 F05 有直接原件。A01 另一台电脑仍待补齐，手机按 G05 单列。 |
| `2026-12-05-issue-24-automations-refactor`，09 | **主要行为通过，清理未完成。** 邮件、任务来源、计划发生、重启对账和 10 万发生规模基线有证据。剩余旧查询映射见 P2-01。 |
| `2026-12-05-issue-25-plugin-default-enabled`，07 | **抽查范围通过。** 默认选择、显式启用、撤权、恢复、公开目录和后台计划均有对应记录。 |
| `2026-12-05-issue-27-task-tree-and-detail`，06 | **主要行为通过。** 父分类、跨类关系、内联编辑、提醒改期、草稿冻结及延迟退场有直接证据。共享 UI 的触控专项仍需完善。 |
| `2026-12-06-issue-28-homecli-unified-hc-terminal`，08 | **Linux 核心行为通过，整体验收待完成。** A3 已关闭，固定命令和撤销有实包原件。A6 全量门禁、A7 Windows 包内容及发布期汇总待完成。 |
| `2026-12-06-whole-project-ux-and-apple-motion`，12 | **暂缓。** 已补大量动效实测，仍有 P1-02、P1-03、文字放大矩阵和全模块人工走查证据缺口。 |
| `2026-12-07-core-ui-plugin-contract`，09 | **不通过。** 共享接口收窄有效，AC6 仍有可达反例，粗指针命中区需修正。 |

签收依据包括 `E/a09-source/fingerprints.log` 和各成员 `prototype-review.md`。#21、#25、#27、UX、UI 原型指纹分别以 `9ea7d6ddbf62`、`9f6ebd0ae2d2`、`811a1dc4561e`、`59901219851b`、`aceeaddf9a42` 开头。#24 的签收包 `2bcb489c7590` 与 Git LF 版本 `ea0c9d332a32` 按 `P/program.md:96` 的说明区分。#28 沿用决定记录，没有独立新增原型。

## 七、11 条组合旅程

以下 1–9 的通过和跳过数来自 `E/program-journey-coverage.tsv` 对 `journey-index.tsv`、`journeys.json`、`jammy-desktop/run.log` 和 `native-suite/run.log` 的对应条目。各旅程存在交叠，不累计为独立用例数。

| 旅程 | 实际结果及原件 | 判断 |
|---|---|---|
| 1. 空库默认与恢复 | 4 通过。`E/cross-proof/journeys/{cold-start,public-directory,plugin-recovery}.json`。桌面 13 帧、Web 7 帧，默认仅 Tasks、Notes、Automations，其余 8 项未运行，意外后台计划和 CLI 工具为空。公开 MCP 未开放时 404，授权后仅见允许的 Tasks 工具；全部关闭后可恢复。`F/workflows/plugin-cold-start.spec.ts:169–256`。 | 通过 |
| 2. 停用与定时跨入口一致 | 15 通过。`E/cross-proof/journeys/{mail-disabled,mail-restored}.json`。同一草稿 `4904256a…`、修订 `838c0b2f…`、发送计划 `8e508c4a…`。停用后及到期时 HTTP/MCP 均拒绝，SMTP 零投递，独立提醒正常执行。恢复后不补发，改期后只产生一个发件结果及一次 SMTP DATA，重启后无重复。`F/workflows/mail-public-schedule.spec.ts:51–217`。 | 通过，邮件服务器为测试 SMTP |
| 3. 同端口 Host 与重启对账 | 9 通过、1 跳过。`E/cross-proof/journeys/journey-3.json`、`server-deploy.log`。真实服务包、0600 初始化凭据和 Web Key 登录，PID 241386→241622，原 Web 主体、意图及发生 `9d366bc7…` 保持，派遣和投递各 1。公开 Tool Key 扫描为 `has-dispatch`，旧公开句柄失效，私有会话存续。`F/workflows/linux-server-package.spec.ts:313–335,341–445`。 | 通过，Codex 使用受控响应服务 |
| 4. HTTP LAN、文件和隔离预览 | 9 通过、1 跳过，另有 `E/lan-client.log` 专项 1 通过及 `lan-client.json`。非安全上下文下完成中文笔记、附件、UUID 降级、剪贴板降级、隔离 HTML 预览和大文件传输。15 模块各 320/390px 共 30 次深链刷新无主体横向溢出。`F/workflows/lan-client-baseline.spec.ts:373–483`。 | 独立网络客户端通过，另一台电脑待补 |
| 5. 任务树、直接编辑、提醒及返回 | 20 通过。`E/journeys.json` 中 `tasks-layout.spec.ts:649,749,879,973–1013`、`h5-navigation.spec.ts:143,174–203`、`knowledge/compact-submit.spec.ts:46–82`。T1–T6 父分类计数、跨类图、来源计划改期后任务版本和草稿、撤销、失效冻结与主体隔离均有对应记录。 | 主要行为通过 |
| 6. 统一 HC 终端 | 17 通过、3 跳过。`qualified/run.log`、`appimage-native.log`、`appimage-rule.log`、`appimage-homecli.log`、`appimage-external-agent.log` 及 `cross-proof/{desktop,appimage}/`。同会话读值和四项证据见下一节。 | Linux 核心闭环通过，平台及收尾待核 |
| 7. UX、Apple 动效与规模 | 154 通过、30 跳过，另有 SSH 工作台首轮 1 失败，原例复测通过。`E/scale.json`、`motion-metrics/`、`120-metrics/`、`motion-departure.tsv`、`visual.log`。 | 部分通过，仍阻塞 |
| 8. 实包、零 Helper 与无 Go | 2 通过、10 条件跳过。另核对 `E/packaged-runs.tsv` 的 17 种 AppImage 模式、31 个通过结果及 `server-deploy.log` 的 3 个部署结果。精简 PATH 见 `minimal/`。 | Linux 实包通过，整体验收门禁待完成 |
| 9. UI09 核心传播及作者门禁 | 6 通过、1 条件跳过。`E/full-blobs/resources/`、`ime.log`、`ime-results/`、`signed-author-fixtures.log`、`lint.log`。AC1–AC6 见第十节。 | AC6 不通过 |
| 10. 独立两轴审查 | 本报告完成 `758a21e44f…` 的独立复审。 | 已执行，未放行 |
| 11. 发布、归档与回收 | 本地构建、版本、工作流、校验和及部署路径已检查。远端 CI、实际正式版资产、公开回读、归档 SHA 与五单状态尚未发生。 | 待执行 |

### #21 F05 设备和传输基线

`E/lan-client.json` 的客户端使用独立网络命名空间、2 CPU 配额、1,024MiB 共享内存，Headless Chromium 158.0.8127.18。Host 与浏览器在计时前已运行。

十个阶段各采一次。启动约 462.45ms、编辑约 223.05ms、恢复约 878.60ms。上传 4,194,321 字节，下载 41,943,057 字节，下载约 3,115.61ms，记录到的堆及后备存储增长为 1,606,789 字节。

这些数据满足固定样本资源与响应记录的用途，样本量不支持稳定分位数或跨物理网络的性能收益判断。

## 八、#28 四项强制证据及工程边界

`E/packaged-runs.tsv` 指向 `/home/wta/projects/huhu-qa7/temp/candidate-acceptance/` 下的实际 `result.json`。逐份核对 17 个模式、31 个通过结果，均对应本次 AppImage 摘要。其中 `package.2gmLa6/result.json` 为精确 6 例，另有 `native.724e1C/result.json` 和 `rule.VXRISN/result.json`。

| 强制证据 | 已核原件及结论 |
|---|---|
| ① Windows/Linux 包内容 | Linux 的 `apps/desktop/scripts/after-pack.cjs:5–11`、`F/helpers/candidate-package.ts:54–61`、`F/workflows/linux-server-package.spec.ts:111–112` 和 `scripts/check-homecli-terminal-boundary.mjs:17–37` 提供退役组件负向检查。Windows 实际发行构建待 CI 核实。 |
| ② HC 的 argv 与目标进程 | `E/cross-proof/appimage/{hc-default-shell,hc-ordinary-agent,hc-scheduled-shell}.json`。普通 Shell PID 448513，`/bin/sh` 对应 `/usr/bin/dash`；普通环境 Agent PID 448653，Node 直接执行 `agent.mjs --fixture-check "ordinary theme"`；固定命令 PID 449848，目标 `sh -c`。 |
| ③ 真实交互及明文重读 | `E/cross-proof/{desktop,appimage}/hc-session-output.json`、`hc-shell-exit.json`。真实 Core、键入、粘贴、普通环境回显、关回显、退出及授权访问有对应记录。 |
| ④ 固定命令真实运行 | `E/cross-proof/appimage/hc-scheduled-shell.json`、`appimage-rule.log`。计划 `224bbbe5…`，发生 `d434eb0c…`，会话 `sess-mxkeb89gqdx3`。桌面批准、停用 Safe、固定命令实际执行、撤销后新执行被拒及旧身份保留均有证据。 |

### A3 重启重读

AppImage 中的原会话为 `sess-mxkeatflgqh6`，Core PID 448501，终端 `t2`，进程 PID 448653，`created_ms=1797078770054`。Engine PID 从 448310 变为 448670。

重启前后直接 HC、工作台及授权 MCP `homecli_sessions_output` 均读到 `fixture-ordinary`、`fixture-keyboard`、`fixture-paste`，`complete=true`。代次不符返回 `VERSION_CONFLICT`，正常退出码 17 后仍可读原输出。开发桌面另有 Engine PID 2577→2677 的独立记录。

入口见 `F/agents/linux-environment.spec.ts:180–206,353–367,443–455`。这组证据关闭上轮 P1-02。

### A2、A4、A5 的证据边界

- `F/agents/homecli-machines.spec.ts:521,1416`、`homecli-candidate.spec.ts` 和 `F/workflows/task-journey.spec.ts:1551` 分别覆盖主机、重附着及受控派遣。普通环境进程的 `agent.mjs` 是合成程序，不能据此声称全部第三方交互 Agent 均已实测。
- `F/workflows/automation-center.spec.ts:327–405` 的实包操作为批准后“立即运行”，其 `operationRef` 为 `manual-…`。确实执行了无人交互的固定命令。计划到期触发及同意图重试另由 `plugins/automations/test/fixed-terminal-plan.test.ts:225–266,272–294` 的可控启动替身验证。现有实包原件没有同时记录真实到期唤醒和重复同意图请求。
- `plugins/automations/src/engine/terminal-plan.ts:62–82,113–150` 保留批准修订、工作区身份与稳定请求标识。`plugins/homecli/src/engine/sessions.ts` 的绑定和恢复逻辑继续使用原会话。
- `E/minimal/environment.log` 确认精简 PATH 无 Go、Codex、Claude，`sessions.log`、`tool-exposure.log` 分别有 44、16 个通过结果。`unit-extra-status.tsv` 的 SSH 证书、无界面 CLI、HC 主机及运行时专项退出码均为 0。

最终 `hc-serve-*`、`hc-hold-*` 和其他工作进程是否全部回收，仍需 Lead 收尾时实查。

## 九、UX 性能、视觉与三端矩阵

### 9.1 已签口径

按 G01–G03 使用 `Snappy / Smooth / Settle`、入场 180ms、退场 140ms、减动淡变 80ms，并保留活跃加载提示。保留 HomeCLI 名称、中文术语及各模块业务骨架。

`F/workflows/ux-shell-workbench.spec.ts:29–31,117–160` 和 `h5-navigation.spec.ts:143–151` 覆盖桌面最小宽 820px 和 Web 的 819/820px 切换。Versioning 在 `plugins/versioning/src/ui/VersioningModule.tsx:168,220,446,572` 使用公共窄屏判断，`versioning-ux11.spec.ts:119–147` 有 390、1,200、320px 的差异阅读记录。未找到该模块自身在 819/820 两侧同状态的直接成对记录。

`ux-motion-foundation.spec.ts:57–67,107–128,138–157`、`ux-overlays.spec.ts`、`t3-ui-04-shell.spec.ts` 支持系统和应用减动路径、播放途中切换、Spinner 与回焦。现有证据不足以证明所有加载入口和全部模块人工走查均已完成。

### 9.2 动效正式样本

核对 `E/motion-actions.tsv` 与 `motion-metrics/*/metrics.json`、`120-metrics/*/metrics.json`。环境为 Linux，i7-12700、8 个逻辑 CPU，约 30.3GiB 内存，Electron 44.9.1、Chromium 152.0.7977.167。Apple 浅深色，DPR 1，1280×800 或 390×844，使用 1,000 条 Tasks、Inbox、Ledger 夹具，按动作预热后采 20 次。

| 指标 | 60Hz 常规测量 | 120Hz 对照 |
|---|---:|---:|
| 动作与主题组合 | 80 | 12 |
| 正式样本 | 1,600 | 240 |
| 最高业务反馈 P95 | 49.60ms | 32.70ms |
| 最高显式业务呈现 P95 | 76.434ms | 46.773ms |
| 呈现成功关联 | 1,600/1,600 | 240/240 |
| 最差超预算帧占比 | 4.444%，阈值 33.4ms | 54.259%，阈值 8.3ms |
| 已计窗口超过 50ms 的非 GC / GC 长任务 | 0 / 0 | 0 / 0 |

60Hz 记录按帧间隔核对。最高反馈为 H5 深色 Ledger 取消操作，最高显式呈现为 Electron 浅色账本弹窗打开，最差慢帧为 Web 浅色收件箱调整尺寸时打开。其已计窗口达到规定数值。

120Hz 依据 `E/display120-quiet.txt` 的 Mutter 虚拟显示 1920×1080@120，实际只覆盖 Electron 任务详情开合。超过 8.3ms 的占比应保留，不能推及全部模块稳定达到 120fps。

60Hz 中 1,560 次通过 `AnimationFrame::Presentation`，另 40 次滚轮通过 `PipelineReporter::FORKED` 关联。独立 `EventTiming` 有 1,511 次可用、80 次滚轮不适用、9 次缺失，其中 669 次早于实际业务反馈。应保留两种时间语义。

滚轮原件见 `E/motion-metrics/electron-image-header-1797085028623-794188/{light,dark}-image-cover-wheel.trace.json` 和 `F/helpers/ux-motion-wheel-trace.ts:119–153`。两主题均有常规折叠与反向展开的关联记录。

### 9.3 任务延迟退场

直接复核 `E/motion-departure.tsv` 和 `E/motion-metrics/electron-task-completion-1797084565825-789756/{light,dark}-task-completion.trace.json`。

| 主题 | 完整退场窗口 | >33.4ms 帧 | 退场耗时 P95 | 窗口内最大主线程任务 |
|---|---:|---:|---:|---:|
| 浅色 | 20 | 2/189，1.058% | 171.723ms | 14.677ms |
| 深色 | 20 | 1/196，0.510% | 175.879ms | 13.195ms |

40 次均能关联开始、动画完成及实际移除，未找到超过 50ms 的重叠主线程任务。已独立覆盖五秒撤销后的折叠阶段。上轮退场预算缺失可以关闭。

### 9.4 失败样本、复验与布局基线

`E/motion.log`、`motion120.log`、`retry-60.log`、`retry-120.log` 和部分 `quiet-*.log` 保留失败。`E/whole-run-rechecks.tsv` 记录了七组整条旅程的替换来源，另保留首次成功的三组。

在 `first-attempt/` 中可见 Web 浅色一次详情关闭慢帧约 41.463%，Web 深色账本弹窗打开反馈约 123.954ms。`retry-60-metrics/` 也有高延迟及非 GC 长任务。协调空闲窗口后的最终记录具有复验价值，不能证明此前每次失败均由外部负载造成。

- `E/layout-before-ux.json` 使用改造前 `f6c41e22` 的任务开合对照，共 12 组，布局和样式相关统计未见增加。
- `layout-60.json` 与 `layout-120.json` 使用上轮 `2772cebf4` 比较。60Hz 的 82 组中 69 组至少一项增加，Layout 合计约增加 83.700ms，样式约增加 366.949ms。120Hz 的 12 组均有增加项，合计约增加 246.680ms 和 72.473ms。
- 两版内部计时终点和退场覆盖发生过变化。不能将总量增加直接定性为产品回归，也不能将仅 12 组改造前对照扩展为全套零回归。

`E/mo11-evidence/{metrics,lead-summary}.json` 的早期 400 次测量另行保留，最高反馈 P95 61.7ms、慢帧约 0.6964%、长任务 0。其样本安排与 UX12 不同。

### 9.5 SQLite 规模

`E/scale.log`、`scale.json`、`scale-summary.tsv` 对应 1,000 个计划、100,000 个发生，固定种子 241209，每页 20 条，重复 20 次。

| 操作 | P95 |
|---|---:|
| 目录冷读 / 热读 | 23.305 / 15.303ms |
| 组合筛选冷读 / 热读 | 13.138 / 12.392ms |
| 全局第 4,999 页冷读 / 热读 | 0.872 / 0.679ms |
| 重新打开并恢复 | 51.668ms |

恢复检查记录 100,000 个身份，重复操作未增加发生。冷读条件保留操作系统缓存，不能解释为物理磁盘完全冷启动。

### 9.6 视觉及实际走查

`E/visual.log`、`artifact-commands`、`a09-electron.json`、`a09-web.json`、`a09-h5.json` 对应 `pnpm visual:compare seven-h5-replay-d4d2ee4a`。

Electron、Web、H5 各 288 格，另两组登录各 8 格，共 880 格。覆盖 Claude、Apple、Notion、Vercel，浅深色，默认、紧凑、触摸密度，12/14/18 字号及动效偏好组合。桌面及 Web 包括 820/1280px，H5 包括 320/390px。

`tests/visual/a09-matrix.spec.ts:130–176` 的静态截图用于终态比对。签图原件 `E/signed-pair-review/{inventory.tsv,lead-observations.md}` 包含 25 张并排图和 20 张单图的联系表。抽查 SSH、Host 设置、自动化来源、插件确认、Tasks、Mail、Notes、终端和 Ledger，有可辨别的实际产品入口与签收差异。

仍有两项范围缺口。

- `F/workflows/ux-matrix.spec.ts:25–30` 的 200% 文字放大集中在 1280 和 820px 的桌面组合。未取得 320/390px 及四主题、三密度完整放大矩阵的对应证据。
- 当前记录有自动化操作、签图和局部连续帧，未找到能逐项覆盖全部十模块、三端和鼠标、纯键盘、触摸操作的 Lead 亲手走查明细。

### 9.7 G05 当版豁免

| 设备 | 未运行项 | 当版处理 |
|---|---|---|
| Android Chrome 真机 | #21 F01 竖横屏与导航，F02 中文输入法、软键盘、选区、安全区及字体，F03 终端操作，F04 锁屏、后台及网络切换恢复 | 豁免本版放行，保留未验证 |
| iPhone Safari 真机 | #21 F01 竖横屏与导航，F02 键盘、选区、安全区及字体，F03 终端操作，F04 锁屏、后台及网络切换恢复 | 豁免本版放行，保留未验证 |

Web/H5 Chromium 仿真和 Linux IBus 实测单列。Windows、macOS 原生窗控及触控板也没有本机实测结果。

## 十、UI09 AC1–AC6

| 验收项 | 独立核对结果 |
|---|---|
| AC1 核心改动传播 | **主要通过，触控有缺口。** `F/workflows/ui09-focus-token.spec.ts:48–136`，`E/full-blobs/resources/4b69a0cc3ca2a0aaa74b7f17f688b1974437e89f.json` 和 `693a0a3b67622830e7345b00a7e5d4d86bf2d5bb.json`。Electron、Web 各 15 条观察，Settings、Mail、InboxInput、TasksInput、Tasks 的焦点宽度 2→4→2px，验证可见焦点和对比度。任务完成控件及粗指针边缘命中证据仍不充分。 |
| AC2 跨输入一致 | **抽查通过。** `t3-ui-06-modules.spec.ts`、`ux-overlays.spec.ts`、`a09-screen-pairs.spec.ts:443` 等记录支持键盘、鼠标、触摸、Esc 关闭、回焦及打断。尚不能覆盖第五节指出的全部有效命中区域。 |
| AC3 业务 UX | **主要通过。** `E/ime.log`、`ime-results/*/linux-ibus-composition-and-retry.json` 为真实 IBus/libpinyin 操作。中文候选“你好”确认期间零误建，故障注入后草稿保留，同一意图重试一次，忙碌防重复。记录中 `compositionend.trusted=false`，不应将所有事件描述为原生可信。邮件拖栏与窄屏返回见 `mail.spec.ts:794,879–899`。 |
| AC4 专业渲染 | **代表组合通过。** `ui09-professional-content.spec.ts:49,110,138` 的 Electron 实测覆盖四主题浅深色及代表密度字号，ECharts、OK、xterm 保留对应内容、编辑与会话。未发现完整同构的 Web 专业内容矩阵。 |
| AC5 双宿主及全部贡献 | **主要通过。** `E/full-blobs/resources/d2afa895ddf627b09ffd8e6772a847854cd40f33.json` 共 111 条观察，含 88 个画面记录，对应 10 个模块、5 个设置和 7 个首页卡片跨 Electron 1280、Web 1280/390/320。另有 Versioning 停用与恢复记录。 |
| AC6 作者门禁 | **不通过。** 规则夹具覆盖既有别名、元素、JSX runtime、SVG 及反向泄漏等场景。生产路径仍存在 Versioning 和 Notes 的未归属普通控件重绘，详见 P1-01。 |

## 十一、工程规范补充核对

### 接口、唯一数据源与权限

- `packages/contracts/src/plugin-status.ts:44–45` 和 `packages/kernel/src/plugin-manager.ts:153–197` 按显式用户选择及 manifest 默认值计算期望状态，未发现本轮另建并行默认开启名单。
- `apps/engine/src/boot.ts:343,933–934`、`public-host.ts:143–153`、`packages/contracts/src/capability.ts:11`、`packages/kernel/src/dispatcher.ts:184,219,491–527` 与旅程 2、3 原件相互支持，公开身份、权限目录、停用拒权和私有通道有独立行为证据。
- 新自动化计划及发生由 `plugins/automations/src/engine/plan-changes.ts` 发布，消费端按计划、发生、来源插件缩小失效范围。`packages/workbench/src/engine-client/query.ts:185–222` 的新路径可达。
- `plugins/tasks/src/engine/folders.ts:39,124–147,225`、`task-batch.ts:265–344` 和 `plugins/tasks/src/ui/TaskEditor.tsx:428` 支持子树范围、批量修改、任务正文与计划修订分离。没有从本次抽查发现需新增第二套任务数据源的理由。

### 重启、并发及依赖退出

真实统一 Host、HC 重读和模拟丢失启动响应有不同层次的证据。受控测试替身只用于其覆盖的故障窗口。Wiki 首轮并发失败仍值得在最终候选验收时重点观察。

静态护栏、Linux 包内容、真实 argv 和精简 PATH 支持旧 PTY、保护 Helper 和 Go 依赖退出。负向规则样本保留旧字符串具有验证用途。第五节记录的旧查询映射及无调用按钮样式仍应删除。

## 十二、发布前提、未运行项与放行要求

### 已核实的本地发布路径

`.github/workflows/ci.yml:17–98` 包含三平台验证、官方 HC、Linux 固定 Codex 和服务包旅程准备。`.github/workflows/release.yml:49–94,96–153` 包含桌面三平台打包、Linux Server、制品汇集、校验和合并及草稿创建。`scripts/checksums.mjs` 与 `.agents/dev/deploy/github/runbook.md` 提供目标文件及发布核对入口。

`E/checksum-matrix.log` 是矩阵模拟检查。真实本地制品仅包括本报告列出的 Linux 三项。

另需注意，Release 的 `linux-server` 作业未设置 `HUHU_CODEX_DISPATCH_BIN`。按照 `F/workflows/linux-server-package.spec.ts:341–346`，未显式提供发行包和派遣程序时，新旅程 3 会条件跳过。常规 Linux CI 配置了相应程序。发布时须核对同 SHA 的实际 CI 分项，避免把 Release 作业成功误记为该旅程再度通过。

### 放行前必须完成

1. 修复 P1-01 的生产重绘及作者门禁漏检，并清理 P2-01、P2-02。
2. 修复粗指针交互节点的有效命中区域，补对应边缘点击、焦点与窄屏证据。
3. 补齐 CommandPalette 正常播放与快速打断、Ledger 图表实际更新的完整测量窗口，说明布局对照范围，补充文字放大及全模块走查缺项。
4. 补 #21 A01 的另一台电脑双向读写证据。Android Chrome 与 iPhone Safari 继续按 G05 豁免。
5. 将修订纳入新冻结提交，按影响重验并完成最终共同门禁，保留失败及恢复记录。由同一独立审查职责复核实际最终 SHA。

### 发布期间及发布后仍需回读

- 重新核对实时 `origin/main`、最新正式 Release、版本文件及标签是否可用。本轮只核对了本地冻结引用。
- 确保验收提交、合入后的 `main`、远端提交、标签及 CI 构建 SHA 一致。
- 核对 Windows x64 EXE、macOS arm64 DMG、Linux x64 AppImage 和 DEB、Linux amd64 Server/Web 及 `SHA256SUMS.txt` 的实际资产、校验和与零旧 Helper 结果。
- 核验草稿后公开，并回读正式 Release 的公开状态、版本及资产。
- 七成员与父批次的根 `evidence.md` 引用同一发布 SHA。按清单仅归档八个目录，修复迁移链接，另行提交并回读归档 SHA。
- 只关闭 #21、#24、#25、#27、#28，逐一确认 `CLOSED`。
- 确认全部实施提交已进入本地及远端 `main`，核对并回收本批 worktree、HC 会话、遗留进程、分支和可再生产物。

上述远端 CI、正式发布、归档、关单和资源收尾均未在本轮只读审查中执行，暂不登记通过。

**最终复审 SHA 为 `758a21e44f124156a35f8b345d07e142fe7f44f2`。规格轴不通过，工程规范轴不通过。建议保持 HOLD，修复并补证后再提交独立终审。**
# Wave 7 七项变更开发范围独立终审报告

**审查结论：暂缓签收七项整体开发完成。**

上轮点名的 HomeCLI 控件、分隔条、任务月历和自动化旧查询映射已有针对性修订。UX12 自动输入与逐项读图符合用户最新确认的走查口径。

本轮仍发现两项 P1 开发缺陷及四项 P2 问题，涉及普通展开控件的样式归属、粗指针命中区、任务列表状态保持、HomeCLI 嵌套分栏和现行文档。未发现证据充分的 P0。

性能、复杂验证和发行验证按最新决定另立 Change。本报告不作发布放行。

## 一、审查身份与实际范围

| 项目 | 记录 |
|---|---|
| Herdr Core 终端 | `t2rj` |
| 派发模型与档位 | `gpt-6.3-astra`，`xhigh` |
| 审查方式 | `dev-review` 规格符合性与工程规范两轴独立只读复审 |
| 工作目录 | `/home/wta/projects/huhu-qa7` |
| 远端基线 | `origin/main@c38e8c9443a3d79f3da9ec7da5ef9b243beccef8` |
| 全量验证基准 | `758a21e44f124156a35f8b345d07e142fe7f44f2` |
| 上轮审查候选 | `4dd548fe348335774c415177152b738d995b0886` |
| **本轮冻结候选** | **`6b67391ec0b2f0e5eae0bcd9c9f880b23fbcb10d`** |
| 版本 | `0.0.4` |
| 派发单 | `.agents/system/herdr-core/2026-12-12-seven-independent-review/t2rj/task01.md` |
| 上轮报告 | `.agents/system/herdr-core/2026-12-12-seven-independent-review/t2ph/report01.md` |
| 回执 | `.agents/system/herdr-core/2026-12-12-seven-independent-review/t2rj/report01.md`，由 CLI 写入 |

下文采用以下路径简称。

- `E/` 为 `/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/frozen-6b67391ec0b2f0e5eae0bcd9c9f880b23fbcb10d/`。
- `F/` 为 `E/../frozen-758a21e44f124156a35f8b345d07e142fe7f44f2/`。
- `O/` 为 `E/../frozen-4dd548fe348335774c415177152b738d995b0886/`。
- `C/` 为 `.agents/dev/changes/`。
- `P/` 为 `C/2026-12-05-program-issues-21-24-25/`。
- `UX/` 为 `C/2026-12-06-whole-project-ux-and-apple-motion/`。
- `UI/` 为 `C/2026-12-07-core-ui-plugin-contract/`。
- 其他源码路径相对于工作目录。

正式范围采用 `P/goal.md`、`P/program.md`、本轮派发单及 `E/user-acceptance.md`。用户最新决定优先，当前只认证开发实现和文档，归拢目标为 `batch/seven-validated-patch`。

核对七份成员规格、相关决定及原型签收，检查 `E/../diagnose-eff4b4a62/ticket-evidence.tsv` 所列 61 张票与对应实施记录的存在性。重点追查上轮四项发现以及此后发生变化的生产调用者、公共样式、作者检查、单测和专项原件。

从 `E/review-index.md`、`E/historical-regressions.tsv` 追查实际 JSON、日志、截图及部分 trace。核对四环境十模块关键流程回执和截图引用，抽看 `E/signed-pair-review/pair-4.jpg`、`flows-1.jpg` 及 H5 邮件配置原图。

没有逐行审阅全部差异、逐张复读全部签图或逐帧检查全部录像。没有将 Lead 的观察登记为本人实测。未运行测试、新探测、构建或发布，未派发，未修改文件、分支或 Issue。

## 二、两轴独立结论

| 审查轴 | 结论 | 依据 |
|---|---|---|
| 规格符合性 | **不通过** | Q01、粗指针 44 × 44 CSS px 和 UI09 AC6 仍有生产反例。任务列表存在可推导的状态重置。MCP 产品指南与实际入口不一致。 |
| 工程规范 | **不通过** | 作者检查漏检无自身类名的原生展开控件，实际业务 CSS 仍决定普通控件的交互样式。末次分组修订遗漏首组插入边界。两份现行作者文档错误描述根 lint 接入状态。 |

上述结论由代码和现行文档问题独立成立。取消第二台实体电脑取证、接受自动输入加逐项读图、延期复杂验证，均不消除这些开发缺陷。

## 三、上轮四项发现复核

| 上轮编号 | 本轮结论 | 证据 |
|---|---|---|
| P1-01 HomeCLI 控件与作者门禁 | **点名路径关闭，同类缺陷未关闭** | `f965b82b2` 已将历史行和机器展开入口转入共享组件。任务、收件箱等仍存在原生展开控件绕过规则的生产路径。 |
| P1-02 粗指针命中区 | **点名路径关闭，同类缺陷未关闭** | 壳层、任务分隔条及 320px 月历已有代码修订与专项。普通展开控件仍缺共享命中区保障。 |
| P1-03 UX12 动效与走查 | **走查按新口径关闭，性能及历史成本转后续 Change** | 四环境十模块关键流程回执与 Lead 读图记录齐备。未做人工手操。当前性能仍有失败，历史成本保留缺失与上升项。 |
| P2-01 旧自动化预览查询 | **关闭** | `7038f3d97` 已清除旧生产失效映射，实际预览查询和跨 Vault 测试使用现行名称。 |

### 3.1 已修订的公共控件及触控路径

核对以下实现。

- `packages/ui/src/components/ui.tsx:106–124` 的 `ActionListItem`、`DisclosureSummary`。
- `packages/ui/src/styles/components/btn.css:211–234,345–358` 的公共行动行及展开控件。
- `plugins/homecli/src/ui/history/HistoryPanel.tsx:105–141`、`TargetHistory.tsx:109`、`HcMachinesDialog.tsx:267–284` 的实际调用。
- `packages/ui/src/styles/tokens.css:40–41,83–87`、`components/content-controls.css:211–242,314–345` 和任务分栏、月历相关实现。

`E/guard.log` 记录 9/9，`E/signed-author-fixtures.log` 记录 6/6。`E/touch.log` 记录 7 项通过，`E/pro-touch.log` 记录 9 项通过，`E/calendar-repeat.log` 记录 320px 月历连续 5 项通过。

部分触控边缘坐标、逐日 AX 附件在冻结结果目录中未找到可直接复读的独立原件。本项依据源码、专项断言及执行日志确认点名修订，不扩大为所有交互控件均通过。

### 3.2 自动化预览查询

`packages/workbench/src/engine-client/query.ts:8` 已使用 `tasks.` 与 `automations.plans.` 范围。契约、`PlanPreviewSave.tsx:31`、`plugins/automations/src/engine/plan-management.ts:57` 的实际调用一致。

`packages/workbench/test/engine-client.test.ts:599–610` 覆盖同 Vault 失效、其他 Vault 不受影响，退役事件另有负向覆盖。`E/unit.log` 与 `E/tests.log` 可追到该文件 51 项通过记录。

## 四、仍需修订的开发问题

### P1-01　原生展开控件仍由插件绘制，作者检查存在静态选择器漏检

**涉及 UI09 AC6、Q01，影响 #27 和全仓 UI 契约。**

`plugins/tasks/src/ui/TaskGraphView.tsx:360–371` 在关系图存在连线时，渲染独立于 React Flow 绘图区的普通 `<details>` 和 `<summary>`。

`plugins/tasks/src/ui/task-graph.css:164–172` 直接为 `.tasks-graph-relations > summary` 指定指针样式、内容宽度和 24px 最小高度。

另有以下实际生产路径。

- `plugins/tasks/src/ui/TaskDetail.tsx:360–361` 与 `tasks.css:1127–1132` 的“更多信息”。
- `plugins/inbox/src/ui/InboxModule.tsx:100–104` 与 `inbox.css:34–49,370–374` 的展开入口。插件自行决定高度、内边距、圆角、字重及粗指针尺寸。
- `plugins/mail/src/ui/MailModule.tsx:815–819`、`MailSyncSettings.tsx:29–30` 及 `mail.css:213–216` 的原生展开入口。

`UI/spec.md:26–34,42–48` 将普通控件的交互热区和外观交给核心。关系图旁的普通展开操作不属于专业绘图豁免。

**漏检原因**

`scripts/check-ui-authors.mjs:183,254–260,295–305,380–382,408–423` 对展开控件的静态识别依赖控件自身类名。`paintsActionState` 在未命中已收集类名且选择器没有交互状态时提前返回，后续 `isSummary` 判断不会执行。

因此，类名写在 `<details>` 上、子节点使用无类名 `<summary>` 的静态样式可以绕过检查。

`scripts/ui-author-fixtures.test.mjs:396–456` 已覆盖带类名的展开入口和展开状态，仍缺上述实际写法。现有 lint 成功记录不能排除此反例。

**修订要求**

将普通展开操作收拢至 `DisclosureSummary` 或合适的核心变体。作者检查增加无自身类名、祖先带类名、静态 `summary` 主体的交互属性反例，同时保留合法业务布局和独立 `:has()` 查询的反向样例。

### P1-02　普通展开入口缺少粗指针 44 × 44 命中区保障

**涉及 UX12、UI 公共控件规格和 #27。**

进入有连线的任务分类关系图即可显示“查看连线”。该入口使用 24px 最小高度及元信息字号，没有共享触控扩展。

核对 `packages/ui/src/styles/base.css:5–10`、`tokens.css:3,15,40`、`themes.generated.css:10` 和 `components/btn.css:345–358`。共享粗指针规则作用于对应的公共按钮、`summary.hu-btn` 等入口，未覆盖这里的裸 `summary`。

邮件账户向导还有相邻入口。

- `plugins/mail/src/ui/MailAccountDialog.tsx:501–525` 在非 OAuth 配置下同时提供“收发服务器”和“配置指南”。
- `plugins/mail/src/ui/mail.css:596–604` 使用 8px 网格间距，未提供共享触控扩展。
- 原图 `E/inputs/workflows-ux-module-inputs-2baad-台逐模块输入走查-·-关键流程-h5-320-mail/h5-320-mail-1.png` 可见相邻单行入口。
- 同目录 `keyflows.jsonl` 对应 320 × 800、DPR 1、粗指针、无悬停环境。

截图能佐证布局紧密。实际命中区域的边缘未在该流程中逐点测量。本项主要依据生产 DOM、样式和共享规则作用范围判断。

**修订要求**

统一使用核心展开控件，在任务关系图、任务详情、邮件账户配置及同步设置覆盖粗指针尺寸、相邻目标不重叠、键盘焦点和展开操作。保留 320px、390px 的定向边缘断言。

### P2-01　末次两行分组修订会重置首组第二行的展开状态

**本轮新增回归，涉及 #27 和 UX。**

`6b67391ec` 将 `plugins/tasks/src/ui/TaskPages.tsx:149–191` 的 `useStableRowGroups(tasks, 8, 12)` 改为 `(2, 2)`。

`packages/ui/src/components/VirtualRowGroups.tsx:20–51,195–220` 使用分组键作为父节点身份。即使任务少于 81 条而未开启窗口化，也保留该父节点结构。

可由代码推导以下路径。

1. “接下来”的同一日期组只有 A、B 两项，首组为 `[A,B]`。
2. 展开 B 的后续任务链，或将焦点置于 B 的操作按钮。
3. 另一客户端增加排序早于 A 的任务 X，当前页面刷新为 `[X,A,B]`。
4. 首组变为 `[X,A]`，B 被移动到新建的第二组。

React 的 `key={task.id}` 仅在同一父级内保持身份。B 跨组后重新挂载。

`plugins/tasks/src/ui/TaskRows.tsx:256–265,293–297` 将展开状态保存在行内 `useState(false)`。重新挂载会关闭原有任务链。旧焦点节点也会移除，当前代码未见针对这种纯插入的回焦处理。

原 8/12 分组在上述两项增加至三项时不会跨组。

`plugins/tasks/test/tasks-module.test.tsx:319–346` 验证第 25 项在前方插入后保留焦点，未覆盖首组第二项。`E/long-list.log` 的三种密度专项同样没有证明此边界。

**修订要求**

保持首组插入时已有行的稳定身份，或按任务 ID 在分组外保存展开状态并恢复实际焦点。增加短列表两项前插、首组第二项展开与聚焦、长列表首组前插的回归覆盖。

本项为静态代码推导，未运行新复现。

### P2-02　HomeCLI 窄屏同方向嵌套分栏存在可操作但不可调节的分隔条

`plugins/homecli/src/ui/WorkspaceCanvas.tsx:39–72,255–267,296–298,627–678` 的最小窗格宽为 230px，粗指针分隔条宽为 44px。当前实现只在画布根尺寸增加一次调节余量。

在 390px 粗指针环境中，先向右分栏，再对右侧窗格向右分栏。使用默认 0.5 比例时，可以从代码计算得到以下布局。

| 项目 | 宽度 |
|---|---:|
| 三窗格及两处分隔条最小总宽 | 778px |
| 添加一次调节余量后的画布 | 822px |
| 外层第一窗格钳制后宽度 | 274px |
| 右侧子树宽度 | 504px |
| 内层扣除分隔条后的可分配宽度 | 460px |

内层两个窗格各需 230px，因此 `min = max = 0.5`。分隔条仍按 `editable` 标为可操作，方向键和拖动均无法改变比例。先移动外层分隔条才能释放内层空间。

`tests/e2e/workflows/ui09-professional-tracks.spec.ts:143–195` 及 `plugins/homecli/test/workspace-canvas.test.tsx:217–240` 主要覆盖左右加上下的正交分栏，未覆盖连续同向分栏。

**修订要求**

按嵌套方向分配调节余量，或者在实际可调范围为零时正确表达不可用状态。补充连续两次向右分栏的窄屏键盘和拖动用例。

这是由当前布局算法推导的交互边界。未发现会话丢失证据。

### P2-03　MCP 用户指南仍指向旧密钥管理入口，HomeCLI 权限说明不完整

**影响 #21、#28 S07/S08 及 #28 第 05 票。**

`skills/huhu-guide/references/mcp.md:7–8` 仍要求用户在“服务端”创建入站令牌。

`docs/mcp.md:3,7` 已正确指向“设置 → 网页与远程访问”，但第 31 行仍要求到能力网关撤销对应令牌。

实际生产入口如下。

- `packages/workbench/src/gateway/GatewayModule.tsx:230–255` 提供监听状态、跳转至 `host-access` 和审计入口。
- `packages/workbench/src/settings/HostAccessPage.tsx:242–255,303–310,405–435` 管理外部工具访问密钥的创建与撤销。
- `apps/cli/src/main.ts:23`、`packages/vault/src/bundled-skills.ts:132–142` 使上述指南进入实际 CLI 和内置技能消费链。

此外，`docs/mcp.md:29–35`、`skills/huhu-guide/references/cli.md:40–48` 和 `references/mcp.md:25–27` 已说明普通启动环境、明文输出和固定命令，但未完整说明未开放能力的 `CAPABILITY_NOT_EXPOSED`，以及外部调用 `launch`、`launchInWorkspace` 携带 `environment` 的拒绝边界。

实际实现和既有断言可见 `plugins/homecli/huhu-plugin.json:45,48,74`、`plugins/homecli/src/engine/index.ts:370–372`、`tests/e2e/agents/linux-environment.spec.ts:285–286`。

**修订要求**

统一密钥创建、撤销和重启指引，补齐实际能力名、会话绑定与错误结果。同步产品文档和 `huhu-guide`，避免用户从 `huhu --skill` 获得过时操作步骤。

本项为文档交付缺陷。未发现由该文档问题导致的权限绕过或凭据泄露证据。

### P2-04　两份现行作者文档错误说明根 lint 尚未接入

以下正文仍写明作者检查单独执行、根 `pnpm lint` 尚未接入。

- `skills/huhu-dev/references/builtin-plugins.md:79`
- `.agents/dev/notes/context/design-system.md:60`

冻结候选的 `package.json:8` 已将 `node scripts/check-ui-authors.mjs` 纳入根 lint。`.github/workflows/ci.yml:49` 调用根 lint，`E/lint.log` 和 `E/status.tsv` 也记录了实际执行。

这是现行开发指南中的事实错误，不能作为历史实施记录保留。

**修订要求**

同步更新上述两处文档，说明独立执行入口及根 lint、CI 的实际调用关系。

## 五、七项 Change 开发范围结论

| 成员 | 票数 | 独立结论 | 主要依据与剩余问题 |
|---|---:|---|---|
| #25 插件启用与恢复 | 7 | **开发范围通过** | 默认启用、公开目录、全停用和恢复链路成立。未发现本轮修订引入新的相关业务缺陷。 |
| #24 通用定时重构 | 9 | **开发范围通过** | 来源计划、指定版本邮件、重启对账、固定命令及现行查询链成立。上轮旧查询清理关闭。 |
| #21 Web/H5 统一宿主 | 10 | **主体实现通过，文档待修** | 同机独立客户端双向读写成立。密钥管理指南仍与生产入口不符，见 P2-03。 |
| #27 任务分类与详情 | 6 | **未通过** | 分类、关系、改期、评论和撤销主链有证据。展开控件及分组状态保持仍有缺陷，见 P1-01、P1-02、P2-01。 |
| #28 HomeCLI 统一 HC | 8 | **主体实现通过，交互及文档待修** | 普通环境、HC 会话重读、固定命令主链成立。嵌套分栏和指南见 P2-02、P2-03。 |
| 全仓 UX 与 Apple 动效 | 12 | **未通过** | 最新走查口径满足。普通展开入口的触控尺寸及列表焦点保持仍需修订。性能另案。 |
| 核心 UI 与插件前端契约 | 9 | **未通过** | 公共控件与专业适配已有实质实施，AC6 仍有真实生产反例，作者文档存在错误。 |

**合计 61 张票。** 以上通过结论限定于已审开发范围。五单统一关单前，应先解决相应代码及文档缺陷。未要求等待延期的全量性能或发行验证。

## 六、冻结身份及全量基准后的影响重验

### 6.1 提交关系

本地 `HEAD`、`E/candidate.sha` 和 `E/build-info.json` 对应同一冻结候选。构建元数据记录时间为 `2026-12-12T23:40:59.359Z`。

| 比较范围 | 差异文件 | 增加 | 删除 |
|---|---:|---:|---:|
| `c38e8c944…` 至本轮候选 | 1,309 | 60,382 | 43,671 |
| `758a21e44…` 至本轮候选 | 95 | 4,616 | 1,269 |
| `4dd548fe3…` 至本轮候选 | 64 | 3,184 | 693 |

`E/impact.txt` 与上轮候选以来的实际差异文件清单相符。全量基准之后共有 95 个差异文件，不能只用最后 64 个文件说明全部影响。

审查时，本地 `refs/heads/batch/seven-validated-patch` 指向 `275d1708476a6d7f2ed82b225fe9344723035466`，与冻结候选的共同祖先为 `59031d4df40f1ee1ca1a5328740be53750e3c1c3`。冻结提交尚未成为该本地分支的祖先。

此处仅核对 Git 历史关系，未审阅目标分支其他内容。当前不能登记已完成归拢。后续须由 Lead 核对归拢后的实际 SHA 和受影响范围。

### 6.2 全量基准及历史回归

| 原件 | 实际结果 |
|---|---|
| `F/tests.log` | 4,122 通过、9 跳过、2 项 Wiki 失败。 |
| `F/recheck-1-knowledge-wiki.engine.test.ts.log`、`F/recheck-2-knowledge-wiki.engine.test.ts.log` | 同一基准整文件两轮均为 6/6。 |
| `F/vendor-tests.log` | 9,148 通过、4 跳过。 |
| `F/journeys.json`、`F/jammy-desktop/run.log`、`F/native-suite/run.log` | 首轮 1,185 通过、63 条件跳过、4 失败。 |
| `F/integrated-rechecks/run.log` | 原四项失败复验 4/4。 |
| `E/historical-regressions.tsv` | 118 行，按原件路径和当前用例名去重后为 72 项，均能追到基准报告中的通过结果。 |

72 项历史映射中有 5 项直接出现在本轮 74 项关联复验内。其余按未受影响的基准证据保留，不能登记为本轮最终 SHA 全部重新执行。

### 6.3 最终候选的实际复验

| 检查 | 原件与结论 |
|---|---|
| 静态、类型、形式核验 | `E/commands`、`status.tsv`、`formal.log`、`lint.log`。lint、format、evidence、version、knip、formal、types 等记录退出码 0。 |
| 定向单测 | `E/tests.log` 为 16 文件、195 项，`E/unit.log` 为 22 文件、364 项。存在覆盖重叠，未合并报数。部分日志含 React `act` 告警。 |
| 关联 E2E | `E/journeys.json`、`journey-index.tsv` 为 74 通过、0 失败、0 条件跳过、0 flaky。 |
| 专项与签图 | `E/qualified/journeys.json` 为 15 通过，`E/signed-desktop/journeys.json` 为 24 通过。 |
| 键盘与档案 | `E/keyboard/journeys.json`、`archives-recheck/journeys.json` 各连续 5 项通过。 |
| 执行范围 | `E/collection.json` 的 1,315 条为收集结果，未登记为全部执行通过。 |

原四项 E2E 失败均进入本轮关联复验，包括 1 MiB、五千项、P04 和 SSH 键盘场景。可追到 436ms、五千项场景 P95 10.8ms 等原始结果。

后续 TabStrip 菜单生命周期修订已有原失败、单测复现及五次专项。档案专项调整为等待合并后的 `notes.read` 回执，保留磁盘和重新打开断言。

末次两行分组影响了列表挂载、布局和焦点。现有长列表专项未涵盖第四节 P2-01，故其影响重验仍有明确遗漏。

## 七、组合旅程与实际原件

| 旅程 | 复核结果 |
|---|---|
| 1．默认插件和恢复 | `E/cross-proof/journeys/{cold-start,public-directory,plugin-recovery}.json`。Electron、浏览器首启及 11 项状态可追查，默认启用 Tasks、Notes、Automations，全停用后恢复 `tasks.list`。 |
| 2．邮件停用和恢复 | `E/cross-proof/journeys/{mail-disabled,mail-restored}.json`。HTTP、MCP 拒绝结果为 `PLUGIN_DISABLED`，指定时点 SMTP DATA 从 0 增至 1，重复观察未增发。 |
| 3．派遣和服务重启 | `E/cross-proof/journeys/journey-3.json`。服务 PID 从 15833 变为 16068，派遣、交付、请求对应记录各一份。 |
| 4．独立 Web/H5 | `E/lan-client.json`。320、390 两宽度各 15 模块，同机独立网络客户端真实双向读写，未记录页面错误。 |
| 5．分类、任务及改期 | `F/journeys.json` 中 `tasks-layout.spec.ts:562,749,973`，结合 `E/journeys.json` 的 H5 恢复、评论撤销、`E/long-list.log` 三密度专项。第四节所列触控和插入边界仍需处理。 |
| 6．HC 和固定命令 | 本轮 74 项中没有直接映射。另核对 `E/qualified/journeys.json` 的 Linux 环境专项、`E/cross-proof/appimage/{hc-ordinary-agent,hc-session-output,hc-scheduled-shell}.json` 及基准自动化专项。 |
| 7．UX 和规模 | 自动输入、签图、MO11、SQLite 和动效原件存在。详见第八节。 |
| 8．既有 Linux 实包 | `E/packaged-runs.tsv` 17 种模式共 31 项通过，关联报告可追查。首轮失败和重跑限制见第八节。 |
| 9．十插件与 UI 契约 | `E/qualified/results/*/ui09-contributions.json`、焦点宽度、IBus、专业内容原件可追查。AC6 有生产反例。 |
| 10．独立复审 | 本报告完成冻结候选的开发范围两轴复审，结论为暂缓整体签收。 |
| 11．发布、归档及远端状态 | 最新用户指令已调整范围。本轮未执行，未登记完成。 |

### HC 普通环境与权限边界

核对 `plugins/automations/src/engine/terminal-plan.ts:86–146`、`plugins/homecli/src/engine/index.ts:344–345,370–372,511–518` 和启动环境实现。固定命令沿用获准操作引用，交互启动使用普通变量。

实包原件可追到真实 HC 会话 `t2`、进程 PID 1821919、Engine PID 从 1821702 变为 1821935，重启后原会话仍可读取。错误 generation 返回 `VERSION_CONFLICT`，计划的实际 Shell 为 `/usr/bin/dash`。

合成 Agent 使用真实 HC 承载。未将其扩大为全部外部提供程序的完整真实业务验收。

### UI09 AC1–AC6

| 验收项 | 复核结论 |
|---|---|
| AC1 核心值传播 | `E/affected/results/*/*focus-width.json`，Electron、Web 各 15 条观察，焦点宽度 2→4→2。普通展开控件仍未完整纳入共享规则。 |
| AC2 公共组件及交互 | 已核对按钮、历史行、机器管理、分隔条和标签专项。第四节 P1-01、P1-02 阻止整体签收。 |
| AC3 输入与回执 | `E/ime-results/*/linux-ibus-composition-and-retry.json` 可追到“你好”、组合期间零提交、失败后同键重试及单一结果身份。记录中的 `compositionend` 为非可信事件，保留此限制。 |
| AC4 专业渲染 | `E/journeys.json` 的 `ui09-professional-content` 三项及已登记适配器支持 ECharts、OK、xterm 的专项结论。 |
| AC5 插件贡献及布局 | 贡献原件含 111 项记录。分栏和窄屏存在 P2-02 所述未覆盖边界。 |
| AC6 作者门禁 | **不通过。** 已有生产检查和正反夹具成功记录，静态裸 `summary` 仍可绕过检查。 |

## 八、按用户决定留待后续 Change 的验证

### 8.1 UX12 输入和读图

`E/walk.log` 记录 45 项通过。`E/inputs/*/inputs.jsonl` 可核对 120 个不同组合，覆盖 Electron 1280、独立 Web 820、H5 320、H5 390，十模块及三种输入方式。

逐项核对 `E/critical-inputs.tsv` 的 40 个环境与模块组合，对应 `keyflows.jsonl` 均有冻结候选的 `harnessCommit`，完成状态为真，重试为零。

`E/signed-pair-review/flow-observations.md` 中的 88 个不同 PNG 引用均能找到原件。Lead 已记录逐项观察。本轮独立审查只抽看部分图片。

**按 12 月 13 日用户确认，自动操作加逐项读图满足本项走查口径。未做人工手操。**

### 8.2 当前性能仍未达标

| 项目 | 冻结候选实际结果 |
|---|---|
| 60Hz 正式动效 | `E/motion.log` 记录 10 通过、1 失败，失败环境为 Web 1280。 |
| 60Hz 逐动作 | `E/motion-actions.tsv` 共 92 组、1,840 次，业务反馈 P95 最大 66.7ms，显式呈现 P95 最大约 95.918ms，慢帧占比最大 30%，非 GC 长任务 6 次。 |
| 任务完成延迟退场 | `E/motion-departure.tsv` 明暗主题慢帧占比分别约 2.09%、3.26%，非 GC 长任务均为零。 |
| 120Hz 专项 | `E/motion120.log` 及 `120-metrics/` 共 12 组、240 次，超过 8.3ms 帧占比最大 57.08%。仅覆盖 Electron 任务详情动作。 |
| SQLite 规模 | `E/scale.json` 含 1,000 个计划、100,000 个发生、20 次采样，恢复 2 项，重复 0 项。 |

直接抽查 `E/motion-metrics/web-1280-1797120232268-1749737/metrics.json` 和 `dark-task-detail.trace.json`。120 次输入、反馈、稳定标记的顺序可核对。发现五个与动作窗口重叠的主线程超过 50ms 任务。`task-detail-close-2` 有 12/40 慢帧。

`E/quiet5-web.log`、`stable5-web.log`、`steady5-web.log`、`normal5-web.log` 均保留失败。`steady5` 另有收件箱调整宽度流程预期“收件 0”、实际“收件 1”的记录，根因尚不明确。

当前版慢帧和长任务硬门槛未满足。原件不足以将失败统一归因于环境负载。`E/regression-note.md` 的旧构建单变量诊断可以说明两行分组的优化依据，不能替代当前候选正式结果。

### 8.3 历史布局成本

旧候选原件按用户确认的可比窗口保留。

| 对照 | 新工具不可完整比较 | 旧口径可比结果 |
|---|---:|---|
| `O/layout-before-ux.json` | 12/12 | `O/legacy-layout-before-ux.json` 的 12 组任务详情无上升项。 |
| `O/layout-60.json` | 86/94 | `O/legacy-layout-60.json` 有 12 组缺配对，66 组出现一项或多项上升。 |
| `O/layout-120.json` | 12/12 | `O/legacy-layout-120.json` 的 12 组均有上升项。 |

`O/compare-status` 和各 JSON 的 `incomplete`、`review` 记录保留逐动作缺失和上升项。

这些对照的候选身份为 `4dd548fe3…`。最终 `6b67391ec…` 又修改了任务列表分组，不能直接继承旧候选的成本结论。当前目录未形成完整逐动作同口径成本对照，移交后续 Change。

### 8.4 Linux 既有实包与视觉证据

`E/linux.sha256` 记录以下摘要。

| 制品 | SHA-256 |
|---|---|
| Linux AppImage | `7cec2890fd0b9457c2dc49ad4a00460292bc476d2a70401af807cbdcf2016e73` |
| Linux deb | `6e4f2e0061c9509d6facc2e8095474606a372333f20434fbfe0d186e5b22273f` |
| Linux amd64 Server | `b19b64c9608331f80fd6659aa99e761f157546d880ef4489ef85909eebe7a35a` |

核对既有摘要、校验记录及 `packaged-runs.tsv` 对应的 17 份模式报告，未重新计算制品哈希。

`E/appimage-package.log` 首轮 5 通过、1 项 SSH 等待工作区行超时。`preflight-provider-argument.log` 记录补跑首次缺少固定提供程序参数，尚未进入测试。`appimage-recheck-first.log` 和 `appimage-recheck-second.log` 随后在同一实包各为 6/6，汇总只计一次。首次超时根因未确认。

`E/server-deploy.log` 有 3 项通过。`visual-electron.log`、`visual-web.log`、`visual-h5.log` 有成功记录，对应 A09 和文字放大矩阵原件存在。本轮未逐张审阅完整矩阵。

### 8.5 豁免、未运行及未认证项

- **A01 第二台实体电脑已豁免。** 已有同机独立网络命名空间的 Chromium 双向读写，未验证跨实体电脑物理链路。
- **G05 Android Chrome、iPhone Safari 真机已豁免。** 触控、软键盘、安全区及恢复以既有仿真证据单列，未登记为真机通过。
- **UX12 未做人工手操。** 用户已接受自动操作及逐项读图。
- 本轮独立审查没有执行任何新单测、E2E、性能测试、构建、打包或探测。
- 未认证最终候选全量套件重新执行、完整历史成本对照、Windows/macOS 实包、远端 CI、正式发布与归档。
- 未执行合入 `main`、推送、标签、关单或资源清退。

## 九、交付建议

### 当前开发范围必须处理

1. 修复普通展开控件的核心归属与粗指针命中区，补齐真实生产写法的作者检查。
2. 修复两行分组在首组前插时造成的任务链重置和焦点丢失。
3. 处理 HomeCLI 连续同向分栏零调节范围的交互状态。
4. 同步 MCP 用户指南、HomeCLI 权限说明及两份作者检查文档。
5. 由 Lead 对实际修订范围进行定向影响复验，确认归拢分支包含最终提交，并复核最终 SHA。

### 后续复杂验证 Change 保留

保留 Web 1280 正式性能失败及重复尝试、120Hz 覆盖限制、逐动作布局成本缺失和上升项、收件箱流程异常、实包首次 SSH 超时及发行矩阵。当前性能硬门槛维持原值。

**最终独立结论**

- **规格符合性不通过。**
- **工程规范不通过。**
- **#24、#25 的已审开发范围通过。**
- **其余五项存在上述代码或文档缺陷，暂缓七项整体开发完成签收。**
- **未完成归拢确认，不作发布放行。**
# task01.md 终轮收口（核心工作台、日期、任务、账本、自动化、邮件、扩展）：审查阻塞 + pi 视觉缺口 + P01 E2E

Lead 发布前已核对全部绝对路径可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- topic — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/topic.md
- manifest — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/manifest.tsv
- terminal_address — t25f
- 身份核对 — 本机 `wta-ubuntu`、默认 `herdr-core`，worker 进程 `$HC_TERMINAL_ID` 应为 `t25f`
- 当前任务 — task01.md（须与 manifest 一致）
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25f/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25f/report01.md
- 业务票据和验收 — 终轮收口：core/tasks/ledger/automations/mail/extensions（`evidences/` 下同名报告由 Lead 唯一写入，worker 不改）
- Lead 回告方式 — `hc send t24v "<回执绝对路径>"`
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/final-core（分支 v001/final-core）
- 接续依据 — 无


## 目标与输入

先读独立复核报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/report02.md` 与 `pi` 视觉验收报告 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/pi-reviews/ux-b1.md`、`ux-b2.md`、`ux-b3.md`、`ux-b4.md`、`v001-b1.md`（需要时直接看对应原型源码 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/prototype/` 和对照图 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/pairs/*.pair.png`），在分支 `v001/final-core` 一次性彻底修清以下全部缺陷并补充定向单测：

### A. 独立审查阻塞与 P01 E2E
1. **`t251` #7 回归（`plugins/tasks/src/ui/TasksModule.tsx:19-31,52-65,283-317`）**：
   - 根因：当前外层 `TasksModule` 在 `timeZone.error` 或加载中时直接 early return，导致已打开任务编辑、提醒/跟进草稿或列表完成撤销窗口的 `TasksWorkbench` 被卸载，草稿丢失且撤销窗口被 flush。
   - 修复：在初次挂载或已显示 `TasksWorkbench` 后，后台 `settings.get` 刷新失败绝不卸载 `TasksWorkbench`！保留原界面、草稿与撤销窗口，把时区状态/重试条传入并在依赖时区的表单提交处阻止提交与展示重试。补充定向单测证明后台刷新失败时编辑草稿与撤销窗口存活、不退回浏览器时区。
2. **`t251` #8 与 R1 说明（`apps/desktop/src/main/window-chrome.ts`）**：
   - 核实：保留 `WINDOW_CHROME_OVERLAY_COLOR = "#00000000"` 与 focus/blur 符号色（`palette.text` / `palette.muted`），在代码注释中明确标注按规格 R1 §2.3 仅当 Windows 实机证实透明方案异常时才启用模态生命周期 IPC（二号方案），不擅自增设模态开关。
3. **P01 E2E 跨年日期测试（`tests/e2e/workflows/window-chrome-select.spec.ts:195`）**：
   - 根因：本机当前日期为 2026 年 12 月，`.hu-date-month-picker` 的 `lastOption` 若为 2026 年 12 月则 `shownYear` 仍为 2026 导致 `toBeGreaterThan(2026)` 失败。检查 `DateFields.tsx:144` 的月/年下拉选项范围，若只有当年或 12 月已是最后一项，测试应先翻到跨年选项（或按 `DateFields` 实际跨年选项选择与 `currentYear` 不同的年份）并验证选日后回写到年分段。

### B. `pi` 视觉验收发现的真实产品 UI / 排版缺陷（逐项修透）
4. **空账本残留旧文案（`ux-ledger-empty`，`plugins/ledger/src/ui/`）**：
   - P02 已删除业务时区输入，但空账本引导文案仍写「选择业务时区」且顶部无账本时仍显示无选项的「选择账本」下拉。删除过时的「选择业务时区」文案；无账本时隐藏无意义的顶部「选择账本」下拉（保留空态 CTA 与必要入口，不破坏既有 `ledger.spec.ts`）。
5. **双月日期区间选择器右月重复行与定位（`ux-ledger-range`，`packages/ui/src/components/DateFields.tsx` 与 `view-etc.css`）**：
   - 对照 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/pairs/ux-ledger-range.pair.png`：双月弹层右月底部出现与上行重复的 25–31 行，且弹层紧贴窗口左侧盖住侧栏、缺「清除」按钮。查明 React Aria `RangeCalendar` 双月网格渲染重复周行的根因并修复，调整 Popover `placement="bottom end"` / `shouldFlip` 使弹层贴近右侧触发器不压侧栏，确保「清除」入口可达。补单测验证双月日历每个月的日期无重复！
6. **账本流水表断行与拥挤（`ux-ledger-records`，`plugins/ledger/src/ui/Records.tsx` 与 `ledger.css`）**：
   - 对照 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/pairs/ux-ledger-records.pair.png`：日期（`2026-12-01`）、类型、金额、操作按钮折成多行撑高整行。为日期、类型、金额与操作列加 `white-space: nowrap`，收紧筛选区与操作列宽，让每条流水紧凑单行清晰呈现。
7. **账本「记一笔 / 转账」双栏严重失衡（`ux-ledger-record`、`ux-ledger-transfer`，`plugins/ledger/src/ui/RecordEditor.tsx`）**：
   - 对照 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/pairs/ux-ledger-record.pair.png`、`ux-ledger-transfer.pair.png` 与原型 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/prototype/app/mod-ledger.js`：当前左栏堆满 6 项、右栏下半大片空白，且转账模式仍显示分类。按原型重新均衡左右两栏分配，并在转账模式下隐藏不适用的分类字段（核对 `ledger.spec.ts` 断言不破坏）。
8. **账本账户表、日历与总览精修（`ux-ledger-accounts`、`ux-ledger-calendar`、`ux-ledger-overview`）**：
   - 账户表：金额按千分位格式化（如 `CNY 1,234.56`，核对 `ledger.spec.ts` / 单测数字格式若已有断言请同步核对避免误伤），收紧操作列宽消除列尾大片留白；
   - 日历页：消除重复月份标题，收紧纵向占位使底部链接不被压到边缘；
   - 总览页：适度收紧两张图表卡片高度，确保 1280×800 首屏下方能自然露出「账户余额」「最近流水」摘要区。
9. **自动化规则表头「启用」列错位（`ux-automation-list`，`plugins/automations/src/ui/`）**：
   - 对照 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/pairs/ux-automation-list.pair.png`：表头「启用」靠最右落在 `⋯` 菜单上方而非开关上方。为操作列保留独立空表头列（或对齐列宽），使「启用」精准对齐开关列。
10. **邮件三栏宽度、横向溢出、空态与写信折叠（`ux-mail-empty`、`ux-mail-reading`、`ux-mail-compose`，`plugins/mail/src/ui/`）**：
    - 对照 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/pairs/ux-mail-empty.pair.png`、`ux-mail-reading.pair.png`、`ux-mail-compose.pair.png` 与原型 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/prototype/app/mod-mail.js`：
    - 适当加宽中栏会话列表列宽（避免搜索框被截成 `Q 搜...`）并消除中栏底部横向滚动条（`min-width: 0; overflow-x: hidden`）；
    - 无邮箱空态时右侧不要显示误导性的「选择一段对话」（与原型一致）；
    - 写信弹窗默认收起抄送/密送（提供切换按钮展开，类似原型 `mod-mail.js`），把首屏空间留给正文编辑区（确保 `mail` 相关 E2E 仍能展开填写或直接工作）。
11. **永久删除弹窗按钮顺序与红字警告（`ux-knowledge-trash-refused`，`packages/workbench/src/resources/SystemDeleteDialog.tsx`）**：
    - 对照 `/home/wta/projects/huhu/temp/dev/2026-12-01-v001-workbench-completion/capture/pairs/ux-knowledge-trash-refused.pair.png` 与 `ux-knowledge-trash.pair.png`：永久删除态的取消按钮与危险删除按钮左右顺序反转且缺明确红字「此操作无法撤销」。统一为「取消在左、危险操作在右」，并添加醒目红字「此操作无法撤销」说明。
12. **插件中心发现网格、任务空态图标与 Agent 目录选择宽度（`ux-extensions-discover`、`ux-tasks-empty`、`ux-tasks-agent`）**：
    - 插件中心发现页网格改用响应式 `repeat(auto-fill, minmax(260px, 1fr))` 消除右侧留白死区；
    - 任务页无筛选空态图标由放大镜（`Search`）改为任务清单图标（`CheckSquare`/`ListTodo`，仅在有搜索关键词无结果时用放大镜）；
    - 任务新建/编辑中 Agent 任务的工作目录选择器通栏撑满右列宽度（不再被压成半栏）。

## 读写范围与产物

- 可写业务范围 — `apps/desktop/**`、`packages/ui/**`、`packages/workbench/**`、`plugins/tasks/**`、`plugins/ledger/**`、`plugins/automations/**`、`plugins/mail/**`、`tests/e2e/workflows/{window-chrome-select,tasks-layout,ledger,automation-forms}.spec.ts`。**禁止改动 `plugins/notes/**`、`plugins/homecli/**`、`plugins/ssh/**`、`tests/e2e/ssh/**`、`tests/e2e/shell.spec.ts`。**
- 预期产物 — 在 `v001/final-core` 上干净提交（按模块 2–3 个提交），回执 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25f/report01.md`。

## 验收与验证

- 逐文件运行受影响单测（`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`），改动文件通过 `oxfmt --check`、`oxlint` 与 CSS 检查脚本（`stylelint`、`check-ui-colors`、`check-css-*`）。
- 运行附件 — 无。

## 通用约束（全部必须遵守）

- 先读根 `/home/wta/projects/huhu/AGENTS.md`。项目未发布：直接替换旧实现，同一提交删除被替换的代码、样式、测试与文档，不写兼容、迁移、别名、开关。
- **复用优先、复制复刻优先。** 先看 Huhu 现有实现，再看 `/home/wta/projects/huhu/temp/sources` 中的参考项目（herdr-app、herdr-core、termix、netcatty、electerm、open-knowledge、orca 等），可直接复制、移植、改写源码与交互，不要按自己的想法自创交互或视觉。确认原型是可见效果与交互的唯一依据：逐个打开原型源码（HTML/CSS/JS），按原型的结构、层次、尺寸、文案与状态实现，不做表面微调。复刻时在提交信息或代码注释里写明来源固定提交 URL。
- 涉及 HTML、CSS 或客户端 TS 前，按 `/home/wta/projects/huhu/.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 search 与 retrieve 并遵循结果。桌面按 Electron 44.9.1 / Chromium 152，Web 按 Baseline Widely available；桌面能力走 `window.huhuHost`。
- 落地符合 Huhu 的命名、目录、设计系统（`packages/ui` 组件与 token、样式层规则）、能力描述符和测试规范。
- **验证。** 只运行受影响的单个定向单测文件，每次一个：`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <测试文件>`。**禁止**运行 build、全量 test、全仓 typecheck/lint、knip、Playwright E2E、打包、截图；可以对单个包运行 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm --filter <包名> exec tsc --noEmit -p .` 之类的单包类型检查，但每次一个。E2E 只写 spec，在回执中列出需 Lead 执行的 spec 路径与 `-g` 用例名。
- **提交。** 在本工作目录的分支上按票独立提交（形如 `fix(ssh): ... (P05)`），提交前 `git status` 核对只包含本任务路径；与他人共用检出时只用 `git commit -m ... -- <自己的路径>` 提交自己的文件，不 `git add -A`、不 stash、不 reset、不改他人文件。不得修改 `.agents/dev/changes/**`、根 `AGENTS.md`、依赖锁文件（确需新依赖先在回执说明）。不得启动其他 agent。
- 遇到跨票的共享文件冲突、规格矛盾或无法判断的产品取舍，写入回执「阻碍与接续」并 `hc send t24v` 说明，不自行扩大范围。

## worker 执行约定

1. 读 topic 和 manifest，核对自身 `HC_TERMINAL_ID` 为 `t25f`，manifest 中 `t25f` 指向 `task01.md` 且为 `active`。
2. 先查回执路径，已有身份匹配的终稿只回告路径。
3. 完成后先写临时稿，核对身份后用不覆盖已有文件的方式发布终稿（如 `ln report.tmp report01.md && rm report.tmp`），格式见下。回执写明：① 提交 SHA 与关键改动文件；② 逐条对照原型/规格的完成情况（含未做与原因）；③ 实际跑过的定向单测命令与结果；④ 需 Lead 执行的 E2E spec 路径与用例名及视觉验收检查点；⑤ 遵循的 modern-web-guidance 规则；⑥ 未运行项。
4. 发布后 `hc send t24v "/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25f/report01.md"`，然后等待 Lead 下一项派发。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t25f
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25f/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25f/report01.md
- 业务验收报告 — <原票同名 evidences 路径，或无>
- 执行结果 — <done 或 blocked>

## 成果与运行指针

## 阻碍与接续

## Lead 验收

```

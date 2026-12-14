# task01.md 工作台 UX 原语、Dashboard、设置、收件箱、账本、任务、自动化、邮件与扩展网关原型保真彻底修复

Lead 发布前已核对全部绝对路径可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity`
- topic — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/topic.md`
- manifest — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/manifest.tsv`
- terminal_address — `t24c`
- 身份核对 — 本机 `wta-ubuntu`、默认 `herdr-core` (`bf341a064d4a7cf3ad684180ce76bddb`)、worker 进程中 `$HC_TERMINAL_ID` 应为 `t24c`
- 当前任务 — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24c/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24c/report01.md`
- 业务票据和验收 — `.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/tasks/U01-shared-layout.md`、`U02-date-time.md`、`U04-tasks.md`、`U05-ledger.md`、`U06-mail.md`、`U07-automations.md`、`U08-extensions-gateway.md`（worker 不直接改 `evidences/`，由 Lead 统一签收）
- Lead 回告方式 — Lead 为外部 Antigravity 主会话（无 `$HC_TERMINAL_ID`）；完成终稿发布后在终端打印回执绝对路径并停止等待即可
- 工作目录 — `/home/wta/projects/huhu/.agents/dev/worktree/wave2-ux`（分支 `wave2/ux`）
- 接续依据 — 无（本主题首轮派发）

## 目标与输入

用户在 Windows 实测 `v0.0.4-rc.2` 并逐页截图批注，Lead 同步在 Linux 实机截全量模块图对照已确认原型 `.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/prototype/`（SHA-256 `4f8bf797`），发现多处严重违背原型与基础布局质量的问题。请在本 worktree 内彻底修复以下全部问题，并把所有改动干净提交到 `wave2/ux` 分支：

### 必须彻底修复的 8 项具体问题

1. **首页 Dashboard 小组件空白填充问题（用户截图 1 + `1440-工作台.png`）**
   - 现象：首页「概览」小组件（待推进任务 / 知识笔记 / 等待整理 / 已启用规则）高度过大，下方出现一整块空洞空白（无论浏览态还是自定义编辑态）。
   - 排查全部 `packages/contracts/src/home.ts` 中的 `kernelHomeWidgets`、各插件 `HomeWidget` 的 `defaultSize`/`minSize`，以及 `packages/workbench/src/home/{dashboard.css,Dashboard.tsx,HomeModule.tsx,FocusCard.tsx,HabitsCard.tsx}` 和各插件 `HomeWidget.tsx`。
   - 修复：将 `metrics` 的 `minSize.h` 和 `defaultSize.h` 调整为与内容贴合（例如 `h: 1`，并同步调整 `defaultDashboardBoard()` 中后续卡片的 `y` 坐标以免空隙或重叠；同时更新相关单测与 schema 校验），并确保 `.hu-dashboard-tile > .hu-dashboard-widget` 及内部卡片（`.hu-panel-frame`、`.hu-stats` 等）在任意有效缩放高度下 `height: 100%` 撑满整个格子，绝不出现大块死白区域。同时排查任务、笔记、专注、习惯、收件箱、自动化、SSH、homecli 等全部小组件是否存在同样问题。

2. **全局日期/区间/时刻组件裁切与标题折行（用户截图 3，`packages/ui/src/components/DateFields.tsx` + `view-etc.css` + `overlays.css`）**
   - 现象：在「新建任务」等 `<dialog>` 对话框中打开截止日期日历弹层时：① 弹层右侧（周六、周日、「清除」按钮）被对话框边界裁切消失；② 日历头部同时渲染 `<CalendarHeading />` 和 `<CalendarMonthPicker />`，把「2026年12月」挤成三行竖排文字并与「十二月」碰撞；③ 其他日期组件（记一笔、报表区间、自动化、记忆/SSH 等）有同样问题。
   - 必须对照 `.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/prototype/kit/primitives.css`（第 245–292 行）和 `primitives.js` 中的 `dateField`，以及 `zh-modern-web-guidance`（`dialog`、`viewport-aware-dropdowns`）：
     - 弹层使用 top-layer / 正确的挂载与定位，**绝不被 `<dialog>` 的 `overflow: auto/hidden` 裁切**；当在 modal `<dialog>` 内打开时，使用原生 `popover="manual"` 或确保 `<Popover>` 不受对话框内部裁剪（例如放进模态 `<dialog>` 顶层且对话框/容器不裁切，或以 `popover="auto"/"manual"` 提升到 top layer 叠加在 modal dialog 之上并正确管理焦点与 Esc——注意 Esc 只关闭日历弹层，不关闭外层对话框！）；`placement="bottom end"`、`shouldFlip`、`containerPadding={8}`，确保在 1280×800 与 800×600 下完整落在视口内、右缘不越出。
     - 修复 `.hu-date-navigation` 布局：单行不折行（`white-space: nowrap`），不要把 `CalendarHeading` 与 `CalendarMonthPicker` 重复挤在一起（参考原型：`<` `[2026 年 12 月 ▾]` `>` 或清晰单行年+月切换，点击可切月份网格/选择），单月历宽度明确（`min-inline-size: 264px` / 格子 `34px × 32px`），双月区间日历（`DateRangePicker`）两月并排清晰且含左侧快捷项栏（本月/本年/近 30 天等）且宽足够不裁切；今天有圆点标记；底栏「今天」「清除」完整可见。

3. **全局输入框内边距、焦点环与单选/复选框样式污染（用户截图 4 & 6，`packages/ui/src/styles/`）**
   - 现象：① 收件箱等输入框里的文字死死顶在左边框上（`padding-left: 0`）且出现奇怪的双层焦点环；② 全局 `input` 样式规则误伤了 `input[type="radio"]` / `input[type="checkbox"]`（未排除 radio/checkbox 导致其他模块如 homecli 模型选择器的 `<input type="radio">` 变成 36px 巨型白圆圈！）。
   - 修复：排查 `packages/ui/src/styles/components/*.css` 和 `packages/workbench/src/shell/shell.css` 中所有针对 `input`、`textarea`、`select`、`.hu-input`、`.hu-search-box`、`.hu-knowledge-quick-capture` 的规则：
     - 任何宽度/高度/圆角/边框规则必须严格排除 `[type="radio"]`、`[type="checkbox"]`、`[type="range"]`、`[type="hidden"]`；给 `input[type="radio"]` 与 `input[type="checkbox"]` 明确的紧凑尺寸（`width: 15px; height: 15px; min-height: 0; padding: 0; flex: none; accent-color: var(--accent-strong);`）。
     - 所有文本输入、搜索框、`<textarea>` 统一有舒适内边距（参考原型 `primitives.css`：单行 `padding: 0 10px` / 带左图标时图标与文字留足间距，多行 `textarea` `padding: 8px 10px`），聚焦时只有清晰的单层焦点边框/环（绝不内外双环重叠）。

4. **设置页右半屏大面积留白与中间滚动条（用户截图 10，`packages/workbench/src/settings/SettingsModule.tsx` + `packages/workbench/src/shell/shell.css`）**
   - 现象：`shell.css:2434` 给滚动容器本身设置了 `.shell-settings-content:not([data-settings-page="appearance"]) { max-width: 1150px; }`，导致大屏下滚动条悬停在屏幕正中间，右侧一半全是空白！
   - 修复：让滚动容器（`.shell-system-scroll` / `.shell-settings-content`）始终占满整个可用宽度（`width: 100%; max-width: none`），使滚动条紧贴视口右侧边缘；内容区居中或合理自适应排版（内部卡片列容器可设合理的 `max-inline-size` 或全宽自适应，无中间悬空滚动条、无突兀右半空白）。同时确保 `AppearancePage`、插件设置页（智能体、SSH、自动化、Agent 接入等）都受益。

5. **收件箱 UI 间距与待处理事项交互优化（用户截图 4，`plugins/inbox/src/ui/`）**
   - 现象：① 顶部快速收集输入框文字紧贴边框且双层聚焦框（`.hu-knowledge-quick-capture input` 写了 `padding: 4px 0` 且焦点样式重复）；② `▶ 待处理事项 1` 使用裸 `<details>` 包裹，展开后大块空白盒里孤零零一行 `[待处理任务] 123`，视觉和交互都很别扭。
   - 修复：给 `.hu-knowledge-quick-capture` 统一干净的输入内边距与单一 `:focus-within` 聚焦环（移除内部 input 自己的独立 outline/border）；将「待处理事项」改造为与 Huhu 卡片/列表原语一致的紧凑可折叠条（自定义 chevron 图标、干净的 badge 计数、紧凑高 36px 列表行、合理 hover 与聚焦状态、无冗余留白）。

6. **账本模块全面对齐确认原型（用户截图 5 对照 `all-1920-ledger.png` + `workbench-ux-repair/prototype/app/mod-ledger.js` + `modules.css`）**
   - 现象：① 左侧导航 9 个入口 **全部丢失 ICON** 且毫无内边距/按钮/激活态样式，标题「账本」紧贴左上边缘被遮挡；② 页头把账本下拉、新建账本和大字标题「我」挤在一行，下方又浮着「财务笔记」「调整总览卡片」和裸 `<p>账本已创建。</p>`（违反规格 §2.1 禁止裸 `<p>` 状态提示）；③ 总览汇总卡 3 列过宽导致最右「本月净收入」被裁切！
   - 修复（严格对照 `mod-ledger.js` 与 `all-1920-ledger.png`）：
     - 在 `plugins/ledger/src/ui/index.tsx`（及 workbench 模块侧栏渲染处，核查 `AppShell.tsx` / `shell.css` 为什么账本的 9 个 section 没渲染图标和样式！）为全部 9 个导航项补齐 Lucide 图标（`Home`/`LayoutDashboard` 总览、`List` 流水、`Wallet` 账户、`Target` 预算、`Repeat` 固定收支与贷款、`Calendar` 日历、`BarChart3` 报表、`Settings` 账本设置、`Download` 导入与恢复）和规范侧栏导航样式（标题「账本」+ 清晰间距 + 图标与文字对齐 + 激活高亮胶囊）。
     - 按 `all-1920-ledger.png` 与 `mod-ledger.js` 重排账本页头与全部 9 页：页头左侧为同高同行的 `[账本切换 Select]` + `[+ 新建账本]`，右侧为当前页主操作（如 `+ 记一笔` 主按钮，财务笔记/调整卡片等次要操作收进清晰位置不破坏页头）；状态反馈改用共享 `toast` 或 `.hu-alert`，删除裸 `<p role="status">账本已创建。</p>`；总览使用 4 列自适应汇总卡（总资产 / 本月收入 / 本月支出 / 本月净收入，不横向裁切）+ 2 列图表卡网格（支出分类、近六个月收支）+ 2 列列表卡（账户余额、最近流水）；核对流水、账户、预算、固定收支与贷款、日历、报表、账本设置、导入与恢复 9 页和两栏 `RecordEditor` 对话框，均使用共享原语与修复后的日期组件。

7. **任务与自动化页面对齐确认原型（`1440-任务.png`、`1440-自动化.png` 对照 `all-1920-tasks.png`、`all-1920-automations.png`、`mod-tasks.js`、`mod-automations.js`）**
   - 任务（`plugins/tasks/src/ui/`）：修复工具栏（`搜索任务...` + 筛选控件 + 右侧 `列表 / 看板 / 月历` 分段切换）在 1280/1440 宽屏下保持清晰**单行**排布不无故折成两行；核对任务行（行首圆形勾选 + 3 态状态菜单 + 36px 行高 + 右对齐紧凑元数据 + 可折叠分组行）与两栏 `TaskEditor` 对话框（含修复后的日期弹层）。
   - 自动化（`plugins/automations/src/ui/`）：对照 `all-1920-automations.png` 与 `mod-automations.js`，清理页头拥挤堆叠的「自动运行已开启 / 暂停自动运行」状态条与过度膨胀的搜索卡片框；采用单行紧凑工具栏（搜索 + 筛选下拉在同一行）+ 清晰的数据表（规则 / 何时 / 动作 / 上次运行 / 启用开关）+ 两栏 `RuleEditor` 对话框（做什么 | 何时 + 频率预设 + 一句话摘要 + 修改时区 + 折叠高级）。

8. **邮件、扩展中心与能力网关细节复核（`plugins/mail/src/ui/`、`packages/workbench/src/{plugins,gateway}/`）**
   - 对照 `all-1920-mail.png`（`mod-mail.js`）和 `all-1920-extensions.png`（`mod-extensions.js`），检查并修正卡片高度对齐、输入框内边距、无横向溢出、能力目录筛选与批量栏样式以及 SSH 主机授权独立分区排版。

## 读写范围与产物

- 可读范围 — 全仓（重点读取 `.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/{spec.md,prototype-review.md,prototype/**}`、`AGENTS.md`、`.agents/skills/zh-modern-web-guidance/SKILL.md`）
- 可写业务范围 —
  - `packages/contracts/src/home.ts` 及对应单测
  - `packages/ui/`
  - `packages/workbench/`
  - `plugins/inbox/`
  - `plugins/ledger/`
  - `plugins/tasks/`
  - `plugins/automations/`
  - `plugins/mail/`
- 禁止改动 —
  - 严禁修改 `packages/herdr-client/`、`plugins/homecli/`、`plugins/ssh/`、`plugins/notes/`、`tests/e2e/agents/`、`tests/e2e/ssh/`、`tests/e2e/knowledge/`、`tests/e2e/helpers/launch.ts`（归其他并行 worker 所有）
  - 不修改 `.agents/dev/changes/` 下的规格、原型或 `evidences/` 文件
  - 严格遵守 `AGENTS.md`：未发布阶段不做兼容，直接替换删除旧样式/旧代码；遵守 CSS `@layer` 与插件前缀规范（stylelint 不报错）
- 预期产物 — 以上模块全部修复完成并提交到分支 `wave2/ux`（可分 2–4 个清晰语义 commit），同步更新受影响的单测；如修改了 E2E 选择器或需要新 E2E 覆盖，仅编写不运行并在报告列出供 Lead 运行。

## 验收与验证

- 修改 HTML/CSS/前端 TS 前，执行 `zh-modern-web-guidance` 的相关检索或沿用 Lead 已获取的 `dialog`、`viewport-aware-dropdowns`、`forms`、`responsive-table`、`css-layout`、`tabs` 指南，确保不使用过时模式。
- 实施者**只运行受影响的单个定向单测文件**，每次一个文件，通过 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单测文件>` 执行。
- **禁止**运行 `pnpm build`、全量 `pnpm test`、全仓 `typecheck`、全仓 `lint`、`pnpm knip`、Playwright E2E 或打包（均由 Lead 整合后串行运行）。
- 运行附件 — 无（文字摘要与 commit SHA、单测命令及待 Lead 跑的 E2E 用例列表写入 `report01.md`）。

## worker 执行约定

1. 读 `topic.md` 和 `manifest.tsv`，核对自身 `HC_TERMINAL_ID` 为 `t24c`，确认 `manifest.tsv` 中 `t24c` 指向 `task01.md` 且为 `active`。
2. 认真阅读本任务引用的确认原型源码（`prototype/kit/primitives.{css,js}`、`prototype/app/mod-{ledger,tasks,automations,mail,extensions}.js`、`prototype/app/modules.css`），逐项对照当前代码修透，切忌表面微调应付。
3. 所有代码改动提交到当前分支 `wave2/ux`，确保 `git status` 干净。
4. 按标准回执格式先写临时文件，核对身份后用不覆盖已有文件的方式发布终稿至 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24c/report01.md`，并在报告中列出：① commit SHA 与关键改动文件；② 实际跑过的定向单测命令与结果；③ 建议 Lead 执行的 E2E spec/用例与视觉验收检查点；④ 遵循的 `modern-web-guidance` 规则说明；⑤ 未运行项。
5. 发布终稿后在终端输出回执绝对路径并停止等待 Lead 验收。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity
- terminal_address — t24c
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24c/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24c/report01.md
- 业务验收报告 — 无（由 Lead 整合验收后统一更新 U01/U02/U04–U09）
- 执行结果 — done

## 成果与运行指针

...

## 阻碍与接续

无

## Lead 验收

```

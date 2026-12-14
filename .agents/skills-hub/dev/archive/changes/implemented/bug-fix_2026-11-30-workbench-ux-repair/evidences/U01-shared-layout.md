# U01 共享页面骨架、卡片、表单对话框与数据表验收

**未验证。** 本轮只交付文档。实施后按票中的验收项记录候选版本、环境、操作、实测结果与未覆盖范围。[实施票](../tasks/U01-shared-layout.md)

## 实施记录

- 状态 — 实施完成，待 Lead 验收。
- 实现提交 — `c0c0d1e42bddfb433ed92265f7f1e118ba71962a`。
- 共享提交 — 账本 `Budgets.tsx` 和 `FinancialNotes.tsx` 与 U02 同时编辑，三个卡片类名替换随 `78c38fea77c4b85582d8c68b0c0a52048552a79a` 落地。
- 来源 — Huhu 已确认原型 `9779354c` 的 §2.1–2.4、§2.6。表格沿用 TanStack Table 与 Virtual，对话框沿用原生 `Dialog`，标签焦点和弹层沿用项目现有 Radix。固定提交见 [U01 复用台账](../../../../../../../../docs/upstream/ledger.md#u01-共享布局与标签栏)。
- 原件 — `/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/`。其中 `card-classification.tsv` 按原文件和行列出全部调用，`unit-*.log`、`typecheck-*.log` 和 `lint-fixtures.log` 保存验证输出。

| 验收项 | 实施结果与当前证据 |
| --- | --- |
| 页面骨架与宽表单 | 页头、工具栏、内容共用页边距。宽对话框上限 780px，表单按容器内容宽度 560px 切换双栏，操作区固定在滚动区外。示例单测覆盖必填校验、分区提交和高级选项默认收起。 |
| 卡片与纯边框 | 迁移全部 105 处旧类调用，其中 84 处使用有内边距的卡片，21 处使用边框容器。发现扩展和看板错误卡接入共享标题、正文及操作区结构。 |
| 标签栏 | 工作台和 Notes 共用五项关闭菜单、中键、过滤溢出、横向滚动、自动换行及键盘焦点。排列偏好跨标签栏重开保留。单测覆盖关闭确认、取消、离场许可和偏好重开。Notes 的提示说明实际关闭可能保存正文或保留草稿。 |
| 数据表与 lint | 数据表支持 32/36px、分组及加载跨列、元数据紧排、固定行操作列、全选及原位批量工具栏。单测覆盖结构和选择行为。lint 夹具拦截旧卡片类及手写共享页面骨架类。 |

### Linux 已运行

以下结果均来自持 `/home/wta/projects/huhu/temp/dev/verify.lock` 的串行运行，Node 版本由 `volta run --node 24.22.1` 固定。

- `pnpm exec vitest run packages/ui/test/shared-layout.test.tsx` · 3 项通过。
- `pnpm exec vitest run packages/workbench/test/ui-store.test.ts` · 9 项通过。
- `node scripts/check-lint-rules.mjs` · 违规及允许夹具通过。
- `pnpm --filter <包名> run typecheck` · `@huhu/ui`、`@huhu/workbench`、`@huhu/plugin-notes`、`@huhu/plugin-ledger`、`@huhu/plugin-safe`、`@huhu/plugin-ssh`、`@huhu/plugin-agent-cli`、`@huhu/plugin-agent-guide`、`@huhu/plugin-automations`、`@huhu/plugin-versioning` 均通过，0 错误。

另静态解析了 9 份变更的 E2E spec，无语法错误。首次生成本记录时，Shell 错误展开 Markdown 反引号，意外无锁重跑上述两份定向单测及 lint 夹具。相关进程已退出，签收使用先前持锁验证的原始日志。

### 待 Lead 验收

- `tests/e2e/knowledge/layout-tab-menu.spec.ts` · 「B01：标签页就地右键、键盘菜单、复制和定位」，「B01 标签菜单 {关闭、关闭其他、关闭右侧、关闭左侧、全部关闭}（{手动保存留草稿、自动保存落盘}）」。
- 同一 spec · 「U01 工作台 12 个标签单行溢出、多行稳定与重开保留」，「U01 窄容器数据表保留表头语义和可键盘滚动的命名区域」，「U01 1280×800 的 125% 缩放宽表单双栏、必填项与底栏可达」。
- `tests/e2e/workflows/acceptance.spec.ts` · 「DataTable：网关“调用记录”显示外部调用；超过 200 行时只渲染可见行，键盘 ↑↓ 移动、表头列宽可拖动」。
- `tests/e2e/knowledge/session-flush.spec.ts` · 「C06 手动保存模式：关闭标签留下全文草稿，显式重开后可以恢复」与「C06 设置返回：notes.draft.save / notes.read 在途的新输入留在编辑器和草稿」。
- Linux E2E、卡片与表格密度同原型截图对照、两栏对话框与标签栏视觉验收，以及 #20 05、#19 08 接入联验均待运行。
- Windows/macOS、真实 SSH 主机与密钥、真实远程 HC machine、release 打包均未验证（用户自测）。

### L10 财务笔记标签回归

- Lead 在整合版 `6ac07fe2` 的失败日志里记录到「财务采购说明.md」已打开，定位到的按钮为 `role="tab"`、`aria-selected="true"`。同一断言仍要求 `aria-current="true"`，因此失败。已确认原型和现有标签面板使用 tab / tabpanel 关系。原件为 `temp/dev/2026-11-30-program-workbench-wave/lead/e2e-1-5.log` 第 13–34 行。
- `dc711db25d4348a848c2d9d5d696f3ce1b94263d` 更新 L10 普通笔记、档案笔记与期间复盘的活跃标签断言，也更新外壳「文档标签条：打开多篇笔记各有一个标签，点标签切换，关闭标签后切到相邻的一篇」。两处都以 tab 角色限定匹配，并检查 `aria-selected`。
- Linux E2E 回归待 Lead 运行 `tests/e2e/workflows/ledger.spec.ts`「L10 财务笔记可关联、打开和修复，Notes 停用时仍可记账和预览复盘」及上述 `tests/e2e/shell.spec.ts` 用例。

### 多行标签与缩放表单回归

- Lead 在 `main@261f75b9` 运行 `layout-tab-menu.spec.ts`，12 项通过，2 项失败。原始日志为 `temp/dev/2026-11-30-program-workbench-wave/lead/e2e-2-0.log` 第 15–80 行。
- 多行标签的第 9 项在从工作台切换到设置时由第 1 行移至第 2 行。设置展开模块侧栏，当时的标签条位于主内容列内，侧栏占用该列宽度。提交 `2febaf03c68c13baccff269d9230fd7ad21268e0` 将标签条移至模块侧栏和内容列上方。E2E 先确认设置已选中、侧栏已展开，再比较切换前后的全部 12 项行坐标。
- 125% 用例的失败日志只给出组合谓词为 false，无法区分列位置与滚动高度。失败版本的任务表单在正文列还包含标签、截止日期、项目和最早派遣时间。当前分支的 U04 提交 `60091ec3` 已引入共享双栏表单，分配正文与元数据，并将派遣时间收在代理任务分支。新断言分别报告双栏位置和内部滚动量，继续验证完整必填项、底栏、提交校验和按 Esc 返回焦点，并在 720×800 同缩放下检查单栏。
- 持锁运行 `volta run --node 24.22.1 pnpm --filter @huhu/workbench run typecheck`，0 错误。持锁运行 `volta run --node 24.22.1 pnpm exec vitest run packages/workbench/test/ui-store.test.ts`，9 项通过。输出在 `temp/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/sidebar-typecheck.log` 和 `sidebar-ui-store.log`。
- Linux 实际几何复验待 Lead 运行 `tests/e2e/knowledge/layout-tab-menu.spec.ts`，可先用 `-g 'U01 工作台 12 个标签|U01 1280×800'` 复查两例。

### 第三批 Linux E2E 回归修复

- 状态 — 实施完成，待 Lead 验收。
- 提交 — `b582733771758f6887f7ed9505017dd3b788dd07`（`fix(ui): correct shared tab accessibility ownership (U01)`）。
- 边界来自现有 `TabStrip` 和 Radix roving focus。模块及文档标签条通过带名称的 `tablist` 和 `aria-owns` 关联标签，关闭按钮在无障碍树中仍是独立按钮。键盘关闭确认由同一个组件处理。定向用例对标签所有权运行 axe 的 `aria-required-children` 和 `aria-required-parent`，同时核对关闭确认、取消和焦点。
- Lead 基线为 `main@ae25366e`（Linux、xvfb）。[原始日志与 trace](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead)

以下命令在同一个共享锁的保护下串行执行，每次只运行一个测试文件或一个包的类型检查。

- `volta run --node 24.22.1 pnpm exec vitest run packages/ui/test/shared-layout.test.tsx` · 3 项通过。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-ui-shared-layout.log)
- `volta run --node 24.22.1 pnpm --filter @huhu/ui run typecheck` · 退出码 0。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/typecheck-ui.log)

Lead 复跑以下用例。

- `tests/e2e/a11y.spec.ts` · axe：每个模块主页面没有 serious / critical 违规。
- `tests/e2e/a11y.spec.ts` · axe：知识库打开两篇笔记后（文档标签条 + 编辑器 + 详情面板）。

Windows/macOS 和发布包未验证（用户自测）。

### task16 最终候选第二轮 E2E 回归

- 状态 — 实施完成，待 Lead 复验。`wave/ux` 快进到 `main@cc6b4b6f`。逐例对照 16 份 error-context、Playwright trace 及现行入口。15 项属于用例过期。千行滚动有实测的 133.3ms 帧间隔，旧夹具会让后台文件事件与滚动测量重叠。按滚动负载独立准备夹具，实际帧耗时仍待 Lead 采集。[失败清单](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/c2-e2e-fails-t245.txt) · [逐例 trace 摘录](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-c2-trace-review.log)
- 提交 — `8882c72d1ec6b885fda3750db3ceb611b0306f69` 更新现行控件断言。`03d8cbb550076f75f5329e42df534c4be1232404` 在引擎启动前准备严格滚动样本。变更落在 Playwright spec 和测试夹具。
- 规格依据 — U01 §2.6 的单行／多行标签，U03 K3 顶部属性与源码 YAML，K4 仅从 YAML 提取标签。F07 保留所有宽度、缩放和四种状态。F08 沿用相同的 8 组主题测试。F06 保留本地图形覆盖和零外网请求。[规格](../spec.md) · [现行复用台账](../../../../../../../../docs/upstream/ledger.md)

#### 判定与 Lead 复跑

| Playwright spec | 当前用例 | 判定与验收 |
| --- | --- | --- |
| `tests/e2e/perf.spec.ts` | 任务列表 1,000 行滚动：没有超过 50 ms 的长任务 | 旧夹具混入后台导入。启动前生成相同的 1,001 条记录，保留帧阈值、正向阻塞对照、DOM 行数、滚动距离和跨行 Tab 顺序。 |
| `tests/e2e/knowledge/comments-edge-rail.spec.ts` | D02：两条边缘按钮定位对应正文，可鼠标和键盘打开，窄窗详情开关时仍可点击 | 旧属性页签。用现行大纲页签离开批注，核对选中、正文对应标题以及同一批注能够重新打开，保留鼠标、键盘与窄窗命中。 |
| `tests/e2e/knowledge/editor-parity-shell-mounts.spec.ts` | YAML 标签筛选列出匹配笔记并能跳转 | 旧正文标签弹窗已按 K4 删除。断言正文井号仅为文本，标签列表按 YAML 精确筛选，键盘打开匹配笔记并核对正文。 |
| 同上 | 从源码返回富文本后，顶部属性图标仍能使用离线表情并保存 | 旧源码属性面板已按 K3 移除。确认源码显示 YAML，切回富文本选择离线表情，确认文件及源码回读值，也保留正文。 |
| `tests/e2e/knowledge/editor-s3-matrix.spec.ts` | 矩阵·Markdown 构造：按类型与内容逐项断言，无编辑打开关闭字节不变 | 旧正文标签节点。验证两个双链及普通井号正文，明确要求零旧标签节点，并保留构造和逐字节检查。 |
| 同上 | 矩阵·`/` 菜单逐项：35 个选项各从独立文档触发并验证命令效果 | K4 删除 1 项正文标签命令。明确断言旧命令无入口，逐项执行另外 35 个命令并验证效果。 |
| `tests/e2e/knowledge/editor-s3-toolbar.spec.ts` | F07：800px、1024px、1280px、1439px、1440px、1920px × 4 个缩放 × 4 个详情/批注状态（六例） | 六例均卡在旧属性页签。详情的非批注状态使用大纲。保持全部 96 格、单行、无遮挡、溢出和按钮操作。 |
| `tests/e2e/knowledge/layout-tab-menu.spec.ts` | U01 工作台 12 个标签单行溢出、多行稳定与重开保留 | 旧 DOM 祖先假设。边界比较使用真实滚动容器，另外验证 `aria-owns` 包含目标 tab ID。保留 12 项、两种排列、键盘、关闭和重开断言。 |
| `tests/e2e/knowledge/theme-ok-tokens.spec.ts` | F08：四主题的明暗色、紧凑与减少动效 | 旧属性页签。用真实 YAML 样本打开顶部属性，并继续审计批注、文件树菜单和减少动效。 |
| `tests/e2e/workflows/mail.spec.ts` | 工作台命令从首页打开邮件缓存搜索并交接焦点 | 命令和知识检索两个结果同含查询字样。用准确的命令角色与名称点击，保留邮件搜索框焦点和回焦断言。 |
| `tests/e2e/workflows/viewers.spec.ts` | F06：树、标签、引用、搜索与详情使用同一组本地图形 | 旧详情区没有原当前笔记图标。用真实反链验证「关联」仍渲染本地 Markdown 图形，继续检查其它入口和无外部请求。 |

#### Linux 已运行

- Node 24.22.1，经共享验证锁运行 `plugins/tasks/node_modules/.bin/tsx /home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-fixture-probe.mts`。Engine 找到 1,001 条唯一、未开始的个人任务。标签清单仅含 `project/child`、`projectx`，精确筛选只返回目标，详情反向链接指向「来源笔记」。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-fixture.log)
- 同样执行 `plugins/tasks/node_modules/.bin/tsx /home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-watcher-probe.mts`。两个隔离 Vault 均在首次任务查询读到 1,001 行。实时写入场景在首次查询完成后 1.5 秒内收到 1,001 个任务文件事件。启动前写入场景在同一窗口收到 0 个。生产查询在任务文件事件上触发失效。探针未测量帧耗时，不能把既有 133.3ms 归因到某帧的具体工作。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-watcher.log) · [原候选性能日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/c2-e2e-root-1.log)
- 10 份改动的 TS 文件语法诊断为 0，`pnpm exec oxlint -c oxlint.json` 定向检查和 `git diff --check` 通过。[语法日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-syntax.log) · [定向 lint 日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-oxlint.log)
- Playwright 及最终候选的严格性能门禁待 Lead。若严格测量仍失败，可在另一次诊断运行开启 `HUHU_PERF_DIAGNOSTICS=1 HUHU_PERF_PROFILE=1`，分开采集 CPU profile 和正式帧耗时。本轮改动均在测试目录。Windows/macOS、真实 SSH 主机和密钥、真实远程 HC machine、release 打包未验证（用户自测）。

### task16 C3 窄窗 F07 复跑补充

- 状态 — 实施完成，待 Lead 在 Electron 复验。`wave/ux` 已快进至 `main@70102ff1`。Lead 的 C3 复跑确认 13 例通过。千行任务滚动帧间隔最大 17ms，超过原判定阈值的次数为 0。残余 F07 800px、1024px 的 trace 各通过前 12 格，在首个 200% 组合中均点中「添加批注」并选中批注页，面板 DOM 已存在但无可见尺寸。[C3 日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/c3-e2e-ux.log) · [两条 trace 摘录](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-c3-trace-review.log)
- 判定 — 产品布局缺陷。详情区较矮时，固定高度的页头、页签和正文内边距可耗尽内容空间。批注宿主按剩余内容高度的 100% 排布，因此面板高度会降为 0。
- `657ed0d12259acc69ffbd8e597671ff5ac28baaf` · 用详情栏尺寸查询处理可用高度不足的情况。栏体较矮时让正文按内容撑开，由整栏统一滚动。较高时沿用原有详情正文及批注列表的滚动行为。F07 在原 96 格内增加输入框滚入视口与真实指针命中断言，保留工具栏尺寸、溢出、遮挡、菜单和切换检查。[规格 §1](../spec.md#1-验收的公共条件)

#### Linux 已运行

- 共享锁下使用 Node 24.22.1 运行 `node /home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-c3-inspector-probe.cjs`。独立的 Chromium 153 夹具复用候选的真实样式。在 190×125 与 250×125 CSS 像素的详情栏内，批注区高度从 0px 增至约 147px，整栏滚动后输入框中心命中自身。420px 高的并排场景中，批注区均为 277px，原有内部滚动和输入框命中保留。[探针输出](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-c3-inspector-probe.log)
- `pnpm exec vitest run plugins/notes/test/comment-adapter.test.ts` · 2 项通过。`pnpm --filter @huhu/plugin-notes run typecheck` · 退出 0。[单测](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-c3-comments-vitest.log) · [类型检查](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-c3-notes-typecheck.log)
- `pnpm exec oxlint -c oxlint.json tests/e2e/knowledge/editor-s3-toolbar.spec.ts`、`pnpm exec stylelint plugins/notes/src/ui/notes.css` 和 `git diff --check` 均通过。[oxlint](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-c3-oxlint.log) · [stylelint](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U01-shared-layout/task16-c3-stylelint.log)

Lead 在 `tests/e2e/knowledge/editor-s3-toolbar.spec.ts` 复跑「F07：800px × 4 个缩放 × 4 个详情/批注状态」和「F07：1024px × 4 个缩放 × 4 个详情/批注状态」。静态 Chromium 夹具覆盖几何和命中，实际 Electron 布局待复跑。

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：`packages/ui/test/shared-layout.test.tsx` 在全量 Vitest（`c12-vitest.log`）通过，`pnpm lint`（含 `lint-shared-layout` 规则与 CSS 门禁，`c12-static.log`）0 错误，`tests/e2e/a11y.spec.ts`（`c2-e2e-root-1.log`）、`tests/e2e/knowledge/layout-tab-menu.spec.ts`（`c3-e2e-ux.log`）与 U09 全 8 组 144/144 矩阵均通过。Windows/macOS 渲染为未验证（用户自测）。

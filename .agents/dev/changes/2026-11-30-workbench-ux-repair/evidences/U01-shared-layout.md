# U01 共享页面骨架、卡片、表单对话框与数据表验收

**未验证。** 本轮只交付文档。实施后按票中的验收项记录候选版本、环境、操作、实测结果与未覆盖范围。[实施票](../tasks/U01-shared-layout.md)

## 实施记录

- 状态 — 实施完成，待 Lead 验收。
- 实现提交 — `c0c0d1e42bddfb433ed92265f7f1e118ba71962a`。
- 共享提交 — 账本 `Budgets.tsx` 和 `FinancialNotes.tsx` 与 U02 同时编辑，三个卡片类名替换随 `78c38fea77c4b85582d8c68b0c0a52048552a79a` 落地。
- 来源 — Huhu 已确认原型 `9779354c` 的 §2.1–2.4、§2.6。表格沿用 TanStack Table 与 Virtual，对话框沿用原生 `Dialog`，标签焦点和弹层沿用项目现有 Radix。固定提交见 [U01 复用台账](../../../../../docs/upstream/ledger.md#u01-共享布局与标签栏)。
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
- Lead 基线为 `main@ae25366e`（Linux、xvfb）。[原始日志与 trace](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead)

以下命令在同一个共享锁的保护下串行执行，每次只运行一个测试文件或一个包的类型检查。

- `volta run --node 24.22.1 pnpm exec vitest run packages/ui/test/shared-layout.test.tsx` · 3 项通过。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-ui-shared-layout.log)
- `volta run --node 24.22.1 pnpm --filter @huhu/ui run typecheck` · 退出码 0。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/typecheck-ui.log)

Lead 复跑以下用例。

- `tests/e2e/a11y.spec.ts` · axe：每个模块主页面没有 serious / critical 违规。
- `tests/e2e/a11y.spec.ts` · axe：知识库打开两篇笔记后（文档标签条 + 编辑器 + 详情面板）。

Windows/macOS 和发布包未验证（用户自测）。

# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c2
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c2/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c2/report02.md
- 业务票据 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/03-data-and-reading-tables.md
- 执行结果 — done

## 成果与运行指针

分支 `t3/ui` 从票 01 的 `4bbf2994` 接续，交回截止提交为 `f70a8db90376a2101c17c3e2bc001fa5a4374fc3`。工作区干净。

- `c5bf310487482c18fc92b308bdc6e4c6e72156bf` · feat(ui): 统一数据表尺寸与虚拟滚动
- `1e13c08962e3d7c5183c681cd17587b4c9e1122b` · feat(ui): 对齐运行记录、账本流水与笔记阅读表
- `f70a8db90376a2101c17c3e2bc001fa5a4374fc3` · fix(notes): 收紧阅读表的 OK 样式作用域

改动文件

- `packages/ui/src/components/DataTable.tsx`、`packages/ui/src/styles/components/data.css`、`packages/ui/test/shared-layout.test.tsx`
- `plugins/automations/src/ui/{AutomationsModule,OccurrenceHistory,PlanDirectory,RunsPanel}.tsx`、`automations.css`、`i18n.ts` 以及 `plugins/automations/test/runs-panel.test.tsx`。按 Lead 的单项授权，`i18n.ts` 仅切换 `runs.none`。
- `plugins/ledger/src/ui/{Records.tsx,ledger.css}`、`plugins/notes/src/ui/notes.css`
- `tests/e2e/workflows/t3-ui-03-tables.spec.ts`

票据验收条件与实现位置

1. **表格对齐和窄容器（A01、A02、A04、A06）** · `DataTable.tsx` 与 `data.css` 提供语义表头、高度 40px、正文常规 8px 留白、首列同边、数字栏右齐和末行单边框。相邻表根间距 24px。运行与发生记录的操作列设为 96px，账本设为 300px，可容纳既有行操作。长操作组合允许在固定列内换行。横向滚动留在命名表容器。
2. **密度、窗口化和焦点（D6、A02、A07、A08）** · 默认、紧凑、触摸消费票 01 的 36／32／44px 行高，紧凑局部表在触摸档让位给根偏好。TanStack 在展示行超过 200 时启用虚拟化，组标题和空组提示计入。使用稳定业务键、实测行高和独立表头偏移，保留焦点行与对话框返回目标。普通 Tab 仍进数据行。F2 从滚动区进入列把手，上下切列，左右改宽，Esc 回表格。指针和触摸继续使用 TanStack 拖动。
3. **五种状态和领域入口（D7、A02、A05、A07）** · `RunsPanel` 保留任务与终端两源、复合键、全局时区占位、插件停用提示、部分失败和原详情。 `OccurrenceHistory` 保留分页、触发方式、子运行摘要和原详情。运行／账本分别有纯文字加载、原始空、过滤空、错误重试和真实数据行。账本保留记录编辑、克隆、凭证、财务笔记、平账及分页权限。摘要和空态没有模拟写入。
4. **Notes 阅读表（A01、A04、A07）** · `notes.css` 在 `vendor.ok-host` 内用 `data-editor-mode="preview"`、OK 作用域属性和 `contenteditable="false"` 限定每条选择器。默认字号 14px，正文单元上下 7.2px、内列水平 12px、表头上下 8.8px 及字重 600，首末列贴正文，长路径可换行。编辑模式的表结构、列操作、会话和保存代码沿现有路径。浏览器操作与保存重开由新增 E2E 及既有 Notes 用例联验。

确认原型指纹为 `8654faf4da7942cb7e9cb9002a81129a46814f442af84968c0ac545563280877`。复用 Huhu 的 DataTable、EmptyState、现有业务入口及编辑器。对照固定提交的表格、末行分隔与阅读表内距。[原型确认记录](/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/prototype-review.md#用户确认结论) · [T3 固定提交](https://github.com/pingdotgg/t3code/commit/5c9b36d97d1b41777f054ab7707557b455fa5771) · [T3 业务表](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/table.tsx#L5-L68) · [T3 文档阅读表](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/index.css#L2348-L2389)

Modern Web Guidance 用于核对原生表格语义、具名且可键盘滚动的容器、粘性表头及局部滚动。主检出 Electron 44.9.1 二进制包含 Chromium 152.0.7977.167。CSS 本票新增 `hover: hover` 和 `pointer: coarse` 能力查询，窄屏沿用既有 `automation-workbench` 的 42rem 容器查询，无新增数字宽度断点。

实际验证

- `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/ui/test/shared-layout.test.tsx` · 7 项通过，含带组标题及空组提示的 199／200／201 阈值和 F2 键盘调整。
- `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/automations/test/runs-panel.test.tsx` · 4 项通过，含时区、失败恢复与部分来源停用。
- `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/automations/test/motion-adoption.test.tsx` · 4 项通过。
- `pnpm --filter @huhu/ui typecheck`、`pnpm --filter @huhu/plugin-automations typecheck`、`pnpm --filter @huhu/plugin-ledger typecheck` · 逐包持同一验证锁，均通过。
- 改动文件 `pnpm exec oxfmt`、改动 TS／TSX 文件 `pnpm exec oxlint -c oxlint.json`、`git diff --check 4bbf2994..HEAD` 通过。锁内启动前检查了内存、cgroup、磁盘和 inode。

## 未运行的验证

- Lead 执行 `tests/e2e/workflows/t3-ui-03-tables.spec.ts` 的「T3 双表 390px 五种状态与固定操作列」「T3 DataTable 199／200／201 阈值、滚底与焦点」「T3 Notes 阅读表对齐并保留编辑行为」。
- Lead 回归 `tests/e2e/knowledge/layout-tab-menu.spec.ts` 的「U01 窄容器数据表保留表头语义和可键盘滚动的命名区域」与 `tests/e2e/knowledge/editor-parity-closeout.spec.ts` 的「B02 同一混合笔记的编辑、阅读与保存重开保留结构与内容」。
- 独立 Web 与 Electron 的实际宽度、四主题及字号、鼠标触屏、真实输入法、构建后的 OK 样式守护、视觉与 A08 性能测量由 Lead 整合验证。本票未执行构建、打包和全仓套件。

## 阻碍与接续

- 实施无阻碍。账本的「复制」是保留原有权限与版本检查的流水克隆。真实剪贴板沿其各自业务入口验收。
- 票 01 的 `btn.css` OK 排除选择器由 Lead 在 `t3/frame` 修正，本票无该文件改动。

## Lead 验收

- 2026-12-05 Lead 审阅 `c5bf3104`、`1e13c089`、`f70a8db9` 通过，manifest 记 `done`。业务验收见 [evidences/03-data-and-reading-tables.md](../../../../dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/evidences/03-data-and-reading-tables.md)。
- 后续：Lead 把集成分支已验收内容合入 `t3/ui`，同终端接 task03 = 票 06。

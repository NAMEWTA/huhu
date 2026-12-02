# Task 01 执行回执 · mo08 审查修复与 mo10 外壳收尾

- 状态 — **done**，五项均已交付。
- 分支 — `feat/wave-motion`，工作树为 `/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`。
- 基线 — `825cd5eb9d08b047e283057e827a021991746632`。
- 交付 — `874ccde9e92222b48103c9ff8a8842b78101fc3d`，`fix(workbench): 修复档案删除确认、检索转场与终端保活`。提交后工作树干净，`packages/ui/*` 零变更。

## mo08

1. **档案删除确认绑定目录身份和版本。** `archives.list` 和 `archives.read` 提供 `deletionRevision`。它复用 Vault 的 `inspectSystemDeletion`，覆盖目录文件身份和子项修订，空档案同样有指纹。列表行和详情在打开确认时保存路径及指纹，`archives.delete` 必须提交该指纹作为 `expectedVersion`。Engine 在 Vault 写入保留区校验它，桌面及独立 Engine 回收站宿主在调用回收接口前复核同一修订。若路径已移走或被另一目录占用，旧确认收到冲突并提示关闭对话框重新确认。含受保护子项的档案仍可浏览，删除入口不可用。Engine 用例覆盖无版本的拒绝、同路径同内容替换的拒绝、空目录和附件修订，以及重新读取后按新修订执行。UI 用例覆盖列表行与详情确认打开后刷新到新修订、提交仍使用原修订。
2. **列表先刷新时仍完整收行。** 提交确认时列表在原位置保留惰性行快照，收到 `removed` 后交给 `SwipeActionRow` 收缩。收缩和确认框关闭后，焦点移交相邻行，无相邻行时聚焦搜索入口。收到回收站拒收或失败后，立即释出快照并展示当前行。取消确认时原行保持可用。回归测试通过真实的 `EngineProvider` 事件路径先让 `entity.changed` 刷新列表，再释放挂起的删除回执，并分别控制行收缩及对话框退出。
3. **知识检索按已执行查询视图渐变。** `CrossfadeSwitch` 以提交的 `raw`、`wiki`、`memory` 等视图为身份，选择控件里的未提交切换保持当前结果，实际提交后才触发 200ms 同级交叉渐变。晚到的旧请求结果不会覆盖现行视图。策略撤销或引擎关闭清空查询时，离场结果随即清除。

## mo10

4. **终端标签生命周期以标签和 Vault 为界。** 引擎就绪时，仅将打开的 SSH / HomeCLI 标签加入保留面板。Settings 与同级切换复用同一个终端 DOM，由 `CrossfadeSwitch` 处理离场及隐藏。关闭活动标签或结束离场前关闭后台标签都会立即卸载终端。Vault 变化和失去就绪状态都会释放旧面板。Safe 仍随活动和离场生命周期挂载。单测核对 DOM 实例、输入、选区、标签状态、关闭时机和 Vault 切换。
5. **清理旧通知弹层。** 核对当前通知仅使用 `SlideDrawer`。删除旧 Popover 的布局、窄屏、顶层定位、退役页脚及旧条目标记规则，同步删除对应 CSS 重复登记及已退役选择器的负向断言。通知抽屉、导航抽屉互斥及关闭回焦的正向断言仍通过。

## 定向验证

通过共享锁 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 单次运行一个测试文件或一项静态检查。10 个文件共 **70 个用例通过**。

| 测试文件 | 通过 |
| --- | ---: |
| `plugins/notes/test/archives.test.ts` | 22 |
| `plugins/notes/test/archive-browser.test.tsx` | 12 |
| `plugins/notes/test/knowledge-search-index.test.ts` | 3 |
| `plugins/notes/test/crossfade-views.test.tsx` | 8 |
| `packages/workbench/test/app-shell-motion.test.tsx` | 12 |
| `packages/workbench/test/system-motion.test.tsx` | 6 |
| `packages/workbench/test/tour-entries.test.tsx` | 2 |
| `packages/vault/test/system-deletion.test.ts` | 3 |
| `apps/engine/test/engine.test.ts`，`-t 'AR-15 档案及类型工具'` | 1 |
| `apps/desktop/test/engine-supervisor.test.ts`，`-t 'Engine 只把通过路径和修订校验的文件交给系统回收站'` | 1 |

- Notes 和 Workbench 单包 `typecheck` 串行通过。复用了主检出里与当前 vendor 源码一致的 Cordis / Cosmokit 声明文件，临时链接已移除。
- 改动文件的 `oxfmt --check`、`oxlint -c oxlint.json`、`stylelint` 及 `git diff --check` 通过。
- 五项 CSS 门控均通过。`check-ui-colors.mjs`、`check-css-layers.mjs`、`check-css-classes.mjs`、`check-css-ownership.mjs`、`check-css-duplicates.mjs`。
- 测试与静态检查的原始日志保存在[验证目录](/home/wta/projects/huhu/temp/dev/mo08-mo10-t26c/)。任务结束时未发现本任务的残留验证进程，未启动额外 Agent 或创建 worktree。保留派发指定的检出供 Lead 合入。

## 未运行验证

按派发范围，仅运行上述定向检查。全量单测、Playwright E2E、全仓类型检查、构建、打包和 Knip 未运行。真实 PTY 尺寸、宿主会话和视图表现仍由 Lead 在真实应用入口验收，可沿用 `tests/e2e/knowledge/{journey,system-deletion,unified-recall}.spec.ts`、`tests/e2e/ssh/lifecycle.spec.ts`、`tests/e2e/agents/homecli-terminal-canvas.spec.ts` 与 `tests/e2e/shell.spec.ts`。

### Modern Web Guidance

实现前用 `pnpx modern-web-guidance@latest search … --skill-version 2026_11_16-268fb9ea` 检索 `confirmation modal dialog`、`collapse list row`、`crossfade content panels`、`preserve DOM element state` 和 `manage focus after removal`，随后用 `retrieve` 读取 `dialog`、`swipe-to-remove`、`motion`、`accessibility`、`faster-spa-view-transitions` 及 `move-dom-element-without-losing-state`。按项目记录核对 Electron 44.9.1 / Chromium 152.0.7977.167，Web 继续采用共享原语已有的 Baseline 路径及动效回退。

- **`swipe-to-remove`** 我将行的焦点交给下一行、上一行或搜索入口，并等原生对话框退出后再转移（“move focus to the next row first (or the previous row, or the list heading”）。
- **`faster-spa-view-transitions`** 我保留已打开终端的 DOM，并复用惰性面板管理键盘导航，标签关闭即释放（“Use the `inert` attribute to ensure interface elements in the hidden content are not included in the keyboard tab order.”）。
- **`motion`** 我复用共享原语处理减少动效和动效结束后的终态（“Always respect reduced motion preferences.”）。

## Lead 验收

- 2026-12-02 17:32 Lead 核对：`874ccde9` 已落在 `feat/wave-motion`，10 份单测 70/70 通过，Notes/Workbench typecheck 与全部 CSS/lint/format 全绿，`packages/ui/*` 零改动。续派 `t26c/task02.md` 修复 `t26b/report01.md` 第三节 `mo10` 的 1 P1 + 6 P2（第 7 项通知行收起待 `feat/wave-motion-adopt` 合入共享 `CollapsibleRow` 后接入）。

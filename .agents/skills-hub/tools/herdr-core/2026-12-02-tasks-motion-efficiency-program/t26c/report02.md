# Task 02 执行回执 · mo10 独立审查修复

- 状态 — **done**。完成审查第三节第 1–6、8 项。第 7 项依派发单留给共享行收缩原语接入。
- 工作树 — `/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`，分支 `feat/wave-motion`。
- 基线 — `874ccde9e92222b48103c9ff8a8842b78101fc3d`。
- 交付 — `8367b52c90939b8d0ca62ceb7b672c4616602ea9`，`fix(workbench): 修复 mo10 审查发现的交互回归`。提交后工作树干净，`packages/ui/*` 和通知实现零变更。

## 修复与回归

| 审查项 | 实现和证据 |
| --- | --- |
| 1 · Versioning Git 认证 | `GitAuthPanel` 打开清除确认时冻结远端与修订。提交只使用快照。查询刷新、远端切换或 Engine 返回 `VERSION_CONFLICT` 都会锁住旧确认并显示重新确认提示。测试覆盖三种失效路径，以及关闭并重新确认后的写入参数。 |
| 2 · 居中表单 | SSH 主机、转发，HomeCLI Space、机器、启动环境均在表单外保留非敏感的新建草稿。取消、Esc 或点遮罩后重开可继续填写，成功提交清空。SSH 凭据值和密钥配置、环境保护值不进草稿。机器的自由格式 `--via` 命令可能包含凭据，关闭时清空该命令；SSH 目标、名称、会话和临时选项继续保留。Space 按本机或目标机分开存放草稿。网关筛选支持遮罩和 Esc 取消，点击「应用」才提交。危险确认继续用默认关闭规则。 |
| 3 · 滑动分类 | SSH 传输、本机与目标机历史、插件状态通过 `SwipeCategoryBar.renderPanel` 让下划线与结果内容共用拖动进度。历史只在分类提交后查询，滑动预览使用当前范围内已读取或精确缓存的结果。SSH 批次只展开当前分类的子任务，批次子项聚焦同一面板内的明细。插件状态栏随清单显示，专注模式保留筛选入口。单测验证进度、查询参数、失败批次与明细焦点。 |
| 4 · 冲突会话 | `ConflictView` 以发起提交时的会话 ID 标记成功、错误和过期消息。A 的迟到版本冲突或普通错误不会显示在 B，也不会禁用 B 的删除确认。 |
| 5 · 窄屏回焦 | SSH 主机目录和插件发现页通过 `resolveReturnFocus` 在原触发行消失时选择最近的可用候选。SSH 只考虑原分组，发现页沿当前目录顺序查找。没有候选时聚焦对应搜索框。回归覆盖原行、相邻项、搜索三条路径。 |
| 6 · 插件卸载 | 用同步提交锁配合 `Dialog.busy` 和按钮忙碌状态冻结确认、取消、关闭及擦除选项。失败时原弹窗显示错误并可重试。测试验证双击只有一次写入、Esc 不能中断，以及失败后修改选项再提交。 |
| 8 · E2E 同步 | 快捷文本删除改用独立确认框，HomeCLI 历史改用 `tablist/tab`，MCP 多选通过「应用」生效，Web 邀请先确认再读取链接。核查同类邀请流程后，共更新 8 个 TypeScript 文件。 |

## 定向验证

以共享锁 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 逐文件运行单测和逐包执行类型检查。**6 个文件、39 个用例通过**。

| 文件 | 通过 |
| --- | ---: |
| `plugins/versioning/test/workbench-motion.test.tsx` | 7 |
| `plugins/ssh/test/host-sidebar.test.tsx` | 5 |
| `plugins/ssh/test/ssh-panels.test.tsx` | 8 |
| `plugins/ssh/test/workbench-motion.test.tsx` | 7 |
| `plugins/homecli/test/workbench-motion.test.tsx` | 5 |
| `packages/workbench/test/system-motion.test.tsx` | 7 |

- Versioning、SSH、HomeCLI、Workbench 单包 `typecheck` 均通过。借用主检出中与本分支 vendor 源码一致的 Cordis、Cosmokit 声明，临时链接已回收。
- 改动文件的 `oxfmt --check`、`oxlint -c oxlint.json`、三个改动 CSS 文件的 `stylelint`、`git diff --check` 均通过。
- 8 个 E2E 文件用 TypeScript `createSourceFile` 解析，语法通过。已核对详细的文件级结果。
- 实际日志和指南摘录保存在[验证目录](/home/wta/projects/huhu/temp/dev/mo10-review-t26c/)。没有本任务残留的验证进程。任务沿用指定工作树，未创建额外检出或 Agent。

## E2E 文件与未运行验证

更新了 `tests/e2e/ssh/shortcuts.spec.ts`、`tests/e2e/ssh/workbench.ts`、`tests/e2e/agents/homecli-machines.spec.ts`、`tests/e2e/workflows/mcp-aggregation.spec.ts`、`tests/e2e/workflows/external-task-web.spec.ts`、`tests/e2e/workflows/gateway-package-boundaries.spec.ts`、`tests/e2e/workflows/ledger.spec.ts` 和 `tests/e2e/workflows/web-share.spec.ts`。按派发范围，Playwright E2E、全量单测、全仓类型检查和 lint、构建、Knip 及打包均未运行。手势和窄屏布局的实机表现尚无本轮浏览器证据。

### Modern Web Guidance

实现前运行 `pnpx modern-web-guidance@latest search … --skill-version 2026_11_16-268fb9ea`。查询覆盖 `preserve form draft`、`dismiss modal backdrop`、`swipe category tabs`、`restore focus after removal` 和 `prevent duplicate form submission`，用 `retrieve` 查阅 `forms`、`light-dismiss-a-dialog`、`tabs`、`motion` 与 `stack-drill-down`。桌面按项目固定的 Electron 44.9.1 / Chromium 152.0.7977.167 核对，Web 复用现有原语的运行路径。

- **`forms`** 我在新建表单外保留非敏感输入，并在卸载提交后冻结按钮和表单控件（“disable the button *after* a valid submission is clicked to prevent double-posts”）。
- **`light-dismiss-a-dialog`** 我在新建表单和筛选页沿用原生对话框的共享遮罩关闭入口（“clicking or tapping the backdrop”）。
- **`tabs`** 我用共享分类面板连起标签、选中状态和对应结果，历史查找在已提交分类后执行（“Use `aria-selected` to indicate which tab is currently selected”）。
- **`stack-drill-down`** 我复用主从组件回焦；原按钮已经移除时，用同组邻项或搜索框继续键盘导航（“return focus there so a swipe-back lands them exactly where they left off”）。

## Lead 验收

- 2026-12-02 17:55 Lead 核对：`8367b52c` 已落在 `feat/wave-motion`，6 份单测 39/39 通过、4 包 typecheck 与全部格式/lint/E2E 语法全绿。同步 `main`（含共享 `CollapsibleRow`）进 `feat/wave-motion`，由 `t26c/task03.md` 完成最后一项 `NotificationBell` 清已读单行收缩，并同步派发独立复审确认可合入 `main`。

# U04 任务列表与新建任务对话框验收

**未验证。** 本轮只交付文档。实施后按票中的验收项记录候选版本、环境、操作、实测结果与未覆盖范围。[实施票](../tasks/U04-tasks.md)

## 实施记录

- 状态 — 实施完成，待 Lead 验收。
- 版本 — U04 `60091ec3497bb5215f83cae9f3255643f040ca6a`。先行处理的 U01 标签断言修复为 `dc711db25d4348a848c2d9d5d696f3ce1b94263d`。
- 来源 — Super Productivity `718aed4ce834705deb990a51e70785a87f2f3d76` 的勾选入口、弹性标题和悬停操作，及 Huhu 确认原型 `9779354c` 的任务页。复用 U01 的 `PageLayout`、`FormDialog`、`CompletionCircle` 和 U02 的日期字段。固定源码见 [复用台账](../../../../../docs/upstream/ledger.md#u04-紧凑任务列表)。
- 原件 — `/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U04-tasks/`。保存两份单测日志、包级类型检查日志及原 L10 失败摘录。

| 验收项 | 落地及验证 |
| --- | --- |
| 一键完成、撤销、与服务端一致 | 列表点击即在原组显示已勾选及删除线，五秒内可从提示或原勾选框撤销。现有 Engine 重开会重新决定状态和派遣意图，因此窗口内只保留界面预览，期满才按任务版本提交。离开任务页或正常关闭桌面会提交仍待写的完成。请求去重，采用 Engine 回执，失败撤销预览并重新读取。未开始的 Agent 禁用手动「进行中」。单测覆盖定时、撤销、冲突失败、退出排空和 Agent 约束。 |
| 行密度、分组、元数据 | 列表使用 36px 行、整行可折叠组标题、按实际内容渲染的元数据和固定的次要操作位。保留看板拖拽和月历入口，列表、看板及详情共用三个状态的键盘菜单。八条代表性任务、组宽与行高已写入实际窗口用例。 |
| 一屏新建及编辑 | 共享双栏表单左侧名称与 Markdown 正文，右侧截止日期、项目、标签、执行方式。工作目录、会话、CLI、模型及最早派遣时间随 Agent 类型显示。可选目录选择、推理强度和 Fast 收起在高级区。校验将焦点移到首个错误字段，保存失败保留输入，底栏与正文滚动区独立。100% 与 125% 的实测、窄窗口及视觉对照待 Lead。 |

### Linux 已运行

以下命令经 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1` 串行运行。

- `pnpm exec vitest run plugins/tasks/test/task-status-changes.test.tsx` · 5 项通过。
- `pnpm exec vitest run plugins/tasks/test/ui-shared.test.ts` · 9 项通过。
- `pnpm --filter @huhu/plugin-tasks run typecheck` · 通过，0 错误。
- 静态解析受影响的 6 份 Playwright spec 和任务样式，无语法错误。

### 待 Lead 验收

- `tests/e2e/workflows/tasks-layout.spec.ts` · 「U04 完成原位停留、撤销恢复进行中、到期写入并可重开」「U04 任务状态写入失败恢复原行，Agent 的进行中菜单项禁用」「U04 1280×800 100% 个人待办和 Agent 双栏键盘创建」「U04 1280×800 125% 个人待办和 Agent 双栏键盘创建」「U04 创建写入失败保留表单，重试只创建一次」。
- `tests/e2e/workflows/workbench-pages.spec.ts` · 「UX05：窄窗口可填写长中文、多个标签与 Agent 日期字段，保存后可重新打开」。
- `tests/e2e/shell.spec.ts` · 「任务：新建、改状态为已完成并写入 Vault 文件；杀死 Engine 后显示未连接，可重启」「任务界面：分类计数、搜索、新建对话框（截止日 / 项目 / Agent 执行）、列表 / 看板 / 月历、详情面板、编辑与删除」。
- `tests/e2e/a11y.spec.ts` · 「键盘：不碰鼠标新建笔记、新建任务并用空格勾选」。`tests/e2e/perf.spec.ts` · 「任务列表 1,000 行滚动：没有超过 50 ms 的长任务」的跨行焦点按新勾选入口定位。
- `tests/e2e/workflows/task-journey.spec.ts` 中三处详情状态交互改点击同一个「已完成」菜单项。T7.2 AU13 用例可用于 Linux 回归，安装包相关路径随发布验收。
- Linux E2E 与原型视觉对照尚未运行。Windows/macOS、真实 SSH、密钥、真实远程 HC machine 和 release 打包未验证（用户自测）。

### 第三批 Linux E2E 回归修复

- 状态 — 实施完成，待 Lead 验收。
- 提交 — `94ea0c90a696563093196a10610b1a9e8e026769`（`fix(tasks): keep narrow task rows operable (U04)`）。
- 任务列表按容器可用宽度把元数据排到第二行，给长标题保留点击空间。紧凑对话框的 E2E 核对必填字段错误和首个焦点。100% 与 125% 的 E2E 使用实际键盘打开和提交选择器，确认选择落地及保存后任务仍未启动。
- Lead 基线为 `main@ae25366e`（Linux、xvfb）。[原始日志与 trace](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead)

以下命令在同一个共享锁的保护下串行执行，每次只运行一个测试文件或一个包的类型检查。

- `volta run --node 24.22.1 pnpm exec vitest run plugins/tasks/test/ui-shared.test.ts` · 9 项通过。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-tasks-ui-shared.log)
- `volta run --node 24.22.1 pnpm --filter @huhu/plugin-tasks run typecheck` · 退出码 0。[日志](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/typecheck-tasks.log)

Lead 复跑以下用例。

- `tests/e2e/shell.spec.ts` · 任务界面：分类计数、搜索、新建对话框（截止日 / 项目 / Agent 执行）、列表 / 看板 / 月历、详情面板、编辑与删除。
- `tests/e2e/workflows/tasks-layout.spec.ts` · U04 1280×800 100% 个人待办和 Agent 双栏键盘创建。
- `tests/e2e/workflows/tasks-layout.spec.ts` · U04 1280×800 125% 个人待办和 Agent 双栏键盘创建。
- `tests/e2e/workflows/workbench-pages.spec.ts` · UX05：窄窗口可填写长中文、多个标签与 Agent 日期字段，保存后可重新打开。

Windows/macOS 和发布包未验证（用户自测）。

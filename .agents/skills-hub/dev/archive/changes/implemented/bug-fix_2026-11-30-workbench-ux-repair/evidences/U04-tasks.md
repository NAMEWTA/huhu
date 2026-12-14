# U04 任务列表与新建任务对话框验收

**未验证。** 本轮只交付文档。实施后按票中的验收项记录候选版本、环境、操作、实测结果与未覆盖范围。[实施票](../tasks/U04-tasks.md)

## 实施记录

- 状态 — 实施完成，待 Lead 验收。
- 版本 — U04 `60091ec3497bb5215f83cae9f3255643f040ca6a`。先行处理的 U01 标签断言修复为 `dc711db25d4348a848c2d9d5d696f3ce1b94263d`。
- 来源 — Super Productivity `718aed4ce834705deb990a51e70785a87f2f3d76` 的勾选入口、弹性标题和悬停操作，及 Huhu 确认原型 `9779354c` 的任务页。复用 U01 的 `PageLayout`、`FormDialog`、`CompletionCircle` 和 U02 的日期字段。固定源码见 [复用台账](../../../../../../../../docs/upstream/ledger.md#u04-紧凑任务列表)。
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
- Lead 基线为 `main@ae25366e`（Linux、xvfb）。[原始日志与 trace](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead)

以下命令在同一个共享锁的保护下串行执行，每次只运行一个测试文件或一个包的类型检查。

- `volta run --node 24.22.1 pnpm exec vitest run plugins/tasks/test/ui-shared.test.ts` · 9 项通过。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/vitest-tasks-ui-shared.log)
- `volta run --node 24.22.1 pnpm --filter @huhu/plugin-tasks run typecheck` · 退出码 0。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U09-windows-candidate/typecheck-tasks.log)

Lead 复跑以下用例。

- `tests/e2e/shell.spec.ts` · 任务界面：分类计数、搜索、新建对话框（截止日 / 项目 / Agent 执行）、列表 / 看板 / 月历、详情面板、编辑与删除。
- `tests/e2e/workflows/tasks-layout.spec.ts` · U04 1280×800 100% 个人待办和 Agent 双栏键盘创建。
- `tests/e2e/workflows/tasks-layout.spec.ts` · U04 1280×800 125% 个人待办和 Agent 双栏键盘创建。
- `tests/e2e/workflows/workbench-pages.spec.ts` · UX05：窄窗口可填写长中文、多个标签与 Agent 日期字段，保存后可重新打开。

Windows/macOS 和发布包未验证（用户自测）。


### 第五批整合 E2E 回归

- 状态 — 实施完成，待 Lead 验收。第五批 Linux 基线为 `main@7eff73d3`。派发后在 `wave/ux` 执行 `git merge --no-edit main`，Git 返回已是最新。
- `1308698b101e8bc6d40eb3af92b1f34ae2e16bef` · 任务详情与同一任务的编辑弹窗原来共享兄弟节点 key。U04 插入的条件式列表删除确认关闭时留下空子节点，保存触发 React 的按 key 更新路径。旧详情遗留并与新详情同时存在，两份评论输入又尝试为同一个编辑器注册 `huhuAtReference$`。分别为详情和编辑设稳定 key，保留同一任务详情实例。DST 用例同时检查「较晚」已选中和字段说明、`tasks.update` 保存回执以及 `tasks.read` 读回，并保留原 UTC、缺口、清除、规则启用和预览断言。Shell 用例保留严格的单一详情断言。[三批分析与夹具](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U04-tasks/task11-dst-analysis.md) · [第五批 DST](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-5-0.log) · [第五批 Shell](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-5-3.log)
- `4ba299c92adfde1a573bfd39f14d59626dc04cb0` · Agent 表单完成 Space 与 CLI 选择后，既有一屏断言在 125% 返回 false。短视口允许任务弹窗使用更多高度，并移除字段标签叠加的下边距。双栏仍由表单容器决定，底栏沿用共享表单。复跑用例分别输出双栏状态和内部纵向溢出值，保留主操作与键盘选择断言。[第五批任务布局](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-5-4.log)
- `803498cf6098e88101d9afa07b8a24764a253663` · UX06 在核对第一笔投递的原 message ID 后仍有原生「发件箱」模态框，背景收件箱按钮被拦截。用例在模态框内核对原 ID 后按 Escape 关闭并等待消失，再发起下一条跳转。桌面、Web、通知与原始记录断言继续执行。[第五批工作台](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-5-5.log)
- 复用现有任务模块、共享表单和原生 Dialog，参照 U04 确认原型及原复用台账。[原型](../prototype-review.md) · [复用台账](../../../../../../../../docs/upstream/ledger.md#u04-紧凑任务列表)

#### Linux 已运行

- `volta run --node 24.22.1 node /home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U04-tasks/task11-reconcile.cjs` · React 19 / jsdom 夹具按任务模块真实 key 与同级顺序重放编辑保存。修复前保存后出现两份详情，修复后只剩已更新的详情，退出 0。[修复前](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U04-tasks/task11-reconcile-before.log) · [修复后](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U04-tasks/task11-reconcile-after.log)
- `volta run --node 24.22.1 pnpm exec vitest run plugins/tasks/test/task-status-changes.test.tsx` · 5 项通过。[任务单测](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U04-tasks/task11-vitest-task-status.log)
- `volta run --node 24.22.1 pnpm exec vitest run packages/ui/test/date-fields.test.tsx` · 9 项通过，输出含 React `act` 提示。[日期组件单测](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U04-tasks/task11-vitest-date-fields.log)
- `volta run --node 24.22.1 pnpm --filter @huhu/plugin-tasks run typecheck` · 0 错误。上述命令持共享锁串行运行。[包级类型检查](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U04-tasks/task11-typecheck-tasks.log)
- `git diff --check` 与改过的 4 份 Playwright spec 的 TypeScript 语法解析通过。[语法检查](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U04-tasks/task11-spec-syntax.log)

#### Lead 复跑

| Playwright spec | 用例 |
| --- | --- |
| `tests/e2e/workflows/task-journey.spec.ts` | T4.1 与 T5.5 在工作台处理 DST 回拨与缺口、保留启用状态并预览三次新触发 |
| `tests/e2e/shell.spec.ts` | 任务界面：分类计数、搜索、新建对话框（截止日 / 项目 / Agent 执行）、列表 / 看板 / 月历、详情面板、编辑与删除 |
| `tests/e2e/workflows/tasks-layout.spec.ts` | U04 1280×800 125% 个人待办和 Agent 双栏键盘创建 |
| `tests/e2e/workflows/tasks-layout.spec.ts` | U04 1280×800 100% 个人待办和 Agent 双栏键盘创建 |
| `tests/e2e/workflows/workbench-pages.spec.ts` | UX06 / TW8 AT-A14：转换身份、待处理跳转与通知清除保留原任务和投递 |

本轮未运行 Playwright 或视觉取证，125% 的实际一屏布局、DST 在整合候选上的保存和详情 DOM、以及两条投递跳转待 Lead 实测。Windows/macOS、真实 SSH 主机和密钥、真实远程 HC machine、发布打包未验证（用户自测）。

### 第七批整合 E2E 回归

- 状态 — 实施完成，待 Lead 验收。派发后 `wave/ux` 快进至第七批 Linux 基线 `main@1e3ac2d5`。
- `589dfc8afe53f8349beee1e68bfe66cb31968f46` · 125% 下选完 Space 和 CLI 后，旧表单已经进入双栏，正文超过可用高度 29px。复用 U04 确认原型和共享表单。在短视口增加弹窗高度上限，收紧正文内边距、属性栏和 Agent 执行字段的纵向间距。列数仍按表单容器宽度决定，窄窗口和展开高级区时可以在正文滚动。用例保留两栏、零溢出、键盘保存和读回断言，并在选好 CLI 后检查 Space、会话目标、CLI、派遣时间和保存按钮完整可见。[失败日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-7b-2.log) · [trace 目录](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/results/e2e-7b-2/) · [原型](../prototype-review.md)
- `730d92f906242a920f31bcb7b101a1f1c6563f89` · 网关从知识主体授权提取可选择的作用域。原 U08 夹具直接写入内部资源记录，未建立对应主体授权，网关拒绝加入该作用域。现通过 `knowledge.policy.read/update` 在同一知识策略修订中为 Vault 的 `Docs` 目录配置用途，并为 CLI 保存同一作用域的召回授权。用例核对知识策略回执，然后沿用原有 SSH 授权、工具开放、SSH 撤销及知识资源组和网关修订号断言。[失败日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-7b-5.log) · [网关校验](../../../../../../../../apps/engine/src/boot.ts#L594) · [M11 夹具](../../../../../../../../tests/e2e/knowledge/vault-purpose.spec.ts#L48)

#### Linux 已运行

以下检查以 Node 24.22.1 运行。单测、包级类型检查及 Chromium 夹具由共享锁串行保护。

- `pnpm --filter @huhu/plugin-tasks run typecheck` · 0 错误。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U04-tasks/task13-types-tasks.log)
- `pnpm exec vitest run plugins/tasks/test/task-status-changes.test.tsx` · 5 项通过。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U04-tasks/task13-vitest-task-state.log)
- `pnpm exec vitest run plugins/notes/test/knowledge-vault-purpose.engine.test.ts` · 2 项通过。覆盖知识策略 CAS、目录用途、主体授权与网关资源组保存。[日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U04-tasks/task13-vitest-vault-purpose.log)
- Chromium 静态布局夹具 · 同一 DOM 使用第七批桌面 CSS 对照，只替换任务样式。在 1024×606 CSS 像素下，正文溢出从 29px 降为 0，控件高度均为 36px，底栏可见。1024×640 下两版夹具均无溢出。560×440 下仍为单栏，展开高级区后正文可滚动、底栏可见。该数值来自静态夹具，真实 Electron 创建流程待复跑。[脚本](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U04-tasks/task13-layout-probe.cjs) · [输出](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U04-tasks/task13-layout-probe.log)
- 两份 Playwright spec 的 TypeScript 语法解析与 `git diff --check` 通过。[语法检查](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U04-tasks/task13-spec-syntax.log)

#### Lead 复跑

| Playwright spec | 用例 |
| --- | --- |
| `tests/e2e/workflows/tasks-layout.spec.ts` | U04 1280×800 125% 个人待办和 Agent 双栏键盘创建 |
| `tests/e2e/workflows/tasks-layout.spec.ts` | U04 1280×800 100% 个人待办和 Agent 双栏键盘创建 |
| `tests/e2e/workflows/mcp-aggregation.spec.ts` | U08 网关工具写入与独立 SSH 授权保留知识资源组 |

实际 Linux Electron E2E 和视觉对照尚未运行。Windows/macOS、真实 SSH 主机和密钥、真实远程 HC machine、release 打包未验证（用户自测）。

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：`plugins/tasks/test/ui-shared.test.ts`、`task-status-changes.test.tsx` 在全量 Vitest（`c12-vitest.log`）通过；`tests/e2e/workflows/tasks-layout.spec.ts`、`tests/e2e/workflows/workbench-pages.spec.ts`（`c2-e2e-workflows-2.log`）、`tests/e2e/perf.spec.ts`（`c3-e2e-ux.log`）与 `u09c-2.log`（18/18）通过。Windows/macOS 为未验证（用户自测）。

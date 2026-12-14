# t280 · Stage 1 候选全量 E2E 归因与修复

- 派发身份为 `t280/task01.md`。候选 `214c808b9e87ead2aeceba67417a7b069af11243`，对照 `662f6b8f`。改动留在 `/home/wta/projects/huhu-program-work` 的 `feat/tasks-motion-efficiency` 工作树。
- 核对了 13 个失败块与 error-context。#2、#27、#28、#31 有页面可访问性快照。#1、#2、#16 的 trace.zip 含测试步骤、源码和文本附件，#27–#36 的套件关闭了 trace。13 项失败均无截图，#34 留有三份 PTY 尺寸数据。[候选日志](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/e2e.log) · [候选附件](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/tr-e2e)
- 并行共享文件是 `tests/e2e/workflows/acceptance.spec.ts`，本任务只改 F32。Herdr 转发夹具是独立 helper，调用方是 #32。

## 逐项结果

编号 | 分类 | 根因与依据 | 改动文件 | 本轮验证
--- | --- | --- | --- | ---
1 | B | `packages/workbench/src/shell/shell.css:3837` 新增选中项配色，Claude 浅色的 `--accent-text` 覆在 `--accent-soft` 上，axe 实测 3.93∶1。选中项标题用现有 `--text`，保留底色及 aria-selected。 | `packages/workbench/src/shell/shell.css` | 搜索单测 10 通过。离线核算四主题明暗模式，选中标题最低 12.34∶1，提示最低 4.98∶1。axe 待复跑。
2 | A | `plugins/inbox/src/ui/InboxModule.tsx:523` 的表单由「新建收集条目」打开，行内快速捕获改为文本框。用原型的「新建」按钮采样，并限定实际表单编辑器。保留点击时间、堆使用量、实例数和输入断言。 | `tests/e2e/knowledge/compact-cost.spec.ts` | Inbox 动作单测 13 通过。真实成本待采样。
16 | A | `packages/workbench/src/shell/AppShell.tsx:256` 保留已访问的首页，`packages/ui/src/components/CrossfadeSwitch.tsx:167` 使离场层 inert 并在终态隐藏。`packages/workbench/src/home/FocusCard.tsx:34` 停止隐藏卡片的定时刷新。三个客户端均验证从卡片可见切至隐藏，保留 Engine 结算、唯一通知和三份完成回执。 | `tests/e2e/workflows/acceptance.spec.ts:1985` | 外壳动效单测 18 通过。三个客户端结算待复跑。
27 | A | `plugins/inbox/src/ui/InboxModule.tsx:523` 的表单入口已更名，快照停留在 Inbox。换入口后断言 heading2 选项可点击、处于原生模态及中点命中，Esc 关闭菜单后对话框仍可见。旧用例仅记录菜单探测结果。 | `tests/e2e/workflows/workbench-baseline.spec.ts:218` | Inbox 动作单测 13 通过。真实层级与命中待复跑。
28 | A | `plugins/inbox/src/ui/InboxModule.tsx:523` 同一过期按钮，快照未进入表单。保留 Inbox 的选项点击与回焦，以及 Task 和 Automation 的日期、窄表单和取消断言。 | `tests/e2e/workflows/workbench-baseline.spec.ts:245` | Inbox 动作单测 13 通过。三类真实表单待复跑。
29 | C | main 的 `plugins/safe/src/ui/PersonalWorkspace.tsx:344` 已使用嵌套 MasterDetailPane，旧测试读取外层非 Grid 的 `gridTemplateColumns`，双端都得到 1。检查两层断点、三栏横向几何、单栏返回回焦、离场清除明文和重进掩码。 | `tests/e2e/workflows/workbench-baseline.spec.ts:434` | Safe 工作区单测 14 通过，含离场清除明文。宽窄窗与真实揭示待复跑。
30 | C | main 的 `packages/workbench/src/home/DashboardGrid.tsx:196,212` 已同时保留 RGL 尺寸占位和产品预览，`packages/workbench/src/home/dashboard.css:285` 在产品预览存在时隐藏 RGL。旧并集定位解析到两个节点。拖动时检查实际产品预览，释放后核对两者退场，保持布局、保存、重开和取消断言。 | `tests/e2e/workflows/workbench-baseline.spec.ts:598` | 看板草稿单测 5 通过。实际预览与卡片尺寸待复跑。
31 | A | 快照显示已完成初始搜索交互，停在 Inbox 的旧按钮。换用 `plugins/inbox/src/ui/InboxModule.tsx:523` 的表单入口，保留非模态键盘操作、模态阻止搜索、Esc 恢复、IME 和目的地回焦。 | `tests/e2e/workflows/workbench-baseline.spec.ts:767` | 搜索单测 10 通过。双宿主键盘待复跑。
32 | C | main 的 `plugins/homecli/src/engine/hc-host-runtime.ts:66` 同样用宿主环境执行 `--version`。原 `tests/e2e/helpers/herdr-fragment-proxy.ts:104` 在无 `HC_SOCKET` 时调用 `undefined.replace`。版本请求直接交给真实二进制，启动回执补显示错误码和消息，保留真实 Core、UTF-8 字节切分、工作区标签和终端断言。 | `tests/e2e/helpers/herdr-fragment-proxy.ts`、`tests/e2e/workflows/workbench-baseline.spec.ts:824` | 无 `HC_SOCKET` 的探针由 TypeError 转为 `hc 0.1.22`。宿主运行时单测 6 通过、1 跳过。真实事件订阅待复跑。
33 | C | main 的 `plugins/homecli/src/ui/HomecliModule.tsx:1519` 已在无打开标签时显示空态，Electron 试图点击尚不存在的空分栏按钮，Web 依赖前者创建会话和输入，随后找不到末行。各端用工具栏创建真实终端，按启动回执选原分栏后拖动。Web 测试窗口留出分隔线行程，断言末行、裁剪、命中和光标。 | `tests/e2e/workflows/workbench-baseline.spec.ts:913` | HomeCLI 画布单测 6 通过。双端真实 PTY 待复跑。
34 | C | main 的 `plugins/homecli/src/ui/WorkspaceCanvas.tsx:385,410` 已将移动和左／上操作放入 Portal。缓存分栏仍挂载，只有当前标签的叶子有 `workspace-pane` 标记（:332）。Electron 无法在分栏内部定位菜单项，Web 将旧标签的两终端计入总数。改走真实菜单并仅统计当前标签。候选附件中 Electron 初始 27×78、分栏后 12×78、Web 初始 18×58 均和 stty 一致。 | `tests/e2e/workflows/workbench-baseline.spec.ts:959` | HomeCLI 画布单测 6 通过。四向移动、拖动、字号、缩放至 stty 的完整链路待复跑。
35 | C | 同 #33，`plugins/homecli/src/ui/HomecliModule.tsx:1519` 在 main 就用空标签页状态。Electron 未完成两个 Space 的预置，Web 读到零标签。各 Space 经工具栏开首个终端，再按回执定位分栏创建第二个。保留树定位、会话 ID、分栏数与刷新后布局。 | `tests/e2e/workflows/workbench-baseline.spec.ts:1188` | HomeCLI 画布单测 6 通过。跨 Space 和刷新待复跑。
36 | C（待确认） | Electron 定位不到 Claude，Web 成功。main 与候选的 `plugins/homecli/src/ui/HomecliModule.tsx:262,1319` 和 `plugins/homecli/src/ui/LaunchMenu.tsx:93` 相同。旧测试在异步工作区就绪前直接 focus 再按 Enter，禁用按钮可能未取得焦点。现在等待工具栏按钮启用、确认焦点和菜单打开后再找 Claude。日志缺少 Electron 当时的按键目标，确切原因待复跑。 | `tests/e2e/workflows/workbench-baseline.spec.ts:1256` | HomeCLI 画布单测 6 通过。Electron 键盘激活、模型选择与 argv 待复跑。

定向单测在 Node 24.22.1 下以指定 `verify.lock` 逐文件串行执行，合计 72 通过、1 跳过。改动的 5 个文件均通过 `pnpm exec oxfmt --check`，`git diff --check` 无输出。

## 需 Lead 运行的 E2E

```sh
pnpm e2e tests/e2e/a11y.spec.ts -g 'axe：顶栏搜索与快速捕获对话框'
pnpm e2e tests/e2e/knowledge/compact-cost.spec.ts -g 'H05：收件箱想法的单个可编辑实例成本'
pnpm e2e tests/e2e/workflows/acceptance.spec.ts -g 'F32：桌面和两个获邀 Web 页面切离专注卡片后由 Engine 到点结算'
pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g 'U0 快速捕获对话框的 slash 命中与层次'
pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g 'U1 Inbox、Task 和 Automation 在真实对话框中共享浮层与表单行为'
pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g 'UX16 Safe 三栏按账号取用明文，窄窗逐级返回并清理'
pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g 'UX18 看板相邻卡片拖缩与键盘调整，保存重开和取消保留布局'
pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g 'F22 顶栏搜索支持非模态键盘导航、输入法保护与焦点恢复'
pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g '普通 Herdr 事件拆分中文与 emoji 时，工作区标签和输出仍准确'
pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g 'U0 真实 PTY 分栏拖动后的末行与光标'
pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g 'UX08 实际 PTY 随分栏、视口和字号同步，末行完整可见'
pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g 'UX09 Space 树定位同一终端，标签按工作区分组且刷新保留布局'
pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g 'UX10 按需启动器支持模型搜索、键盘返回和窄窗启动'
```

## 待验证与不确定项

- 本轮未运行 E2E、构建、打包、类型检查、lint 或 knip。以上 13 个 E2E 需在新候选上复跑。
- #36 如果 Electron 通过新增的焦点与开菜单断言后仍找不到 Claude，需核对启动菜单快照及 `homecli.runtime.catalog.detect` 响应。
- 原候选未保存这些失败的截图，无法核对当时画面。

### Modern Web Guidance

- **`color`** 我沿用主题的正文前景和选中底色，使选中标题达到普通文本阈值（“Maintain 4.5:1 for normal text”）。覆盖现有八种明暗配色。

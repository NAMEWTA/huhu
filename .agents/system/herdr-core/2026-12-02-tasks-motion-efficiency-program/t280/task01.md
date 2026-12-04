# Task: Stage 1 候选全量 E2E 失败归因与修复 · workbench-baseline

- **终端**：`t280`；**报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t280/report01.md`（写完整临时稿后以不覆盖方式发布；内容见「输出」）。
- **工作目录**：`/home/wta/projects/huhu-program-work`（分支 `feat/tasks-motion-efficiency`，HEAD `214c808b9e87ead2aeceba67417a7b069af11243`）。另有两个 worker 在同一工作目录并行修其他失败，只改与你的失败相关的文件；不要 git commit、stash、reset、checkout，不要改别人正在改的文件。若必须改公共文件（如共享 E2E helper），在报告中写明。
- **基线对照**：main = `662f6b8f`。本分支相对 main 的全部改动：`git diff 662f6b8f..HEAD`。阶段一需求见 `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/` 与 `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/`（spec.md、design.md、prototype-review.md、确认原型 prototype/），批次约束见 `.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md`。

## 输入
候选 `214c808b9e87ead2aeceba67417a7b069af11243` 在验收检出 `/home/wta/projects/huhu/.agents/dev/worktree/huhu-s1` 跑了全量 Playwright（1 worker）。日志：`/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/e2e.log`（按编号「  N) tests/e2e/...」找失败块）；每个失败的 error-context.md、截图、trace.zip 在 `/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/tr-e2e/<测试目录>/`（可用 `pnpm exec playwright show-trace` 之外的方式读取，例如 unzip trace.zip 查看 *.trace / 资源）。

你负责的失败（编号对应 e2e.log）：

1) tests/e2e/a11y.spec.ts:48:1 › axe：顶栏搜索与快速捕获对话框 ───────────────────────────────────────────
    Error: expect(received).toEqual(expected) // deep equality - Expected - 1
    tests/e2e/a11y.spec.ts:54
2) tests/e2e/knowledge/compact-cost.spec.ts:74:3 › H05：收件箱想法的单个可编辑实例成本 ──────────────────────
    Error: expect(locator).toBeVisible() failed Locator: getByRole('button', { name: '快速捕获', exact: true })
    tests/e2e/knowledge/compact-cost.spec.ts:79
16) tests/e2e/workflows/acceptance.spec.ts:1960:1 › F32：桌面和两个获邀 Web 页面切离专注卡片后由 Engine 到点结算 ───
    Error: expect(locator).toHaveCount(expected) failed Locator: getByTestId('card-focus')
    tests/e2e/workflows/acceptance.spec.ts:1986
27) tests/e2e/workflows/workbench-baseline.spec.ts:218:1 › U0 快速捕获对话框的 slash 命中与层次 ───────────
    Error Context: test-results/workflows-workbench-baseline-U0-快速捕获对话框的-slash-命中与层次/error-context.md 
    
28) tests/e2e/workflows/workbench-baseline.spec.ts:247:1 › U1 Inbox、Task 和 Automation 在真实对话框中共
    Error Context: test-results/workflows-workbench-baseli-89b93-Automation-在真实对话框中共享浮层与表单行为/error-context.md 
    
29) tests/e2e/workflows/workbench-baseline.spec.ts:436:1 › UX16 Safe 三栏按账号取用明文，窄窗逐级返回并清理 ─────
    Error: electron: expect(received).toBe(expected) // Object.is equality Expected: 3
    tests/e2e/workflows/workbench-baseline.spec.ts:441
30) tests/e2e/workflows/workbench-baseline.spec.ts:583:1 › UX18 看板相邻卡片拖缩与键盘调整，保存重开和取消保留布局 ────
    Error: electron: expect(locator).toBeVisible() failed Locator: getByTestId('home-dashboard').locator('.hu-dashboard-drop-preview, .placeholder-resizing')
    tests/e2e/workflows/workbench-baseline.spec.ts:584
31) tests/e2e/workflows/workbench-baseline.spec.ts:750:1 › F22 顶栏搜索支持非模态键盘导航、输入法保护与焦点恢复 ──────
    Error Context: test-results/workflows-workbench-baseline-F22-顶栏搜索支持非模态键盘导航、输入法保护与焦点恢复/error-context.md 
    
32) tests/e2e/workflows/workbench-baseline.spec.ts:840:1 › 普通 Herdr 事件拆分中文与 emoji 时，工作区标签和输出仍准
    Error: electron: expect(received).toMatchObject(expected) - Expected - 7
    tests/e2e/workflows/workbench-baseline.spec.ts:846
33) tests/e2e/workflows/workbench-baseline.spec.ts:889:1 › U0 真实 PTY 分栏拖动后的末行与光标 ─────────────
    Error: electron: locator.click: Timeout 30000ms exceeded. Call log: - waiting for getByTestId('workspace-pane-launch')
    tests/e2e/workflows/workbench-baseline.spec.ts:892
34) tests/e2e/workflows/workbench-baseline.spec.ts:930:1 › UX08 实际 PTY 随分栏、视口和字号同步，末行完整可见 ────
    Error: electron: locator.click: Timeout 30000ms exceeded. Call log: - waiting for getByTestId('workspace-pane').and(locator('[data-pane-id="pane-a13c5c02-56cd-40c1-9a0a-a747ce9dc34c"][data-session-id="sess-mx6nk62evlxc"]')).getByTestId('workspace-pane-move')
    tests/e2e/workflows/workbench-baseline.spec.ts:933
35) tests/e2e/workflows/workbench-baseline.spec.ts:1152:1 › UX09 Space 树定位同一终端，标签按工作区分组且刷新保留布局
    Error: electron: locator.click: Timeout 30000ms exceeded. Call log: - waiting for getByTestId('workspace-pane-launch').first()
    tests/e2e/workflows/workbench-baseline.spec.ts:1156
36) tests/e2e/workflows/workbench-baseline.spec.ts:1222:1 › UX10 按需启动器支持模型搜索、键盘返回和窄窗启动 ───────
    Error: electron: expect(locator).toBeEnabled() failed Locator: getByRole('dialog', { name: '启动 Agent' }).getByTestId('launch-agent').filter({ hasText: 'Claude Code' })
    tests/e2e/workflows/workbench-baseline.spec.ts:1239

## 要求
对每一项：
1. 读失败块、error-context.md（页面可访问性快照）、截图与相关测试代码，结合 `git diff 662f6b8f..HEAD` 中相关产品改动，判定根因属于：
   - **A 断言过期**：阶段一按规格/确认原型有意改变了界面或流程，测试仍按旧界面写 → 更新测试，使其覆盖新行为且不降低原测试的验证强度（不删断言了事，改为新界面中的等价断言）。
   - **B 产品回归**：本分支改动破坏了原本应保留的行为 → 修产品代码（前端改动先按 `.agents/skills/zh-modern-web-guidance/SKILL.md` 的 search/retrieve 流程核对），保持与规格和原型一致。
   - **C 与本分支无关**（环境、外部网络、Herdr Core 版本、已有缺陷、偶发）→ 给出证据：相关代码在 main 与本分支是否相同、失败点是否只依赖环境；能稳妥修复的已有测试缺陷可以修，但要说明。
2. 遵守根 AGENTS.md：不做兼容层；**不运行 E2E、构建、打包、全仓类型检查、lint、knip**。可以运行定向单测，每次一个文件，并且必须加锁：`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`（在仓库根运行）。可以运行受影响单包的 `pnpm --filter <包> run typecheck`（同样加 flock）。
3. 改动后自查格式：`pnpm exec oxfmt --check <改动文件>`（不合格用 `pnpm exec oxfmt <文件>` 修）。

## 输出
报告 `report01.md`：
- 每项失败一行：编号｜分类 A/B/C｜根因（具体到文件:行）｜改动文件｜验证（运行过的单测及结果）。
- 「需 Lead 运行的 E2E」：列出 spec 路径与 `-g` 用例名，Lead 会在构建后串行运行。
- 未完成或不确定的项单列。
完成后在终端输出一行 `DONE t280`。

# Task: Stage 1 候选全量 E2E 失败归因与修复 · ssh-tasks-misc

- **终端**：`t27z`；**报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27z/report01.md`（写完整临时稿后以不覆盖方式发布；内容见「输出」）。
- **工作目录**：`/home/wta/projects/huhu-program-work`（分支 `feat/tasks-motion-efficiency`，HEAD `214c808b9e87ead2aeceba67417a7b069af11243`）。另有两个 worker 在同一工作目录并行修其他失败，只改与你的失败相关的文件；不要 git commit、stash、reset、checkout，不要改别人正在改的文件。若必须改公共文件（如共享 E2E helper），在报告中写明。
- **基线对照**：main = `662f6b8f`。本分支相对 main 的全部改动：`git diff 662f6b8f..HEAD`。阶段一需求见 `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/` 与 `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/`（spec.md、design.md、prototype-review.md、确认原型 prototype/），批次约束见 `.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md`。

## 输入
候选 `214c808b9e87ead2aeceba67417a7b069af11243` 在验收检出 `/home/wta/projects/huhu/.agents/dev/worktree/huhu-s1` 跑了全量 Playwright（1 worker）。日志：`/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/e2e.log`（按编号「  N) tests/e2e/...」找失败块）；每个失败的 error-context.md、截图、trace.zip 在 `/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/tr-e2e/<测试目录>/`（可用 `pnpm exec playwright show-trace` 之外的方式读取，例如 unzip trace.zip 查看 *.trace / 资源）。

你负责的失败（编号对应 e2e.log）：

8) tests/e2e/perf.spec.ts:207:1 › 任务列表 1,000 行滚动：没有超过 50 ms 的长任务 ────────────────────────────
    Error: expect(locator).toBeFocused() failed Locator: getByTestId('task-list').getByTestId('task-row').nth(40).getByTestId('task-status')
    tests/e2e/perf.spec.ts:286
9) tests/e2e/perf.spec.ts:766:1 › scale-vault（10,000 篇笔记 / 1,000 任务 / 1,000 档案）：打开到文件树可用 ≤ 6 
    Error: Cannot read properties of undefined (reading 'length') at ../../plugins/tasks/src/engine/service.ts:370
    tests/e2e/perf.spec.ts:771
10) tests/e2e/ssh/host-records.spec.ts:49:1 › A01 SSH 主机目录在桌面和 Web 按账号标签筛选，网格保留选区并移动所选 ───────
    Error: expect(locator).toHaveAttribute(expected) failed Locator: getByRole('region', { name: 'SSH 主机目录' }).getByRole('list', { name: '主机', exact: true })
    tests/e2e/ssh/host-records.spec.ts:74
11) tests/e2e/ssh/host-records.spec.ts:117:1 › A01 SSH 目录右键保留选区，手动排序与部分删除可回读 ─────────────────
    Error: expect(locator).toBeEnabled() failed Locator: getByRole('dialog', { name: 'Gamma的操作' }).getByRole('button', { name: '编辑', exact: true })
    tests/e2e/ssh/host-records.spec.ts:141
12) tests/e2e/ssh/management-grants.spec.ts:5:1 › SSH 网关按 MCP 凭据授予到期管理权、拒绝过期草稿并支持撤销恢复 ────────
    Error: expect(locator).toContainText(expected) failed Locator: getByRole('region', { name: 'Vault SSH 配置管理权' }).getByRole('row').filter({ hasText: '管理授权测试' })
    tests/e2e/ssh/management-grants.spec.ts:31
13) tests/e2e/ssh/settings.spec.ts:102:1 › H10.2 非预期断线显示下一次重连并允许取消 ───────────────────────────
    Error: expect(locator).toBeVisible() failed Locator: getByTestId('ssh-module').getByText(/第 2 \/ 3 次重试安排在/)
    tests/e2e/ssh/settings.spec.ts:148
14) tests/e2e/ssh/settings.spec.ts:161:1 › H10.1 保存并排序跨行终端高亮规则，命令补全和锁定工具栏仍可用 ─────────────────
    TimeoutError: locator.click: Timeout 30000ms exceeded. Call log: - waiting for getByTestId('ssh-settings').getByRole('group', { name: '规则 3', exact: true }).getByRole('button', { name: '删除' })
    tests/e2e/ssh/settings.spec.ts:249
15) tests/e2e/ssh/trust.spec.ts:441:1 › SSH 首次指纹可重新打开，拒绝与仅本次信任均不写记录 ──────────────────────────
    Error: expect(locator).toBeVisible() failed Locator: getByTestId('hostkey-dialog')
    tests/e2e/ssh/trust.spec.ts:469
19) tests/e2e/workflows/automation-center.spec.ts:961:1 › 任务月历选日创建和统一提醒 ──────────────────────
    Error: expect(locator).toHaveText(expected) failed Locator: locator('.tasks-views > [data-layer="active"]').getByTestId('calendar-day').locator('[data-task-id="task-mx6mderlweeb"]').locator('[data-calendar-mark]')
    tests/e2e/workflows/automation-center.spec.ts:990
20) tests/e2e/workflows/mcp-aggregation.spec.ts:919:1 › P4 桌面来源页面完成回环 OAuth 登录并注销 ────────────
    Error: expect(locator).toContainText(expected) failed Locator: getByTestId('gateway-mcp-sources').getByTestId('mcp-source-detail')
    tests/e2e/workflows/mcp-aggregation.spec.ts:955
21) tests/e2e/workflows/ssh-workspaces.spec.ts:997:1 › H6.3 远端编辑保持权限和文本格式，版本冲突保留两份内容 ─────────
    TimeoutError: locator.click: Timeout 30000ms exceeded. Call log: - waiting for getByRole('dialog', { name: '编辑远端文本' }).getByRole('button', { name: '跳到行' })
    tests/e2e/workflows/ssh-workspaces.spec.ts:1046
26) tests/e2e/workflows/window-chrome-select.spec.ts:142:1 › P01 选择框中线、月年导航与原生回退 ─────────────
    TimeoutError: locator.click: Timeout 30000ms exceeded. Call log: - waiting for getByTestId('task-editor').getByRole('button', { name: '放弃修改', exact: true })
    tests/e2e/workflows/window-chrome-select.spec.ts:204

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
完成后在终端输出一行 `DONE t27z`。

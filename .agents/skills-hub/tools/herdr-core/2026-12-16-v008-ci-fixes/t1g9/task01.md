# Task 01 — 自动化时间/Cron 单测（17 条）与 SSH 窄屏焦点/动态分屏单测（3 条）修复

## 身份与路径
- **共享根**：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-v008-ci-fixes`
- **终端地址**：`t1g9`（`codex-fix-automations-ssh`）
- **代码工作目录**：`D:\Document\code\huhu`
- **回执报告路径**：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-v008-ci-fixes\t1g9\report01.md`
- **基线提交**：`ae4487b8f66fe8e6bdb9b00fe936742b9646987a`

## 背景与真实 CI 失败证据
三平台 CI（Linux `49776432636`、Windows/macOS `49776420520`）中以下 4 份测试失败：

### 1. `plugins/automations/test/cron-presets.test.ts`（15 条失败）
- 实际：`describeCron("*/5 * * * *", "Asia/Taipei")` 返回 `"每 5 分钟"`；旧测试期望 `"每 5 分钟（Asia/Taipei）"`。
- 背景：票 05/15 按 `spec.md` 与截图 S02 明确要求**全局时区不在每个计划/规则行重复拼写 `（Asia/Taipei）`**。
- 要求：先核对 `plugins/automations/src/shared/schedule-summary.ts` 与 `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/spec.md`、`tasks/05-reminders.md`、`tasks/15-automation.md`，确认实现符合规格后更新 `cron-presets.test.ts` 断言（同时保留验证 `describeCron(expr, zone)` 不会拼出时区后缀且 `nextRuns` 跨夏令时/业务时区日程计算不变）。

### 2. `plugins/automations/test/runs-panel.test.tsx`（2 条失败）
- 失败 1：`运行列表按工作台全局时区显示开始时间，不用浏览器时区`
  - 实际：`12月1日 12:05`（由 `@huhu/ui/vault-time` `formatVaultInstant` 格式化）；旧测试期望 `2026/12/1 12:05:00 (GMT+8)`。
- 失败 2：`全局时区未取得时不显示任何本地换算的时间`
  - 实际：`时间暂不可用`；旧测试期望 `—`。
- 要求：核对 `packages/ui/src/vault-time.ts`、`plugins/automations/src/ui/RunsPanel.tsx` 与 `spec.md`（票 01/15），确认 `formatVaultInstant` 的输出格式与缺失时区文案（`"时间暂不可用"`，严禁回退浏览器本地换算）完全符合规格后，同步更新 `runs-panel.test.tsx`（仍须同时验证 `Asia/Taipei` 与 `America/New_York` 两个业务时区显示不同结果，以及 `zone = null` 时只展示 `"时间暂不可用"` 且不含任何换算日期/时间）。

### 3. `plugins/ssh/test/host-sidebar.test.tsx`（2 条失败）
- 失败用例：`SSH 窄屏返回保留目录节点与同组焦点，即使邻项移动：false / true`
- 报错：`TypeError: Cannot read properties of undefined (reading 'focus')` at `host-sidebar.test.tsx:160`（由第 172 行 `await click(byText("主机目录"))` 触发）。
- 背景：票 14 在 `plugins/ssh/src/ui/SshModule.tsx:754` 将顶栏「主机目录」按钮压缩为 `IconBtn`，使用 `label={narrow ? "主机目录" : ...}`（即 `aria-label="主机目录"` 而非纯文本子节点），因此测试辅助函数 `byText`（仅查 `node.textContent?.trim()`）返回了 `undefined`。
- 要求：核对 `SshModule.tsx` 在窄屏下该按钮确实具备无障碍名称（`aria-label="主机目录"`）且点击能正常打开窄屏主机目录抽屉、返回后保留滚动位置与同组焦点；修正 `host-sidebar.test.tsx` 的按钮查询方式（兼容 `aria-label` 与 `textContent`）并跑通两条用例。

### 4. `plugins/ssh/test/public-resources.engine.test.ts:214`（Linux & macOS CI 超时失败）
- 失败用例：`workbench dynamic split gives the new SSH host its own trust prompt`
- 报错：`Error: Test timed out in 5000ms.`
- 要求：
  1. 先排查是否存在真实逻辑卡顿或竞态（检查 `fixture()`、两台本地回环 SSH 服务、`ssh.workspace.runs.start`、`ssh.workspace.runs.changeLayout`、`expect.poll` 默认间隔与超时）；
  2. 对照同文件中其他引擎集成测试的超时设置（查看它们是否普遍传了 `15_000` / `20_000` / `30_000`ms）；
  3. 若有产品/夹具慢点则一并优化，并给该重型引擎集成测试设置合理的显式超时（避免 5s 默认超时在 CI 高负载下误杀）。

## 严格写入边界（不得越界修改）
- 允许修改：
  - `plugins/automations/test/cron-presets.test.ts`
  - `plugins/automations/test/runs-panel.test.tsx`
  - `plugins/automations/src/shared/schedule-summary.ts`（仅当发现与规格不符的真实缺陷时）
  - `plugins/automations/src/ui/RunsPanel.tsx`（仅当发现与规格不符的真实缺陷时）
  - `plugins/ssh/test/host-sidebar.test.tsx`
  - `plugins/ssh/test/public-resources.engine.test.ts`
  - `plugins/ssh/src/ui/SshModule.tsx`（仅当无障碍或焦点逻辑确有缺陷时）
- **禁止修改**其他包或测试文件。
- **禁止** `git commit`、**禁止**运行全量 `pnpm test`、`pnpm e2e`、`pnpm build`、`pnpm typecheck`、`pnpm lint`、`pnpm knip`。

## 验证要求（每次仅运行一个单测文件）
串行逐个执行以下 4 个定向单测并记录实际耗时与通过/跳过数：
1. `pnpm exec vitest run plugins/automations/test/cron-presets.test.ts`
2. `pnpm exec vitest run plugins/automations/test/runs-panel.test.tsx`
3. `pnpm exec vitest run plugins/ssh/test/host-sidebar.test.tsx`
4. `pnpm exec vitest run plugins/ssh/test/public-resources.engine.test.ts`
（若 PowerShell 直接调用 `pnpm` 找不到，可临时将 `D:\.pnpm-store\v11\links\@\pnpm\12.10.1\552f2f898709db023ca2b64c6f13799915484ef190c708ff3cd97b2d81eddc7d\node_modules\@pnpm\exe.win32-x64` 加入 `$env:PATH`。）

## 交付与回执
完成后写入完整报告到 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-v008-ci-fixes\t1g9\report01.md`，注明每项根因、修改文件和 4 个定向单测的实际结果。

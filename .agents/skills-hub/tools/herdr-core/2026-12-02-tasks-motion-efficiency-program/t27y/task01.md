# Task: Stage 1 候选全量 E2E 失败归因与修复 · knowledge-viewers

- **终端**：`t27y`；**报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27y/report01.md`（写完整临时稿后以不覆盖方式发布；内容见「输出」）。
- **工作目录**：`/home/wta/projects/huhu-program-work`（分支 `feat/tasks-motion-efficiency`，HEAD `214c808b9e87ead2aeceba67417a7b069af11243`）。另有两个 worker 在同一工作目录并行修其他失败，只改与你的失败相关的文件；不要 git commit、stash、reset、checkout，不要改别人正在改的文件。若必须改公共文件（如共享 E2E helper），在报告中写明。
- **基线对照**：main = `662f6b8f`。本分支相对 main 的全部改动：`git diff 662f6b8f..HEAD`。阶段一需求见 `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/` 与 `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/`（spec.md、design.md、prototype-review.md、确认原型 prototype/），批次约束见 `.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md`。

## 输入
候选 `214c808b9e87ead2aeceba67417a7b069af11243` 在验收检出 `/home/wta/projects/huhu/.agents/dev/worktree/huhu-s1` 跑了全量 Playwright（1 worker）。日志：`/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/e2e.log`（按编号「  N) tests/e2e/...」找失败块）；每个失败的 error-context.md、截图、trace.zip 在 `/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/tr-e2e/<测试目录>/`（可用 `pnpm exec playwright show-trace` 之外的方式读取，例如 unzip trace.zip 查看 *.trace / 资源）。

你负责的失败（编号对应 e2e.log）：

3) tests/e2e/knowledge/hybrid-search.spec.ts:14:1 › M06 真实桌面向量召回限定作用域，来源修订变更后立即排除旧命中 ────────
    Error: expect(received).toMatchObject(expected) - Expected - 1
    tests/e2e/knowledge/hybrid-search.spec.ts:76
4) tests/e2e/knowledge/layout-tab-menu.spec.ts:243:1 › U01 1280×800 的 125% 缩放宽表单双栏、必填项与底栏可达 ─
    Error: locator.evaluate: TypeError: Cannot read properties of null (reading 'getBoundingClientRect') at eval (eval at evaluate (:370:30), <anonymous>:3:57) at UtilityScript.evaluate (<anonymous>:372:16)
    tests/e2e/knowledge/layout-tab-menu.spec.ts:272
5) tests/e2e/knowledge/remembered-passages.spec.ts:8:1 › M11 已记住原句在重开后高亮，来源侧栏可反查记忆并提示选区失效 ───
    Error: expect(locator).toBeVisible() failed Locator: getByRole('complementary', { name: '记忆详情' }).getByRole('heading', { name: '发布准备检查' })
    tests/e2e/knowledge/remembered-passages.spec.ts:31
6) tests/e2e/knowledge/skill-review.spec.ts:8:1 › M10 工作台审核固定技能 hash，修改工作副本与撤证有可见状态 ─────────
    Error: expect(locator).toBeVisible() failed Locator: getByTestId('knowledge-memory').getByRole('complementary', { name: '技能审核详情' }).getByRole('heading', { name: '本地检查' })
    tests/e2e/knowledge/skill-review.spec.ts:34
7) tests/e2e/knowledge/theme-ok-tokens.spec.ts:145:1 › OP-D05：加载 OK 样式保持根变量，并在编辑器和浮层隔离控件重置 ──
    Error: expect(received).toEqual(expected) // deep equality - Expected - 5
    tests/e2e/knowledge/theme-ok-tokens.spec.ts:163
17) tests/e2e/workflows/acceptance.spec.ts:2241:1 › 知识库查看器：文本 / JSON（带语法诊断）/ 图片 / SVG 直接查看，二进制
    TimeoutError: locator.click: Timeout 30000ms exceeded. Call log: - waiting for locator('[data-testid="notes-resource-tree"] [data-item-path]').filter({ hasText: '矢量' })
    tests/e2e/workflows/acceptance.spec.ts:2261
18) tests/e2e/workflows/archives-tabs.spec.ts:315:1 › E05 档案附件使用统一查看器，笔记 @ 引用与档案反链使用真实相对路径 ───
    TimeoutError: locator.click: Timeout 30000ms exceeded. Call log: - waiting for locator('[data-tab-kind="archive-record"]').getByTestId('document-tab')
    tests/e2e/workflows/archives-tabs.spec.ts:344
22) tests/e2e/workflows/vault-commit.spec.ts:103:1 › F04 获邀 Web 在系统拒收后可取消，按同一修订确认才永久删除 ───────
    Error: expect(locator).toContainText(expected) failed Locator: getByTestId('notes-delete-dialog')
    tests/e2e/workflows/vault-commit.spec.ts:104
23) tests/e2e/workflows/viewers.spec.ts:613:1 › F06：树、标签、引用、搜索与详情使用同一组本地图形 ───────────────────
    Error: expect(locator).toHaveAttribute(expected) failed Locator: getByTestId('command-palette').getByTestId('palette-item').filter({ hasText: '图标手册.pdf' }).locator('[data-file-icon]')
    tests/e2e/workflows/viewers.spec.ts:654
24) tests/e2e/workflows/viewers.spec.ts:677:1 › 图片查看器：折叠头图保留返回，返回图片目录恢复缩略图焦点，两张图轮流打开不串图，超限图有稳定
    TimeoutError: locator.click: Timeout 30000ms exceeded. Call log: - waiting for locator('[data-testid="notes-resource-tree"] [data-item-path]').filter({ hasText: '乙' })
    tests/e2e/workflows/viewers.spec.ts:739
25) tests/e2e/workflows/viewers.spec.ts:759:1 › F10（查看器部分）：反复打开 / 关闭 PDF 与 HTML，DOM 里的 pdfView
    TimeoutError: locator.click: Timeout 30000ms exceeded. Call log: - waiting for locator('[data-testid="notes-resource-tree"] [data-item-path]').filter({ hasText: '无扩展名' })
    tests/e2e/workflows/viewers.spec.ts:782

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
完成后在终端输出一行 `DONE t27y`。

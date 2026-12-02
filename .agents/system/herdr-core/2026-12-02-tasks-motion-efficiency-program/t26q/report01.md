# Task 01 阶段一 E2E 交付

- 分支为 `main`，基线为 `b588a558`，提交为 `8330e11dbba2f95ea5d938b1a51f5a5429173656`。
- 精确提交 15 个 `tests/e2e/` 文件。新增 workflow spec 已被 `knip.json` 的 `tests/e2e/workflows/*.spec.ts` 覆盖。
- 交付状态为脚本与静态核查完成。实机 E2E、预算和截图验收待 Lead 执行。

## 已交付

- 逐一核查 `tests/e2e/` 中的搜索、Tasks、提醒和抽屉入口。同步顶栏搜索的非模态键盘行为、Windows 原生 titlebar 命中、Tasks 两态完成历史、阻塞项可见性、月历、任务编辑及键盘选择。旧看板状态用例保留 ACC-TK-11 编号，改用勾选与重开。
- `nx10` 用真实 CLI 子进程、MCP 与桌面回读同一分类待办 ID，核对 Inbox 转换、前置解锁、自动化预览、提醒 `planId`、激活 ID 和受控 Codex 的 `dispatchId`、`runId`、`receiptId`。收到结果时断言任务仍为打开状态，人工勾选后核对完成历史及 Vault 文件。
- 组合用例核对窄屏 200 ms 双层淡入淡出、Agent 详情推入及返回焦点和滚动、居中筛选的取消与应用、跨夹依赖删除的预览和回执、真实回收站夹具及 Inbox 即时入列。当前实现将筛选放在「接下来」，用例完成历史往返后进入该页操作。Inbox 转换对话框没有分类控件，两条用例通过真实 `inbox.convert` 的 `fields.folderId` 提交分类，在打开的 Tasks 页核对转换结果。
- `mo11` 在 Electron 与独立 Chromium Web 分别采样 3 条和 1,000 条 Inbox 夹具。五条旅程各预热一次、测量 20 次，并核对系统减少动效终态。采集可信指针输入至首步可见反馈的 P50/P95、逐操作转场慢帧占比、渲染主线程与采样窗重叠的超过 50 ms 任务。保留截图 trace 及逐旅程 trace 供定位因果。运行后生成 `temp/dev/stage1-motion-perf/metrics.json`。

## 静态验证

- 改动文件的 `oxfmt --check`、`oxlint -c oxlint.json`、全仓 `pnpm knip` 和 `git diff --cached --check` 均通过。静态命令通过 `temp/dev/verify.lock` 串行运行。
- 仓库根目录没有 `tsconfig.json`。用 `tsconfig.base.json` 派生临时严格配置检查 E2E，15 个改动文件 **0 条诊断**，全目录扫描相对基线 **0 条新增诊断**。全目录结果仍有 66 条既有诊断，基线为 73 条。日志在 `temp/dev/t26q-static/`。
- 工作区 21 个应用、共享包及插件的串行类型检查 已执行，8 个包因既有类型错误返回失败。错误包括基线已有的 `plugins/notes/src/engine/knowledge/jobs.ts` 状态索引类型诊断。详情见 `temp/dev/t26q-static/workspace-typecheck.log`。

## Lead 串行执行清单

下列命令在同一候选上逐项执行。以已构建的桌面目录、CLI bundle、Chromium 和隔离的受控 Codex/Core 为输入。

```bash
HUHU_CODEX_DISPATCH_BIN="$pinned_codex" HUHU_HOMECLI_HC_BIN="$core_bin" pnpm e2e tests/e2e/workflows/task-journey.spec.ts -g '^CLI 创建到派发回执与人工完成$'
pnpm e2e tests/e2e/workflows/tasks-motion-combo.spec.ts -g '^阶段一组合：Tasks 窄屏转场、筛选、跨夹删除收行与 Inbox 即时入列$'
pnpm e2e tests/e2e/perf.spec.ts -g '^mo11 交互动效首反馈 P95、慢帧占比与长任务预算$'

pnpm e2e tests/e2e/a11y.spec.ts -g 'axe：顶栏搜索|键盘：不碰鼠标'
pnpm e2e tests/e2e/knowledge/editor-link-shortcut.spec.ts
pnpm e2e tests/e2e/knowledge/compact-submit.spec.ts
pnpm e2e tests/e2e/shell.spec.ts -g '任务：新建、改状态|任务界面：|08 展开搜索|08 Notes 编辑态'
pnpm e2e tests/e2e/perf.spec.ts -g '任务列表 1,000 行滚动'
pnpm e2e tests/e2e/workflows/acceptance.spec.ts -g 'ACC-TK-11|F28：|桌面和 Web 按命中身份'
HUHU_U0_DESKTOP_APP="$desktop_app" pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g 'U1 Inbox、Task|F22 顶栏搜索'
HUHU_U09_DESKTOP_APP="$desktop_app" pnpm e2e tests/e2e/workflows/ux-matrix.spec.ts -g '任务与共享日期'
```

在 Windows 候选执行 `pnpm e2e tests/e2e/window-chrome.spec.ts`。在 Linux 干净验收检出，用候选安装包包装器执行外部 CLI/MCP 联验。

```bash
scripts/accept-linux-candidate.sh tools-web "$appimage" "$appimage_sha256" "$candidate_sha" "$pinned_codex"
scripts/accept-linux-candidate.sh external-agent "$appimage" "$appimage_sha256" "$candidate_sha" "$pinned_codex"
```

nx10 默认读取 `apps/cli/dist/cli.mjs`，也支持 `HUHU_CLI_TEST_BUNDLE` 指向已构建的候选 CLI。mo11 使用当前检出构建的 Electron 应用和 Playwright Chromium，预算假设 60 Hz。Lead 实机执行后再读取指标与 trace。

## 未运行

Playwright E2E、性能采样、视觉对照、应用构建、打包及全量 Vitest 均未执行。

## Lead 验收

- 2026-12-02 20:08 Lead 核对：`8330e11d` 已精确提交 15 个 E2E 文件，格式/lint/knip 与 E2E 类型检查 0 新增错误。已回收 `t26q`，立即修复 `workspace-typecheck.log` 中 `jobs.ts` 类型诊断，随后重跑全仓 `typecheck`、`build` 并进入 Stage 1 全量 Linux Playwright E2E + 打包 + 视觉截图验收。

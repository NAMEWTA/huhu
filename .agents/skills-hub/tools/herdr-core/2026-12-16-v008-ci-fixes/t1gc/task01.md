# Task 01 — 独立 Diff 审查（v0.0.8 CI 修复合集）

## 身份与路径
- **共享根**：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-v008-ci-fixes`
- **终端地址**：`t1gc`（`codex-review-v008-fixes`，独立只读审查员）
- **代码工作目录**：`D:\Document\code\huhu`
- **回执报告路径**：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-v008-ci-fixes\t1gc\report01.md`
- **基线提交**：`ae4487b8f66fe8e6bdb9b00fe936742b9646987a`

## 角色边界（只读审查）
- **禁止修改任何仓库业务代码或测试文件**，禁止运行 `vitest` / `pnpm test` / `pnpm build` / `pnpm e2e` / `git commit`。
- 你只需写入审查报告文件 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-v008-ci-fixes\t1gc\report01.md`。

## 审查范围
使用 `git diff` 逐行核对当前工作区全部 21 份未提交改动，并结合以下文档核验：
- `.agents/skills-hub/tools/herdr-core/2026-12-16-v008-ci-fixes/t1g7/report01.md`
- `.agents/skills-hub/tools/herdr-core/2026-12-16-v008-ci-fixes/t1g8/report01.md`
- `.agents/skills-hub/tools/herdr-core/2026-12-16-v008-ci-fixes/t1g9/report01.md`
- `.agents/skills-hub/tools/herdr-core/2026-12-16-v008-ci-fixes/t1gb/report01.md`
- `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/evidence.md`
- `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/retrospective.md`
- `.agents/skills-hub/dev/notes/errors/release-and-acceptance-pitfalls.md#dispatch-checks`

## 重点核对清单
1. **Linux / macOS 跨平台正确性（`t1g7` 改动）**：
   - 仔细核对 `claude-dispatch.{ts,cjs}`、`pi-dispatch.{ts,cjs}`、`agy-dispatch.{ts,cjs}` 中 `stamp()`（`0o002n` 与 symlink `realpathSync`）、`privateDirectory()` / `isolatedDirectories()`（macOS `/var -> /private/var`、Linux `/tmp`）、Unix socket 路径（<= 103 UTF-8 字节、`/tmp` 短目录回退、`0600` 权限与退出清理）在真实 Linux `ubuntu-22.04`（`umask 0002`）和 `macos-26` 上是否会出现任何新的失败、路径不匹配、权限报错、TOCTOU 漏检或清理失败。
   - 特别检查 3 个 `*-dispatch.test.ts` 里新增的 POSIX 权限/符号链接/socket 测试用例在 Linux 与 macOS 上会不会误挂！（例如 Linux `umask 0002` 下测试里自己新建的文件权限、macOS `/var/folders/...` 与 `/private/var/folders/...` 规范化、或 `chmodSync` 测试断言是否精确匹配错误码！）
   - 核对 `knip.json` 是否覆盖全部 4 份 helper 脚本且语法有效。
2. **包内 E2E #5 与受控原因码（`t1g8` 改动）**：
   - 追踪 `tests/e2e/packaged/packaged.spec.ts:307–394` 完整路径：当 `codex` 配为 `{ command: process.execPath, args: ["--help"] }` 时，`homecli.workspaces.targets` → `agent-dispatch-executor.ts` → `tasks/src/engine/dispatch.ts` → `tasks.dispatch.list` 是否确定产出 `state: "blocked", reason: "target_unsupported"`，且 `packaged.spec.ts:362–394` 全部下游 UI 文案与选择器（包括运行抽屉中的提示）均能匹配！
   - 核对 `agent-dispatch-executor.ts` 新增的 `Unsupported` 集合是否误把本应可重试/暂时不可用的原因划为永久不支持，或遗漏了应归为 `unsupported` 的原因码。
   - 核对 `apps/engine/test/task-dispatch.live.test.ts` 在无 CLI 的 Linux/macOS/Windows CI 环境下是否 100% 确定通过（特别留意假路径、Windows `.exe` vs POSIX 可执行文件、`process.execPath` 作为 AGY 命令在 Linux/macOS 上的行为是否会意外满足某些探测或触发权限报错！）。
   - 核对 `plugins/tasks/test/tasks-module.test.tsx` 的修改是否忠实匹配规格 E1/A1。
3. **自动化、SSH、Engine、Mail 测试（`t1g9`、`t1gb` 改动）**：
   - 核对 `cron-presets.test.ts`、`runs-panel.test.tsx` 是否存在时区/跨年/locale 依赖（在 Ubuntu UTC 或 macOS runner 下会否因系统默认时区或 Node ICU 差异失败？）。
   - 核对 `host-sidebar.test.tsx` 与 `public-resources.engine.test.ts`（特别是去掉两次外部主机授权的 `fixture` 改动是否仍保持原有隔离语义，且没有影响同文件其他 64 条用例）。
   - 核对 `apps/engine/test/engine.test.ts`（`占位.md/子目录` 在 Windows/Linux/macOS 三端是否均稳定返回 `INVALID_INPUT / 不是文件夹：占位.md`）与 `plugins/mail/test/tool-exposure.test.ts`（在 Linux 无桌面钥匙串、macOS 钥匙串隔离、Windows 下是否均能稳定通过）。

## 输出格式
在 `t1gc/report01.md` 中按严重度明确区分：
- **Blocking（阻塞发布/会在 CI 失败或破坏不变量的问题）** — 给出精确文件、行号、触发条件与修复建议；
- **Non-blocking（建议改进或边界提醒）**；
- **已证实通过的关键核对点与未验证项**。

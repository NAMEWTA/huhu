# task04.md A05 审查返修（关闭 S1 Blocker、S2/S3/S4/N1 Major 与 N2 Minor）

Lead 发布，发布后保留原文件。worker 按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gn`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gn`，`codex-impl-1`（`gpt-6.3-astra` `xhigh` Standard）
- 当前任务 — `task04.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task04.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report04.md`
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`（当前分支 `feat/a05-safe-master-pw-gc`，基线为上轮提交 `89dd994a5b01b3be080db8205587f365b3b37e27`）
- 接续依据 — 承接独立审查报告 `t1gq/report01.md`（`REQUEST_CHANGES`）。

## 目标与修复清单（全部关闭并补回归测试）

请逐项阅读 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gq\report01.md`，严守 K03 红线（`plugins/safe/src/engine/index.ts` 原访问判定与 reveal 前后复核绝不动摇），在 `feat/a05-safe-master-pw-gc` 上追加干净提交完整修复以下 6 项：

1. **S1（Blocker）+ N1（Major）— 解除跨实例阻塞死锁，改为非阻塞跨进程导出租约保护 GC**：
   - **修复 N1**：将 `SafeStore.enqueue` / `withSafePackageSnapshot` 的串行队列恢复为按单个 `SafeFiles` 实例（`WeakMap<SafeFiles, Promise<void>>`）隔离，严禁让只读 Engine 的导出阻塞独立写 Engine 的发布，确保既有跨插件测试 `plugins/mail/test/draft-attachments-engine.test.ts`（"只读 Engine 不能发布在独立 Safe 写入后已不连贯的整库包"）原封不动 100% 通过！
   - **修复 S1**：在 `withSafePackageSnapshot` 生命周期内（捕获 `packageFiles()` 之前登记、回调 `finally` 中释放）采用**非阻塞**双层占用保护：
     1. 同进程非阻塞引用计数 `activeExports: Map<realRoot, number>`；
     2. 跨进程活跃导出租约文件（例如在 `os.tmpdir()` 下按 `sha256(realRoot)` 分目录写入含 `{ pid, createdAt }` 的唯一 `.lease` 文件，`finally` 删除；**绝不向只读 Vault 目录写任何文件**）。
     - `collectReplaced()` 在删除任何旧 `.bin` 前检查同进程计数及跨进程租约目录：只要存在同进程活跃导出、任一存活 PID 的租约文件（`process.kill(pid, 0)` 存活或 `EPERM`），或租约目录状态不可确证，**一律保守跳过本次 GC、保留旧 `.bin` 在磁盘可读**（仅清理已确认死亡 PID 的陈旧租约）。
   - **补跨进程回归单测**：在 `plugins/safe/test/safe.test.ts` 用独立子进程（`node` 子进程）打开同一库执行 `withSafePackageSnapshot` 并在快照选定后暂停，父进程发布新代后断言：① 旧 `.bin` 仍在磁盘且子进程可读（无 `ENOENT`）；② 导出收尾释放租约后，后续发布无活跃导出时可正常回收孤儿对象。
2. **S2（Major）— 已判定认证失败的清单拒绝进入备份快照**：
   - 当 `authenticateManifest` / `Safe` 判定某清单文件认证失败（`damagedManifest`）时，在模块级以 `(realRoot, manifestBytesSha256)` 登记该已知损坏清单指纹。
   - `SafeStore.collectCurrentFiles`（供 `withSafePackageSnapshot` 与 `safeGitSnapshots` 共用）读取 `manifest.json` 后核对是否命中已知认证失败指纹，命中即抛出 `corruptStore(MANIFEST)` 拒绝快照与导出；未曾认证失败的正常锁定库仍可正常备份。
   - 补回归单测：篡改空库清单 `revision` 并重算校验和（保留旧认证字段）→ 解锁失败进入损坏态 → 调用 `withSafePackageSnapshot` 拒绝且回调未进入、不生成包、修改被拒、磁盘原文件逐字节不变。
3. **S3（Major）— Web 手动清空剪贴板绑定“该次实际复制内容的非明文摘要”**：
   - Web 复制账号密码 `A` 成功后，不存明文，而在内存中为本次复制生成随机盐并保存 `SHA-256(salt || A)`（或 Web Crypto 不可用时安全降级为不可自动核对清理，绝不存储明文），锁定/切库/代次变化/卸载时立即清空该摘要。
   - 点击 Web 手动清空时仍须重新授权（保留授权校验），但不再通过 `reveal` 读取当前可能已改为 `B` 的最新密码，而是读取剪贴板文本后用本次随机盐计算摘要并与复制 `A` 的摘要做恒定时间比对：仅匹配 `A` 时写空串报成功；若账号已改为 `B` 且剪贴板是 `B`，则保留剪贴板并明确提示内容已变更；若账号已改为 `B` 但剪贴板仍是 `A`，仍能准确清空 `A`。
   - 补回归单测：覆盖复制 `A` 后账号更新为 `B`，剪贴板分别为 `A` 与 `B` 两种情形。
4. **S4（Major）— 离场锁定被引擎跳过时解除界面锁定屏障**：
   - 检查 `safe.lock` 能力返回值及所有调用方：当 `reason === "leave"` 但引擎复核 `lockOnLeave` 已被其他客户端关闭而跳过锁定时，返回权威结果（如 `{ locked: false, generation }`），不误导 UI 认为已发起锁定。
   - `useSafeStatus.ts` / `SafeModule.tsx` 收到 `locked: false` 权威回执时解除该次 `pending` 锁定屏障并刷新 `safe.status`，避免快返后永远卡在“正在锁定”；真正的锁定请求在途或返回 `locked: true` 时仍严守原有屏障，旧缓存不得解除屏障。
   - 扩展 `plugins/safe/test/personal-workspace.test.tsx`，覆盖同代成功回执但 `lockOnLeave` 已关闭的快返可恢复操作。
5. **N2（Minor，Lead 明确追加写入授权）— 清理外壳失效 `.hu-safe-detail` 样式**：
   - Lead 明确授权本轮额外修改 `packages/workbench/src/shell/shell.css`，删除已无任何元素引用的 `.hu-safe-detail` 旧规则（原 1796–1799 行附近），同批执行 `check-css-classes.mjs` 与 `check-css-duplicates.mjs` 验证通过。

## 读写范围与产物

- 可写范围 — `wt-slot-1` 内的 `plugins/safe/**`、`tests/e2e/workflows/safe-tags.spec.ts`、`packages/workbench-app/src/workbench.tsx`、`packages/workbench-app/test/settings-pages.test.ts`，以及 Lead 本轮追加授权的 `packages/workbench/src/shell/shell.css`（仅删 `.hu-safe-detail`）。**严禁修改 `plugins/mail/test/draft-attachments-engine.test.ts` 或 `apps/engine/src/boot.ts`**。
- 禁止改动 — 同 `task03.md`（不碰 K03 判定、不拆 `PersonalWorkspace.tsx`、不改锁文件或 `.agents/skills-hub/dev/changes/**`、不跑 E2E/构建/全仓检查、不派发子 Agent）。
- 预期产物 — 在 `feat/a05-safe-master-pw-gc` 上追加干净提交（以 `89dd994a5b01b3be080db8205587f365b3b37e27` 为父提交，`git status --short` 为空），原子发布 `t1gn/report04.md`（留空 `## Lead 验收`），并在终端输出路径后保持空闲。

## 验收与验证

- 全部定向单测经互斥锁逐文件串行执行（`TEMP`/`TMP` 指向 `D:\Document\code\huhu\temp\win-tmp`，`GIT_CEILING_DIRECTORIES` 指向 `D:\Document\code\huhu\temp`）：
  - `plugins/safe/test/safe.test.ts`
  - `plugins/safe/test/safe.engine.test.ts`
  - `plugins/safe/test/personal.engine.test.ts`
  - `plugins/safe/test/external.engine.test.ts`
  - `plugins/safe/test/personal-workspace.test.tsx`
  - `packages/workbench-app/test/settings-pages.test.ts`
  - **必跑跨插件回归验证（只读跑通，不改其代码）**：`plugins/mail/test/draft-attachments-engine.test.ts`（特别是 `"只读 Engine 不能发布在独立 Safe 写入后已不连贯的整库包"`）
- 跑 `check-css-classes.mjs`、`check-css-duplicates.mjs` 及本次改动 TS/TSX 文件的定向 Oxlint。

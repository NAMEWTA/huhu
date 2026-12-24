# task05.md A05 复审精准修复（关闭 S1 跨环境租约、S3 待决摘要清零与 S4 外壳 E2E 回执断言）

Lead 发布，发布后保留原文件。worker 按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gn`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gn`，`codex-impl-1`（`gpt-6.3-astra` `xhigh` Standard）
- 当前任务 — `task05.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task05.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report05.md`
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`（当前分支 `feat/a05-safe-master-pw-gc`，父提交 `9327d60c97191208b232e97d261d99f5340505e5`）
- 接续依据 — 承接独立复审报告 `t1gq/report02.md`（S2/N1/N2 已关闭，仅余 S1、S3、S4 三处精准修复）。

## 目标与修复清单

请阅读 `t1gq/report02.md`，严守 K03 红线，在 `feat/a05-safe-master-pw-gc` 上追加干净提交完整关闭以下 3 项：

1. **S1（Blocker）— 环境变量无关的跨进程共享导出租约目录**：
   - 将 `plugins/safe/src/engine/export-lease.ts` 中的租约根目录从 `os.tmpdir()`（受各进程 `TEMP`/`TMP`/`TMPDIR` 差异影响）改为仅基于 **`os.userInfo().homedir`**（Windows 调 `GetUserProfileDirectoryW`、Unix 调 `getpwuid_r`，完全不受 `TEMP`/`TMP`/`TMPDIR`/`HOME`/`USERPROFILE` 环境变量覆写影响）定位用户级缓存目录：
     - Windows：`path.join(os.userInfo().homedir, "AppData", "Local", "huhu", "safe-export-leases", rootHash)`
     - macOS：`path.join(os.userInfo().homedir, "Library", "Caches", "huhu", "safe-export-leases", rootHash)`
     - Linux/其他：`path.join(os.userInfo().homedir, ".cache", "huhu", "safe-export-leases", rootHash)`
   - 继续保持：**零写入只读 Vault 目录**、拒绝租约目录落入库内、独立写者不阻塞、`finally` 中删除租约文件并尝试非递归删除已空的 `rootHash` 子目录（避免残留空目录）；若 `os.userInfo().homedir` 抛错、不可写、位于库内或租约目录状态不可核实，写者 GC 一律保守返回有活跃导出（跳过删除、保留旧密文）。
   - 同步更新 `plugins/safe/README.md` 说明。
   - 扩展 `plugins/safe/test/safe.test.ts` 的跨进程子进程测试：显式为 `export-reader.ts` 子进程传入与父进程**完全不同的库外 `TEMP`、`TMP`、`TMPDIR`、`HOME`、`USERPROFILE`**，断言子进程与父进程命中同一租约目录、写者发布 v2 后 v1 仍在磁盘且子进程 SHA-256 校验通过、子进程释放后空租约子目录被清理且下次发布正常回收旧密文。
2. **S3（Major）— 待决摘要在中止、拒权与迟到完成路径全部清零**：
   - 修复 `plugins/safe/src/ui/PersonalWorkspace.tsx` 复制流程：在任何 `pendingProof` 尚未交接给 `setProof`（包括 `writeText` 待决时锁定/卸载中止、`writeText` 被拒绝、或 `createClipboardProof` 晚于中止完成）的退出/异常路径中，务必调用 `clearClipboardProof(pendingProof)` 将全部 48 字节（16 字节盐 + 32 字节摘要）清零。
   - 在 `plugins/safe/test/personal-workspace.test.tsx` 补齐单测，覆盖上述三种场景并断言未交付组件状态的 `salt` 与 `digest` 缓冲区全部归零。
3. **S4（Major，Lead 明确追加授权 `tests/e2e/shell.spec.ts`）— 更新外壳 E2E 断言与全局命令单测**：
   - Lead 明确授权修改 `tests/e2e/shell.spec.ts`（第 1001 行附近「保险箱：多账号创建、编辑、显隐与锁定清除」），将 `call(page, "safe.lock", {})` 断言从旧 `{ ok: true }` 改为新契约 `{ locked: true, generation: expect.any(Number) }`（**严禁给引擎补旧字段**，保留全部后续断言）。
   - 完善 `plugins/safe/test/personal-workspace.test.tsx` 全局 `safe.lock` 命令测试，让 mock 返回 `{ locked: true, generation: ... }` 并断言成功反馈，避免异常被 catch 后假通过。

## 读写范围与产物

- 可写范围 — 仅限 `wt-slot-1` 内的 `plugins/safe/**` 与 Lead 追加授权的 `tests/e2e/shell.spec.ts`（仅改第 1001 行附近 `safe.lock` 断言）。严禁改动引擎 K03 判定或 `plugins/mail/**`。
- 预期产物 — 在 `feat/a05-safe-master-pw-gc` 追加干净提交（以 `9327d60c97191208b232e97d261d99f5340505e5` 为父提交，`git status --short` 为空），原子发布 `t1gn/report05.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。

## 验收与验证

- 经互斥锁逐文件串行执行：`plugins/safe/test/safe.test.ts`、`plugins/safe/test/personal-workspace.test.tsx`、`plugins/safe/test/safe.engine.test.ts`、`plugins/mail/test/draft-attachments-engine.test.ts`（只读复验），以及本次改动 TS/TSX 文件的定向 Oxlint。
- E2E 只修改不运行，在回执中列出需由 Lead 串行运行的 `tests/e2e/shell.spec.ts` 与 `tests/e2e/workflows/safe-tags.spec.ts` 用例名。

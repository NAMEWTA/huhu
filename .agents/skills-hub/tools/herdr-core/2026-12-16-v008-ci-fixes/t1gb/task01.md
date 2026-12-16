# Task 01 — Engine `notes.move`（1 条）与 Mail `tool-exposure` SSH 随库加密（2 条）修复

## 身份与路径
- **共享根**：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-v008-ci-fixes`
- **终端地址**：`t1gb`（`codex-fix-engine-mail`）
- **代码工作目录**：`D:\Document\code\huhu`
- **回执报告路径**：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-v008-ci-fixes\t1gb\report01.md`
- **基线提交**：`ae4487b8f66fe8e6bdb9b00fe936742b9646987a`

## 背景与真实 CI 失败证据
三平台 CI（Linux `49776432636`、Windows/macOS `49776420520`）中以下 2 份集成测试全部失败（均与前期带 `[skip ci]` 的 `818a3e5e7` / `fe79b36ef` 提交有关）：

### 1. `apps/engine/test/engine.test.ts:283` 失败（三平台全失败）
- 失败用例：`Engine 启动与关闭 > notes.move 拒绝非现存目录 占位.md/子目录 且保持磁盘不变`
- 失败断言：
  - 期望：`{ ok: false, error: { code: "NOT_FOUND", message: "目标文件夹不存在：占位.md/子目录" } }`
  - 实际：`{ ok: false, error: { code: "INVALID_INPUT", message: "不是文件夹：占位.md" } }`
- 排查要求：
  1. 用 `git show fe79b36ef`、`git show 818a3e5e7` 检查 `plugins/notes/src/engine/vault-path.ts` 与 `plugins/notes/src/engine/service.ts` 对 `notes.move` 和路径校验的改动意图！
  2. 同时检查 `plugins/notes/test/service.test.ts` 中是否有对应测试断言了 `"不是文件夹：..."` 或 `"目标文件夹不存在：..."`。
  3. 明确判断：`占位.md/子目录` 的父段 `占位.md` 实际是普通文件而不是文件夹——
     - 如果 `fe79b36ef` 是刻意新增了「拒绝穿越非文件夹段并返回 `INVALID_INPUT`（不是文件夹：占位.md）」，且与 `notes.move` 公开契约一致，则更新 `apps/engine/test/engine.test.ts` 将 `"占位.md/子目录"` 明确区分断言（保留对 `"已移走"`、`"占位.md"` 的既有断言，或分别断言精确错误码与消息，并保持磁盘不变断言！）；
     - 反之如果 `notes.move` 应统一返回 `NOT_FOUND`（`目标文件夹不存在：占位.md/子目录`），则精准修正 `plugins/notes/src/engine/service.ts` 而不破坏 `vault-path.ts` 对外部符号链接/暂存目录的安全保护！
  4. 无论采用哪种方向，必须在报告里附上 `git show` 依据，并同时跑通 `apps/engine/test/engine.test.ts` 与 `plugins/notes/test/service.test.ts`！

### 2. `plugins/mail/test/tool-exposure.test.ts:190` 失败（2 条，CLI 与 HTTP MCP，三平台全失败）
- 失败用例：
  - `保险箱锁定时 Mail 仍可按授权认证，整库包恢复定义和受管附件（CLI）`
  - `保险箱锁定时 Mail 仍可按授权认证，整库包恢复定义和受管附件（HTTP MCP）`
- 报错：第 190 行调用 `ssh.hosts.configure` 抛：
  `{"code":"SSH_AUTH_FAILED","message":"首次保存主机凭据需要设置独立的 SSH 加密口令。","retryable":true,"details":{"reason":"vault-phrase-required"}}`
- 排查要求：
  1. 用 `git show 818a3e5e7 -- plugins/ssh/` 检查 v0.0.7「SSH 随库加密」改动，以及 `plugins/ssh/test/host-auth.engine.test.ts`（和 `tests/e2e/packaged/packaged.spec.ts` 第 6 项或 SSH 测试）现在是如何初始化 SSH 加密口令并在整库备份/恢复后解锁验证 SSH 凭据的！
  2. 阅读完整的 `plugins/mail/test/tool-exposure.test.ts` 第 155–300 行，查看该用例不仅在 190 行创建 SSH 主机，后续还测试了整库包备份导出、恢复到新 Vault、验证 SSH 凭据恢复！
  3. 按 v0.0.7 随库加密契约更新 `plugins/mail/test/tool-exposure.test.ts`（不要弱化恢复后 SSH 凭据可用性与隔离校验，确保 CLI 与 HTTP MCP 两条完整链路全部真实验证通过！）。

## 严格写入边界（不得越界修改）
- 允许修改：
  - `apps/engine/test/engine.test.ts`
  - `plugins/notes/src/engine/service.ts`（仅当 `git show` 证明是 `notes.move` 回归时）
  - `plugins/notes/src/engine/vault-path.ts`（仅当 `git show` 证明是 `notes.move` 回归时）
  - `plugins/mail/test/tool-exposure.test.ts`
- **禁止修改**其他包或测试文件（`plugins/ssh/src/**`、`plugins/homecli/**`、`plugins/tasks/**`、`plugins/automations/**` 均只读）。
- **禁止** `git commit`、**禁止**运行全量 `pnpm test`、`pnpm e2e`、`pnpm build`、`pnpm typecheck`、`pnpm lint`、`pnpm knip`。

## 验证要求（每次仅运行一个单测文件）
串行逐个执行以下定向单测并记录实际通过/跳过数：
1. `pnpm exec vitest run apps/engine/test/engine.test.ts`
2. `pnpm exec vitest run plugins/notes/test/service.test.ts`
3. `pnpm exec vitest run plugins/mail/test/tool-exposure.test.ts`
（若 PowerShell 直接调用 `pnpm` 找不到，可临时将 `D:\.pnpm-store\v11\links\@\pnpm\12.10.1\552f2f898709db023ca2b64c6f13799915484ef190c708ff3cd97b2d81eddc7d\node_modules\@pnpm\exe.win32-x64` 加入 `$env:PATH`。）

## 交付与回执
完成后写入完整报告到 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-v008-ci-fixes\t1gb\report01.md`，注明 `git show` 依据、修改清单与 3 个定向单测的实际结果。

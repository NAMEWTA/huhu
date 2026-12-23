# 派发任务（A09 追加授权修复 Windows `.cmd`/`.bat` 注入与 argv 透传）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gn`
- task — `task13.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report13.md`
- 前次阻断回执 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report12.md`
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`（分支 `feat/a09-mcp-stderr-policy-reauth`，当前 HEAD `2e0b5d68b0aff8ab1996e090ed9daefa2c684c01`）

## 追加授权与严格写入范围

Lead 正式追加授权修改：
1. `plugins/mcp/src/engine/windows-command.ts`
2. `plugins/mcp/src/engine/stdio.ts`（仅如需配合）
3. `plugins/mcp/test/mcp-sources.test.ts`、`plugins/mcp/test/stdio.test.ts`（严禁放宽或跳过既有失败用例，只允许补充更严密的测试，如 npm `.cmd` shim 与通用 `.cmd`/`.bat` 对照）

严禁修改上述以外的任何文件。

## 修复目标与安全红线

1. 修复 `windows-command.ts` 中 Windows `.cmd`/`.bat` 启动器的参数转义/安全防护：
   - 对照仓库已有 `plugins/homecli/src/engine/codex-dispatch-helper.cjs`（以及 Windows `cmd.exe` + 批处理 `%*` 二次解析语义，参考 CVE-2024-27980 / Node.js Windows batch 安全规则）给出彻底杜绝命令注入、避免 `&`/`|`/`<`/`>`/`^`/`%`/引号执行意外命令的方案；
   - **重要安全判断**：由于任意用户自写 `.cmd`/`.bat` 使用 `%*` 会经过 `cmd.exe` 二次展开，如果某些特殊字符（或未解析为直接 `.exe` 的批处理）无法在所有批处理写法中 100% 保证字面无损透传，请如实分析并确保：
     - 要么在已解析的 npm `.cmd` shim 场景下按可安全直启目标（解析出底层 `.js` 由当前 `node` 直启 `shell: false`，或安全转义）做到 **零注入 + 完整 8 项字面 argv 透传**；
     - 且对任意通用 `.cmd`/`.bat` 批处理调用，要么做到零注入 + 完整字面 argv 透传（经实机 Windows 8 项严苛用例实测通过、零标记文件副作用），要么对批处理二次解析下确实无法安全转义的元字符（如 `cmd.exe` 注入风险字符）明确报错拒绝启动（绝不允许静默命令执行！）。注意必须满足 `Windows .cmd forwards literal argv without interpreting special characters as commands` 的安全核心目标：**零意外命令执行、零标记文件生成、绝不丢失参数或静默截断**；若需区分“可直启 npm shim”与“通用 `.cmd` 拒绝/安全转义”，请在回执中给出实测证据与清晰边界，绝不弱化安全断言。
2. 保留既有全部 `.cmd`/`.bat`（含空格路径、相对 `cwd`、独立参数、退出码、脱敏 stderr、Windows 子进程树 `taskkill.exe /PID … /T /F` 回收）与普通 `.exe` 直启 `shell: false` 行为。

## 验证与提交

- 互斥锁内串行逐文件运行：
  - `plugins/mcp/test/mcp-sources.test.ts`
  - `plugins/mcp/test/stdio.test.ts`
  - `plugins/mcp/test/mcp-routing.test.ts`
- 定向 `oxfmt --write` 与 `oxlint -c oxlint.json`（0 诊断）。
- 严禁运行 E2E、全量测试、构建、typecheck、knip。
- 在 `wt-slot-1` 追加新 commit（不 amend/rebase），确保工作区干净、`git diff --check` 通过。
- 原子写入回执到 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report13.md`，末尾保留空的 `## Lead 验收`。

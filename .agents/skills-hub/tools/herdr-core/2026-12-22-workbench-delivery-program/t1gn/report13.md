# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gn`
- task — `task13.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task13.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report13.md`
- 业务票据和验收 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\09-mcp-redacted-stderr-policy-and-reauth.md`（Lead 独占维护）
- 执行结果 — done（待独立复审及 Lead 验收）

## 成果与运行指针

- A09 N2 已修复并在 Windows 实机复测通过。`report12.md` 所记失败保留作为修复前证据。
- 工作树 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`，分支 `feat/a09-mcp-stderr-policy-reauth`，在 `2e0b5d68b0aff8ab1996e090ed9daefa2c684c01` 上追加 `5c19896133c8aa3d34354a56b18e75524aaf9f0f`，树 `b74e8f5a2b9c5661392bff6ce3cd241ad2621925`。未改写历史。
- 仅修改 `plugins/mcp/src/engine/windows-command.ts`、`plugins/mcp/test/mcp-sources.test.ts`、`plugins/mcp/test/stdio.test.ts`。沿用 `stdio.ts` 的 `shell: false`、隐藏窗口、诊断及进程树回收逻辑，无需修改该文件。
- `git diff --check`、`git diff --cached --check`、`git diff --check HEAD^ HEAD` 均通过。提交后 `git status --short --branch` 只有分支行。

## 原因、处理与边界

- 前轮原用例传入 8 项，只收到 7 项，`^` 丢失、后部内容截断并产生 `unexpected.txt`。旧实现对内嵌引号做反斜杠转义，再按路径决定脱字符转义次数。第二次解析批处理 `%*` 时，引号边界会被破坏，后面的元字符可能变成命令语法。
- 对照仓内 `plugins/homecli/src/engine/codex-dispatch-helper.cjs` 的 `historyInvocation`，已解析的通用批处理与 npm 风格脚本统一处理。路径和参数逐项加引号，字面引号成对写入，仅在内嵌引号或结束引号前将反斜杠串加倍。用 `%%cd:~,%` 隔开百分号，避免输入中的环境变量形式被展开。使用系统目录中的 `cmd.exe /d /s /e:on /v:off /c` 和 `windowsVerbatimArguments: true`，禁用 AutoRun 与延迟展开。参见 [Microsoft cmd 参数](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/cmd)。
- 显式指定但未找到的 `.cmd`、`.bat` 返回 `INVALID_INPUT`，不交给原生 spawn 兜底。原生 `.exe`、`.com` 仍直接启动。对照 [Node.js CVE-2024-27980](https://nodejs.org/en/blog/vulnerability/april-2024-security-releases-2) 与 [后续 CVE-2024-36138 修复](https://nodejs.org/en/blog/vulnerability/july-2024-security-releases)。
- 拒绝带字面引号的批处理路径、含 NUL、CR、LF 或 Ctrl-Z 的路径或参数。对编码前的最小长度、编码后包含解释器与开关的完整命令行都检查 [cmd.exe 的 8191 字符上限](https://learn.microsoft.com/en-us/troubleshoot/windows-client/shell-experience/command-line-string-limitation)，超限时显式报错，不截断。
- 本轮验证普通 `%*` 转发至 Windows Node 程序和模拟 npm `cmd-shim` 最终复合命令行的本地脚本。未按目录名猜测 shim，也未直接解析第三方 JS 入口。批处理本身是经授权执行的程序。若脚本自行去掉引号、开启延迟展开、用 `call` 或新的解释器再执行参数，或下游程序采用其他命令行解析规则，启动器无法保证其内部行为或实收参数。

## Windows 实测证据

- 先在未改测试时单独复测 `Windows .cmd forwards literal argv without interpreting special characters as commands`，1 通过。之后只抽出同一组 8 项供新用例复用，保留原实收数组、标记文件和退出码断言。所测内容包括空格、`&`、内嵌引号、百分号、`%SystemRoot%`、`^`、带重定向的标记文件探针和末项 `last`。
- 通过 MCP 来源创建、授权、检查，真实启动子进程写回 `process.argv.slice(2)`。通用脚本的路径也含空格、`&`、括号和字面 `%SystemRoot%`。另测 16 项组合，包括空参数、连续引号、引号前和末尾的反斜杠、管道与重定向、`!NAME!`、`%1`、`%*`、`%CD%` 和中文。每组逐项检查值与顺序，检查目录中除记录文件外无意外新增文件，`unexpected.txt` 始终不存在。

| 实际启动方式 | 原 8 项 | 组合 16 项 | 意外标记文件 | 子程序退出码 |
| --- | ---: | ---: | ---: | ---: |
| 通用 .cmd | 8/8 | 16/16 | 0 | 0 |
| 通用 .bat | 8/8 | 16/16 | 0 | 0 |
| node_modules/.bin 下 npm 风格 .cmd 夹具 | 8/8 | 16/16 | 0 | 0 |
| 原生 node.exe | 8/8 | 16/16 | 0 | 0 |

- 4 种终止字符、原始输入超长、百分号编码后超长，共 6 组均返回 `offline`、批处理诊断与 `exit: null`，脚本未写出启动标记。缺失的 .cmd 和 .bat 均在调用 spawn 前被拒绝，使用 mock 核对调用次数为 0。
- 既有空格路径、相对 cwd、独立参数、退出码 31、stderr 脱敏与实机后代退出用例通过。stdio 单测继续核对仅对存活且归属本次启动的 PID 使用 `taskkill.exe /PID … /T /F`。

## 验证记录

- Windows 11 Pro 10.0.26300，PowerShell，Node v24.21.0，pnpm 12.10.1，Vitest 3.2.7。启动前和运行中复测，物理内存可用约 33 GiB，C 盘空闲 43.0 GiB、使用率 81.9%，D 盘空闲 249.3 GiB、使用率 73.2%。NTFS 无 inode 用量。
- `$slot` 为 `D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program`，PATH 前置 `$slot\bin`，TEMP 和 TMP 均为 `D:\Document\code\huhu\temp\win-tmp`，`GIT_CEILING_DIRECTORIES=D:\Document\code\huhu\temp`。下列命令均经 `node "$slot\with-verify-slot.mjs" --` 持锁串行运行。
- `node node_modules/oxfmt/bin/oxfmt --write <上述三个文件>` 与 `node node_modules/oxlint/bin/oxlint -c oxlint.json --format json <上述三个文件>`。首次 lint 报控制字符正则诊断，改用字符串逐项检查，未禁用规则。复验 3 文件、105 条规则、0 诊断。
- 定向筛选 8 个 Windows 场景及 stdio 12 项复验通过，未选中的用例不计入下表。最终在与提交相同的内容上按表中顺序逐文件执行 `"$slot\bin\pnpm.cmd" --config.verify-deps-before-run=false exec vitest run <单个文件>`，均退出 0。

| 文件 | 通过 | 失败 | 跳过 |
| --- | ---: | ---: | ---: |
| `plugins/mcp/test/mcp-sources.test.ts` | 52 | 0 | 0 |
| `plugins/mcp/test/stdio.test.ts` | 12 | 0 | 0 |
| `plugins/mcp/test/mcp-routing.test.ts` | 18 | 0 | 0 |
| 合计 | 82 | 0 | 0 |

- 验证包装器在 Windows 使用 shell，Node 提示 DEP0190。Vitest 提示 workspace 配置弃用。未发现本工作树 Vitest 或 stdio 夹具残留进程，仍在执行 0。
- 本轮按任务限制未运行 E2E、全量测试、构建、打包、类型检查、全仓 lint 或 knip。

## Lead 验收

- 2026-12-23：经 `t1gs/report03.md` 独立终审 `APPROVE`，已双亲合并入整合线。UX14 / P3 / A09 等 MCP E2E 纳入 Wave 1 组级门禁由 Lead 串行执行；`README.md` / `docs/mcp.md` 英文标签同步交 A24 统筹。

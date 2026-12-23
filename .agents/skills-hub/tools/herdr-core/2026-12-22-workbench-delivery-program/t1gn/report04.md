# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gn`
- task — `task04.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task04.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report04.md`
- 业务验收报告 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\evidences\05-safe-master-pw-gc-and-legacy-removal.md`（Lead 独占维护）
- 执行结果 — done（待独立复审及 Lead 验收）

## 成果与运行指针

- 按 [独立审查](../t1gq/report01.md) 返修 S1、S2、S3、S4、N1、N2，接续 [上轮回执](report03.md)。本轮未写业务验收报告。
- 工作目录为 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`，分支为 `feat/a05-safe-master-pw-gc`。
- 单一追加提交 `9327d60c97191208b232e97d261d99f5340505e5`，直接父提交 `89dd994a5b01b3be080db8205587f365b3b37e27`。16 个文件，新增 553 行、删除 109 行。提交前核对暂存清单，`git diff --cached --check` 和提交后 `git diff --check HEAD^ HEAD` 均通过。`git status --short` 为空，未推送。
- 改动限于 `plugins/safe/**`、`tests/e2e/workflows/safe-tags.spec.ts` 与授权的 `packages/workbench/src/shell/shell.css`。两个工作台接入文件本轮无改动。`plugins/mail/test/draft-attachments-engine.test.ts`、`apps/engine/src/boot.ts`、依赖锁文件均无改动。未拆分 `PersonalWorkspace.tsx`。`plugins/safe/src/engine/index.ts` 仅替换 `safe.lock` 输出描述和处理函数的返回值，K03 访问判定与 reveal 前后复核原样保留。

### 逐项修复与回归依据

1. **S1**。`plugins/safe/src/engine/export-lease.ts` 和 `store.ts` 在选取快照文件前登记真实库根目录引用计数和库外唯一租约，等待导出回调结束后在 `finally` 释放。临时目录位于库内时拒绝登记。新代发布后才检查占用，存在活跃读者、存活 PID、`EPERM` 或无法核实的状态就保留旧密文，仅在 `ESRCH` 时清理失效租约。写入实例保存经认证的被替换路径，后续发布重试回收，保留现行引用、对象认证、文件身份和 Git/同步保护，不扫描清理目录。`safe.test.ts` 启动独立 Node 子进程 `export-reader.ts`，只读快照选定后父进程发布新代，子进程能读取旧密文并核对 SHA-256，释放后再发布可回收。另覆盖重叠读者、异常释放、损坏租约、`EPERM` 和已退出 PID。
2. **N1**。串行队列恢复为 `WeakMap<SafeFiles, Promise<void>>`，同实例保持顺序，独立 Engine 可继续发布。原封不动运行 Mail 的「只读 Engine 不能发布在独立 Safe 写入后已不连贯的整库包」，验证独立写入成功、冲突导出报 `VERSION_CONFLICT`、无成包或残包、稳定导出可恢复。
3. **S2**。`authenticateManifest` 失败时按真实库根目录与清单原始字节 SHA-256 记录进程内指纹，加载和备份、Git 共用的快照收集路径都核对指纹。篡改空库 revision 并重算校验和后，解锁失败，导出回调未进入，无包生成，另一个实例不能重新设置或改密，Git 快照拒绝，原文件字节不变。恢复正确字节后可正常锁库备份。
4. **S3**。Web 复制成功后仅保留本次 16 字节随机盐和加盐 SHA-256 摘要，替换或卸载时清零，锁定、切库和会话代次变化撤销待处理操作。手动清空前用 `safe.entries.get` 复核个人访问、会话和账号，避免再次 reveal。读取剪贴板后逐字节比较全部 32 字节摘要，匹配才写空。复制 A 后改密为 B 的两种情况均覆盖，剪贴板仍为 A 可清空，已为 B 保留并提示。另覆盖重新授权失败、在途锁定和无 Web Crypto 降级。前端已执行 Modern Web Guidance 的 search 与 retrieve。
5. **S4**。`safe.lock` 直接返回 `{ locked, generation }`，核对模块、设置页、全局命令和桌面调用方。仅对应离场请求的同代 `locked: false` 回执可解除该次屏障，离场回执触发 `safe.status` 刷新。真实锁定在途、返回已锁定、旧缓存及旧请求均不能据此放行。引擎和组件用例验证另一客户端关闭离场策略时，快返先等待，确认跳过后恢复操作。
6. **N2**。`shell.css` 只删除 `.hu-safe-detail .shell-card-head` 的 4 行旧规则，保留插件现行样式。TS、TSX、CSS 检索无旧选择器，两个 CSS 脚本均通过。同步更新 Safe README。

### 验证记录

Windows，Node.js v24.21.0，Vitest 3.2.7。验证对象为上述父提交上的本轮工作区差异，最终提交包含同一批改动。每次预检可用物理内存与 C、D 卷，末次可用内存 33.9 GiB，C 卷可用 43.1 GiB、使用率 81.8%，D 卷可用 249.3 GiB、使用率 73.2%，NTFS 无 inode 用量。经共享互斥锁逐文件串行运行，每次只传一个 `$File`。`$targets` 为本轮 14 个 TS/TSX 文件。

```powershell
$env:TEMP = $env:TMP = 'D:\Document\code\huhu\temp\win-tmp'
$env:GIT_CEILING_DIRECTORIES = 'D:\Document\code\huhu\temp'
$slot = 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program'
$env:Path = "$slot\bin;$env:Path"
node "$slot\with-verify-slot.mjs" -- "$slot\bin\pnpm.cmd" --config.verify-deps-before-run=false exec vitest run $File
node "$slot\with-verify-slot.mjs" -- node scripts/check-css-classes.mjs
node "$slot\with-verify-slot.mjs" -- node scripts/check-css-duplicates.mjs
node "$slot\with-verify-slot.mjs" -- node node_modules/oxlint/bin/oxlint -c oxlint.json --format json @targets
```

| 定向文件 | 最终通过 / 总数 |
| --- | ---: |
| `plugins/safe/test/safe.test.ts` | 34 / 34 |
| `plugins/safe/test/safe.engine.test.ts` | 3 / 3 |
| `plugins/safe/test/personal.engine.test.ts` | 11 / 11 |
| `plugins/safe/test/external.engine.test.ts` | 3 / 3 |
| `plugins/safe/test/personal-workspace.test.tsx` | 41 / 41 |
| `packages/workbench-app/test/settings-pages.test.ts` | 8 / 8 |
| `plugins/mail/test/draft-attachments-engine.test.ts` | 8 / 8 |
| **合计** | **108 / 108** |

- 首轮复现中 `safe.test.ts` 29 过 3 败，包括子进程读取旧密文遇 `ENOENT`、独立写入受阻和损坏清单进入导出回调。`safe.engine.test.ts` 2 过 1 败，旧回执只有 `ok`。`personal-workspace.test.tsx` 35 过 6 败，覆盖快返卡住、清空再次 reveal、A/B 错判及权限与降级问题。
- 修复后首轮组件复验 40 过 1 败，测试在异步摘要完成前读取状态。改为等待按钮忙碌状态结束后 41 项通过。补齐租约异常用例后 Safe 存储测试从 32 项增至 34 项，最后将子脚本改为显式文件引用后再次通过 34 项和定向 Oxlint。
- CSS 类名检查通过，1738 个类名、55 个已登记例外。重复规则检查通过，27 项均已登记。定向 Oxlint 14 个文件、105 条规则、0 条诊断。运行中见 Node DEP0190 和 Vitest workspace 弃用提示。
- 最终失败 0，跳过 0，仍在执行 0。按职责未运行 E2E、真实系统剪贴板或桌面验证、构建、打包、全仓单测、类型检查、全仓 lint、Knip 或截图取证。

## 阻碍与接续

无实施阻碍。跨进程保护要求读写进程使用同一系统临时目录和可互查的 PID。已知损坏指纹只在当前进程内生效，延后回收记录只保存在当前写入实例内，实例退出可能保留旧密文。Web 端读取、核对、写空无法作为系统级原子操作执行，缺少 Web Crypto 时禁用核对清空并提示用户覆盖。

请 Lead 复审并串行验收 `tests/e2e/workflows/safe-tags.spec.ts`（1 worker）。本轮重点为以下两例，其他 8 例见 [上轮回执](report03.md)。

- 保险箱离场当帧清除明文，锁库回执前快返也无法复用会话
- 保险箱离场后另一客户端关闭锁定策略，快返收到同代跳过回执才恢复操作

## Lead 验收

- 清单决定：复审 [t1gq/report02.md](../t1gq/report02.md) 确认 S2/N1/N2 已关闭，仅余 S1（异 TEMP/TMP 进程间租约目录一致）、S3（未交付状态的 `pendingProof` 异常/中止清零）与 S4（`tests/e2e/shell.spec.ts:1001` 新回执断言）。已派发 `t1gn/task05.md` 精准关闭三项并追加授权更新 `tests/e2e/shell.spec.ts:1001`。

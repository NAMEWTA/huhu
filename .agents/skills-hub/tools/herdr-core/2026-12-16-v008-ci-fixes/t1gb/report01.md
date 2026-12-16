# Task 01 回执｜Engine 与 Mail

基线 `ae4487b8f66fe8e6bdb9b00fe936742b9646987a`，终端 `t1gb`。本任务仅改动两份集成测试，未提交。

## Notes 路径契约与修改

- `git show 4f5d524eb -- apps/engine/test/engine.test.ts plugins/notes/src/engine/service.ts` 显示，原测试与 `NotesService.move` 的非空目标目录检查同时加入。旧验收记录 `.agents/skills-hub/dev/archive/changes/implemented/bug-fix_2026-11-18-issue2-closeout/acceptance.md:195` 规定目标必须已存在，禁止隐式创建，缺失返回 `NOT_FOUND`。
- 后续 `git show d85d21b59 -- plugins/notes/src/engine/index.ts plugins/notes/src/engine/vault-path.ts` 显示，开放 Notes 工具时，外部调用已在 `svc.move` 前执行 `writePath(c, i.targetDir) → ordinaryNotePath → assertUnlinkedPath`。该提交显式对非末段的非目录抛出 `INVALID_INPUT`，并指出发生冲突的路径段。
- `git show 818a3e5e7 -- plugins/notes/src/engine/index.ts plugins/notes/src/engine/service.ts plugins/notes/src/engine/vault-path.ts` 显示，工作台的 `writePath` 从直接返回路径改为调用 `workbenchPath`。不存在的普通路径也要经过 `assertUnlinkedPath`。该提交调整档案移动、批注更新和硬链接检查，保留了 `NotesService.move` 的目标目录判定。
- `git show fe79b36ef -- plugins/notes/src/engine/vault-path.ts plugins/notes/src/engine/service.ts` 仅调整了硬链接检查，区分事务拥有的暂存文件和外部链接。非目录父段校验在 diff 中是上下文行，未修改 `service.ts`。检索 `plugins/notes/test/service.test.ts` 未发现对“不是文件夹”或“目标文件夹不存在”的断言。
- 据此采用当前外部入口与工作台一致的两阶段校验。修改 `apps/engine/test/engine.test.ts` 的参数表，分别匹配下面三组错误。保留源笔记字节、占位文件内容、目标未写入、目录未重建及根目录移动检查。未改 Notes、SSH 生产代码。

| targetDir | 错误码 | 消息 |
| --- | --- | --- |
| 已移走 | NOT_FOUND | 目标文件夹不存在：已移走 |
| 占位.md | NOT_FOUND | 目标文件夹不存在：占位.md |
| 占位.md/子目录 | INVALID_INPUT | 不是文件夹：占位.md |

## Mail 整库恢复与隔离

`git show 818a3e5e7 -- plugins/ssh/` 中的 `vault-key.ts` 要求首次保存凭据时提供独立的 `vaultPassphrase`。同次提交的 `host-auth.engine.test.ts` 验证恢复后密文存在、口令留在本机、解锁前不能连接、解锁后能认证。`tests/e2e/packaged/packaged.spec.ts` 的 SSH 配置也单独提供该口令。

修改 `plugins/mail/test/tool-exposure.test.ts`，CLI 与 HTTP MCP 各自通过原入口导出和导入整库包，SSH 的配置、解锁和连接仍通过工作台调用。复用 `plugins/ssh/test/fake-server.ts` 的回环服务，使用独立生成的主机密码与 SSH 加密口令。验证以下行为。

1. 新 Vault 不含本机口令文件或明文秘密。恢复的主机 ID 不变，状态为 `configured: false` 和 `temporarily-unavailable`。连接被拒绝，服务端连接数为 0。
2. 用 Safe 密码解锁 SSH 返回 `SSH_AUTH_FAILED / vault-phrase-invalid`，没有写入本机口令。正确口令解锁后密码状态为 `configured`，仅接受本次夹具的首次主机指纹，使用恢复的凭据完成 SSH 认证并断开。此时 Safe 仍锁定。
3. 保留 Mail 授权与撤销、IMAP 登录、邮件密码需重配、草稿附件、Safe 解锁与账户恢复、CLI 残缺包拒绝与换密恢复等检查。

## 验证

Windows，Node.js 24.21.0，pnpm 12.10.1，Vitest 3.2.7。按任务提示临时调整 PATH，依赖存储在 D 盘。C 盘可用空间不足 40 GiB，本次测试将临时目录和缓存指向 D 盘。定向测试逐文件串行运行。

修复前按用例名筛选复现。Engine 的 `占位.md/子目录` 实际为 `INVALID_INPUT / 不是文件夹：占位.md`，与原断言不同。另两项在默认 5 秒超时，首项清理出现 EPERM，遗留的测试目录经核对已清理。Mail 两个入口均在配置主机时返回 `SSH_AUTH_FAILED / vault-phrase-required`。修复后先单独复核 Mail 恢复场景，2 通过，3 项因筛选未运行。

修复后的整文件结果如下，三次退出码均为 0。

| 实际命令 | 通过 | 跳过 | 失败 | 总耗时 |
| --- | ---: | ---: | ---: | ---: |
| `pnpm exec vitest run apps/engine/test/engine.test.ts --testTimeout 60000 --hookTimeout 30000` | 45 | 5 | 0 | 258.11 s |
| `pnpm exec vitest run plugins/notes/test/service.test.ts` | 49 | 1 | 0 | 28.07 s |
| `pnpm exec vitest run plugins/mail/test/tool-exposure.test.ts` | 5 | 0 | 0 | 105.37 s |
| 合计 | 99 | 6 | 0 | |

Engine 仅本次命令延长超时，未改仓库配置。三种拒绝场景和移回根目录均通过，其中“占位.md”和移回根目录分别耗时 5055 ms、6803 ms。Mail 的整库恢复用例 CLI 耗时 21952 ms，HTTP MCP 耗时 14204 ms，两个入口均完成实际回环认证。两份改动文件的 `git diff --check` 通过。

## 跳过与未运行

- Engine 5 项按原有条件跳过，涉及 Windows 子进程信号测试及依赖真实 Herdr Core 的用例。本机未设置 `HUHU_HOMECLI_HC_BIN`。
- Notes 1 项因当前 Windows 环境不允许创建相对文件符号链接而跳过。绝对目录链接移动检查通过。
- 未按默认 5 秒超时重跑整个 Engine 文件。未运行 Linux、macOS、远端 CI、全量单测、E2E、构建、类型检查、lint 或 knip。本任务没有提交，也未创建其他 worktree 或派发 worker。


---
## Lead 验收决定
- 清单状态：`done`（2026-12-16）
- 核对结果：改动严格落在写入边界内（2 份测试文件），基于 `4f5d524eb`/`d85d21b59`/`818a3e5e7`/`fe79b36ef` 明确核实了 `notes.move` 两阶段路径校验契约，按 v0.0.7 随库加密补齐 `tool-exposure.test.ts` 的 SSH 口令隔离、解锁与真实认证验证，定向单测 99 通过 / 6 条件跳过 / 0 失败。
- 后续安排：待 `t1g9` 完成并回收后统一进入独立 Diff 审查与串行全量验证。

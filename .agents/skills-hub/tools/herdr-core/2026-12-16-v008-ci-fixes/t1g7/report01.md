# Task 01 回执 · Home CLI 受控驱动

- 终端 `t1g7`，工作目录 `D:\Document\code\huhu`，基线 `ae4487b8f66fe8e6bdb9b00fe936742b9646987a`。
- 未提交。仅修改下列 10 个仓库文件并写入本回执，未改动其他分片。

## 文件与审计结果

| 修改文件 | 发现与修复 |
| --- | --- |
| `knip.json` | 在 `workspaces["plugins/homecli"].entry` 保留 Codex，补齐 Claude、Pi、AGY 三个独立分发的 CJS 助手。解析 JSON 并检查四个路径均存在。 |
| `plugins/homecli/src/engine/claude-dispatch.ts` | 修正程序权限掩码。配置阶段已解析程序、Node 与助手的真实路径。读取签名启动记录时先解析根目录，避免把别名下的 `runs` 与计划中的物理路径误判为不同目录。 |
| `plugins/homecli/src/engine/pi-dispatch.ts` | 修正权限掩码。保留 npm 入口解析，将托管启动器、版本指针与包清单的真实路径纳入指纹。允许在指向真实目录的父路径下新建私有根，仍拒绝私有根本身及其内部受控路径为链接。 |
| `plugins/homecli/src/engine/agy-dispatch.ts` | 对已解析的文件使用 `lstatSync` 并修正权限掩码。按真实根目录创建和读取控制目录，避免与实际 home 的重叠检查受路径别名影响。保留 Q6，生产安装缺少可信桥接证明时仍返回 `manual_launch_only`。 |
| `plugins/homecli/src/engine/claude-dispatch-helper.cjs` | 启动前复核程序、Node 与助手的真实路径和权限。普通工作区文件的读取授权沿用原有指纹规则。调整 Unix 控制通道。 |
| `plugins/homecli/src/engine/pi-dispatch-helper.cjs` | 复核跟踪文件的规范路径、权限与指纹。保留可缺省配置、独立目录与认证文件限制。调整 Unix 控制通道。 |
| `plugins/homecli/src/engine/agy-dispatch-helper.cjs` | 复核真实文件及权限，补查控制目录的路径、类型、属主和私有权限。调整 Unix 控制通道。 |
| `plugins/homecli/test/claude-dispatch.test.ts` | 覆盖父目录别名下的真实线程绑定、长多字节 TMPDIR、程序和助手链接、权限变化与 socket 隔离。 |
| `plugins/homecli/test/pi-dispatch.test.ts` | 覆盖别名父目录与根链接的区分、npm 入口真实路径、权限变化与 socket 隔离。夹具支持由 Node 直接加载脚本入口时探测帮助。 |
| `plugins/homecli/test/agy-dispatch.test.ts` | 覆盖无 fixtureArgs 的链接入口、无桥接证明时的手动启动限制、权限变化与 socket 隔离。 |

### 三套驱动共同约束

- **文件**。任务所给 Ubuntu 日志指向三处 `stamp()`。本机 BigInt 位运算复核表明旧掩码 `0o022n` 会拒绝 `0664`、`0775`，新掩码 `0o002n` 允许二者，仍拒绝 `0666`、`0777`。这允许同组用户可写的安装文件，部署时需信任该组。程序执行权限、常规文件检查、摘要及包含真实路径、dev、ino、size、mtimeNs、ctimeNs 的元数据指纹保留。先解析合法入口链接，再对目标做检查，启动前重新核对配置。
- **控制通道**。与 Codex 对照，原实现已区分 Windows 命名管道与 Unix socket。Windows 保留签名管道。Linux 和 macOS 优先使用会话私有控制目录，当路径超过 103 个 UTF-8 字节时，使用 `mkdtempSync` 在 `/tmp` 创建专属短目录，关闭监听后清理。发布签名线程前将 socket 设为 `0600`。驱动校验签名记录中的绝对路径和 103 字节上限，为 104/108 字节上限预留终止符。
- **目录**。保留 `overlapsGlobalAgentConfig` 对各提供者全局目录的双向重叠检查。按既有祖先解析 `/tmp`、`/var` 等父目录别名，私有目录仍以 `0700` 创建，在 POSIX 上检查属主及 `0o077` 掩码。未放宽密钥、授权文件的私有权限。

## 本机验证

Windows，Node.js 24.21.0，Vitest 3.2.7。C 盘可用空间低于 40 GiB，测试进程的 TEMP、TMP 与 npm 缓存临时指向 D 盘，仓库、依赖存储和临时目录所在 D 盘可用约 234 GiB。NTFS 未提供独立 inode 总量。按单文件串行运行。

修复前，Claude 的 `-t "通过父目录别名"` 筛选用例出现 `Test timed out in 5000ms.`，Pi 的 `-t "允许经父目录别名"` 在 `privateDirectory()` 抛出 `controlled_home_unsafe`。修复后两项均通过。

| 完整命令 | 通过 | 跳过 | 失败 |
| --- | ---: | ---: | ---: |
| `pnpm exec vitest run plugins/homecli/test/claude-dispatch.test.ts` | 14 | 1 | 0 |
| `pnpm exec vitest run plugins/homecli/test/pi-dispatch.test.ts` | 18 | 1 | 0 |
| `pnpm exec vitest run plugins/homecli/test/agy-dispatch.test.ts` | 14 | 1 | 0 |
| 合计 | 46 | 3 | 0 |

三个完整命令均以退出码 0 结束。三条跳过用例分别依赖 POSIX 文件模式与文件符号链接。其余用例中按平台执行的 Unix socket 断言在 Windows 上也没有执行。定向 `git diff --check` 无输出，未发现本任务残留的助手、测试进程或夹具目录。未创建额外 worktree 或 worker。

## 未运行与待验收

- 本机没有 WSL，未运行 Linux 或 macOS 原生用例。请 Lead 在 Linux CI 以 `umask 0002` 复核三个文件，并在 macOS 核验目录别名、长路径、socket 创建与清理。位运算核对和 Windows 目录联接用例不能证明真实 POSIX 文件系统行为。
- 未运行 `pnpm knip`、`pnpm lint`、`pnpm typecheck`、全量单测、E2E、构建或打包，按分工交由 Lead 统一验收。未用真实 Claude、Pi 或 AGY 安装执行派发，协议夹具不构成生产桥接证明。


---
## Lead 验收决定
- 清单状态：`done`（2026-12-16）
- 核对结果：改动严格落在写入边界内（10 份文件），修复了 `knip.json` 与三套驱动的 `umask 0002` / symlink / POSIX socket 跨平台问题，定向单测 46 通过 / 3 平台跳过 / 0 失败。
- 后续安排：由 Lead 组织独立 Diff 审查并在回收全部实施 worker 后串行执行 `pnpm knip`、`pnpm lint`、`pnpm typecheck`、`pnpm test` 与 `pnpm build`。

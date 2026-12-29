# 10 内核、Vault 与传输底座等价加固 — 交付证据

## 2026-12-29 20:06 · Windows 新树的第一次授权

`48e90bd787760d79758136641fb536743e5e28cf` 作为第二亲合入 `e502fb93cf1da230a355a751852358f05613da04`。仅 Windows 随包技能在全新、多文件、逐项授权的目录使用。首次空暂存的身份与目录一起登记，后续空暂存仍随上一项受理登记。新文件写入前仍按目标名核对父目录、授权、句柄、链接数和长度。正式发布前失锁不得按名删除未登记条目。已有目录、混合拼写和要求逐步回执的事务保持原边界。

`f4df55536` 只加测试。`q774-red0` 筛首次安装，1 败 2 未选。`q774-red1` 筛首项预留、拒绝、关柄和失锁，5 过 8 败 25 未选。父目录替换的首轮测试预期修正见[审查](../../2026-12-22-workbench-delivery-program/review.md)。

`q775b-size` 的事务日志 510 行超过 500。把空句柄身份检查移至 `write-stage.ts`，日志 498 行。`q775b-operations-exclusive-create` 超时 1，`q775b-operations` 为 95 过 3 超时。后者在第 2、3 步中断及第三方修改用例分别为 9453、9470、5763 ms。最终差异在相同 5000 ms 时限下两份整文件重跑，独占移动 1842 ms，三项分别 1844、2135、698 ms。不把波动归因于拆分。

Windows x64 D 盘独立桌面，`q775c` 在 `f4df55536` 加最终四文件差异上逐文件运行 `node node_modules/vitest/vitest.mjs run <文件> --maxWorkers=1`。169 过、0 败、0 跳过。四文件格式和 lint、vault 与 engine 类型、规模与 `pnpm build` 通过。

| 文件 | 通过 / 总数 |
| --- | ---: |
| `packages/vault/test/creation-journal.test.ts` | 38/38 |
| `apps/engine/test/bundled-skills.test.ts` | 3/3 |
| `packages/vault/test/operations-exclusive-create.test.ts` | 1/1 |
| `packages/vault/test/operations-existing-parent.test.ts` | 2/2 |
| `packages/vault/test/operations-owned-skill-directory.test.ts` | 4/4 |
| `packages/vault/test/operations.test.ts` | 98/98 |
| `packages/vault/test/watch-staged-creation.test.ts` | 9/9 |
| `packages/vault/test/watcher-creation-transaction.test.ts` | 3/3 |
| `apps/engine/test/boot-rollback.test.ts` | 11/11 |

`q776` 在第一亲 `bb2b54c435e56d908f61a73978b804f8a876a17f` 加同一差异上核对格式、lint、规模、创建日志 38/38 和随包技能 3/3。两轮之间整合线只改交付记录。创建日志两轮日志 SHA-256 分别为 `467cf7f2d0299ce2ce15b5d630167e75fe19328979be6c0b2b4a82e858726f46` 和 `e18ad0f189b65c002bd8833dd25ff155b35e99bdfd9c7e4d2406468d2d97cfe9`。冷启动另见 [A14](14-single-graph-dual-entry-and-lazy-chunks.md)。

## 2026-12-29 · 预留的空句柄关闭失败

独立审查发现两条错误路径。Windows 只在全新目录预留下一项，第二项授权撤回时如关闭预留句柄也抛错，先前的实现会跳过回滚，或把已经发生的失锁错误覆盖。`bf578cf45` 加两条用例，`u623-close-red` 定向筛选“关闭预留句柄”，2 败、29 未选，两例均收到原生关闭错误。`9d63106c4` 仅在丢弃预留时单列关柄错误，持锁时继续回滚，失锁时保留 `WRITE_PARTIAL`、原因和操作标识。正常写入的关柄及刷盘仍须成功。

Windows x64 独立桌面 D 盘，`u624-close`，本地 Vitest `run packages/vault/test/creation-journal.test.ts --maxWorkers=1`，整文件 31 过、0 败、0 跳。两个新例都在实际关闭后注入失败，检查第一项和预留项在失锁前后是否存在、重开后的正式状态和二次恢复。日志 SHA-256 `8b75f476022238b1076941cad7610eac4d74a06c53da8da52e57146df1be4796`。`u625-vault` 两个修改文件 oxfmt、oxlint 和 Vault 项目 tsc 退出 0。主检出按文件哈希核对差异，仍须统一验收。

另核对 `p615-attach` 的边界。该测试注入管道定位、同步回调拒绝及停止标志，证明服务级拒绝路径不会交付令牌。逐项技能问题由健康中心报告，实际停机可能先断连接。Windows 正式入口未启用这一生命周期通道，真实重连和关停仍需在支持平台核验。

## 2026-12-29 · 同一干净检出的三份定向套件

`f1bb10b0f`，Windows x64 独立桌面 D 盘，每次一个文件、一个 Vitest worker，均使用原时限。

| 批次 | 完整文件 | 通过 | 失败 | 跳过 |
| --- | --- | ---: | ---: | ---: |
| p611-operation | `packages/vault/test/operations.test.ts` | 98 | 0 | 0 |
| p614-journal | `packages/vault/test/creation-journal.test.ts` | 29 | 0 | 0 |
| p615-attach | `apps/engine/test/local-control.test.ts` | 4 | 0 | 0 |

`p614-attach` 在等待磁盘队列下降期间未启动测试。命名管道用例不做真实多文件写回，`p615-attach` 在相同资源门槛下直接单跑。三项合计 131/131，不能代替真实 CLI 端点发现和独立审查。

## 2026-12-29 · 多文件操作原时限复验

`f1bb10b0f` 干净 Windows x64 验收树，`p611-operation` 完整执行 `packages/vault/test/operations.test.ts`。D 卷队列连续六次满足启动条件后，用本地 Vitest `run` 指定单文件、`--maxWorkers=1`，不改默认 5000 ms。98 过、0 败、0 跳过，未出现 worker 通信错误。包括同路径中间版本、崩溃子进程与逐步恢复。收集 2.57 秒，执行 62.13 秒。先前超时保留在下文。`creation-journal.test.ts` 的单独 29/29 来自 `a975fcf89`。独立审查仍待完成。

## 2026-12-29 · 本机重连在技能同步完成后才发放令牌

`bc18ff470` 只改 `apps/engine/test/local-control.test.ts`。Windows x64 独立桌面，`6fc0730d2` 加该测试差异。`u606-attach` 通过 4/4，0 失败、0 跳过。`u606-format`、`u606-lint` 和 `u606-types-engine` 通过。

复用本机控制测试已有的套接字定位替身，在随机 Windows 命名管道启动实际服务。阻塞技能同步期间，在同一服务完成独立状态请求，确认 `/attach` 的响应仍未发出。放行后成功路径收到渲染令牌。同步失败或同步中关停返回 503，均无令牌或状态内容。关停后拒绝再次重连，不重复触发同步。原 400 和 409 标准信封用例也通过。此项没有使用正式 CLI 的端点发现，不能据此认定 Windows 上的发现及跨进程复用已验收。

## 2026-12-29 · 复查崩溃子进程入口

`a975fcf89`，隔离 D 卷，`u601-ops` 用真实进程退出和原 5 秒上限，试验把子进程对 Vault 总入口的导入收窄为直接导入相同两个类。`operations.test.ts` 选中 11 例，3 过、8 超时、87 未选，另有 `onTaskUpdate` 通信超时。同路径中间版本通过，程序退出后恢复仍超时。新导入未解决问题，已恢复原夹具。保持正式超时和持久化要求，等可用 SSD 写入卷满足阈值或 D 卷持续低负载后以原文件复验。

## 2026-12-29 · 日志整文件重跑

`a975fcf89`。两次读取 Windows D 卷当前磁盘队列均 ≤ 4 后按原五秒时限启动，运行中外部负载仍有变化。`u600-journal` 的 29/29 例均通过，含拒绝预留、硬链接、失锁与进程退出。`u600-ops` 重跑上轮七个超时项，5 过 2 超时、91 未选。同路径中间版本 5350 ms，第一步之后的崩溃恢复 5501 ms（步骤下标 1）。不据此签整个操作套件。

## 2026-12-29 · Windows 技能空文件与落盘顺序

`6cb4f6684`。本次在 `ba45e6479` 加上 `packages/vault` 的日志、写入、操作层和 `apps/engine/src/bundled-skills.ts` 的工作区差异。Windows x64，独立桌面，D 卷隔离临时目录与缓存。命令按单文件 `pnpm exec vitest run <文件> --maxWorkers=1` 的本地 Vitest 入口执行，除定向选取外均沿用 5000 ms 上限。

只有 Windows 新建的多文件技能目录显式提供预留授权。上一项正文已刷盘且核对后，才独占创建下一项空暂存。前一项受理与下一项空句柄身份一起写入正式日志。只预留一个句柄，下一项重新校验授权、版本、父目录、空文件和链接数后才写正文。未登记新树、混合路径拼写、已有目标和逐步回执不走此路径。正式改名是否已生效由持久记录确定，无法认领的外来条目保留待核对。

| 批次 | 结果 | 解释 |
| --- | --- | --- |
| `u593-red` | 0 过、7 败、20 未选 | 旧实现没有下一项空暂存的持久凭据 |
| `u594-journal` | 25 过、2 超时 | 七个新反例通过。原有异常退出后外部修改、逐步回执超时 |
| `u595-journal` | 28 过、1 超时 | 增加拒绝预留与硬链接，九项新增均通过。原有异常退出后外部修改仍超时 |
| `u596-journal` | 27 过、2 超时，1 个工作进程超时 | 上述两项均过。纯新建的正式提交改名前后失锁两项超时，另有 `onTaskUpdate` 超时 |
| `u596a-journal` | 4 过、25 未选 | 按上述四个首败的原用例名复验通过 |
| `u595-owned-skill-directory`、`u596-owned` | 2 过、2 超时 → 4 过 | 保留复制后的用户文件、同名目录拒绝与无覆盖目录移动 |
| `u595-operations`、`u596a-ops` | 76 过、22 超时 → 15 过、7 超时、76 未选 | 复验按原 22 个名字筛选。第二次另有 `onTaskUpdate` 超时 |
| `u595-engine`、`u595-bundled-skills`、`u595-existing-parent`、`u595-exclusive-create`、`u595-watch-create-receipt` | 3、1、2、1、4 例全过 | 随包技能、目录与文件创建、观察回执。`u595-format`、`u595-lint` 和两包 `tsc --noEmit` 通过 |

七项未过涉及同路径中间版本、一处失锁的三种注入点、后续步骤失败后的原件保护和崩溃恢复第 0、1 步。11:40 D 卷当前磁盘队列实测 45，随后降到 9。工作进程通信超时和磁盘负载是同时观察到的情况，不能据此消去失败或放宽门槛。须在负载回落后复验，并保留打开技能的冷启动测量、文件内容核对和独立审查。

## 2026-12-29 · 首次安装登记目录与逐项受理

Windows x64，`898971f86` 的主检出加本次增量，落在 `673bc5915`。只对不存在、纯新建、多文件、有逐项授权的整项技能适用。已存在目录、只读库、修复、混合操作、需提交凭证或逐步观察的路径均不新增预建目录。初始日志正式发布后，锁内按层创建并一次保存父身份，后续不得重建。每项仍在写正文前登记文件句柄，刷盘后核实字节并登记受理，再独占发布。没有跨技能合并，没有新日志字段。

`pnpm exec vitest run <文件> --maxWorkers=1` 的本机 Node 等价入口，逐文件串行。`u567-tree` 新增 6 例全失败，另 12 未选。`u567-skill` 首次安装一例失败，另 2 未选。修订后 `u568` 的创建日志 18、独占创建 1、已确认父目录 2、个人技能目录 4、多文件操作 98、内置技能 3，共 126/126，定向格式、lint、Vault 与引擎类型检查通过。

独立复核补两例目录大小写，`u569-case` 实跑 4 例，2 过 2 败，16 未选。已有祖先为 `Parent`、请求为 `parent`，或同一清单有 `References` 和 `references` 时，原先预填路径可能不符或误报重名。先检查目录各段的实际拼写和清单内部重叠，有歧义时由逐项写入登记真实名称，保持严格身份相等。`u570` 两份文件 `packages/vault/test/creation-journal.test.ts`、`apps/engine/test/bundled-skills.test.ts` 分别 20/20 和 3/3，定向格式、lint 及 Vault 类型检查通过。验证失锁发生在日志改名前和改名后、重开两次的状态、无关文件不变。未打开文件的父目录被移走或替换，恢复明确保持 `needs_attention` 和第 3 项诊断。

## 2026-12-29 · 丢失写租约时按正式记录恢复

`u553-lease` 在 `63db1f752` 加 `926355b77` 的两例，Windows 单文件 Vitest 12/12。正式改名前失锁，重开仅按原 prepared 记录回滚。改名已完成再失锁，二次打开仍保留全部 3 份原件及 committed。两次恢复都核对幂等。

## 2026-12-29 · 技能安装中断与新建日志

Windows 单文件 Vitest，`--maxWorkers=1`，每次一个文件。技能同步在真实操作回滚后拿到了 `needs_attention` 记录，但仍把冲突文件当作已知版本覆盖。`u548-red` 在 `7d6135828` 加 `013fd5452` 的用例中失败，另 1 项未选。`1a939f064` 仍逐项检查字节，仅为未决的技能暂停安装并上报健康中心。`u549-skill` 2/2，重新开库后连调两次同步，核对独立写入、未决回执和相似名称的其他技能。未经过真实桌面重连协议。`u549-boot` 启动回滚 11/11。

`u550-red` 在 `1a939f064` 加 `832f2a085` 的测试，9 过、1 败。同目录 3 份新文件在 Windows 写日志 10 次，目标 9 次。`0c89645b6` 对无需保留提交证明的多文件纯新建，提交前核对原父目录且新建与回滚暂存名均消失才一起登记清理完成。任何未决名仍走逐项核实。`u551` 六份测试依次为创建 10、独占创建 1、原父目录 2、技能目录 4、随包技能 2、操作日志 98，合计 117/117。两种借名均保留外部字节、诊断和正式文件。没有据此推断冷启动达标。

## 2026-12-28 · 同一父目录下的纯新建

Windows 独立桌面，`8193e384e` 加相关工作区差异，收于 `0876303b3`。在有发布前检查、无逐步回调、无额外提交证明的纯新建批次内，同一目录的后续暂存路径与首个文件一同登记父目录身份。逐文件重新授权，记录句柄和受理状态后才能发布。三个同目录文件最多写入十次日志。没有换用延时刷盘。

u362-creation-red 初测 4 过、3 败。除日志写入次数外，移动父目录后，无论有无同名替代目录，旧实现均错误完成。u367-creation 8/8，含父目录变化、同名竞争和子进程退出后恢复。外来暂存文件即使同内容也保留并标记 needs_attention。按文件分别执行 Vitest，exclusive / parents / owned / skills / operations 各 1、2、4、1、98 项通过，以上共 114/114，无跳过。批次和退出码见本机 2026-12-26-delivery-0948 下的 u367 同名日志。实际启动收益须由 E1 另验。

- **票据**：[tasks/10-engine-vault-and-transport-hardening.md](../tasks/10-engine-vault-and-transport-hardening.md)
- **分支与提交**：
  - 实施分支：`feat/a10-engine-vault-hardening`（基线 `83c8832e4`，最终提交 `2ec11a8ec503e1f73f8552a8fa30cd2806476585`）
  - 只读顾问回执：[`t1gt/report01.md`](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gt/report01.md)（租约身份回收与首次租约核验失败永久停写方案）
  - 独立审查回执：[`t1gs/report09.md`](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gs/report09.md)（`APPROVE`）
  - 双亲合并提交：`93f1da5fa9f119e61cad325baa9b2ee67411c31a`（零冲突合入 `feat/workbench-delivery-integration`）
  - Lead 整合清理提交：`f428289f4`（移除未使用的 `write-file-atomic` / `@types/write-file-atomic` 依赖并同步 `pnpm-lock.yaml`）、`1d88ad00e`、`1c19c7e82`、`346f96d9a`（修复 Wave 1 全仓 `typecheck` 与 `check:ok-css` 漂移）、`6bbeae09f`（修复 Wave 1 E2E 门禁捕获的 4 项问题：Desktop Lightning CSS `cssTarget` 折叠 `animation-timeline`、Safe `UnlockScreen` `key` 重挂载、MCP `setEnabled` 先 `advanceApproval` 再 `invalidate`、以及 `candidates.ts` 放行档案附件 `@` 引用）
- **验证平台**：Windows 11 Pro x64（Node `v24.21.0`，pnpm `12.10.1`，独立桌面 `WinSta0\HuhuIso_*`）

## 核心交付核对

1. **启动回滚、单写者锁与 `VaultIndex` 首建取消（K09）**：
   - `apps/engine/src/boot.ts` 改为 `defer` / `onStop` 栈式回滚，启动中途异常或 `AbortSignal` 取消时彻底释放锁、watcher、索引、服务与临时文件；`VaultIndex` 支持首建取消与 `close()` 清理。
   - `packages/vault` 统一经 `VaultFiles.withOperation` 与首次租约核验失败不可逆停写门闩保护普通写、暂存恢复与锁清理；严格保留 `Vault.close()` 持锁期间删除 `writer.pid` 再在 `finally` 释放锁的顺序。
2. **`VaultWatcher` 先订阅缓冲再枚举补漏与字节级技能校验（K09）**：
   - `VaultWatcher.start()` 先建立原生订阅与事件缓冲，再单次枚举补漏；保留轮询降级、重订阅与取消重开；`syncBundledSkills` 保持字节级 SHA-256 校验，单字节篡改可检出。
3. **HTTP/WS 传输与存储增量化（F10 / F13）**：
   - 统一 HTTP 错误信封与按主体限流（`429` 完整保留结构化信封与 `retryAfterMs` / `Retry-After`）。
   - WS 断连释放大缓冲并切换 O(1) 环形队列（256 × 4 MiB 帧预算，24h 会话寿命单列）。
   - `HerdrClient` 信用合并、CLI SSH 续传跳过已上传偏移、`NotificationStore` 与 `GatewayAudit` 增量落盘。
4. **流式 `importPackage` 对比基线（E2 固定 64 MiB ZIP 双侧实测）**：
   - 原始记录：`temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/baselines/a10-streaming-import-compare.json`
   - 固定测试包：`67,127,288 B`（SHA-256 `a6f322f5da07cbbfa5997a26a54597763d0a71397ed6495521c92090fa6f9b17`，9 个条目解压后 9/9 SHA-256 校验通过）
   - 基线 `main`（`f5f3dffdc5`）：OS `maxRSS` 峰值 `256.57 MB`（增量 `+135.18 MB`），导入后 RSS `255.83 MB`，耗时 `131.91 ms`，1 成功 / 0 失败。
   - A10 流式解压（`346f96d9a`）：OS `maxRSS` 峰值 **`211.01 MB`**（增量 **`+87.86 MB`**，峰值增量下降 **35.0% / -47.32 MB**），导入后 RSS **`132.10 MB`**（常驻下降 **-123.73 MB**），耗时 `727.53 ms`，1 成功 / 0 失败。
   - 中途 `AbortSignal` 取消实测：`7.54 ms` 立即中止，`targetExists: false`，`leftoverStaging: []`；`PlanDatabase` 排除规则保持通过。

## Wave 1 组级整合门禁验证结果（Lead 串行执行）

- **静态与构建门禁（全部通过）**：
  - `pnpm typecheck`（27 工作区项目，`--workspace-concurrency=1`）：**通过（0 错误）**
  - `pnpm build`（CLI + Web + Desktop `electron-vite`）+ `pnpm check:ok-css`：**通过（7.97s，A 0 / B 0 / C 0）**
  - `node scripts/check-lint-rules.mjs`（91/91）、`node scripts/check-css-classes.mjs`（1,742 类 / 55 例外）、`node scripts/check-css-duplicates.mjs`（27/27）、`pnpm knip`（0 冗余）：**全部通过**
- **隔离桌面 Wave 1 Playwright E2E 门禁（`--workers=1`，`WinSta0\HuhuIso_*`）**：
  - `tests/e2e/shell.spec.ts`（保险箱多账号与锁定）：**1/1 通过**
  - `tests/e2e/workflows/safe-tags.spec.ts`：**10/10 通过**（发现并修复 A05 真实回归：`SafeModule.tsx` `UnlockScreen` `key` 包含 `generation` 导致锁定后状态刷新清空正在输入的密码，已补单测 `personal-workspace.test.tsx` 45/45）
  - `tests/e2e/workflows/tasks-conflict-drafts.spec.ts`：**3/3 通过**
  - `tests/e2e/workflows/ledger-ux10.spec.ts`：**7/7 通过**
  - `tests/e2e/workflows/mail.spec.ts`：**14/14 可执行用例通过**（7/7 Graph/Web 含富文本双轨与响应丢失回查 + 7/7 非钥匙串桌面用例含 9 MiB 流式附件上传与原生附件导入）；另 **10 条桌面 IMAP 存凭据用例受本机 Windows 凭据管理器配额阻塞**（`TotalTargets=470`，含 436 条历史遗留 `HUHU.Workbench.ModuleCredentials.v1` 条目，`CredWriteW` 返回错误码 `8` `ERROR_NOT_ENOUGH_MEMORY`；遵循 `AGENTS.md` 不删除用户本机全局数据原则，留待干净 Windows CI 与用户确认后核验）
  - `tests/e2e/knowledge/editor-parity-closeout.spec.ts`：**25/25 通过**
  - `tests/e2e/workflows/u04-notes.spec.ts`：**6/6 通过**
  - `tests/e2e/workflows/archives-tabs.spec.ts` + `viewers.spec.ts` + `comments-s4.spec.ts`：**29/29 通过**（发现并修复 A02 真实回归：Desktop `electron.vite.config.ts` 未指定 `cssTarget` 导致 Lightning CSS 将 `animation-timeline` 折叠进 Chromium 152 不支持的 `animation` 简写；并修复既有 `candidates.ts` 对 `.huhu/notes/archives/` 档案附件 `@` 引用的误过滤）
  - `tests/e2e/workflows/mcp-aggregation.spec.ts`：**12/12 可执行用例通过**（1 跳过，需桌面 OAuth 钥匙串；发现并修复 A09 真实竞态：`mcp.sources.setEnabled` 须先 `advanceApproval` 再 `runtime.invalidate`，`mcp-sources.test.ts` 52/52 通过）
  - `tests/e2e/workflows/gateway-availability.spec.ts` + `gateway-package-boundaries.spec.ts`：**5 通过 / 1 跳过**
  - `tests/e2e/workflows/public-host-routing.spec.ts`（同端口与双 registry）：**1/1 通过**
  - `tests/e2e/workflows/plugin-cold-start.spec.ts`（旅程 1）：**1/1 通过**（同步 `mcp` 默认核心插件 Rail 预期）
  - `tests/e2e/workflows/acceptance.spec.ts`（关闭前提示导出数据包）：**1/1 通过**

### 2026-12-23 整合复核修订

上文为首轮历史判断。10 条邮件用例重跑仍失败，应用所用的独立凭据适配器测试同样返回 Windows 错误码 8。数量和错误码不足以确定具体配额或全部失败根因。未处置用户凭据，完整宿主覆盖仍须验证。详见 [A04](04-mail-richtext-oversized-and-outbox-recovery.md)。本轮档案、保险箱和 MCP 的实跑及新增风险分别见 A06、A05、A09。

## 2026-12-27 · 首建与独立桌面 e300ddd1b

启动期间的宿主关闭须终止首建且不发迟到就绪。首个 反例及类型检查修正后，启动回滚 11/11。e300ddd1b 首建取消、缺行、进程退出与回滚通过。

## 2026-12-27 · Windows 进程恢复、来源和界面复验

`9ba68945c` 首次本地读取回调重入关闭时，已启动线程的归属尚未登记。`3d0ffa249` 改为先登记再读取，仍等两线程退出才关闭语料，12/12。首败与复验。

## 2026-12-27 · 同步确认与跨进程存储回读

Windows 文件操作实跑 149 过、38 未选。NTFS 沿用同名旧文件的创建时间，跨独占移动保留同一文件句柄后，完整多步操作 98/98，另有同名替换拒认、技能安装和回执检查。完整清理后复制到另一目录不再重认暂存文件。

## 2026-12-27 · 09:04 桌面六态、技能安装与同步反例

部分。d3ba3add8 连续创建崩溃与回放 4/4、操作 98/98、技能 1/1。首次安装 11 份文件，日志刷盘 50→39，数据刷盘仍为 11，耗时未证明改善。 单测 计数与回读

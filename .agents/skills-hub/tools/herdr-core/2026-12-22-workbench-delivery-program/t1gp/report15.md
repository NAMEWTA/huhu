# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task15.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task15.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report15.md`
- 业务验收报告 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\evidences\10-engine-vault-and-transport-hardening.md`（由 Lead 维护）
- 执行结果 — done

## 成果与运行指针

- 本轮按 `task15.md` 与 `../t1gs/report04.md` 执行。工作区 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`，分支 `feat/a10-engine-vault-hardening`。开工先用 `git status --short --branch` 确认分支和空工作区。从 `8772ce38a7d67c76c18dca303a57ecd4f53fd770` 追加一笔提交 `167d85e53b78907238fa09b90d186a185f28cdb1`，树 `6e3f5249287ad2246dc1d151da5186b012f7a361`。共 35 个文件，增加 1033 行、删除 189 行。
- 受影响入口为 Vault 写者获取、续期、关库和异常退出，监听首建与补扫，ZIP 导入导出与摘要，事件诊断，浏览器上传、CLI、本机控制、能力 HTTP 和 MCP。沿用现有主体、工具权限、会话及句柄校验。成功响应和恢复目标约定保留。结果不确定时保留原业务标识供核对，不换键重发。
- 范围复核覆盖原 A10 清单、上轮授权的 `context.ts` 和 `capabilities/package.ts`、本轮追加授权。插件只改 `plugins/tasks/test/persistence-http.test.ts` 原第 2841 行断言。两份 E2E 各仅替换一处断言，CLI 公开端点原第 307 行仅切换拒绝夹具。未改插件生产代码、workbench-app、permissions.ts、外部插件授权、PlanDatabase 的 DELETE 模式、依赖和锁文件或 Change 文档。未派发、合并或推送。

## 审查项与证据

| 项目 | 改动及验证 |
| --- | --- |
| B1 | 核查已安装的 `proper-lockfile/lib/lockfile.js`，其续期和退出清理按路径登记。Vault 写锁改用现有 `renameNoReplace` 独占发布带随机实例文件的非空目录。核验目录和实例文件身份，丢失或核验抛错即停写、注销本实例计时器和退出钩子。正常关闭核对 PID 文件身份及内容，持锁删除 PID，finally 中复验后只删除自己的实例文件并非递归释放空目录。活 PID 即使心跳滞后仍拒绝抢锁。测试模拟 PID 发布前及首次关闭前换主、读身份抛错、旧写者退出与续期，核对 B 的 PID、锁、可写性和 C 被拒绝。 |
| M1 | 健康原生路径保留先订阅后单次枚举。轮询和重订阅补扫读取内容哈希，大文件按 64 KiB 分块。缺失基线时保守刷新一次。固定身份、长度及两个时间字段，在无文件事件下检验旧词消失、新词命中和第二次补扫无重复通知。 |
| M2 | BrowserPackages 的 PUT 复用 EngineClient，覆盖 200、413、401 和非 JSON 502 的表单提交与显示。CLI 只解析结构化信封，保留状态回退和 429 的等待值。本机管理两端同批切换 400/409 并拒绝旧字符串，验证非 JSON 回退。MCP 恢复保存失败返回 503 信封，429 保留 JSON-RPC 和 Retry-After。TW5 验证实际 401、ok=false 与 PERMISSION_DENIED。两份 E2E 保留原 400、404 状态校验并对齐错误码与消息。 |
| M3 | 收到 401 立即冻结浏览器会话，当前请求脱离会话取消后读取响应，保留服务端 rejected 证据。已提交后撤权、损坏回包或断流按 unknown 处理。数据包 complete 与邮件附件提交后撤权保留原句柄且不可盲重试。超限在受理前拒绝，409 保留 VERSION_CONFLICT。 |
| M4 | 按当前 ZIP 写入器的 16 位计数和元数据开销设定双向上限，含清单共 65,535 项、中央目录 8 MiB、清单 JSON 16 MiB。入表和解析前检查，保留单文件 200 MiB、正文共 4 GiB。校验 ZIP64 locator 磁盘号与盘数、尾记录声明长度和邻接、普通与 ZIP64 目录一致性、非描述符条目的本地 extra 长度与中央值。覆盖合法档案及矛盾、超限输入，拒绝时无半成品。 |
| M5 | watcher 首建和退订双失败时以 AggregateError 保留原主错为 cause 并汇总清理异常。经 watcher 和 boot 两层注入，验证不重复退订、SQLite 关闭、写锁可重开。 |
| N1 | 事件分发前捕获本地序号和受限事件类型，监听器改写事件后拒绝，诊断仍使用原始序号，不输出载荷、路径或凭据。 |
| N2 | 导入预检、导出发布后的 SHA-256 读流都接入原 AbortSignal。首块后取消验证读流已销毁、读取量小于文件长度，导入未生成新库，已发布归档保留。 |

### Windows 发布异常处理

写锁发布和异步恢复分别遇到过一次独占移动系统错误 5。在未发布、目标仍不存在且暂存身份相同的前提下，Windows 最多额外等待 25、50 毫秒各一次，重复的仅为同一目录的独占移动。已有目标和已成功发布的目录不会被覆盖或重发。恢复仍在等待后检查取消，原有空目录移除后不引入新的等待点。测试注入短暂拒绝、取消、竞争目标出现三种路径。

## 验证与运行记录

Windows x64，Node v24.21.0。以下用例在本次提交形成过程中的工作区差异上逐文件运行，包含原 A10 的 33 个文件。各文件只计最后一次结果，不叠加复跑。每次占用同一互斥槽前检查可用物理内存与 C、D 卷，并在运行期间复测。可用内存满足 12 GiB 门槛，C 约 43 GiB 可用、使用率约 82%，D 约 249 GiB 可用、使用率约 73%。NTFS 的 `df -i` 未提供 inode 用量。

```powershell
$env:Path='D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin;'+$env:Path
$env:TEMP='D:\Document\code\huhu\temp\win-tmp'
$env:TMP=$env:TEMP
$env:GIT_CEILING_DIRECTORIES='D:\Document\code\huhu\temp'
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run <下表单个文件>
```

- 事件投递文件另设 `HUHU_P06=1`。仅 `apps/engine/test/engine.test.ts` 加 `-t vault.indexEntries`。任务插件复验、后续 HTTP、ZIP、内核和相关复跑在命令末加 `--testTimeout=30000`，未改仓库超时配置或用例内的单独时限。
- 同一互斥入口下依次执行 `exec oxfmt --write @ts` 和 `exec oxlint -c oxlint.json @ts`，@ts 为本提交全部 35 个 TS/TSX 文件。两项退出 0，Oxlint 零诊断。Vitest workspace 和启动器 Node DEP0190 提示未影响退出码。
- 暂存路径逐项比对，`git diff --cached --check`、提交后 `git diff HEAD^ HEAD --check`、`git diff --check` 通过，`git status --short` 为空，未见本工作树的 Vitest、tsx 或验证槽进程残留。
- 合计 42 个文件，532 通过，0 失败，12 跳过，49 未选，0 在跑。跳过项涉及 Linux 信号、Linux 目录重订阅、Windows 原生自写回声限制、数字 UID、符号链接、IPv6 回环和非 Windows Herdr Core，另有任务插件跨 Vault 本机名额用例依赖 getuid。未将跳过或未选计入通过。

| 定向测试文件 | 通过 | 跳过或未选 |
| --- | ---: | ---: |
| `apps/cli/test/call-http.test.ts` | 1 | 0 |
| `apps/cli/test/public-engine.test.ts` | 6 | 0 |
| `apps/cli/test/ssh-client-files.test.ts` | 1 | 1 |
| `apps/cli/test/ssh-resume.test.ts` | 4 | 0 |
| `apps/desktop/test/engine-supervisor.test.ts` | 10 | 0 |
| `apps/engine/test/boot-rollback.test.ts` | 9 | 0 |
| `apps/engine/test/bundled-skills.test.ts` | 1 | 0 |
| `apps/engine/test/endpoint-contract.test.ts` | 4 | 0 |
| `apps/engine/test/engine.test.ts` | 1 | 49 未选 |
| `apps/engine/test/knowledge-package.test.ts` | 1 | 0 |
| `apps/engine/test/local-control.test.ts` | 1 | 0 |
| `packages/herdr-client/test/frames.test.ts` | 16 | 0 |
| `packages/herdr-client/test/herdr-core.test.ts` | 1 | 4 |
| `packages/kernel/test/browser-package.test.ts` | 1 | 0 |
| `packages/kernel/test/capability-http.test.ts` | 3 | 0 |
| `packages/kernel/test/dispatcher.test.ts` | 35 | 0 |
| `packages/kernel/test/event-log.test.ts` | 3 | 0 |
| `packages/kernel/test/gateway-audit.test.ts` | 2 | 0 |
| `packages/kernel/test/home-dashboard.test.ts` | 3 | 0 |
| `packages/kernel/test/home.test.ts` | 8 | 0 |
| `packages/kernel/test/idempotency.test.ts` | 6 | 0 |
| `packages/kernel/test/journal-lock.test.ts` | 2 | 0 |
| `packages/kernel/test/kernel-exposure.test.ts` | 102 | 0 |
| `packages/kernel/test/mcp-recovery.test.ts` | 8 | 0 |
| `packages/kernel/test/notifications.test.ts` | 7 | 0 |
| `packages/kernel/test/package-digest.test.ts` | 2 | 0 |
| `packages/kernel/test/public-host-http.test.ts` | 10 | 0 |
| `packages/kernel/test/public-workbench.test.ts` | 5 | 0 |
| `packages/kernel/test/server.test.ts` | 22 | 1 |
| `packages/kernel/test/task-mcp.test.ts` | 1 | 0 |
| `packages/kernel/test/transfer-handles.test.ts` | 1 | 0 |
| `packages/kernel/test/transfer-http.test.ts` | 7 | 0 |
| `packages/kernel/test/workbench-event-delivery.test.ts` | 3 | 0 |
| `packages/vault/test/bundled-skills.test.ts` | 1 | 0 |
| `packages/vault/test/engine-endpoint.test.ts` | 2 | 0 |
| `packages/vault/test/package.test.ts` | 42 | 0 |
| `packages/vault/test/vault-index.test.ts` | 28 | 1 |
| `packages/vault/test/vault.test.ts` | 23 | 1 |
| `packages/vault/test/watcher.test.ts` | 16 | 3 |
| `packages/workbench/test/browser-packages.test.tsx` | 4 | 0 |
| `packages/workbench/test/engine-client.test.ts` | 62 | 0 |
| `plugins/tasks/test/persistence-http.test.ts` | 67 | 1 |

### 首次异常与处理

1. `plugins/tasks/test/persistence-http.test.ts` 首跑 49 通过、18 个默认 5000 ms 超时、1 跳过。另有 1 次未处理的本机 ECONNREFUSED，最后关联到“排队、发送未知与迟到回执沿用原运行”。保持断言不变，使用 30 秒默认时限重跑整个文件，67 通过、1 跳过，无未处理错误。TW5 丢失 POST 回包的 echo、list、none 三例均通过。未推定连接错误根因。
2. `packages/workbench/test/browser-packages.test.tsx` 首跑 4 例均在 Radix 布局阶段因 jsdom 缺少 ResizeObserver 失败。仅补测试环境替身，仍经实际组件、表单和 EngineClient 运行，4 例通过。
3. `packages/kernel/test/public-host-http.test.ts` 首跑 9 通过、1 失败，写者目录独占移动遇到 Windows 错误 5。复验 10 通过。`packages/kernel/test/kernel-exposure.test.ts` 首跑 101 通过、1 失败，MCP 导入恢复发布目录也遇到错误 5。补充上述独占移动保护及故障注入后，整个文件 102 例通过。

## 阻碍与接续

- 交 Lead 单独执行 `tests/e2e/workflows/public-host-routing.spec.ts` 的“同端口与双 registry”及 `tests/e2e/workflows/plugin-cold-start.spec.ts` 的“旅程 1 · 全新 Vault 双端首屏、后台调度与 CLI 和公开 MCP 目录，全关后恢复”。两者本轮只修改断言。按约定未运行 E2E、全量套件、构建、打包、类型检查、全仓 lint、knip 或视觉取证。
- Windows 使用命名管道替代 Unix 套接字地址验证真实 HTTP，未实跑 Unix 套接字。写锁换主和退出采用模拟，未实跑跨进程强杀。无事件补扫使用固定时间夹具，Linux 原生重订阅仍待平台实跑。降级轮询需要读取文件内容，未作性能提升结论。
- 大包复测沿用 `D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/baselines/e2-hot-ops.json` 的 `results.largePackageImport` 和同目录 `measure-e2.mjs:301–346`。建议固定同一份 ZIP 及 SHA-256，在独立进程串行记录调用前到发布或清理结束的 RSS 起点、峰值、增量及成功失败数，回读 9 个文件。本轮未重跑 E2。
- 前端按 Modern Web Guidance 的 search 与 retrieve 流程核对，临时指南已清理。自动审批拒绝了对本轮两个首跑残余测试目录的清理，返回 blocked by policy，进一步缩小到单个空目录仍被拒绝。已保留工作树外的 `D:\Document\code\huhu\temp\win-tmp\huhu-public-http-YReux0`（7 个夹具文件，共 373 字节）和 `D:\Document\code\huhu\temp\win-tmp\huhu-tasks-http-D8eQgU`（仅空目录，0 字节文件内容）。另有本轮 notifications 测试在同一临时根留下 huhu-set-7VO6Jr 和 huhu-set-bPsXBC，分别为 612 和 47 字节。上述四处合计 11 个文件、1032 字节，不含目录开销。 复用的 wt-slot-2 由 Lead 管理，保留供复审。
- UTF-8 临时稿与终稿同目录，复核派发身份、提交和空工作区后无覆盖原子改名，回读核对。

## Lead 验收

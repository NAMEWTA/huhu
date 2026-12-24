# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task14.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task14.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report14.md`
- 业务验收报告 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\evidences\10-engine-vault-and-transport-hardening.md`（由 Lead 维护）
- 执行结果 — done

## 成果与运行指针

- A10 在 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2` 的 `feat/a10-engine-vault-hardening` 完成。起点 `83c8832e432aff0ca6c101c7c446ea95808c3f34`，提交 `8772ce38a7d67c76c18dca303a57ecd4f53fd770`，树 `e0e2f1042cd55eae7c217c41d414c204ddbd8a56`。首条命令 `git status --short --branch` 确认分支正确且无存量改动。
- 依据 task14、票据 10、规格第二节、D-03/D-04、共享上下文、性能手册 3.1 和 S1–S8、架构审计相关条目。用户在本轮追加授权两处最小接线，实际 EventBus 在 `packages/kernel/src/context.ts`，调用恢复的入口在 `packages/kernel/src/capabilities/package.ts`。未新增同名总线或第二套 ZIP 解析器。
- 影响入口包括开库、索引首建与关库，三类能力 HTTP 客户端操作、WS 事件流，数据包恢复，终端、SSH、传输授权、通知、审计与设置。仍按 Vault、主体、会话与原权限判定可见性。正常读写保留既有参数、结果及提交语义，失败区分拒绝、未受理与结果未知。已受理写入仍按原键查回执，不换键重试。

## 行为与红线自检

1. **K09 与 S5**。启动按资源登记释放动作，停发新工作并取消调度、计时、附件和首建，逆序清理控制、描述、监听、服务、插件、订阅、SQLite 和 Vault。清理错误汇总后再上抛。写锁取得后独占暂存并原子发布 PID，失败回滚。关闭复用一次释放，核对锁及 PID 文件实例和 PID 内容，持锁删 PID，finally 解锁。覆盖写入失败、删除异常仍释放、同值文件替换、重复关闭与竞争开库。订阅者同步异常与异步拒绝只记录事件类型和序号，不输出载荷、用户路径或原始异常。
2. **K09 监听与技能**。先登记回执和原生事件缓冲，再枚举一次，索引复用同一快照，首建结束前补齐缓冲。有效文件身份不触发全树内容哈希，变化比较使用大小、时间修订和按需内容核验，保留自写过滤、轮询接替、Linux 新目录补扫和重订阅。轮询降级无原生缓冲，长首建后立即复查。开发态仅复用本轮发现时读取的字节，发行清单逐项核验 SHA-256，每次仍比对安装字节，保留用户文件并上报异常。未抽离内置插件登记。
3. **S4 与 S1**。HTTP 能力及相关入口使用结构化错误。429 在现有契约中使用 INTERNAL、retryable、details.reason、retryAfterMs 和 Retry-After。工作台保留服务端码、消息与等待时间，非 JSON 有回退，401 冻结会话。Web 同主体共享配额，其他主体和独立本机凭据隔离。WS 按组维护客户端集合，按序号环形寻址并按字节淘汰，1 秒断连宽限后释放帧并留水位，过期游标强制 resync。保留 1000 帧、每组 4 MiB、每连接 1 MiB 预算，256 会话上限与 24h 寿命独立。
4. **S6 与 K10**。按位置分块读取 ZIP 和中央目录，核对本地头、区间、数据描述符、路径、重名、清单与条目上下限。fflate 增量解压，流中核验 CRC、字节数和 SHA-256，逐文件落入同卷私有暂存，验证 Vault 元数据和知识回调后用 renameNoReplace 发布。保持单件 200 MiB、累计正文 4 GiB，排除自动化数据库、日志及本机状态。带 signal 的内核恢复和上传完成路径会在块间让出并清理取消的暂存，未带信号的桌面和邮件调用仍同步消费同一流式实现。元数据、清单 JSON 与文件路径表仍需占用内存。
5. **S2、S3、S7、S8**。仅对 Windows 可安全重探的读和打开操作最多尝试 3 次，不重放 append、fsync 或 close。幂等窗口和持久意图分治，歧义后 damaged 停写。首页与设置沿用原版本检查，统一独占随机临时名、刷新和原子发布。通知及审计按原窗口回读，磁盘约达 125% 时压缩。传输默认最多 256 个待领与在途句柄，领取后到 finally 才退还名额，满额明确拒绝。任务 MCP 用共享定时器，逐次检查撤权和截止时间。Herdr 合并背压信用，分片填入单帧缓冲。SSH 从 offset 续传并保持源摘要、意图与回执复核。停机或崩溃拒绝 whenReady 等待者。共享插件激活期间只取消本次等待，尚未受理的 handler 不会事后执行。
6. 仅改授权源与对应测试。未修改 plugins、PlanDatabase 的 DELETE 模式、permissions.ts、外部插件权限、workbench-app、版本号、锁文件、Change、派发清单或业务验收报告。未派生 Agent、创建额外检出、合并或推送。保留 Lead 分配的 wt-slot-2 交复审。

## 验证与运行记录

在 Windows x64、Node v24.21.0 上，按本提交形成过程中的工作区差异验证。每次只执行一个测试文件，表中取各文件最后一次结果，未重复计数。各命令前检查物理内存与 C/D 卷，满足定向验证门槛。复测内存约 33.7 GiB，可用空间 C 约 43 GiB、D 约 249 GiB，NTFS 的 df -i 未提供 inode 用量。验证采用以下前置环境和互斥入口。

```powershell
$env:Path='D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin;'+$env:Path
$env:TEMP='D:\Document\code\huhu\temp\win-tmp'
$env:TMP=$env:TEMP
$env:GIT_CEILING_DIRECTORIES='D:\Document\code\huhu\temp'
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run <下表单个文件>
```

- P06 文件额外设 `HUHU_P06=1`。仅 `apps/engine/test/engine.test.ts` 追加 `-t vault.indexEntries`，实测真实引擎的索引、搜索、读取和新增文件增量更新。
- 同一互斥入口逐次替换末段为 `exec oxfmt --write @ts` 和 `exec oxlint -c oxlint.json @ts`，@ts 为本提交全部 57 个 TS 文件，均退出 0，Oxlint 零诊断。暂存清单比对、`git diff --cached --check`、提交后 `git diff HEAD^ HEAD --check` 和 `git diff --check` 通过，`git status --short` 为空。未见本轮测试进程遗留，已删除本轮指南临时文件。
- 合计 33 个文件，407 通过，0 失败，11 平台或环境跳过，49 例未被定向筛选选中，0 运行中。跳过项涉及 Linux 信号与目录重订阅、Windows 自写回声用例限制、UID、符号链接、IPv6 回环和非 Windows Herdr Core。未将跳过项计作通过。

| 定向测试文件 | 通过 | 跳过或未选 |
| --- | ---: | ---: |
| `apps/cli/test/ssh-client-files.test.ts` | 1 | 1 |
| `apps/cli/test/ssh-resume.test.ts` | 4 | 0 |
| `apps/desktop/test/engine-supervisor.test.ts` | 10 | 0 |
| `apps/engine/test/boot-rollback.test.ts` | 8 | 0 |
| `apps/engine/test/bundled-skills.test.ts` | 1 | 0 |
| `apps/engine/test/engine.test.ts` | 1 | 49 未选 |
| `apps/engine/test/knowledge-package.test.ts` | 1 | 0 |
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
| `packages/kernel/test/notifications.test.ts` | 7 | 0 |
| `packages/kernel/test/public-host-http.test.ts` | 10 | 0 |
| `packages/kernel/test/public-workbench.test.ts` | 5 | 0 |
| `packages/kernel/test/server.test.ts` | 22 | 1 |
| `packages/kernel/test/task-mcp.test.ts` | 1 | 0 |
| `packages/kernel/test/transfer-handles.test.ts` | 1 | 0 |
| `packages/kernel/test/transfer-http.test.ts` | 6 | 0 |
| `packages/kernel/test/workbench-event-delivery.test.ts` | 3 | 0 |
| `packages/vault/test/bundled-skills.test.ts` | 1 | 0 |
| `packages/vault/test/package.test.ts` | 28 | 0 |
| `packages/vault/test/vault-index.test.ts` | 28 | 1 |
| `packages/vault/test/vault.test.ts` | 16 | 1 |
| `packages/vault/test/watcher.test.ts` | 13 | 3 |
| `packages/workbench/test/engine-client.test.ts` | 58 | 0 |

### 首次异常与复验

- watcher 首轮 12 通过、1 失败、3 跳过。回收站立即还原时把重复通知误报为 modified，已改用修订与哈希判定，保留无哈希的原生变更信号。复验 13 通过、3 跳过。
- public-workbench 首轮 4 通过、1 失败。外层 Host 路由的混合凭据错误仍是字符串，补齐 Host 和 Web 会话处理，复验 5 通过。
- Oxlint 首轮报告 watcher 的 no-unsafe-finally，将清理提取为 dispose，finally 统一等待，末轮零诊断。互斥启动器的 Node DEP0190 和 Vitest workspace 弃用提示未影响退出码。

## 阻碍与接续

- 交 Lead 复核 `packages/vault/test/vault.test.ts`、`packages/vault/test/watcher.test.ts`、`apps/engine/test/boot-rollback.test.ts` 及 Linux 上的重订阅和本地控制句柄。Windows 未实跑 Unix 控制套接字；本轮故障注入覆盖技能、监听、建索引、内置与外部插件、工具开放、端口冲突及首建取消。
- **两处范围外旧断言待 Lead 协调**。静态核对发现 `plugins/tasks/test/persistence-http.test.ts:2841` 仍断言字符串“未授权”，对应 TW4 GitHub 已认证事件用例，应核对 401 与 error.code 为 PERMISSION_DENIED。`tests/e2e/workflows/public-host-routing.spec.ts:66` 的“同端口与双 registry”仍断言字符串 ambiguous-credentials，应核对 400 与 error.code 为 INVALID_INPUT、error.message 为 ambiguous-credentials。两文件均未改、未跑，不计为已知实测失败。
- 按派发要求未运行全量测试、E2E、构建、打包、全仓类型检查、全仓 lint、knip 或视觉取证。以上结果限于所列用例，未对整合版本作验收结论。

### 大包流式导入内存复测指针

- E2 原件 `D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/baselines/e2-hot-ops.json` 的 `results.largePackageImport`，对应提交 `f5f3dffdc50ebf0f5f20c0ab55171cbfc08716b5`，同目录 `measure-e2.mjs:301–346`。8 个 8 MiB 二进制加 Vault 元数据，ZIP 67,127,283 字节，恢复 9 文件，1 成功、0 失败，原件记录导入 186.58 ms，RSS 起点 287,375,360 字节、峰值 405,626,880 字节、增量 118,251,520 字节。
- 原脚本使用随机载荷，进程内 15 ms 定时采样可能漏掉同步解压峰值。建议 Lead 固定同一份 ZIP 并记录 SHA-256，基线与本提交在同机同版本独立进程中串行对测，区分导出与导入。由进程外记录调用前至校验、发布或清理结束的 RSS，列出起点、峰值、增量、耗时、成功失败数并回读 9 个文件。另测带 signal 的块间取消，确认无目标和暂存残留。本轮没有重跑 E2，不宣称性能提升。

回执在指定目录以 UTF-8 写完整临时稿，核对身份、提交与洁净状态后无覆盖原子改名，并校验终稿回读。

## Lead 验收

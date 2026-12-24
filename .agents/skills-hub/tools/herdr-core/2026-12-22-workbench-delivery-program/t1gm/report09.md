REQUEST_CHANGES

# A08 账本独立只读审查

Windows · t1gm / task09.md · t1gp / wt-slot-2 · `feat/a08-ledger-undo-derived-index`

仅审查 `14b4effb6eb8172990b0b0a5b056f762b8e8caa7..5f67cc2cccdf5d062d653586c70d60904f616b96`。行号指目标提交。依据 A08 原票、spec、decisions Q8-A、蓝图 B9/K04、性能工程第四节、原型 32a9bf4d 和根 AGENTS.md。对照实施派发单和回执独立核查。

**重点结论**　流水页卸载后，确认框仍挂在工作台 Toast 中。独立模拟关窗、取消、再次切库并撤销，两个等待均能结算。未发现由 Records 卸载引起的死等。本轮发现 0 个 Blocker、3 个 Major、1 个 Minor。建议返修后再合入。

## Blocker

未发现。以下验证未接触真实账本，不能据此推断真实宿主在所有故障下均可正常退出。

## Major

### M1 连接替换或撤权后，旧的待删操作仍然存活

- `plugins/ledger/src/ui/record-deletion.tsx:14-23,31-46,71-99,110-116,202-213` 按 EngineClient 对象创建持有者。已登记的退出参与者、计时器和 Toast 均引用原持有者，只有 finish 清理。两次 vaultId 检查都读取旧客户端自身的 endpoint，无法判断当前工作台是否已更换连接。
- `packages/workbench/src/engine-client/client.ts:66-81`、`packages/workbench/src/engine-client/react.tsx:36-50,86-97`、`packages/workbench-app/src/workbench.tsx:144-157,227-228,429-438` 表明换端点会创建新客户端，Toaster 仍常驻。退出参与者由 `packages/workbench/src/state/exit-participants.ts:10-29` 的全局集合持有。测试 `plugins/ledger/test/record-deletion.test.tsx:146-152` 直接改同一 mock 的 vaultId，未覆盖真实对象替换。
- 内存复现中，A 库客户端 1 排队删除，切到同库客户端 2。旧持有者仍有目标，新持有者看不到它且接受第二笔。到期后旧客户端仍发起 list、previewBatch、confirmBatch 三次模拟调用。另按 `apps/web/src/main.tsx:40-52,121-139` 中止浏览器会话，待删目标和 Toast 仍在，直到到期才报会话失效。真实客户端的中止信号能拦截此时的 Web 请求，未观察到跨库写入或绕过服务端权限。
- 建议在工作台连接和插件可用性发生变化时处理旧持有者。普通切页保留倒计时，失效连接或撤权时撤下旧提示、解除退出参与者并结算等待，阻止旧端点继续发起删除。对已在途写入保留原键核实。补同库换客户端、断开重连、撤权再启用及退出选择期间失效的回归，断言任一时刻只有一个有效持有者。

### M2 首次查回执仍未确认时，原意图被丢弃，同笔流水可以换键再发

- `plugins/ledger/src/ui/record-deletion.tsx:23-28,71-75,110-134` 在失联后确实按原 intentKey 查询一次。但只要状态不是 completed 就抛出通用错误，finally 无条件清空目标。下一次 start 直接生成新键。`packages/kernel/src/dispatcher.ts:241-246,299-312` 明确区分 accepted、unknown、failed 和 completed。进行中的 accepted 仍有可能成功。
- 内存复现让 confirmBatch 失联，原键查询返回 accepted。首次结算拒绝离开，但 pending 已为空。对仍显示的同一本、同一记录、同一版本再点删除并立即结算，出现两次 confirmBatch 和两个不同意图键。第二次由用户再次点击触发，未发现后台自行重发。版本冲突保护仍在，不能用它代替原意图核实。
- 建议保留未确认状态、原键和原目标，提供原键复核入口，核实前阻止同一操作重新建键。明确失败应显示原失败原因，对未知结果不要宣称已撤销或已完成。`plugins/ledger/test/record-deletion.test.tsx:240-250` 仅覆盖首次回查即 completed，需补 accepted 后完成、unknown、查回执失败及再次点击。

### M3 系统校时可提前提交删除，缩短承诺的 5 秒

- `plugins/ledger/src/ui/record-deletion.tsx:86-106,137-159` 以 Date.now() 同时决定到期、撤销和取消退出后的剩余时间。独立探针只在 Node 进程内将 Date.now 模拟前调 10 秒，真实单调计时约 1.21 秒时已观察到 confirmBatch，目标也已清空。未修改操作系统时间。反向校时还可能大幅延长等待。
- 建议以同一单调时钟计算宽限期和暂停恢复时间。补充前后校时、4 秒撤销、4999/5000 ms 边界和退出暂停恢复用例，确认校时不会提前删账。

## Minor

### m1 Toast 消失后历史仍强引用旧客户端和查询缓存

`plugins/ledger/src/ui/record-deletion.tsx:76-82,110-116,202-210` 将持有 owner 与 target 的 React 元素交给 Sonner。共享封装 `packages/ui/src/components/feedback.tsx:105-112` 只调用 dismiss。安装的 Sonner 2.0.7 在 `packages/ui/node_modules/sonner/dist/index.mjs:136-143,182-197,364-368,386-387` 将已关闭项保留在历史。实测撤销后活动提示数为零，历史 description.props.owner.engine 仍等于原客户端，owner 的刷新闭包还持有 QueryClient。建议提示只携带轻量标识，从活动表订阅，结束后删除该表项，避免历史长期保留旧会话对象。

## B9 与退出链路复核

- `plugins/ledger/src/ui/Records.tsx:184-185,397-400,525,621` 与 `record-deletion.tsx:71-83` 绑定库、账本、记录、原版本及意图键，仅隐藏匹配版本。同一持有者拒绝第二笔，禁用其他单删入口，符合原型 `prototype/app.js:237-264` 单笔规则。普通页面切换不会提前提交。探针同客户端重复 start 被拒，导航后撤销零调用。
- `record-deletion.tsx:137-200` 的 DeleteNotice 直接订阅持有者，Dialog 由 `packages/workbench-app/src/workbench.tsx:153-157` 常驻的 WorkbenchToaster 渲染。`packages/workbench/src/shell/AppShell.tsx:244-263` 检查切库，`apps/desktop/src/renderer/main.tsx:85-103` 在退出参与者同意后才把 body 设为 inert。共享 `packages/ui/src/components/Dialog.tsx:138-161,262-273` 处理初始焦点与原生 cancel。
- jsdom 中卸载调用页面后，关窗、切库均出现 dialog[open]，焦点都落在“取消离开”。派发原生 cancel 后关窗返回 false、恢复计时，随后“撤销删除并离开”返回 true、记录零调用。这里只模拟了 Esc 对应的 cancel，未实测 Electron 键盘。应用正常切库会先结算，M1 发生在连接替换或失效路径。
- `plugins/ledger/huhu-plugin.json:63-69`、`plugins/ledger/src/shared/entries.ts:145-150`、`src/engine/index.ts:154-163,377-385`、`src/engine/records.ts:16-21,183-201` 沿用现有能力与权限。到期和立即删除共用原记录版本，取当前账本修订后预览、确认时复验，写入意图键与幂等键一致。`test/entries-engine.test.ts:240-251` 覆盖预览前及确认前冲突并回读新版本。

## Q8-A 与存储故障矩阵

- `plugins/ledger/src/engine/store.ts:64-70,138-171,276-290` 先查目录和源文件，再按内容版本复用冻结快照，写入仍克隆草稿、按原文件版本提交。`packages/vault/src/write.ts:17-23,69-75` 版本取自文件字节摘要。独立内存探针验证同内容复用、同业务修订改写、文件缺失拒读、原 ID 重建与目录移除，未命中旧内容。state.json 格式及唯一权威地位未变，写事务未双写 SQLite。
- `plugins/ledger/src/engine/index.ts:211-216,247-265` 与 `derived-index.ts:63-114` 以 vaultId、bookId、sourceVersion、businessDay、timeZone 和查询键匹配，并检查负载校验和及输出 schema。报表键含规范化输入，余额和当日预算合计各自独立。内存 SQLite 探针逐项改变六个维度均重新计算，同键复用。13 次打开路径均调用关闭封装。附件和实时计划没有从聚合索引回放。
- `derived-index.ts:11-60,70-114` 结合 `packages/vault/src/paths.ts:66-85` 检查库内路径，拒绝链接目录、非普通文件、多硬链接和既存 journal、wal、shm 旁文件。只读库在访问缓存前返回。设置 busy_timeout=0、journal_mode=MEMORY，遇残留旁文件直接回退并保留，未主动清除。仅确认损坏时尝试关闭后重建，其他错误回退计算。未实测 Windows 原生拒删句柄或真实断电。
- Vault 包由 `packages/vault/src/package/package.ts:33-46` 排除 cache，账本包由 `plugins/ledger/src/engine/backup/index.ts:66-86` 枚举事实与附件。Git 默认清单 `plugins/versioning/src/engine/sync.ts:77-96,117-124` 未加入账本或缓存。
- `plugins/ledger/test/derived-index.test.ts:89-132,136-260` 的 8 例覆盖 7 类条件。可写复用和删除重建、只读绕过、模拟 EROFS、模拟 EBUSY 加真实 BEGIN EXCLUSIVE、模拟 COMMIT 时 ENOSPC、截断及旧 schema 和坏行、关闭重开。对照无缓存只读结果，核对转账双边、报表、概览、两份附件元数据与字节及源文件。故障注入与同进程重开能验证相应分支，未模拟整机重启或真实填盘。

## 范围、测试及交接

- 指定基准是唯一直接父提交及合并基点。git status --short --branch、git merge-base、git show、git diff --stat、git diff --check 已核对。15 文件，新增 1061 行，删除 68 行。目标检出干净。仅涉及 plugins/ledger 和指定 E2E，未提前拆分 A21。src 下仅 engine、shared、ui，原两个文件已移至 shared/financial-health.ts 和 shared/loan-schedule.ts，无旧导出、兼容转发、引擎或共享层 UI 导入、新增 any 类型或 TODO。expect.any(String) 是断言。授权范围外的 `docs/upstream/ledger.md:90`、`THIRD_PARTY_NOTICES.md:521` 仍指向旧评分文件，交 Lead 同批更新。
- 逐条静查 `tests/e2e/workflows/ledger-ux10.spec.ts:125-259`。五条分别检查知识库第 4 秒键盘撤销和原版本、首页到期仅删除目标、外部更新拒删、切库 Esc 取消后撤销并往返、首页关窗立即删除后读取 state.json。定位与宿主入口匹配。前两条以回读为主，第 4 秒用例未监听写请求或等待原截止点之后再核对，零调用证据来自 `plugins/ledger/test/record-deletion.test.tsx:106-135`。建议增加跨原截止点的写请求计数。
- 本人经 `with-verify-slot.mjs -- node -` 串行执行内存探针。使用目标源码、真实 EngineClient 与模拟网络、真实 Sonner 和退出协议。jsdom 使用目标 Toaster、Dialog 与持有者，替代按钮、动效和原生 showModal。首次探针全量注入图标导致 Infinity 被同名图标遮蔽，第二次弹窗断言失败。改为只注入所需图标后，按原等待时间复测通过。读模型模拟文件与解析依赖，SQLite 探针使用内存库并代理句柄。未写业务数据。
- 实施回执报告定向 Vitest 12 文件最终 70/70、定向 Oxlint 通过。backup-engine.test.ts 首次 L11 超时 5227 ms，原命令复跑 3829 ms 通过，根因未定。本人未重跑 Vitest、Oxlint、Playwright、构建或全仓检查。无仍在运行的验证。未修改源码、提交或派发。

## Lead 验收

- 清单决定：`done`（0 Blocker，Q8-A 与卸载后退出确认均通过；采纳 M1/M2/M3 Major 与 m1 Minor，并追加授权同步更新 `docs/upstream/ledger.md:90` 与 `THIRD_PARTY_NOTICES.md:521` 及补强 4 秒撤销 E2E 写请求断言，已派发 `t1gp/task10.md` 返修后复审）。

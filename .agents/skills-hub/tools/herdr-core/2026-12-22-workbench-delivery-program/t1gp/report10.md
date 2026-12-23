# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task10.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task10.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report10.md`
- 业务验收报告 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\evidences\08-ledger-cross-page-undo-and-q8a-derived-index.md`（由 Lead 维护）
- 执行结果 — done

## 成果与运行指针

Windows，`D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`，`feat/a08-ledger-undo-derived-index`。已按 `t1gm/report09.md` 返修，待独立复审和 Lead 验收。父提交 `5f67cc2cccdf5d062d653586c70d60904f616b96`，追加提交 `f97844203234abd1faf079a2a6313a718e478127`，提交树 `5578639403982625493b31c170ab95984173ef3a`。暂存与提交树核对一致，7 个文件，提交后 `git status --short` 为空。

### M1 连接与权限

- `plugins/ledger/src/ui/deletion-connection.ts` 和 `record-deletion.tsx` 只允许当前工作台连接持有待删操作。普通页面卸载保留倒计时。更换客户端、浏览器会话中止或离线、引擎关闭或事件连接断开、工作台卸载最后一个常驻插件观察者、插件停用、丢失能力或库变为只读会撤下提示并释放计时器、退出参与者及订阅。挂起退出返回 false，不会恢复旧计时。每次 await 后重验活动操作，旧连接的读请求返回后不能进入下一步。
- 为了在流水页卸载后接收断连与停用信号，待处理期间用工作台既有 EventStream 增加一条同端点事件订阅，同时观察 PluginFilter、QuickActionsProvider 已有查询，不常驻后台连接。清理时关闭。在途确认先保存原目标和键，新连接恢复后只能核实原操作，旧响应不会覆盖新持有者。

### M2 原意图复核

- 发出 confirmBatch 前保存原库、账本、流水、版本和 intentKey。首次结果不明时按同一能力名和原键 readOperation。accepted、unknown、查询异常均保留待核实状态。工作台提示和流水页均有“复核删除结果”，重复复核不并发。保留单笔待处理约束，阻止同目标重建键和批量删除绕过。切库或关窗仍待核实时先按原键复核，未确认不放行。
- completed 后释放，failed 展示 result.error.message。重连早于权限加载时，待授权恢复后再展示复核入口。未确认目标仅在当前工作台渲染进程内按库保留，未保存连接或凭据到磁盘，未增加跨进程重启恢复。写入契约、权限描述符、共享壳层、SQLite 和 state.json 均未更改。

### M3、m1 与文档

- 截止时间、撤销边界和取消退出后的剩余时间统一用 performance.now()。Toast 元素只接收字符串 noticeId，通过活动表读取状态，撤销、完成或失效均立即删表项。按 Modern Web Guidance 先执行 search 和 retrieve，核对弹窗焦点、持久反馈及可访问的复核入口。
- `docs/upstream/ledger.md:90`、`THIRD_PARTY_NOTICES.md:521` 各替换一行中的一处链接。两个相对路径均已核实指向 `plugins/ledger/src/shared/financial-health.ts`，未检出旧链接。

## 定向验证

每次逐文件检查物理内存与 C、D 写入卷后经互斥锁串行执行。NTFS 无 inode 数据。TEMP、TMP 均为 `D:\Document\code\huhu\temp\win-tmp`，GIT_CEILING_DIRECTORIES 为 `D:\Document\code\huhu\temp`。在本次提交的开发差异上验证，最后一次调整只涉及 UI 复核订阅释放和观察者测试，随后复跑两份 UI 测试及定向 Oxlint。

```text
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run plugins/ledger/test/<单个文件>
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec oxlint -c oxlint.json plugins/ledger/src/ui/Records.tsx plugins/ledger/src/ui/record-deletion.tsx plugins/ledger/src/ui/deletion-connection.ts plugins/ledger/test/record-deletion.test.tsx tests/e2e/workflows/ledger-ux10.spec.ts
git diff --cached --check
git diff HEAD^ HEAD --check
```

| 文件 | 最终通过 | 主要场景 |
| --- | ---: | --- |
| record-deletion.test.tsx | 33/33 | 同库换客户端、断开及重连、会话中止、撤权停用再启用、最后观察者离场、弹窗和异步读写时失效、原键复核、失败原因、壁钟前调和回拨 10 秒、4 秒撤销、4999/5000 ms、暂停续计、活动表释放 |
| motion-adoption.test.tsx | 25/25 | 流水页、导入、报表及总览交互 |
| entries-engine.test.ts | 7/7 | 并发版本冲突拒删、批量预览、余额及票据 |
| 合计 | 65/65 | 最终失败 0、跳过 0、运行中 0 |

- 首轮在父提交实现上运行新增回归，31 例有 23 例失败，包含旧持有者与等待未清理造成的后续干扰。初步返修后 23 例通过、8 例失败，首个失败为重连断言早于 Sonner 异步渲染，未清理的待复核意图影响后续用例。改为先核对原键，再推进 1 ms 验证按钮，清理也按原键结算。31 例通过后新增延迟授权、真实 QueryObserver 离场覆盖，最终 33 例通过。
- 首轮定向 Oxlint 报 attach 的 target 未使用，已在附接前核对目标库，最终 5 文件通过。格式化命令首次因脚本拼接引号出错未执行，修正后仅格式化 TS/TSX，文档单行差异单独核对。无 CSS 类名变更。非失败提示含现有 ImportWizard 和 DataTable 的 React act 提示、Vitest workspace 弃用及 Node DEP0190。

## 阻碍与接续

未运行 E2E、整仓类型检查、构建、打包、全仓 lint、knip 或视觉取证。连接故障使用 jsdom、模拟客户端和 WebSocket、真实查询缓存及退出协议，宿主实际交互交 Lead 串行核验。

- `tests/e2e/workflows/ledger-ux10.spec.ts` 本次补强“流水单删后立即切到知识库，第 4 秒撤销仍保留原版本”。监听 POST /api/v1/call 的 ledger.records.confirmBatch，在原行消失后再跨越 5200 ms，断言原版本回读一致且确认写请求 0 次。
- 同一 spec 其余 A08 场景建议联跑“流水单删后切到首页，到期仅删除原流水”“跨页待删期间流水被外部更新，拒绝删除并保留新版本”“切库前取消离开后继续倒计时，再撤销删除并切库，返回原库版本不变”“关窗时立即删除并离开，关闭后仅原流水已删除”。

## Lead 验收

- 清单决定：复审 [t1gm/report10.md](../t1gm/report10.md) 确认 M3、m1、文档链接与 E2E 静态断言均已关闭，余 3 项 Major（临时断连后未确认删除可绕过批量与退出守卫、知识库 `resync` 误取消账本倒计时、同库切换 Web Key 跨主体接管未决项）与 1 项 Minor（`EventStream` 关闭后空定时器）。已派发 `t1gp/task11.md` 精准修复并追加授权 `packages/workbench/src/engine-client/client.ts` 1 行修复。

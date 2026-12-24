REQUEST_CHANGES

# A08 账本返修独立只读复审

Windows · t1gm / task10.md · t1gp / wt-slot-2 · `feat/a08-ledger-undo-derived-index`

复审范围为 `5f67cc2cccdf5d062d653586c70d60904f616b96..f97844203234abd1faf079a2a6313a718e478127`。已对照首审 report09.md、实施者 task10.md 和 report10.md。下文行号均指目标提交，UI 文件相对 `plugins/ledger/src/ui/`。

**结论**　0 个 Blocker，3 个 Major，1 个 Minor。M1、M2 部分关闭，M3、m1 关闭。文档和 E2E 断言静态核对通过。未确认删除仍可通过批量入口换键提交，建议返修后再合入。

## Major

### M2 未关闭 · 临时连接断开后，未确认删除可绕过复核并放行退出

- `record-deletion.tsx:56-75,83-95,159-170,213-219,228-245,250-256,333-345` 在确认写前保留了目标和键。但 `deletion-connection.ts:29-33,46-55` 收到重连通知时触发 withdraw，退出参与者和提示一起撤下，current 变成 null。首次挂载时没有待复核项，connect 直接返回。同一客户端恢复后，依赖 [current] 的布局效果不会再次执行。此时 unresolved 有键，页面却看不到待复核项。
- `Records.tsx:184-185,267-292,388-397,511-522,541,637` 的批量防线依赖 pendingDelete。结合 `primitives.tsx:66-86`、`packages/workbench/src/engine-client/client.ts:114-117`，批量确认可生成新幂等键。退出协议见 `packages/workbench/src/state/exit-participants.ts:17-29`。
- 独立复现中，单删满 5 秒后确认响应丢失，首次查回 accepted。连接正常时批量删除被拦截。关闭临时 WebSocket，保留同一客户端和流水页，更新 plugins.list 与 vault.info 成功，canDelete 为真，提示和复核入口均消失。此时 window、vault 两次退出检查均为 true。选中同一行再预览并确认，捕获两次 confirmBatch，第二次幂等键不同且未带 intentKey，累计仅查回一次。模拟预览固定返回同一 previewId，两次业务输入相同。再点击单删才恢复原键。证据限于客户端发出请求，未断言后端二次落账。
- 应使当前主体的未决状态独立于提示生命周期。失效时释放旧客户端资源，在有效连接恢复时重建原键复核和退出保护，覆盖同一客户端恢复、授权延迟及流水页已卸载。批量预览与确认都应直接检查未决状态。补测临时断开后不重新挂载、不先点单删，切库和关窗不得通过，批量操作不得产生第二次确认写。现有 `plugins/ledger/test/record-deletion.test.tsx:79-91,387-454,466-499` 未覆盖该组合。

### M1 新回归 · 知识库事件触发 resync 会静默取消账本倒计时

- `packages/kernel/src/server/ws-workbench.ts:71-90` 在启用事件过滤时，知识库策略变化或 notes 插件状态变化均重置事件日志并发送 resync。见 `packages/kernel/src/server/http-app.ts:136-139`、`packages/kernel/src/server/public-workbench.ts:71-89`。此时连接和账本权限都可能仍然有效。
- `packages/workbench/src/engine-client/client.ts:187-197` 将该帧转交给 `deletion-connection.ts:26-39`，onResync 无条件触发 `record-deletion.tsx:83-85,159-170` 撤下提示并清除计时器，没有失败说明。
- 在倒计时第 2 秒分别注入 knowledge.policyChanged、notes 的 plugin.stateChanged，经服务端订阅分支均生成 resync。推进至第 6 秒，原库可删，提示已消失，业务调用均为 0。用户没有撤销，也没有切库或失去账本权限。
- 建议重同步时重新核对连接、主体与账本授权，确认有效后按原截止时间继续。未能确认权限时禁止写入并说明取消原因。补测两类知识库事件及真正撤权，分别断言有效时仅提交一次、撤权后零写入。

### M2 新回归 · 同库切换 Web Key 后错误接管其他主体的未决操作

- `record-deletion.tsx:9-20,61-75,111-117,213,228-244` 仅用 vaultId 索引模块级 unresolved。`apps/web/src/main.tsx:87-94,192` 支持同页换键，模块仍存活。`packages/kernel/src/server/web-sessions.ts:171-187`、`packages/contracts/src/capability.ts:10-13`、`packages/kernel/src/dispatcher.ts:219-229` 显示服务端按资料库实例与稳定主体查回，另一 Web Key 无法查到前一主体的回执。
- 模拟同一 vaultId、不同 draftScopeId 的两个浏览器客户端。A 收到 accepted 后中止会话，B 挂载时继承了 A 的目标和键。B 删除另一行被拒，退出检查用 B 的客户端查询 A 的键，模拟查询失败后仍返回 false。服务端未命中的依据为上述源码，未验证真实浏览器关窗，也未发现跨主体读到回执。
- 建议按宿主、资料库和稳定主体隔离未决项。Web 可利用 `packages/contracts/src/public-host.ts:108-118` 已提供的 draftScopeId，避免存储令牌或依赖短期会话 ID。补测 B 不接管、不查询 A 的键，B 可独立操作，切回 A 仍可按原键复核。

## Minor

### M1 清理细节 · 关闭临时流后仍会排入一次空重连定时器

`packages/workbench/src/engine-client/client.ts:174-175,202-213` 的 onclose 在通知 reconnecting 后才设置定时器。`deletion-connection.ts:29-33,51-55` 同步关闭流时，尚无该定时器可清除。独立捕获到额外的 500 ms 定时器，删除计时器已归零，等待 580 ms 后新增套接字和请求均为 0。影响仅为短暂保留回调。建议在通知后再次检查 closed，再决定是否排程。共享客户端修改需由 Lead 核定范围。

## 逐项通过部分

- **M1 部分关闭**　普通切页后倒计时仍在。分别模拟最后一个常驻 plugins.list 观察者离场、只读、能力撤销、插件停用、引擎关闭、浏览器会话中止、换客户端和离线。退出决策等待均结算为 false，活动项、删除计时器及临时流释放，再推进 6 秒旧端点无调用。重复启动被拒。见 `deletion-connection.ts:10-57`、`record-deletion.tsx:56-62,111-126,189-221`。上述 resync 和清理问题仍在。
- **M2 部分关闭**　正常连接下，确认前保存原目标和原键。首次 accepted、unknown、查询异常均保持复核，禁止新单删并拦截切库、关窗。重复点击复核未并发重查，后续按原键查到 completed 或 failed 才结束，明确失败展示原原因。断连恢复与主体隔离仍有缺口。
- **M3 关闭**　`record-deletion.tsx:129-150,250-278` 全部使用 performance.now()。壁钟前调及回拨 10 秒分别验证，第 4 秒撤销后跨截止点零写。第 4 秒暂停退出 9 秒再取消，续计 999 ms 零写，再过 1 ms 仅一次确认。对应测试 501-538 行。
- **m1 关闭**　`record-deletion.tsx:16-24,95-103,159-170,284-289` 的 Sonner 历史描述组件 props 仅有字符串 noticeId。撤销、失效或结算后活动表查不到该项。对应测试 540-556 行。
- **文档通过**　`docs/upstream/ledger.md:90` 和 `THIRD_PARTY_NOTICES.md:521` 均指向实际存在的 `plugins/ledger/src/shared/financial-health.ts`。目标提交全树 git grep 未命中 `domain/financial-health`。两文档其他既有 domain/offset.ts 引用与本次路径无关。
- **E2E 静态通过**　`tests/e2e/workflows/ledger-ux10.spec.ts:149-170` 在删除前监听 POST /api/v1/call 并筛选 ledger.records.confirmBatch。行消失后按页面单调时钟再等至少 5200 ms，切知识库到剩余 1 秒按 Enter 撤销，返回流水页跨原截止点后核对原版本及确认请求数 0。实际宿主执行留给 Lead。
- **边界通过**　直接父提交与基线一致，git diff --check 无异常。7 文件 +649 / -96，含授权的两处文档，未发现越界修改、兼容别名、新增 any 或 TODO。

## 独立验证范围

- Windows 上使用 git status --short --branch、git rev-parse、git diff、git show 和 git grep 核对目标提交、差异和调用方。目标检出干净。通过 `node <程序目录>/with-verify-slot.mjs -- node -` 串行运行内存探针，读取目标源码并转译，替代 React 挂载、表单、时钟、网络和 WebSocket，使用实际 EngineClient、EventStream、QueryClient、QueryObserver、退出协议及 Sonner 历史。批量路径调用提取的 submitBatch 和 useLedgerAction。未接触真实账本。
- 独立探针完成，反例与通过项如上。无运行中验证。未独立运行 Vitest、Playwright、类型检查、构建、打包、lint 或视觉取证。实施者回执记录定向单测最终 33 + 25 + 7 = 65/65，跳过 0，定向 Oxlint 5 文件通过。父提交首轮 23/31 失败，返修途中 8 例失败后调整异步断言及清理，首轮未用参数告警已修正。此处仅转述，不计作独立执行。
- 建议 Lead 在补齐上述反例后串行复验 ledger-ux10.spec.ts 的跨页撤销、到期删除、外部更新、取消切库和关窗确认场景。

## Lead 验收

- 清单决定：`done`（M3/m1/文档/E2E 静态检查均已关闭；采纳 3 项 Major 与 1 项 Minor，追加授权 `packages/workbench/src/engine-client/client.ts` 1 行 `closed` 复检，已派发 `t1gp/task11.md` 精准修复后终审）。

# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task11.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task11.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report11.md`
- 业务验收报告 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\evidences\08-ledger-cross-page-undo-and-q8a-derived-index.md`（由 Lead 维护）
- 执行结果 — done

## 成果与运行指针

Windows，`D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`，`feat/a08-ledger-undo-derived-index`。对照 `t1gm/report10.md` 处理 A08 复审的 3 项 Major 和 1 项 Minor，待独立复审及 Lead 验收。

- 父提交 `f97844203234abd1faf079a2a6313a718e478127`，追加提交 `522de494575c4acb774849e209ed417c36e9b498`，暂存树和提交树均为 `8d1371d60937fe897340cda8db64e9d2a63d71bc`。已核对 8 个文件，提交后 `git status --short` 为空。未推送、合并或另建检出。
- 授权范围内改动 4 个账本 UI 文件、2 个账本测试文件、共享客户端及对应测试。共享 `client.ts` 只有 1 行新增。未改 MCP、共享贡献协议、workbench-app、锁文件、E2E 或 Change 文档。
- 按 Modern Web Guidance 执行 search 与 retrieve，核对异步取消、持久反馈及可访问的复核入口。复用现有 EventStream、查询缓存、退出参与者、模块侧栏计数及工作台反馈机制。

### M2 稳定主体隔离、断连恢复及批量拦截

- `deletion-connection.ts` 和 `record-deletion.tsx` 按桌面 `"desktop:" + vaultId` 或 Web `"browser:" + JSON.stringify([vaultId, endpoint.host.draftScopeId])` 索引未决项。仅在渲染进程内保存原库、账本、流水、版本和 intentKey。键中没有令牌或临时会话 ID。B 可独立完成确认写，切回 A 只查 A 原键。
- 断连时结算旧等待、释放事件流与提示，保留独立的未决退出拦截。普通导航允许，切库和关窗在结果未确认时拒绝。授权恢复后自动重建复核入口，退出检查与主动复核均按原键 readOperation，只有 completed 或明确 failed 才释放。临时流独立掉线时刷新现有常驻插件观察者一次，握手失败不循环刷新。
- 同一客户端的恢复订阅独立于 Records。新客户端通过 `index.tsx` 的账本模块或侧栏计数 hook 接入，侧栏显示 1 项待处理。断连期间流水页保留等待恢复提示。单删在生成键前检查主体未决状态，批量删除预览复查当前选择，确认复查冻结的预览输入。未决期间该主体不再发起批量删除，正常 5 秒倒计时只拦截包含待删目标的批量删除。批量编辑路径不变。
- 测试使用真实 RecordsSection、QueryClient、QueryObserver 和退出协议，分别在批量预览前与预览后断连。不重挂、不靠先点单删恢复，断连与重新授权后均检查两类退出、拦截表单，断连场景只发出原单删的一次 confirmBatch。另覆盖卸载后延迟授权、独立事件流掉线和同库 A → B → A 换键。

### M1 重同步与 Minor 定时器

- 收到 resync 或浏览器工作台清掉 vault.info 时，主动读取 plugins.list、vault.info 和能力目录，核对原连接、稳定主体、库 ID、账本启用且 active、库可写和 list、previewBatch、confirmBatch 权限。复核通过继续使用原 performance.now() 截止时间。复核在途时各业务步骤等待，后到的复核取代旧请求，旧流迟到的帧不再启动请求。
- 采用 5 秒的权限复核超时。撤权、停用、只读、复核异常或超时会拦住未发出的写并告知原因。已经发出的写继续保留原键，不宣称已取消。两类知识库事件在服务端产生相同的 resync 帧，测试在第 2 秒注入该帧并覆盖缓存清理的两种顺序，断言 4999 ms 尚未调用账本、5000 ms 一次确认。另测预览在途重同步、跨截止时间等待、迟到授权与新撤权。
- `EventStream.onclose` 在通知 reconnecting 后再检查一次 closed。回调里同步关闭时，假时钟新增定时器 0 个。

### 定向验证

以下命令针对最终提交对应的工作区差异执行。逐文件串行，均使用全机互斥锁。每次先核对内存与 C、D 卷，复测可用物理内存最低约 32.93 GiB，C 盘至少 43.05 GiB、使用率至多 81.87%，D 盘至少 249.29 GiB、使用率至多 73.23%。NTFS 的 df -i 显示横线，无 inode 数据。TEMP、TMP 指向 `D:\Document\code\huhu\temp\win-tmp`。

```text
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run plugins/ledger/test/record-deletion.test.tsx
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run plugins/ledger/test/motion-adoption.test.tsx
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run packages/workbench/test/engine-client.test.ts
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec oxlint -c oxlint.json packages/workbench/src/engine-client/client.ts packages/workbench/test/engine-client.test.ts plugins/ledger/src/ui/Records.tsx plugins/ledger/src/ui/deletion-connection.ts plugins/ledger/src/ui/index.tsx plugins/ledger/src/ui/record-deletion.tsx plugins/ledger/test/motion-adoption.test.tsx plugins/ledger/test/record-deletion.test.tsx
git diff --cached --check
git diff HEAD^ HEAD --check
```

| 验证文件 | 最终结果 | 主要范围 |
| --- | ---: | --- |
| record-deletion.test.tsx | 47/47 | 本轮 14 例及既有跨页、退出、版本、时钟、回执和提示释放回归 |
| motion-adoption.test.tsx | 25/25 | 账本流水、总览、导入和报表交互，测试客户端补齐桌面宿主 |
| engine-client.test.ts | 53/53 | 客户端、事件流、重连定时器与查询失效 |
| 合计 | 125/125 | 最终失败 0、跳过 0、运行中 0 |

- 定向 Oxlint 8 文件退出码 0，暂存及提交差异空白检查均通过。无本任务 Vitest、Oxlint 进程遗留。
- 首轮在父提交实现上增加回归后，账本删除 26 通过、19 失败。首个失败为 resync 后没有主动复核请求，另有退出误放行及遗留未决项导致的后续干扰。测试现按用例隔离稳定主体。客户端 52 通过、1 失败，同步关闭后定时器实际 1、预期 0。首版修复后三文件 123 例通过。
- 追加临时流独立掉线及废弃探测不返回两例，并保留原退出时查回能力后，账本删除曾 46 通过、1 失败。A 返回时模拟 readOperation 没有异步返回值，导致退出复核超时及未处理拒绝。补足 accepted 回执并加强 B 的独立确认写断言后，三文件重新串行运行全部通过。非失败提示有 Vitest workspace 弃用、Node DEP0190，以及 motion-adoption 中既有 ImportWizard、DataTable 的 React act 提示。

## 阻碍与接续

- 本机验证使用 jsdom、模拟引擎与 WebSocket，未实际运行内核知识库事件转发、真实换键或原生关窗。未决项限当前渲染进程，不跨进程重启。新客户端绑定依赖账本侧栏项或模块挂载。窄屏或专注模式若导航抽屉关闭且账本模块完全未挂载，插件拿到新客户端的时点可能推迟到首次挂载。建议 Lead 核验该组合。若要在所有插件入口均未挂载时感知全新客户端，需工作台提供常驻连接接入点，本轮未改该层。
- 按分工未运行 E2E、构建、打包、安装检查、整仓类型检查、整仓 lint、knip 或视觉取证。Lead 可串行执行 `tests/e2e/workflows/ledger-ux10.spec.ts` 中的“流水单删后立即切到知识库，第 4 秒撤销仍保留原版本”“流水单删后切到首页，到期仅删除原流水”“跨页待删期间流水被外部更新，拒绝删除并保留新版本”“切库前取消离开后继续倒计时，再撤销删除并切库，返回原库版本不变”“关窗时立即删除并离开，关闭后仅原流水已删除”。
- 保留 Lead 分配的 wt-slot-2 供复审，未启动其他 worker，未改业务验收报告。回执同目录临时文件写入、核对、原子改名并回读。

## Lead 验收

- 清单决定：终审 [t1gm/report11.md](../t1gm/report11.md) 确认 M1、Minor、批量防绕过与主体键已通过，仅 M2 恢复路径（窄屏/抽屉关闭下常驻接入点缺失 + 临时流握手失败无可控恢复入口）经两次修复仍余 2 项 Major。按失败升级规则暂缓第 3 次动手，已移交只读顾问 `t1gr` 分析最小方案后另派最终修复。

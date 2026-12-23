# A05 手动锁前读与锁事件复核 · t1hn

**两条都可达。** 主页命令可能一次也没写，引擎继续解锁。已收到他端锁事件的页面重进时可能重新挂载旧代个人页并发起读取。后者未证实明文泄露。

Windows 主检出 `main` 领先 1，已有协调资料改动。已核 t1hn、topic、manifest、根 AGENTS、A05 和任务指定的四份报告，按 dev-debug 与 zh-modern-web-guidance 完成检索和取文。产品依据限于 `git -C D:/Document/code/huhu/temp/skills-hub/worktree/wt-integration show ac3a40bbceaf9460ef6bcb64ecdb75700b3c4f12:<文件>`。下文 U 指 `plugins/safe/src/ui/useSafeStatus.ts`，I/G 指原实例和代次。

## 主页手动锁 · 高风险

默认 `lockOnLeave=false`（`engine/safe.ts:192`）。`SafeModule.tsx:75–95` 不发离场锁，`AppShell.tsx:525–545,912–920` 切主页卸载保险箱。命令面板关闭后 `ui/index.tsx:16` 异步发令，允许立即导航。`workbench.tsx:280–285,478`、`builtin-ui-registry.ts:241,283–288` 与 `engine-client/react.tsx:43–60` 表明命令与视图使用不同客户端，共享同一 endpoint，切页保留查询缓存。

U:229–257 在无视图、无待决写和恢复时先直读 `safe.status`，尚未发布任何状态。扣住响应，快返命中五秒内的 I/G 未锁缓存，或独立查询先返回同代。U:319–339 注册视图。放回同一 I/G 时，U:253 的 `!view && state.views.size` 成立，直接退出，零写入、零反馈。即使客户端始终有效也成立。

**最小闭环**　在 U:68–109 的端点状态内，保留已有待决与只读恢复分支优先级。空视图命令在首次 await 前登记唯一前读，连按合并。`SafeModule.tsx:138–205` 和 `SafeSettingsPage.tsx:26–73` 首次渲染即走现有锁定占位，仅置 `unlocked=false` 仍可能走到个人页。占位时 U:326 不登记可见视图，须独立记录快返观察到的实例、代次及精确刷新函数，卸载不能抹掉已见的换代。

前读仍归原命令、`getEngine()===engine` 且与已见 I/G 一致时，以实读会话无缝交给 U:113–165 的 `requestLock`。无视图线索时由直读定代。保留先撤敏并等全部布局清理，再一次 `safe.lock({session},{write:true})`，不带 `reason`，回执后刷新对应状态。只删 U:253 会漏掉换代与刷新。读失败或会话冲突不补写，当前命令给出未能确认的反馈并允许重读。掉线失效、换端点或被替换的旧命令不得提示、改新稿或追锁新实例。保留已有已锁表单的显式再锁语义。

## 他端锁事件 · 中风险

`engine/safe.ts:333–348` 发布 I/G+1。`engine-client/react.tsx:68–76` 启动失效后即通知监听者，`query.ts:198–209` 仅使状态失效，仍可读到 G。无本地 pending 时 U:288–318 只写组件内 `lastLock`。本次清敏完成后离开，重进丢掉该值。只要回补未到，旧 G 就可挂载 `PersonalWorkspace.tsx:87–94,232–244,564`，布局阶段已发送旧代摘要和标签读。`engine/index.ts:220–242`、`engine/safe.ts:381–387` 仍拒绝失效会话。无法据此断言实际绘制时长或读出了旧明文。

**最小闭环**　沿用 U 的外部订阅，按 endpoint 和实例另存通过资料库、载荷及代次校验的最高锁事件。变化时更新订阅快照，保留 `pending.observe`，不覆盖写回执、离场队列或未知写。首轮渲染即与本地记录取同实例较高代，复用 `locked/awaitingStatus/unlockGeneration`。`SafeModule.tsx:201–204` 回传的旧 G 不能压低事件代次。未追平只允许新空框输入，禁提交，事件不能签发写会话。失败、卸载、重复事件不解除保护。同代已锁回补保留新稿，更高代真实解锁放行，异实例隔离。

两处均限插件内部。保留 U:178–225,237–249 的界限，仅离场明确同代跳过且复读仍为原代未锁、未损坏时兑现排队手动锁。未知写只核对状态，同代已锁仅可按原条件恢复空框，不据此认定写成功或重发。

## 能判别修复的用例

1. `plugins/safe/test/personal-workspace.test.tsx` 的 1213–1234 未在前读中重挂，1422 起已有离场请求。用 `harness.readStatus` 单独延迟直读，保留 `harness.status` 为 G。主页**只发一次**，快返模块或设置页，断言首帧无个人区及敏感表单，放回 G 后检查清敏在写前、仅一次原代手动写。另测连按，避免第二次发令掩盖第一次被吞。换代、换实例、失联、读失败均零补写。
2. 将 1744–1759 去掉本地命令和旧回执。挂载时送有效 G+1，先看到锁态，再离开快返。冻结所有状态回补，含事件失效、`onSessionEnded` 的 refetch 和重挂读。记录重进期间 DOM 插入及 `safe.entries.summaryList`、`safe.tags.list` 增量，旧个人区、旧代读和本地写均为零。追平后检查新稿、重复事件及 G+2 解锁。
3. 单测 130–157 仅模拟单监听器。建议 Lead 在 `tests/e2e/workflows/safe-tags.spec.ts` 复用 34–50、821–830、881–915 的独立调用和命令面板。第一例仅扣首笔状态响应，独立回读 G+1 已锁。第二例由独立客户端锁定，重进前开始记录，避免终态断言漏掉瞬挂。

本轮只读推演，第二例限定挂载时已收到事件。任务单所列 77/77、10/10 为既有结果。本轮未派发、未启动服务或运行验证，仅新增本报告。

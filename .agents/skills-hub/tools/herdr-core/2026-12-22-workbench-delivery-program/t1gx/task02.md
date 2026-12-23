# Task A13 Round 2 — 逐项修复独立审查 `t1gz/report01.md` 全部 Blocker / Major / Minor

- **审查报告**：请完整阅读 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gz\report01.md`
- **工作树与分支**：`D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`，分支 `feat/a13-ws-subscribe-first-and-keepalive`（在 `1058691330e985dc0796fb5e4f4d8524620f8277` 上追加干净修复提交）
- **回执输出**：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gx\report02.md`

## 扩展后的独占写入范围（与并行的 A12 `wt-slot-1` 零交集）
- 在原 A13 范围基础上，额外授权修改以下为修复审查缺陷所需的精确文件：
  - `packages/kernel/src/capabilities/home.ts`（B2：习惯写入发布事件）
  - `packages/workbench/src/home/**`（M1/M2/M8：真实保护登记、Web 恢复不丢看板草稿、消费 `home.summary` 逐项 `status`、收敛 `FocusCard`/`HabitsCard` 无差别全库刷新）
  - `packages/workbench/src/settings/SettingsModule.tsx` 与 `plugins/safe/src/ui/SafeSettingsPage.tsx`（B4：敏感保险箱设置页离页即同步卸载并清时钟）
  - `apps/web/src/main.tsx`、`apps/web/src/session-screen.tsx`（B5：Web 退出确认后同边界同步清敏并卸载工作台，不等退场动画）
  - `plugins/notes/src/ui/documents/DocumentSession.ts`、`plugins/notes/src/ui/NotesModule.tsx`（B1：首连缺口/重同步时向独立文档会话下发受控外部变更复核信号保护脏稿；N2：日记 30 秒时钟挂接 `paneActive`）
- **严禁触碰 A12 独占文件**：禁止修改 `packages/vault/**`、`plugins/automations/**`、`apps/engine/src/boot-vault.ts`、`packages/kernel/src/dispatcher.ts`、`packages/kernel/src/knowledge-access.ts`、`packages/kernel/src/plugin-preferences.ts`、`packages/kernel/src/capabilities/{define,system,vault}.ts`、`packages/kernel/src/server/web-listener.ts`。

## 必须逐项彻底解决的 17 项问题（6 Blocker + 8 Major + 3 Minor）

### 6 项 Blocker
1. **B1（首连补偿送达真实 `DocumentSession`）**：
   - 首连检测到缺口（或需要补齐首连前事件）时，在服务端按最早有效主体游标重放缺失事件，或当无法重放时向客户端 `useEngineEvents` 下发显式重校准信号（如非破坏性重校准事件），由 `DocumentSession` 触发既有外部变更与冲突检查（绝不覆盖或丢失脏稿）。
   - 用真实 `DocumentSession` 门控读与 `hello` 写单测，验证正文、首页摘要同步更新且脏稿安全保留。
2. **B2（习惯写入补齐主体可见事件）**：
   - 在 `packages/kernel/src/capabilities/home.ts` 成功写入习惯后发布变化事件，并在 `packages/workbench/src/engine-client/query.ts` 绑定 `home.habits.get` 精准失效（同时审计其余工作台读写对：凡无事件覆盖证明的查询，首连不跳过定向补读！）。
   - 补双客户端真实读写单测（读中写、读后 hello 前写、hello 后写、无写）。
3. **B3（`hello` 后的 `plugin.stateChanged` 不被未完成首读覆盖）**：
   - 在 `packages/workbench/src/engine-client/query.ts` 对 `plugins.list`、能力发现、`safe.status` 等全部事件失效分支统一使用后继重读机制（`refreshQueries`），防止 TanStack Query 复用无初值在途 Promise 导致旧响应覆写新状态。
   - 补门控无初值首读 + 收到 N+1 `plugin.stateChanged` 的单测。
4. **B4（`SettingsModule` 保活绝不滞留 `SafeSettingsPage` 密码表单与定时器）**：
   - 在 `packages/workbench/src/settings/SettingsModule.tsx` 与 `plugins/safe/src/ui/SafeSettingsPage.tsx`：敏感设置子页（`safe` 及任何标记敏感的设置页）仅在外层模块与该子页**同时活跃**时挂载，离开子页、离开设置模块或保险箱锁定时同步卸载（无退场保留副本），并清理 5 秒 interval 与状态。
   - 用真实 `SettingsModule` + `SafeSettingsPage` 填充测试密码，验证切子页、切模块、锁定后 `<input>` 已脱离 DOM、Portal 消失、时钟停止、返回后密码为空。
5. **B5（Web 退出确认后同步清敏，不等弹窗退场动画）**：
   - 在 `apps/web/src/main.tsx` / `session-screen.tsx`：Web 退出 HTTP 成功确认后，在同一次同步提交边界完成所选草稿策略（保留/导出/清除）、置退出态、中止 `lifetime`、卸载工作台与缓存，退出过渡由不含旧业务数据的宿主承载；失败保留现场可重试。
   - 补冻结退场动画 + 暂缓 WS 关闭的回归单测，验证 HTTP 成功后旧树/Portal/缓存已清且草稿策略不丢最后输入。
6. **B6（`home.summary` 返回前复核每一项已用依赖授权）**：
   - 在 `apps/engine/src/boot-home-summary.ts`：不修改 `dispatcher.ts`，在返回聚合前按原调用者主体与当前策略复核每一项已用依赖（`tasks.list`、`notes.list`、`notes.read`、`automations.plans.summary`）的当前可用/开放/授权状态（例如通过 `dispatcherRef.current` 的授权检查或前置/返回复核机制，若 `notes.read` 失权立即清空全部 `recentNotes` `snippet`，若 `notes.list` 失权清空路径/计数/摘要，并同步更新 `status`）。
   - 用真实 `Dispatcher` 门控并中途撤掉单项工具开放写单测，验证无旧正文泄露且未撤权字段仍可用。

### 8 项 Major
7. **M1（真实业务模块接入 `registerProtection`）**：将 `registerProtection` 接入真实持有未提交输入/未结事务的模块（如 `HomeModule` 看板编辑草稿与 `HabitsCard` 未提交习惯、`SettingsModule` 等），保持原 `leaveGuard`，并用真实组件补跨页未提交输入保护与结算单测。
8. **M2（区分普通 Web 恢复与安全撤销）**：`packages/workbench/src/engine-client/react.tsx` 与 `keep-alive.tsx` 区分常规 `online`/断连重连数据刷新 vs 真正权限撤销/策略变更（`knowledge.policyChanged`）；常规恢复不销毁未保存的首页看板草稿和待核实原键上下文，真正撤权仍立即同步卸载敏感视图。
9. **M3（结算弹窗提交前重核当前保护状态）**：在 `keep-alive.tsx` 结算流程每次 `await` 后重核会话/导航有效性与选中槽的当前最新保护/脏文档状态（期间新增保护或新脏稿则更新选项留原页），跳过多条动作中已成功的项避免重复提交。
10. **M4（`CommandPalette` 直接响应安全代次即时清敏）**：安全代次/`resync` 变化时在同一同步边界取消搜索、清空 `q`、`results` 与待执行动作并卸载输入，受限路径不写入全局 `localStorage` 最近记录。
11. **M5（出站 WS 帧隐藏全局单调事件 ID）**：在 `packages/kernel/src/server/ws-workbench.ts` / `ws-events.ts` 为受限/作用域出站事件生成按主体/作用域局部单调或不透明 ID（实时与重放一致，绝不通过 `evt-41`/`evt-43` 泄露隐藏事件存在），核对消费者并补双主体测试。
12. **M6（`filterEvent` 抛错不可当作正常不可见）**：`packages/kernel/src/server/ws-workbench.ts` 中 `filterEvent` 抛错时禁止透出原事件，并立即使该主体日志失效/下发 `resync`（必要时关闭重鉴权），补异常注入测试。
13. **M7（导航请求显式传递可持续存在的还焦目标）**：在 `ui-store.ts` / `keep-alive.tsx` / `CommandPalette.tsx` 导航请求中支持显式传入 `returnFocus` 元素或解析函数，命令面板/窄屏抽屉/指针点击触发第 5 页结算取消或 `Esc` 时均精准还焦原触发入口。
14. **M8（分离 `home.summary` 的 `enabled` 与 `status` 语义）**：在 `boot-home-summary.ts` 保持 `enabled.*` 严格表示插件启用选择，逐项 `status` 区分 `ok`/`disabled`/`denied`/`unavailable`，同步更新 `HomeModule.tsx` 消费与单测（覆盖启用且 0 条、启用被拒、单路故障、停用 4 组）。

### 3 项 Minor
15. **N1**：消除 `AppShell` 侧栏拖拽 220px 哨兵跳动（使用独立“跟随外观默认”标志而非 220 魔数）。
16. **N2**：`plugins/notes/src/ui/NotesModule.tsx` 日记分区 30 秒时钟挂接 `paneActive`（隐藏停转，恢复立即校时，不动文档租约与 Home 联动）。
17. **N3**：强化 `tests/e2e/workflows/keepalive-lru-settle.spec.ts` 断言（用稳定 pane ID 与 layout-effect 挂载峰值日志验证全程未超 4 槽，验证独立终端实例生命周期计数）。

## 工程与验证规则
- 逐文件运行所有新增及受影响定向单测（严禁全量套件/`build`/`typecheck`/`knip`/Playwright E2E），对所有改动文件运行 `pnpm exec oxfmt <改动文件>`，提交清晰新 commit 在 `feat/a13-ws-subscribe-first-and-keepalive`，并将完整复验回执写入 `t1gx/report02.md`。禁止派发子代理。

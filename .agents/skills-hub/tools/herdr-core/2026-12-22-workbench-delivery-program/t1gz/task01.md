# Independent Read-Only Diff Review — A13 (`feat/a13-ws-subscribe-first-and-keepalive`)

- **审查对象**：工作树 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`，提交范围 `a4a190e3ea43e696263e3464df6e663187f1db19..1058691330e985dc0796fb5e4f4d8524620f8277`
- **参考规格与任务单**：
  - `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\13-ws-subscribe-first-and-safe-keepalive.md`
  - `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\performance-engineering.md`（第二节 K05/F06/F49）
  - 实施回执：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gx\report01.md`
- **只读审查约束**：严禁修改任何仓库源码或运行写操作/重负载构建/全量单测；只读检查真实 `git diff` 与相关源文件，发现任何 Blocker / Major / Minor 逐条给出文件路径、行号、复现逻辑和精确修复建议。
- **回执输出路径**：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gz\report01.md`（末尾给出明确结论：`APPROVE` 或 `REQUEST_CHANGES`）。

## 重点对抗性审查核对清单
1. **K05 首连 WS 水印协议零漏变更（绝不妥协）**：
   - 检查 `packages/kernel/src/server/{ws-workbench,capability-http,http-app,public-workbench}.ts` 与 `packages/workbench/src/engine-client/{client,query,react}.ts{,x}`：
   - HTTP 响应水印 `(epoch, seq)` 是否严格按调用者主体作用域隔离（桌面与各 Web 会话互不串号、不泄露其他主体事件序号）？
   - 仔细推演竞态：若 HTTP 读在服务端“读到数据后、发回响应前”发生并发写入，或者“HTTP 读开始时”与“读返回时”之间发生并发写入，服务端取的水印是读前还是读后？如果是读后取水印，是否存在“读到旧数据却打了新 seq，导致客户端误以为没漏事件”的竞态漏洞？！（**极其关键！如果先查数据后打当前 seq，就可能给旧快照盖上新 seq 戳！水印必须在执行能力之前捕获，或者在出现并发写时保守补齐！**）
   - 无并发写入时是否确实避免冗余全量重拉？断线重连、休眠唤醒、令牌更换、撤权 `resync`、窗口焦点恢复逻辑是否严密？
2. **单一 `EngineClient` 与 `home.summary` 并行化**：
   - 检查 `packages/workbench-app/src/workbench.tsx` 与 `apps/engine/src/boot-home-summary.ts`：
   - 是否确实消除了重复 `EngineClient` 与重复缓存外 `settings.get`？
   - `home.summary` 并行化是否保留逐字段插件启用状态、调用者权限校验以及停用/无权显式状态（不把停用或无权伪装为 `0` 且不破坏契约 schema）？
3. **细粒度 Zustand 订阅与 `CommandPalette`**：
   - 检查 `AppShell.tsx`、`CommandPalette.tsx`、`ui-store.ts`：
   - 是否存在选择器返回新对象/新数组导致 React 19 `useSyncExternalStore` / Zustand 无限重渲循环的风险？
   - 侧栏拖拽预览是否避免整树重渲且无宽度回弹/残留 bug？
4. **4 槽非终端安全保活 LRU + 第 5 页结算弹窗 + 安全清敏**：
   - 检查 `packages/workbench/src/shell/{keep-alive,AppShell}.tsx`、`packages/ui/src/components/CrossfadeSwitch.tsx`、`packages/workbench/src/contributions.ts`、`packages/workbench-app/src/builtin-ui-registry.ts`：
   - 4 槽上限是否明确计入当前活跃页，且活跃终端（`ssh`/`homecli`）独立记账不占名额？
   - 切页前是否仍先执行当前模块 `leaveGuard`？
   - 4 槽均受保护时打开第 5 页：是否弹出原生 `<dialog>` 模态结算确认？取消/`Esc` 是否留原页并精准还焦触发点？选择释放 1 槽后是否真的销毁/释放该槽再打开第 5 页且总非终端挂载数 ≤ 4？
   - 隐藏面板是否具备 `content-visibility: hidden` + `inert` + `aria-hidden` 及 `@supports not (content-visibility: hidden)` CSS 回退（检查对应 CSS 是否确实存在并符合 `check-css-classes`）？
   - Safe 锁定、退出登录、换身份、换库、撤权 (`knowledge.policyChanged` / `resync`) 时是否**立即同步**卸载敏感面板（含 Safe 明文 DOM、Portal、隐藏轮询与缓存），绝不残留隐藏 DOM？
   - Home ↔ Notes 在保活态下的双向实时联动是否保留？
5. **E2E Spec 与写入边界**：
   - 检查 `tests/e2e/workflows/keepalive-lru-settle.spec.ts` 是否可编译、断言真实有效（无伪断言/脆弱选择器）。
   - 确认 25 个改动文件全部在 A13 授权范围内，未改顶栏/底栏/Rail 视觉布局，且无 `packages/vault` / `plan-database` 越界修改。

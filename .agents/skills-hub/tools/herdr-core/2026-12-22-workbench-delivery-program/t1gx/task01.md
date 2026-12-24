# Task A13 — 首连 WS 订阅先行去重、细粒度订阅与 4 槽安全保活 LRU

- **工单来源**：`D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\13-ws-subscribe-first-and-safe-keepalive.md`
- **必读设计依据**：
  - `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\performance-engineering.md`（第二节 K05/F06/F49）
  - `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\prototype-review.md`（P3 4 槽保活与第 5 页满员结算）
  - 离线原型体验参考：`D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\prototype\app.js`（搜索 `navigateModule` / `isModuleProtected` / `lru-settle-5th`）
  - `D:\Document\code\huhu\AGENTS.md`（零兼容直接替换、测试边界、禁止自行再派发子代理）
- **工作树与分支**：`D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`，分支 `feat/a13-ws-subscribe-first-and-keepalive`（基线 `a4a190e3ea43e696263e3464df6e663187f1db19`）
- **回执文件**：完成后将详细回执写入 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gx\report01.md`

## 独占写入范围（严禁越界，A12 正在 `wt-slot-1` 并行）
- 允许修改：
  - `packages/kernel/src/server/ws-workbench.ts`、`packages/kernel/src/server/ws-events.ts`、`packages/kernel/src/server/capability-http.ts`、`packages/kernel/src/server/http-app.ts`、`packages/kernel/src/server/public-workbench.ts`（仅 WS/HTTP 水印协议所需最小改动）与对应 `packages/kernel/test/ws-*.test.ts`（新建独立测试文件避免与 A12 冲突）
  - `apps/engine/src/boot-home-summary.ts`、`apps/engine/src/boot-transport.ts`、`apps/engine/test/home-summary.test.ts`（或独立新建测试文件）
  - `packages/workbench/src/engine-client/**`、`packages/workbench/src/shell/AppShell.tsx`（及拆出的保活/结算辅助文件）、`packages/workbench/src/shell/shell.css`（仅保活隐藏态 CSS，不改顶栏/底栏/Rail 视觉）、`packages/workbench/src/command-palette/CommandPalette.tsx`、`packages/workbench/src/state/ui-store.ts`、`packages/workbench/src/contributions.ts`、`packages/workbench/test/**`
  - `packages/workbench-app/src/workbench.tsx`、`packages/workbench-app/src/builtin-ui-registry.ts`（如需把 `keepAlive` 元数据传给壳层）、`packages/workbench-app/test/**`
  - `packages/ui/src/components/CrossfadeSwitch.tsx` 及对应样式（如需要统一 `content-visibility: hidden` + `inert` + `@supports not` 回退）
  - 新增 Playwright E2E spec：`tests/e2e/workflows/keepalive-lru-settle.spec.ts`（只写不跑，交由 Lead 串行执行）
- **绝对禁止修改**（归并行票 A12 或 Wave 3 A17）：
  - 禁止修改 `packages/vault/**`、`plugins/automations/**`、`apps/engine/src/boot-vault.ts`、`packages/kernel/src/dispatcher.ts`、`packages/kernel/src/knowledge-access.ts`、`packages/kernel/src/plugin-preferences.ts`、`packages/kernel/src/capabilities/**`。
  - 禁止改动顶栏、底栏、Rail 的视觉布局与外观（归 Wave 3 A17）。

## 必须交付的全部内容

### 1. 首连 WS 订阅先行 / `(epoch, seq)` 水印去重（严守 K05）
- **现状问题**：`packages/workbench/src/engine-client/react.tsx` 在 WS 首次 `hello` 收到 `connected` 时无条件触发 `invalidateVaultQueries`，导致启动期所有刚发完的 HTTP 读全部重拉一遍。
- **K05 硬红线**：严禁粗暴删掉首次重拉！必须彻底关闭“HTTP 读取完成后、WS 建连前发生并发写入”的漏事件窗口。
- **合规设计**：
  - 由服务端在事件流与 HTTP 响应（如统一响应头 `x-huhu-event-epoch` / `x-huhu-event-seq` 或订阅先行缓冲 + 水印比对）暴露单调 `(epoch, seq)` 水印（按主体作用域隔离，绝不跨主体泄露）。
  - 客户端在首次 WS `hello` 时比对已入缓存查询的响应水印与 `hello { epoch, seq }`：
    - 若所有既有查询都在当前 `epoch` 下观测到相同 `seq`（或查询是在 WS 订阅建立之后发起的），证明**零漏变更**，**跳过冗余全量 `invalidateVaultQueries`**；
    - 若任一查询观测到的 `epoch` 不同或 `seq < hello.seq`，立即按 `(lastSeq, epoch)` 精准补齐或触发补偿重拉，保证**零漏事件**；
    - 断线重连、系统休眠唤醒（`visibilitychange`/心跳缺口）、`resync`、令牌更换、权限撤销或注销登录时，强制完整补偿重拉（Web 端继续同步清知识库缓存）。
  - 窗口焦点刷新（`refetchOnWindowFocus`）：WS 健康连接且未错过心跳时跳过无谓焦点重拉；一旦断连或处于降级恢复态，恢复焦点立即补齐。
- **必交单测**：在 `packages/workbench/test/` 与 `packages/kernel/test/` 写明两路竞态测试：
  1. 无并发写入：首连 WS 不触发冗余全量重拉（HTTP 调用次数为 1 而非 2）；
  2. HTTP 后、WS 前发生并发写入：100% 精准补齐新状态，零漏变更；
  3. `epoch` 变更 / 断线重连 / 撤权 `resync`：强制触发完整刷新与敏感缓存清理。

### 2. 合并重复 `EngineClient` 与 `home.summary` 并行依赖读
- 消除 `packages/workbench-app/src/workbench.tsx` 与 `EngineProvider` 各自新建 `new EngineClient(endpoint)` 的重复实例化（统一单一 `EngineClient`），并将启动期 `settings.get` 外观读取纳入共享查询缓存，不再发缓存外重复请求。
- 优化 `apps/engine/src/boot-home-summary.ts` 中的 `home.summary`：`tasks.list`（open）、`tasks.list`（today）、`notes.list`、`automations.plans.summary` 改为 `Promise.all` 并发执行，严格保留逐字段插件启用与调用者权限校验（停用或无权插件继续通过显式状态标记，不伪装或越权泄漏）。

### 3. `AppShell` 与 `CommandPalette` 细粒度 Zustand 订阅
- 重构 `packages/workbench/src/shell/AppShell.tsx` 中 `const s = useStore(ui)` 为原子选择器（或按区域拆分订阅组件），避免无关状态变化（如面板开关、其他模块 section 切换）触发整壳重渲染；侧栏拖拽宽度预览直接写容器 CSS 变量（或最小局部节点），避免拖拽期间整树重渲。
- 重构 `packages/workbench/src/command-palette/CommandPalette.tsx` 为细粒度选择器，关闭态跳过搜索计算与不必要订阅。
- 审查并收敛非连接重置场景的无差别全库 `invalidateQueries`，保留换库/断连/登出/撤权的全库清理。

### 4. 4 槽非终端安全保活 LRU + 第 5 页满员结算弹窗 + 安全清敏（遵循 Modern Web Guidance）
- **明确配额与规则**：
  - **非终端保活上限严格为 4 个已挂载模块视图（包含当前活跃页，即当前页 + 最多 3 个非活跃页）**；优先采用 `BuiltinUiModuleEntry.keepAlive` / `ModuleContribution` 声明策略。
  - **活跃终端（`ssh`、`homecli`）独立记账常驻**：不占用 4 个非终端槽位，切页不断连、不被 LRU 淘汰。
  - 切换模块前仍先走原模块 `leaveGuard`（取消则留原页）。
  - **打开第 5 个非终端模块时**：
    1. 若 4 个已挂载非终端槽中存在**未受保护**的非活跃页，自动按 LRU 淘汰最久未用的未受保护页；
    2. 若 **4 个非终端槽全部受保护**（均有未保存草稿、未结编辑事务或受保护状态登记，可通过统一保护状态登记接口对接 `collectDirtyDocs` / 模块保护钩子）：**严禁静默丢弃保护页，也严禁突破 4 槽上限！**必须先弹出**受保护结算确认弹窗**，列出当前受保护的已挂载页面供用户选择保存/放弃以释放 1 槽：
       - 用户点击取消或按 `Esc`：留在原页，并精准将焦点还给原触发按钮/控件；
       - 用户选择结算释放其中 1 槽：释放该槽位后立即打开第 5 个非终端模块，保持总非终端挂载数 `<= 4`。
- **Modern Web Guidance 强制规范（已检索 `faster-spa-view-transitions`、`efficient-background-processing`、`dialog`）**：
  - 隐藏的非活跃保活面板使用 `content-visibility: hidden` + `inert` + `aria-hidden="true"`（通过 `CrossfadeSwitch` / 壳层样式落地），并**必须**提供 Baseline 兼容回退：
    ```css
    @supports not (content-visibility: hidden) {
      /* 回退至 display: none，防止不支持 content-visibility 的浏览器同时绘制多个视图 */
    }
    ```
  - 隐藏态模块通过活跃态上下文/钩子暂停非必要轮询与定时器。
  - 第 5 页结算弹窗使用项目既有原生 `<dialog>` 模态封装（`showModal()`、`aria-labelledby`、安全动作“取消”默认 `autofocus`、无多余 `role="dialog"`/`aria-modal`、保留原生 `Esc` 与还焦语义）。
- **安全与失权即时卸载（零明文残留）**：
  - 当发生 **Safe 锁定**、**退出登录**、**更换登录身份**、**换库** 或 **权限撤销（`knowledge.policyChanged` / `resync`）** 时，必须立即同步卸载敏感保活槽位与缓存（绝不允许保险箱明文 DOM 或受限文档 DOM 残留在 `content-visibility: hidden` 的隐藏面板中！）。
- **Home 与 Notes 保活双向联动**：
  - 保留并验证 Home 与 Notes 在保活状态下新增/编辑文档与完成任务的双向实时同步。
- **必交测试**：
  - 定向单测：4 槽 LRU 淘汰顺序、4 槽全受保护开第 5 页弹窗（取消留原页还焦 / 结算释放 1 槽成功打开第 5 页）、活跃终端不受淘汰、Safe 锁/退出/换身份/撤权立即清敏卸载、Home ↔ Notes 保活态双向联动。
  - 新增 Playwright E2E spec `tests/e2e/workflows/keepalive-lru-settle.spec.ts`（只编写不运行，报告中注明用例名交 Lead 执行）。

## 工程与验证规则
1. 遵守 `AGENTS.md` 零兼容原则：直接替换旧实现，删除被替代的死代码。
2. 遵循 120 列 `.oxfmtrc.json` 格式：修改完毕后对改动文件运行 `pnpm exec oxfmt <改动文件列表>`，保证 `format:check` 无漂移。
3. **测试范围红线**：只运行定向单测，**每次一个文件**（`pnpm exec vitest run <单个测试文件>`）；**严禁**运行 `pnpm test`、`pnpm typecheck`、`pnpm build`、`pnpm knip`、全仓 lint 或 Playwright E2E（全部由 Lead 串行执行）。
4. 禁止自行派发子代理。
5. 将所有改动以清晰提交落在 `feat/a13-ws-subscribe-first-and-keepalive` 分支，确保 `git status --short` 干净。
6. 在 `t1gx/report01.md` 中写明：最终提交 SHA、改动文件列表、K05 水印协议与 4 槽保活/清敏设计说明、逐文件定向单测命令与完整通过数、以及交由 Lead 执行的 Playwright E2E spec 与用例名清单。

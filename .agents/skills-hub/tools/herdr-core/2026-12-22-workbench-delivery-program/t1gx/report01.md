# A13 实施回执 · t1gx

2026-12-23，Windows 11 Pro 10.0.26300 x64，Asia/Taipei

## 交付结果

- 工作树 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`
- 分支 `feat/a13-ws-subscribe-first-and-keepalive`
- 基线 `a4a190e3ea43e696263e3464df6e663187f1db19`
- 提交 `1058691330e985dc0796fb5e4f4d8524620f8277`，父提交已核对为上述基线
- 提交标题为「feat(workbench): 按主体水印补齐首连事件并实现四槽安全保活」
- 首次和提交后均用 `git status --short --branch` 核对分支，提交后仅显示分支。25 个文件，新增 2078 行，删除 434 行。暂存差异及提交差异的空白检查通过。未推送、合并、另开检出或派发子代理。
- 14 个定向单测文件最终共通过 161 例，失败 0，跳过 0，仍在运行 0。已编写 2 个 Playwright 用例，按分工未执行。未采集可比性能数据，不作耗时或资源提速结论。

## 行为与实现

### K05 首连、水印和恢复

1. 桌面与公开 Web 工作台的能力 HTTP 入口在校验凭据后、派发读取前激活与 WS 共用的事件日志。头 `x-huhu-event-epoch` 和 `x-huhu-event-seq` 记录读前下界，桌面跨源响应明确暴露这两个头。故读取期间与读取完成至 WS 首帧之间的变更都能推进序号。仅工作台身份使用此协议，CLI 不取得工作台水印。
2. 桌面按经过认证的 subject 分组，同主体跨凭据共用历史。Web 以监听器代次定位该监听器，再以已认证会话的 AbortSignal 隔离，即使两个会话共用一把密钥也独立计数。先做事件权限投影，只有可见事件才推进该日志。策略和 Notes 可用性变化重置代次。仅 HTTP 激活的空闲日志等待 30 秒，最后一个 WS 离开后保留既有 1 秒宽限。到期释放帧并留出序号缺口，撤销 Web 会话或关闭监听器释放相应资源。
3. 客户端用弱引用把水印绑定到具体查询实例及本次读取。首次 hello 仅比较之前已有的查询。同代同序号跳过重拉，缺少证明或序号不一致则只让对应查询失效，活跃查询补读，正在读的条目合并后继读取。迟到的响应头再比较，已经替换的查询和已中止的连接不能更新新条目。代次不一致走完整重同步。WS 已建立后新发起的读取由正常事件链路覆盖。
4. 服务端每 15 秒发送应用层心跳，客户端按最近帧判断连接健康，35 秒无帧按失联处理。健康焦点不读，断连或心跳过期后的聚焦、恢复可见、网络恢复和重连补偿刷新。乱序、断号、换代、resync 都能触发重同步，迟到的旧连接帧被忽略。换令牌、身份或库使用新连接代次和新 QueryClient，注销立即停止并清空旧会话，已注销身份不继续发请求。
5. 策略变化及 resync 先在同步提交边界清掉知识库、关联首页和 Safe 等敏感查询，再通知视图卸载并按当下权限重读。无观察者条目移除，仍有观察者的条目重置。浏览器恢复保留清敏路径。Safe 锁定单独清理 Safe，离页也卸载并清缓存。

### 共享读取、首页与壳层

- WorkbenchShell 创建的 EngineClient 直接传入 EngineProvider。外观组件用同一查询缓存读取 `settings.get`，异步返回不会覆盖期间用户主动修改的外观。测试用启动调用计数和同一客户端引用验证。
- `home.summary` 并发派发 open、today 两路 `tasks.list`、`notes.list`、`automations.plans.summary`。沿用调用者、身份、信号、请求 ID 和 Dispatcher 鉴权，停用不派发，正文摘要另经 `notes.read`。输出投影前再检查当前授权与启用状态。各字段状态区分 `ok`、`disabled`、`denied`、`unavailable`，保留计数、可见性标记和已获授权的摘要。门控 Promise 单测确认首路返回前四路已全部发起。
- AppShell 只订阅所需字段、当前模块分区和操作，单页读取本页分区。拖动预览留在侧栏子树，完成后才提交宽度。CommandPalette 关闭时不订阅贡献注册表，不构造搜索列表或排序，保留全局快捷键。未改顶栏、底栏、Rail 视觉布局。
- 常规事件按受影响能力和聚合依赖刷新。例如通知及普通笔记变更不再触发首页布局、专注和习惯全体重读。插件启停、权限变化、断线和换库保留相应的完整恢复路径。未全局拦截其他业务调用 QueryClient 的行为。

### 四槽、结算与清敏

- 沿用内置插件 keepAlive 元数据。非终端已挂载页最多四个，含当前页。仅打开过但已淘汰的标签不占槽。两个终端按打开标签独立保留，Safe 按需挂载，离开即销毁。接入原有离开守卫之后的统一导航入口，守卫拒绝或原导航已经失效则不切换。
- 第五页进入前，从最久未用的候选页起找无保护页。受保护状态来自 `ModuleProps.registerProtection` 与 `collectDirtyDocs()`。所有候选均受保护时先显示既有原生 Dialog，列出各页可执行的保存或放弃操作。取消默认聚焦，取消或 Esc 回到触发控件。操作失败保留原页并提示，成功仅释放选中页再提交导航。确认前不预挂载第五页。
- 现有 DirtyDoc 只区分库，没有模块归属。存在未保存文档时保守保护 Notes 和 Tasks 两个候选，不按路径或标题猜测。对这类文档明确提供“保存所有未保存文档并释放”，保存后再次检查，不能隐式放弃。模块自己登记的保护按其提供的保存、放弃动作处理。
- 复用 CrossfadeSwitch 的隐藏态、inert、现有 `content-visibility: hidden` 和 `@supports not` 下的 `display: none` 回退，对非活跃层统一设置 `aria-hidden`。邮件及 MCP 保活页用 React Activity 停止轮询副作用，外层持有保护登记，重新进入恢复。其余页沿用活跃上下文，暂停非必要能力读，保留首页、文档、任务和活跃终端所需订阅。
- 锁定时重建 Safe。注销、换身份和换库销毁旧会话子树。策略撤销及重同步清空旧保活顺序、关闭搜索与待结算弹窗、重建非终端视图。Home 和 Notes 的双向创建、编辑、完成任务用真实壳层和查询链路、测试面板及模拟传输验证。该单测不替代真实编辑器或真实终端连接端到端验收。
- 对照任务单、原工单、性能设计第二节 K05/F06/F49、原型复核 P3 和离线原型的 navigateModule、isModuleProtected、lru-settle-5th。已执行 zh-modern-web-guidance 的 search 和 retrieve，核对视图隐藏、后台处理和 dialog。桌面按 Chromium 152，Web 按 Baseline Widely available 与回退方案检查。

## 提交文件清单

由 `git diff --name-only a4a190e3e HEAD` 读回，已逐项比对独占范围。

- `apps/engine/src/boot-home-summary.ts`
- `apps/engine/test/home-summary.test.ts`
- `packages/kernel/src/server/capability-http.ts`
- `packages/kernel/src/server/http-app.ts`
- `packages/kernel/src/server/public-workbench.ts`
- `packages/kernel/src/server/ws-workbench.ts`
- `packages/kernel/test/ws-snapshot.test.ts`
- `packages/ui/src/components/CrossfadeSwitch.tsx`
- `packages/workbench-app/src/builtin-ui-registry.ts`
- `packages/workbench-app/src/workbench.tsx`
- `packages/workbench-app/test/builtin-ui-registry.test.ts`
- `packages/workbench-app/test/workbench-plugin-filter.test.tsx`
- `packages/workbench/src/command-palette/CommandPalette.tsx`
- `packages/workbench/src/contributions.ts`
- `packages/workbench/src/engine-client/client.ts`
- `packages/workbench/src/engine-client/query.ts`
- `packages/workbench/src/engine-client/react.tsx`
- `packages/workbench/src/shell/AppShell.tsx`
- `packages/workbench/src/shell/keep-alive.tsx`
- `packages/workbench/src/state/ui-store.ts`
- `packages/workbench/test/app-shell-motion.test.tsx`
- `packages/workbench/test/engine-client.test.ts`
- `packages/workbench/test/engine-watermark.test.tsx`
- `packages/workbench/test/keepalive-security.test.tsx`
- `tests/e2e/workflows/keepalive-lru-settle.spec.ts`

## 验证记录

### 环境与执行方式

在指定工作树用 PowerShell 逐文件执行，复用计划提供的验证锁。每次启动前核对物理内存、C/D 卷和验证进程，遇到同机名额占用排队，未结束其他任务。使用计划提供的 pnpm 启动器，依赖缓存位于 D 盘，临时目录重定向至 D 盘。复测可用物理内存约 34.1 GiB。Git for Windows 的 `df -h /c /d` 显示 C 剩余 43 GiB、使用 83%，D 剩余 248 GiB、使用 74%。NTFS 的 `df -i` 无可用 inode 统计。已复核 `git worktree list --porcelain` 和 `hc ls --all`，本机现有 4 个检出，本任务未新增检出或 worker。提交后没有发现本工作树残留的验证、Electron 或开发服务器进程。指定检出留给 Lead 归并回收。

```powershell
$env:PATH='D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/bin;'+$env:PATH
$env:TEMP='D:\Document\code\huhu\temp\win-tmp'
$env:TMP=$env:TEMP
```

### 单测

下表按文件列出最后一次通过的结果，时间为本地 Vitest Start at。排队和复验不重复计数。P06 在该轮开启 HUHU_P06。每次仅向 Vitest 传一个文件。测试覆盖对应工作区差异，末次保护登记调整后重跑了壳层、清敏与工作台集成文件。

| 文件 | 开始时间 | 通过 / 总数 |
| --- | --- | ---: |
| `apps/engine/test/home-summary.test.ts` | 09:38:10 | 2 / 2 |
| `packages/kernel/test/capability-http.test.ts` | 09:44:22 | 3 / 3 |
| `packages/kernel/test/public-workbench.test.ts` | 09:34:04 | 5 / 5 |
| `packages/kernel/test/workbench-event-delivery.test.ts` | 09:35:04 | 3 / 3 |
| `packages/kernel/test/ws-snapshot.test.ts` | 09:34:59 | 5 / 5 |
| `packages/workbench-app/test/builtin-ui-registry.test.ts` | 09:40:01 | 1 / 1 |
| `packages/workbench-app/test/workbench-plugin-filter.test.tsx` | 09:43:48 | 9 / 9 |
| `packages/workbench/test/app-shell-motion.test.tsx` | 09:43:25 | 27 / 27 |
| `packages/workbench/test/command-palette-search.test.tsx` | 09:29:23 | 18 / 18 |
| `packages/workbench/test/engine-client.test.ts` | 09:37:09 | 63 / 63 |
| `packages/workbench/test/engine-reconnect.test.tsx` | 09:37:34 | 1 / 1 |
| `packages/workbench/test/engine-watermark.test.tsx` | 09:37:30 | 6 / 6 |
| `packages/workbench/test/keepalive-security.test.tsx` | 09:43:38 | 7 / 7 |
| `packages/workbench/test/ui-store.test.ts` | 09:29:47 | 11 / 11 |
| **合计** | **14 个文件** | **161 / 161** |

逐文件命令如下。P06 的开关仅在对应进程中设置。

```powershell
node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run apps/engine/test/home-summary.test.ts

node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/kernel/test/capability-http.test.ts

node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/kernel/test/public-workbench.test.ts

$env:HUHU_P06="1"
node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/kernel/test/workbench-event-delivery.test.ts

node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/kernel/test/ws-snapshot.test.ts

node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench-app/test/builtin-ui-registry.test.ts

node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench-app/test/workbench-plugin-filter.test.tsx

node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/app-shell-motion.test.tsx

node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/command-palette-search.test.tsx

node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/engine-client.test.ts

node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/engine-reconnect.test.tsx

node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/engine-watermark.test.tsx

node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/keepalive-security.test.tsx

node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/ui-store.test.ts
```

### 首轮异常、修正和复验

- `app-shell-motion.test.tsx` 首轮 21 通过、2 失败。之前的断言要求切页时销毁 Mail 或 Settings，与四槽内继续保留已访问页面的要求冲突。更新隐藏层期望，保留旧操作和焦点检查，并新增淘汰顺序、脏文档、终端、守卫、取消、Esc、保存失败重试、主动放弃和暂停轮询断言。将触发焦点变化的测试动作放入 act，最终 27/27。
- `workbench-plugin-filter.test.tsx` 首轮 8 通过、1 失败。同库重连时原断言要求立即出现 1 次 `tasks.drafts.read`，实际 0 次。共享设置已就绪，任务面板可在补写未完成时挂载，原 taskDraftStorage 这时直接返回在途缓存。测试改用门控回执固定顺序，检查内存最新版、回执前禁止切库和关窗、原键补写一次，确认后关闭并重开任务标签，验证通过新连接恰好回读一次且内容相同。两轮复验均为 9/9。
- `workbench-event-delivery.test.ts` 首次因 P06 默认关闭跳过 3 例。设置 `HUHU_P06=1` 后实际执行 3/3 通过。最终没有剩余跳过、失败或运行中的单测。启动器提示 Node DEP0190 与 Vitest workspace 旧配置警告，未修改全局配置。
- 格式化及 Git 差异检查均成功。执行的格式化命令覆盖清单中的 25 个文件。

```powershell
node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec oxfmt apps/engine/test/home-summary.test.ts packages/kernel/test/ws-snapshot.test.ts packages/workbench/src/shell/keep-alive.tsx packages/workbench/test/engine-watermark.test.tsx packages/workbench/test/keepalive-security.test.tsx tests/e2e/workflows/keepalive-lru-settle.spec.ts apps/engine/src/boot-home-summary.ts packages/kernel/src/server/capability-http.ts packages/kernel/src/server/http-app.ts packages/kernel/src/server/public-workbench.ts packages/kernel/src/server/ws-workbench.ts packages/ui/src/components/CrossfadeSwitch.tsx packages/workbench-app/src/builtin-ui-registry.ts packages/workbench-app/src/workbench.tsx packages/workbench-app/test/builtin-ui-registry.test.ts packages/workbench-app/test/workbench-plugin-filter.test.tsx packages/workbench/src/command-palette/CommandPalette.tsx packages/workbench/src/contributions.ts packages/workbench/src/engine-client/client.ts packages/workbench/src/engine-client/query.ts packages/workbench/src/engine-client/react.tsx packages/workbench/src/shell/AppShell.tsx packages/workbench/src/state/ui-store.ts packages/workbench/test/app-shell-motion.test.tsx packages/workbench/test/engine-client.test.ts
git diff --cached --check
git diff --check HEAD^ HEAD
git status --short --branch
```

## 交给 Lead 的验证

新增 `tests/e2e/workflows/keepalive-lru-settle.spec.ts`，按工单只写未跑。由 Lead 在整合检出中按单验证名额、1 个 Playwright worker 串行运行。Windows 桌面用例需要隔离输入桌面，无法隔离则交 CI。

```powershell
pnpm e2e tests/e2e/workflows/keepalive-lru-settle.spec.ts
```

1. **A13 桌面工作台第五页淘汰最久未用页，原标签仍能重新打开**。用 openApp 启动桌面工作台，验证最近使用顺序、四槽上限、隐藏属性、样式和淘汰后重新打开。
2. **A13 四槽受保护时取消与 Esc 精准还焦，保存释放一槽且 SSH 与 HomeCLI 保留**。用 Vite 测试入口挂载生产 AppShell 和四个独立的草稿登记方，验证原生弹窗行为、取消与 Esc 还焦、保存回读、槽数和两终端面板状态。终端采用测试视图，不涉及真实 SSH 服务器。

本轮未运行 Playwright、开发服务器、全量单测、全仓类型检查、全仓 lint、knip、构建、打包、安装包检查或视觉取证。跨平台真实渲染、真机终端会话连续性及共享 UI 的发布前 `pnpm build` 仍由 Lead 验收。未对这些未运行项目给出通过结论。

## 写入边界内外的核对

- 未改 A12、A17 独占区域、插件源码、Vault、Dispatcher、权限或全局配置。没有新增旧格式兼容读写或迁移。
- 本次已收窄 engine-client 的普通事件刷新。审查还发现以下业务调用直接按整个 vaultId 刷新，均在授权写入清单之外，未改动。供 Lead 在各业务票核对依赖后收敛。
  - `packages/workbench/src` 下的 `home/FocusCard.tsx:33`、`home/HabitsCard.tsx:24`、`gateway/GatewayModule.tsx:66`、`settings/VaultPage.tsx:58`、`settings/StoragePage.tsx:118`。
  - `plugins/versioning/src/ui` 下的 `useCall.ts:14,17` 和 `VersioningModule.tsx:205`。MCP 的 `McpSourcesPanel.tsx:188,199`、`McpSection.tsx:100`。
  - `plugins/notes/src/ui` 下的 `NotesModule.tsx:363`、`KnowledgeLifecycle.tsx:397`、`KnowledgeJobs.tsx:320`、`archives/ArchivesViews.tsx:43`。
- **隐藏定时器仍有一项范围外缺口**。在 `plugins/notes/src/ui/NotesModule.tsx:298–303`，日记分区的 30 秒日历时钟只判断分区，隐藏时仍可能执行。应由可写 Notes 插件的任务把 paneActive 加入该 effect 的条件和依赖。本票未强制暂停整个 Notes 组件，因为这会清理 useDocumentSession 的租约、触发文档交付并打断保活联动。任务执行中及写入回执未知时的核对逻辑也保留，不能按普通界面轮询关停。
- 页面级保护依赖模块主动登记或已有 DirtyDoc。未为各插件虚构保护状态。四个保护方的结算由受控测试模块验证，已单独覆盖真实 DirtyDoc 登记路径。没有实测全部插件同时持有草稿的场景。

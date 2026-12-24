# A13 独立只读对抗性审查

**结论为 REQUEST_CHANGES。** 服务端在派发读取前捕获水印，这一关键顺序正确。阻断合入的原因是客户端把同水印当成了所有业务数据都已同步的证明，且实际保活树中仍有敏感输入和未结工作缺少保护。共列 **6 项 Blocker、8 项 Major、3 项 Minor**。同一根因只计一次。

## 审查基线与证据边界

- 2026-12-23，Windows / PowerShell。主检出 `D:\Document\code\huhu`，审查工作树 `temp\skills-hub\worktree\wt-slot-2`，分支 `feat/a13-ws-subscribe-first-and-keepalive`。
- 基准 `a4a190e3ea43e696263e3464df6e663187f1db19` 是目标 `1058691330e985dc0796fb5e4f4d8524620f8277` 的唯一父提交，也是两者的合并基点。目标工作树检查时干净。主检出已有未跟踪交付目录，未纳入代码差异。
- 依据为 [审查任务](task01.md)、[实施授权](../t1gx/task01.md)、[实施回执](../t1gx/report01.md)、[任务 13](../../../../dev/changes/2026-12-22-product-perfection-overhaul/tasks/13-ws-subscribe-first-and-safe-keepalive.md)、[性能设计 §2.1–2.2](../../../../dev/changes/2026-12-22-product-perfection-overhaul/performance-engineering.md)、原型复核 P3 与 `prototype/app.js:155–203`。性能设计第二节实际标题标 K05、F08–F09、F49，F06 在 §3.2 受限检索。按任务列出的行为核对，不把检索改造纳入 A13。
- 在指定提交进行规格与规范两轮静态复核。使用 `git status --short --branch`、`git worktree list --porcelain`、`git show --no-patch`、`git merge-base`、`git diff --stat`、`git diff --name-status`、分路径 `git diff`、带行号源码和 `rg` 反查。下文路径均相对目标工作树，行号指目标版本。用本机已缓存的 Modern Web Guidance 只读检索并核对原生对话框、隐藏视图与后台处理。未执行产品代码、用例、编译、打包或写入源码。
- 下文“复现”是可按行验证的执行顺序，未声称实机复现。标为“既有”或“关联文件”的代码用于追踪 A13 的实际效果。涉及插件、Web 宿主、Dispatcher 等超出实施授权的修复应由 Lead 协调归属。

## 规格轴 · 阻断项

### B1 · Blocker · 首连补偿没有送到真实笔记会话

**位置**　`packages/kernel/src/server/ws-workbench.ts:260–278`，`packages/workbench/src/engine-client/react.tsx:183–190,230–247`，`packages/workbench/src/engine-client/query.ts:158–183`。实际消费者在 `plugins/notes/src/ui/documents/DocumentSession.ts:334,488–495,1223–1235,1290–1298` 和 `plugins/notes/src/ui/NotesModule.tsx:234–246,1336–1338`。

**复现与影响**　延迟首次 WS 握手，保持 HTTP 可用。在 Notes 打开干净的 A.md，等直接的 `engine.call("notes.read")` 读完 v1。另一窗口将同一路径改为 v2 并发布 `vault.fileChanged`，随后放行 WS。首连不带 `lastSeq`，只收到当前 hello。即便 React Query 检出了缺口，也只会刷新缓存中的查询，不会向 `useEngineEvents` 重放该文件事件。正文会话不在这组查询中，同一路径的编辑器 key 不变，干净文档也没有脏稿轮询。首页摘要可以已是 v2，编辑器仍停在 v1。

**修复与验收**　先订阅并缓冲至引导读完成，或用最早有效的主体游标重放缺失事件。回放不可用时向独立会话显式下发重校准信号，走现有外部变更与冲突检查，保护脏稿。门控真实 `DocumentSession` 的读与 hello，同时断言正文、首页摘要及原会话跟进，不能只测两个 `useCapability`。

### B2 · Blocker · 无事件的业务写入使同水印失去证明力

**位置**　`packages/workbench/src/engine-client/query.ts:167–182,342–363`，`packages/workbench/src/engine-client/react.tsx:94–98,194–204`。关联 `packages/kernel/src/capabilities/home.ts:98–100,297–320,366–389`，`apps/engine/src/boot.ts:266–273`，`packages/workbench/src/home/HabitsCard.tsx:18–30`。

**复现与影响**　让 A 的首页习惯卡先读完，B 在 A 的 hello 前勾选一项习惯。习惯写入更新 `habits.json`，没有像专注计时那样发布对应变化，B 的本地全库失效也不会通知 A。没有其他事件时 A 的 seq 相等，跳过首连补读。即使稍后恢复焦点，只要 WS 健康仍跳过刷新。该写路径原有的通知缺口因本次取消兜底而变为漏更新。

**修复与验收**　给成功的习惯写入发布主体可见的变化事件，绑定 `home.habits.get` 的精准失效。审计其余读写对，在没有事件覆盖证明前对相关查询保留定向补读。以两个客户端调用真实读写能力，分别覆盖写在读中、读后至 hello 前、hello 后和完全无写入。

### B3 · Blocker · hello 后的插件事件会被尚未完成的首读覆盖

**位置**　`packages/workbench/src/engine-client/query.ts:89–124,170–179,350–359`，`packages/workbench-app/src/workbench.tsx:99–119`，`packages/kernel/src/plugin-manager.ts:393,435`。已核对工作台实际依赖 `@tanstack/query-core@5.107.1/src/query.ts:713–728,1072–1079` 及 `src/queryClient.ts:495–512,540–554`。

**复现与影响**　让 `plugins.list` 在 seq=N 取得旧清单但延迟返回，先收到 hello N，再停用 Tasks，收到 N+1 的 `plugin.stateChanged`。此分支对清单和能力发现调用普通 `invalidateQueries`。首次请求尚无 data，Query Core 复用在途 Promise，成功时清除失效标记。迟到水印仍只和 N 比较，两者相等，不安排后继读取。旧清单可重新启用已停用插件的 UI。此处没有据此推断服务端授权失效。

**修复与验收**　清单、能力发现与相关数据也走已有的 `refreshQueries` 后继读取机制，或取消旧读并确保新读确实启动。再核对 `safe.status` 等直接失效分支。门控无初值的首次读取，按上述顺序送帧，断言只追加一次读取且最终贡献与权限列表正确。

### B4 · Blocker · Settings 保活把保险箱主密码表单留在隐藏 DOM 中

**位置**　`packages/workbench/src/shell/keep-alive.tsx:27–31,152–166,188–205`，`packages/workbench/src/shell/AppShell.tsx:546–563`。关联 `packages/workbench/src/settings/SettingsModule.tsx:66–74,216–222`，`plugins/safe/src/ui/index.tsx:35–43`，`plugins/safe/src/ui/SafeSettingsPage.tsx:61–87,143–186`，`plugins/safe/src/ui/useSafeStatus.ts:165–169`。

**复现与影响**　保持保险箱解锁，在“设置 → 保险箱”输入当前、新主密码和确认值，不提交，转到首页。外壳只对模块 ID 为 `safe` 的视图按需销毁，`settings` 仍在 LRU。其内层按已访问集合保留 `SafeSettingsPage`。密码框虽被遮蔽，DOM 的 value 和组件状态仍含原值。禁用查询不会卸载表单，也不会移除该 hook 的 5 秒 interval。该反例发生在离页后、收到锁定事件前，无需假设锁定事件丢失。

**修复与验收**　让敏感设置子页仅在外层和内层都活跃时挂载，离开时不可留下退场副本。同步清理相关状态、查询和定时器。用真实设置组件填充测试值，分别切设置子页、切模块及锁定，核对旧 input 已脱离 document、Portal 消失、时钟停止、返回后密码为空。

### B5 · Blocker · Web 显式退出成功后仍等待弹窗退场才清敏

**位置**　`packages/workbench/src/engine-client/react.tsx:103–120,210–220`，`packages/workbench-app/src/workbench.tsx:474–479`。关联 `apps/web/src/main.tsx:57–69,171–203,215–232`，`apps/web/src/session-screen.tsx:165–171`，`packages/ui/src/components/Dialog.tsx:214–246`。

**复现与影响**　正常动画下保留一个含正文的隐藏页，完成 Web 退出，令退出 HTTP 成功先于其他会话失效通知。成功分支仅设置 `exiting`、关闭弹窗。真正中止 lifetime 的 `freeze` 在 `onClosed` 中，可能等到退出动画完成。A13 的同步清空只对已经触发的 abort 生效。在这个间隔旧工作台及缓存仍存在。单测直接 abort 跳过了这段路径。

**修复与验收**　成功确认后在同一次处理内完成所选草稿策略、置退出标志、中止旧会话并卸载工作台。退出动画由不含旧业务数据的宿主承载。冻结退场动画并暂缓 WS 关闭，确认 HTTP 成功后旧树、Portal 和缓存已清空，失败时仍能重试。另验“保留、导出、清除”不会因同步卸载漏掉最后输入。

### B6 · Blocker · 首页聚合在返回前只复核外层能力，依赖授权可在等待期失效

**位置**　`apps/engine/src/boot-home-summary.ts:52–59,107–154`，`packages/kernel/src/dispatcher.ts:531–542,564–578,846–862,920–929,955–984`，`packages/kernel/src/knowledge-access.ts:518–539`。

**复现与影响**　对可独立配置工具开放的调用者，允许 `home.summary`、`notes.list` 和 `notes.read`。让一条正文摘要成功，另一条仍在等待。只撤掉 `notes.read` 的工具开放，保留汇总、插件启用和文档路径访问权，然后完成等待。末尾 `hc.assertCapabilityCurrent()` 校验的是当前 `home.summary` 定义，该定义未声明命令依赖。知识路径投影也无法代替工具开放检查。先完成的 snippet 仍可输出，即使另一条返回 denied，`recentNotes: notes ? recent : []` 也不会清掉先前内容。实施回执对“投影前再查当前授权”的描述过宽。

**修复与验收**　返回前按原调用者和当前策略复核每个已用依赖，可复用 Dispatcher 的授权判断或用授权代次变动使结果整体失效。名单失权清路径、计数与摘要，仅读正文失权清除全部相应 snippet，状态同步变更。用真实 Dispatcher 门控并在中途撤掉单项工具开放，断言输出中无旧正文，同时验证未撤权字段仍可用。

## 规格轴 · 重要问题

### M1 · Major · 生产模块无法凑出四个保护方，真实未提交输入可以被直接淘汰

**位置**　`packages/workbench/src/contributions.ts:21–29`，`packages/workbench/src/shell/keep-alive.tsx:137–150,225–249`，`packages/workbench-app/src/workbench.tsx:308–315`，`packages/workbench/src/home/HomeModule.tsx:195–199`，`packages/workbench/src/home/HabitsCard.tsx:18–24,113–131`。

**复现与影响**　在带习惯卡的首页填入新习惯但不提交，依次打开 Tasks、Notes、插件中心、设置。没有布局草稿时首页离开守卫会放行，首页最老，局部 title 随淘汰丢失。搜索生产源码，`registerProtection` 只有定义、传递，没有业务注册方。实际 `registerDirtyDoc` 来自 `plugins/notes/src/ui/documents/useDocumentSession.ts:115` 和 `plugins/tasks/src/ui/TaskEditor.tsx:608,661`，且只给 Notes、Tasks 两个 ID 标为受保护。其余槽必有可淘汰项，内置模块无法进入四方结算。现有离开守卫能拦截部分操作，但不构成隐藏页保护登记。

**修复与验收**　把登记接口传到持有未提交输入、未结事务或在途保存的真实组件，记录所属模块与可用动作。保留原 leaveGuard。用真实业务组件证明输入可恢复、可结算，覆盖至少一个跨页未提交输入和多个不同模块的保护，另保留四方夹具测试算法。

### M2 · Major · 普通 Web 恢复会直接销毁未保存的看板

**位置**　`packages/workbench/src/engine-client/react.tsx:143–159,183–209`，`packages/workbench/src/shell/keep-alive.tsx:204–211`，`packages/workbench/src/shell/AppShell.tsx:541–554`，`packages/workbench/src/home/useDashboard.ts:48–65,74–108,119–130,155–188`。

**复现与影响**　在 Web 编辑首页看板并改变布局，保持登录及授权有效，触发一次 `online`，或让连接恢复。浏览器的 recover 一律合成 `knowledge.policyChanged`，revision 更新导致所有非终端模块重挂载。布局草稿、待核实标志和原保存请求键保存在该组件的 state/ref，路径没有经过 leaveGuard。即使没有任何权限变化，也会丢掉未保存布局或丧失原键核实上下文。

**修复与验收**　区分重新校准数据与安全撤销。无权访问的视图仍须立即清理，将非敏感未结事务放入按身份、库隔离的会话状态，或只重建敏感子树。分别验证在线恢复保留编辑、保存结果未知仍按原键核对、实际撤权立即销毁正文。

### M3 · Major · 结算使用打开弹窗时的保护快照，等待中状态变化后仍可放行

**位置**　`packages/workbench/src/shell/keep-alive.tsx:39–49,63–64,219–260`，`packages/workbench/src/state/ui-store.ts:96–113`，`packages/workbench/test/app-shell-motion.test.tsx:506–520,543–558`。

**复现与影响**　令选中页的保存 Promise 暂停，另一个保护方在该页登记，或保存期间产生新一代脏稿，随后旧保存返回 true。记录数组在 choose 时固定，finish 只检查导航是否仍有效，未核对新增保护或最新编辑版本。现有测试的 `isProtected` 甚至始终为 true，仍预期释放。多条保存动作中途失败后重试也会从第一条开始，可能重复调用已成功的动作。

**修复与验收**　按保护记录及版本确认动作回执，提交前重新读取选中槽的当前保护与文档状态。仍受保护时更新选项且保留原页。每次 await 后确认会话和操作仍有效，跳过已成功动作，结果未知时沿用原意图键。补测异步保存中新增保护、部分成功重试及撤权中止。

### M4 · Major · 关闭命令面板没有立即清除受限检索内容

**位置**　`packages/workbench/src/shell/keep-alive.tsx:204–211`，`packages/workbench/src/command-palette/CommandPalette.tsx:78–84,109–134,227–262,333–335,429–449,481–490`，`packages/workbench-app/src/workbench.tsx:130–159`。

**复现与影响**　在命令面板查到一条受限笔记，再发 resync。外壳把 `paletteOpen` 设成 false，关闭分支仅取消请求。列表计算会返回空数组，但 `results` 仍引用命中标题、路径与闭包，`q` 仍保存查询词，退出动画期间 input 还持有该值。若原先已关闭，订阅回调会直接返回。该组件在模块 revision 的重建范围之外。另有既有的 `res:<path>` 最近记录写入通用 localStorage（同文件 51–55、251、366–373），不能将其计为已清理。

**修复与验收**　让检索组件直接响应安全代次，在同一个同步边界取消请求、清空查询词、结果和待执行动作，并卸载输入与弹层。最近记录避免持久化受限路径，按会话隔离。分别在打开、退场、已关闭时撤权，检查 document、Portal 和再次打开状态。

### M5 · Major · 水印已隔离，原始 WS 消息仍带全局递增的事件 ID

**位置**　`packages/kernel/src/context.ts:16–33`，`packages/kernel/src/server/public-workbench.ts:119–127`，`packages/kernel/src/server/ws-workbench.ts:111–116,270–278`，`packages/kernel/src/server/ws-events.ts:46–49`。

**复现与影响**　给同一总线安排可见、不可见、可见三条事件。受限会话的局部 seq 连续，但收到的 `id` 可为 `evt-41`、`evt-43`。它能推断中间存在未投递事件。这里没有发现 HTTP 水印串号或隐藏载荷直发。关联问题源于既有 WS 事件 ID，仍影响任务要求的序号隔离。

**修复与验收**　工作台出站事件使用主体内稳定的 ID 或不含全局序数的不透明标识，实时与重放一致。先核对依赖事件 ID 的消费者。双主体测试同时检查 HTTP 头、hello、实时帧和重放帧中的 seq 与 id。

### M6 · Major · 权限投影抛错被视为确定不可见，未留下补偿信号

**位置**　`packages/kernel/src/server/ws-workbench.ts:76–82,111–116,150–158`，`packages/workbench/src/engine-client/query.ts:174–182`。

**复现与影响**　在 HTTP 读完后令 `filterEvent` 对一次原本可见的变化抛错，随后恢复。现有 catch 返回 null，与正常过滤共用 continue。序号和代次均不变，首连可误判为一致，已连接客户端的心跳也无法识别。该项是有明确异常分支的故障注入反例，未观察到生产环境投影异常。

**修复与验收**　区分授权明确拒绝与投影失败。失败时禁止输出原事件，使该主体的快照失效并要求受控 resync，必要时关闭并重新鉴权。分别注入正常拒绝、一次异常，验证拒绝不计数、异常不泄露载荷且不会继续使用旧快照。

### M7 · Major · 精准还焦依赖活动元素，命令面板入口会失去目标

**位置**　`packages/workbench/src/state/ui-store.ts:96–113`，`packages/workbench/src/command-palette/CommandPalette.tsx:199–204,285–289,375–384,429–437`，`packages/workbench/src/shell/keep-alive.tsx:53–64`，`packages/ui/src/components/Dialog.tsx:68–83`。

**复现与影响**　在四保护方夹具中接入命令面板，用键盘执行打开第五页的命令。面板先关闭，随后执行 openModule。此时活动元素可能已经是 body，或仍是正在退场、即将卸载的输入。弹窗显示后原先的 requestAnimationFrame 看到焦点在弹窗内也不会回到放大镜。取消时没有可靠的可聚焦目标。Rail 直接点击且按钮确实得到焦点的路径可以工作，不能据此外推所有入口。

**修复与验收**　导航请求显式传入可持续存在的还焦控件或解析函数。普通按钮用 currentTarget，已关闭菜单或面板用原入口。补测键盘命令、窄屏抽屉、指针点击前焦点仍在编辑器时的取消及 Esc。

### M8 · Major · 聚合把插件启用状态与读取成功混为一谈

**位置**　`apps/engine/src/boot-home-summary.ts:90–105,136–153`，`packages/workbench/src/home/HomeModule.tsx:306–311,322–333,353–359`，`apps/engine/test/home-summary.test.ts:66–85`。

**复现与影响**　启用 Tasks，令 open 查询返回 INTERNAL 而 today 成功。结果包含 `status.tasksOpen=unavailable`，但同时给出 `enabled.tasks=false`、`tasksOpen=0`，与基准中 enabled 只表示插件启用的含义不同。Notes 拒绝访问也有同样问题，新增测试甚至要求该字段为 false。数值占位旁确实有显式 status，Zod 定义也包含它。真实概览的 Summary 类型和渲染只读 enabled，读取故障会被显示成指标消失，已启用、无权、不可用三者失去区分。

**修复与验收**　保留 enabled 的插件选择语义，依据逐项 status 决定是否展示数值以及如何提示无权、停用或重试。同步调整返回投影、消费类型、界面和测试。至少覆盖“启用且零条”“启用但被拒”“仅一路故障”“停用”四组，并核对合法的零值仍显示。

## 规格轴 · 次要问题

### N1 · Minor · 自定义默认宽度时，侧栏拖过 220 px 会跳动

**位置**　`packages/workbench/src/shell/AppShell.tsx:197–209,224–225,246–259`，`packages/workbench/src/state/ui-store.ts:34–36,122`，`packages/ui/src/theme.ts:64`，`packages/ui/src/components/AdjustableSeparator.tsx:68–88`。

**复现与修复**　把外观默认导航宽度设为 260，store 使用 220 表示默认，实际显示 260。向右拖 1 px 即按 220 起算并变为 221。拖回数值 220 时又显示 260。这个既有哨兵值问题仍在拆出的组件中。用独立的“跟随外观”状态，拖动起点、预览和 aria-valuenow 统一采用实际宽度，预览期间 220 就是 220。验证自定义宽度、取消、切模块和重置。

### N2 · Minor · 隐藏日记页的非必要时钟仍在运行

**位置**　`packages/workbench/src/shell/keep-alive.tsx:111–116,152–155`，`plugins/notes/src/ui/NotesModule.tsx:113–118,298–303`。

**复现与修复**　进入日记分区再切到其他模块，30 秒 interval 只看 section，仍调用 setCalendarClock。实施回执已披露，静态复核属实。用现有 paneActive 限制该 effect，恢复时立即校时。不要停掉文档租约、必要冲突检查或 Home 联动。用假时钟覆盖隐藏跨日和返回。

### N3 · Minor · Playwright 终态断言不能证明全过程未超额或终端不断连

**位置**　`tests/e2e/workflows/keepalive-lru-settle.spec.ts:7–28,36–57,91–120`。

**复现与修复**　若先挂第五页、下一次提交再删除旧页，点击前后的 toHaveCount(4) 都可通过。第二例的 SSH/HomeCLI 是本地 input，保值仅能证明组件状态保留。第一例重开 Tasks 只断言可见，选择器依赖直接子级和标题正则。用稳定的 pane ID、活动层和标签选中状态交叉断言，在夹具中记录 layout effect 挂卸顺序及峰值，保留独立终端实例与连接生命周期计数。真实连接需另由隔离环境验证。

## 其余清单核验

| 审查点 | 独立核验结果 |
| --- | --- |
| 读前水印与主体 | `packages/kernel/src/server/capability-http.ts:91–109,150–163` 在鉴权后、读 body 与调用 Dispatcher 前就取头。桌面 `http-app.ts:110–115,132–154` 暴露响应头并复用 WS 日志。公开入口 `public-workbench.ts:24–25,41–67,102–126,136–148` 按认证对象与 generation 找日志。桌面按 subject，Web 按会话 signal，见 `ws-workbench.ts:43,120–157` 和 `web-sessions.ts:194–209`。相同 Web 密钥的两次登录各建控制器。未发现 HTTP 头跨主体复用。M5 另述普通事件帧。 |
| 两种并发时间窗 | 设读前序号 N。读取期间写入，或读完至发响应前写入，已捕获值仍为 N，可见事件使日志推进至 N+1。若在响应后、hello 前写入也同理。若无变更，已观测到同代同序号的查询跳过首连重读。迟到头在 `query.ts:136–182` 再比对。过期日志在 `ws-events.ts:34–38` 留缺口。上述推导以变更实际可观测、消费方参加补偿为前提，见 B1–B3、M6。 |
| 重连、焦点、令牌 | `engine-client/client.ts:292–317,328–381` 检查旧 socket、断号、换代及 35 秒失联，服务端 15 秒心跳。重连携带 lastSeq/epoch，连接恢复、online、非健康焦点或可见性恢复会校准，健康焦点跳过。端点对象更换会新建 client、以 connectionGeneration 重建 EngineSession 与缓存。若只在原对象上改 token 不会触发该机制，未发现宿主这样操作。重连不等于用户主动撤权，见 M2。 |
| 单一客户端 | `packages/workbench-app/src/workbench.tsx:218–231,235–247,296,444–475` 与 `engine-client/react.tsx:47–60,230–239` 显示主壳复用已有实例，外观走共享 settings.get 查询。独立文件或运行窗口是另一入口。未发现主壳重复创建客户端或原缓存外外观直读。 |
| 聚合并行及 schema | `boot-home-summary.ts:52–59,81–129` 保留 caller、subject 或 session、signal、requestId，四路 Promise.all，停用时不派发，正文另调 notes.read。显式状态已进入输出 schema。聚合等待期间的权限变化、enabled 含义及真实消费见 B6、M8。 |
| React 与拖动 | `AppShell.tsx:290–323` 使用 useShallow 稳定选取字段，`keep-alive.tsx:111–115` 单独读取 section。命令面板 `CommandPalette.tsx:60–76,276–279,333–335` 关闭快照为稳定 null，新建的空数组在快照之外，开放时使用 `contributions.ts:254–286` 的缓存。未发现由新快照引用引起的无限循环。预览仅在 ModuleSidebar 局部更新，隐藏清空、换模块按 key 重建，指针释放才提交。自定义宽度例外见 N1。 |
| 槽数与守卫 | `keep-alive.tsx:12,27–31,188–203,216–234,251–287` 以四为限，当前非终端入列，打开的 SSH/HomeCLI 单列。普通切页和关闭当前标签先走 `ui-store.ts:90–116,137–173` 的守卫。第五页不预挂，正常分支先从候选中移去一项再提交，`AppShell.tsx:877–886` 的 instant 模式不保留退场副本。可达性、保存时序和真实连接另见 M1、M3、N3。 |
| 原生弹窗、隐藏与 CSS | `keep-alive.tsx:53–88` 复用 `packages/ui/src/components/Dialog.tsx:179–192,214–246,294–309` 的 showModal、标题关联、取消初焦、cancel 与还焦。非活跃层有 inert 和 aria-hidden，隐藏层另有 hidden，见 `CrossfadeSwitch.tsx:153–174`。`packages/ui/src/styles/index.css:32` 引入 `components/overlays.css:123–133`，已有 content-visibility: hidden 与 @supports not 回退 display: none。对照 `scripts/check-css-classes.mjs:39–66,103–109` 未见新增无定义类，未运行检查器。 |
| 清敏与 Home ↔ Notes | `react.tsx:103–118,131–180` 配合生产 flushSync，在收到锁定时重置 Safe 查询并更换 Safe 主面板 key，policy/resync 清理匹配前缀、重建非终端面板。Home 为当前页时 Notes 保留协同 active，常规 note、task 事件有相关查询失效路径。真实文档首连、设置子页、退出时点、非查询状态等不能由此推出全部通过。 |

## 规范轴与授权清单

按 [t1gx 独占清单第 12–22 行](../t1gx/task01.md) 核对差异，**25/25 个文件路径在授权范围内**，新增 6 个文件、修改 19 个文件，共 +2078 / −434 行。以下为完整分组，各组文件名相对于第一列。

| 路径 | 文件 | 数量 |
| --- | --- | ---: |
| `apps/engine/` | `src/boot-home-summary.ts`、`test/home-summary.test.ts` | 2 |
| `packages/kernel/` | `src/server/capability-http.ts`、`src/server/http-app.ts`、`src/server/public-workbench.ts`、`src/server/ws-workbench.ts`、`test/ws-snapshot.test.ts` | 5 |
| `packages/ui/` | `src/components/CrossfadeSwitch.tsx` | 1 |
| `packages/workbench-app/` | `src/builtin-ui-registry.ts`、`src/workbench.tsx`、`test/builtin-ui-registry.test.ts`、`test/workbench-plugin-filter.test.tsx` | 4 |
| `packages/workbench/src/` | `command-palette/CommandPalette.tsx`、`contributions.ts`、`engine-client/client.ts`、`engine-client/query.ts`、`engine-client/react.tsx`、`shell/AppShell.tsx`、`shell/keep-alive.tsx`、`state/ui-store.ts` | 8 |
| `packages/workbench/test/` | `app-shell-motion.test.tsx`、`engine-client.test.ts`、`engine-watermark.test.tsx`、`keepalive-security.test.tsx` | 4 |
| `tests/e2e/workflows/` | `keepalive-lru-settle.spec.ts` | 1 |

- 没有 `packages/vault/**`、`plan-database`、插件源码、Dispatcher、知识权限、偏好或能力实现改动。未发现顶栏、底栏、Rail 视觉布局改动。共享 CrossfadeSwitch 只调整非活跃层的 aria-hidden。未发现新增兼容读写或迁移分支。
- 规范轴仍有未通过项。根 AGENTS 要求保留仍在用的功能，区分插件启用、运行、开放与授权，并核对真实调用方。M1、M2、M8 与这些要求直接相关。未结写回执和重试见 M3。既有调用方的无差别全库失效也未全部收敛，例如 `packages/workbench/src/home/FocusCard.tsx:33` 和 `HabitsCard.tsx:24`，两者不在实施授权内。路径合规不能替代业务验收。

## 验证与复审顺序

- **本次执行**　提交、基线、调用链、依赖源码、样式及测试静态检查。`git diff --check 1058691330e985dc0796fb5e4f4d8524620f8277^ 1058691330e985dc0796fb5e4f4d8524620f8277` 返回 0。未运行测试，因此没有本轮用例通过数、失败数或跳过数。没有后台验证任务。
- **实施方证据**　回执记录 14 个定向文件最终 161 例通过、0 失败、0 跳过。首轮壳层两例与插件过滤一例失败、P06 默认跳过后重跑的过程保留在原回执。本次未独立重跑。未测量性能，也不宣称提速。
- **覆盖缺口**　`packages/kernel/test/ws-snapshot.test.ts:55–174` 覆盖主体、读中与读后写入。`packages/workbench/test/engine-watermark.test.tsx:84–199` 使用模拟头和 WS。`packages/workbench/test/keepalive-security.test.tsx:53–67,105–146,154–219` 把 Notes 与 Home 映射为共享模拟值，以 safe.status 代替真实保险箱，并直接调用 abort。它证明部分查询和卸载路径，未覆盖真实编辑器、密码设置表单、Portal 或退出动画。新增首页测试直接调用 handler 并解析 schema，未接实际 Dispatcher 授权变动。
- **E2E 静态核对**　`tests/e2e/workflows/keepalive-lru-settle.spec.ts` 的辅助函数、主壳导出、样式导出、Rail ID、标签角色和 pane 属性均可在目标源码找到。未见明确语法或导出错误。第二例把 TSX 写在字符串中，由无项目配置的 Vite 按请求转换。只读限制下未验证编译、模块解析、真实浏览器与 Electron 渲染，不给出可编译通过结论。取消、Esc、保存后 sessionStorage 回读与未选页输入保留均有实际断言，局限见 N3。
- **修复后复审**　先跑 B1–B3 的真实读写时序与 B6 中途撤权，再跑 B4–B5 的同一提交边界清敏及 M1–M4 的保护回归。由 Lead 在满足资源和桌面隔离要求的环境串行运行 `pnpm e2e tests/e2e/workflows/keepalive-lru-settle.spec.ts`，两例分别为“A13 桌面工作台第五页淘汰最久未用页，原标签仍能重新打开”和“A13 四槽受保护时取消与 Esc 精准还焦，保存释放一槽且 SSH 与 HomeCLI 保留”。另补真实会话连续性与跨宿主验证。类型检查、CSS 检查、构建及全量套件本次均未运行。

**最终判定**　K05 零漏变更、敏感内容即时清理和真实保护页结算均有未关闭的反例。修复后应以新提交和对应回归证据重新审查。

REQUEST_CHANGES

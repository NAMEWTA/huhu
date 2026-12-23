# A07 R1 只读顾问报告

**建议保留 R1 为 Major。** 让工作台在已提交的桌面库作用域内保护切库，让当前已获授权的连接负责补写。任务面板只管本页导航、详情离开和错误展示。推荐方案需 Lead 在原任务插件范围外追加授权 `packages/workbench-app/src/workbench.tsx` 与 `packages/workbench-app/test/workbench-plugin-filter.test.tsx`。无需修改共享工作台、桌面 IPC 或引擎。

## 证据范围

Windows，`t1gr` / `codex-advisor-1`，依据 [task01.md](task01.md)。主检出 `main` 为 `f5f3dffdc`，源码行号均指 `wt-slot-1` 的 `feat/a07-tasks-conflict-drafts`，完整提交 `ee445098e13e5046cd779270769f3da09393e3ae`。用 `git status --short --branch`、`git worktree list --porcelain`、`git rev-parse HEAD`、`git log -4`、两段父子提交的 `git diff` 和逐行源码核对。参照 [首审 B1](../t1gq/report04.md)、[一修](../t1gn/report07.md)、[复审 R1](../t1gq/report05.md)、[二修](../t1gn/report08.md)、[终审](../t1gq/report06.md)。以下是静态推演和验收设计，未运行单测、Electron、E2E、类型检查或构建，未修改源码或测试，未提交，未派发子 Agent。之前通过的用例未覆盖以下两处断点。

## 根因与复现路径

快速稿按渲染进程保留，当前库身份按桌面子树保留，可写连接可以中断，任务面板还受标签、插件、活动状态及时区控制。`pending` 比负责保护和恢复它的两个组件活得久。

1. **两次修复分别错在保护范围和存活期。** `7704b669c` 的快速稿失败后无跨卸载保护。`21c49f05f` 加入跨客户端队列和全局参与者，但用所有库的 `pending.size` 拒绝切库，B 也无法返回 A。`ee445098e` 的 `plugins/tasks/src/ui/task-drafts.ts:7–33` 仍跨卸载保护关窗，却对全部 `vault` 放行。唯一拒绝切离 A 的快速稿检查在 `TasksModule.tsx:96–111`，只在活动面板挂载时登记。`packages/workbench/src/state/exit-participants.ts:1–30` 的请求没有来源库或目标库，参与者顺序执行，任一拒绝即终止。没有后续参与者可以纠正前一次误拒绝。
2. **A 掉线，保留库身份但丢失守卫。** `apps/desktop/src/renderer/main.tsx:32–66` 在非 ready 时清空 endpoint，同一路径的 `WorkbenchApp` 仍在。`packages/workbench-app/src/workbench.tsx:388–441` 退回裸 shell，`packages/workbench/src/shell/AppShell.tsx:368–386,716–723` 移除面板，注销两个离场回调。库菜单仍可用，`AppShell.tsx:244–263,529–532` 通过真实 `vault` 检查后，`VaultSwitchDialog.tsx:18–23,66–112` 在无引擎、无脏文档等阻碍时仍能 open/close。关窗单独走 `main.tsx:69–111` 的 `window` 检查，失败时连 `runFlushers` 都不会进入。
3. **B 返回 A，连接恢复但没有恢复执行者。** `main.tsx:141–173` 按路径换子树，窗口监听继续存在。`workbench.tsx:202–205` 新建桌面 store，默认仅 `home`。`AppShell.tsx:368–372` 只为已打开的 tasks 标签建面板。`TasksModule.tsx:112–125,491–495` 经时区就绪才调用 `useTaskQuickDraft`，`TaskQuickAdd.tsx:34–38` 才挂 `useQuickRecovery`。故 `task-drafts.ts:52–70` 的立即补写和 3 秒重试都不存在。再次打开任务页会掩盖问题。点过任务后的隐藏页也不能代表新库首页。
4. **已有身份信息没有流向快速稿。** `workbench.tsx:144–152` 的 `currentScope` 保留最近非空作用域，掉线时仍为 `desktop:A`。`packages/workbench/src/state/flushers.ts:3–24,112–118` 的 `bindVaultExitScope` 只筛选 flusher 与脏文档，私有 `activeScope` 对退出参与者不可见。`state/ui-store.ts:50–73` 的模块导航又单独调用 `registerModuleLeaveGuard`。因此单改全局条件、单移到 provider 或单注册 flusher 都会漏掉一条路径。

**现有测试为何放过两处缺口。** `plugins/tasks/test/tasks-module.test.tsx:89,197–204,2846–2893` 使用了真实参与者，但第 2863 行卸载后直接换 B，缺少 A 身份仍在时的检查。第 2882–2885 行又直接渲染任务面板。`desktopDrafts()` 在第 2610–2624 行只按 resource 存值，也无法证明两个库各自落盘的内容。

## 两个可行落点

| 方案 | 库身份与守卫 | 连接恢复 | 取舍 |
| --- | --- | --- | --- |
| **甲，推荐** | `WorkbenchApp` 绑定现有退出作用域时，同步绑定任务插件的桌面库标识，插件按当前标识裁决切库 | 在 `WorkbenchShell` 的 `EngineProvider` 内接入任务插件的无界面连接组件，复用 `PluginFilter` 查询 | 宿主只改一个生产文件，插件自行管理待写与释放。两个绑定必须共用同一身份来源和清理时机 |
| 乙 | 在 `packages/workbench/src/state/flushers.ts` 增加只读的作用域匹配函数，任务参与者检查时用它匹配待写库 | 同甲，仍需工作台接入恢复组件 | 避免插件另存活动标识，但多动共享退出模块、增加公共接口及对应测试授权。现有 `packages/workbench/src/index.ts:34` 已整包导出。仅在希望统一公开该能力时选用 |

只改 `createTasksContributions` 无法可靠取得两个生命周期。`workbench.tsx:227–240,353–354` 在 render 的 `useMemo` 里建注册表，endpoint 为空或插件停用时也可创建贡献。`plugins/tasks/src/ui/index.tsx:13–54` 的 `pending` 是新建命令等待位。`packages/workbench/src/contributions.ts:84–142` 只登记模块、命令、卡片和设置页，没有随连接提交和清理的回调。不建议在工厂中写全局状态、启动定时器，或依赖可隐藏的首页卡片、侧栏徽标。已有 `DocumentSessionConnection`（`plugins/notes/src/ui/documents/useDocumentSession.ts:27–42`）提供了独立于面板的挂载先例。

## 甲方案的实施顺序与不变量

### ①② 将切库和关窗分开判断

- 在 `WorkbenchApp` 现有 `useInsertionEffect` 内与 `bindVaultExitScope` 成对装卸一个插件绑定，例如 `bindTaskQuickDraftVault(vaultId)`。让同一份最近有效的 scope 同时携带其桌面 vaultId，按稳定的原始值绑定，避免反解路径或从 token 猜库。只在提交时发布身份，不在 render、贡献工厂或该 effect 中发请求或通知 React。A → null 保持 A，换路径销毁旧绑定，新树等自己的首个 endpoint。`VaultHostState` 只有路径等信息（`packages/workbench/src/settings/host.ts:53–58`），新树未识别库时不继承旧库，不跨库补写。Web 不绑定桌面身份。
- 继续由 `task-drafts.ts` 的 `notify` 在第一条待写出现时同步注册唯一参与者，最后一条确认后注销。每次检查读取当前绑定和 Map，覆盖排队中、写入中、失败和补写中，不能只看 `failed`。`vault` 仅在当前桌面库有待写时拒绝，`window` 及未给 reason 的销毁请求只要任一库有待写就拒绝，`navigation` 交给本页。解绑身份、停用插件、断开连接均不清稿或撤掉窗口保护。
- `TasksModule` 保持活动页 `registerLeaveGuard` 的快速稿检查和 `checkTaskDetailLeave`。全局的面板参与者仅负责原详情检查，移除按面板 engine 决定切库的重复快速稿判断，避免旧面板否决新库。不要阻塞首页去插件中心恢复启用。其他参与者仍可独立拒绝。

下表假设仅 A 有待写，其他参与者均允许。返回值是实际 `checkExitParticipants` 的预期值。

| 状态 | vault | window | 快速稿动作 |
| --- | --- | --- | --- |
| A 正在写、失败后掉线或 tasks 停用 | false | false | 不可写时停发，保留最新值 |
| 已在 B，B 无待写 | true | false | 只处理 B 自己的资源，即使资源同名 |
| A 首页，插件待确认或补写未确认 | false | false | 可写后立刻尝试，无需打开任务 |
| A 最新内容已确认，所有库清空 | true | true | 停止重试，解除保护 |

### ③ 把补写移到可用连接上

- 在 `workbench.tsx:80–101,408–435` 的 `PluginFilter` 里返回插件导出的无界面 `TaskQuickDraftConnection`，由当前桌面 endpoint、从 `WorkbenchShell` 传入的 `ready`（`shellState === "ready"`）、本次 `plugins.list` 已确认 tasks 正在运行（`runtimeState === "active"`）、`vault.info` 已确认 `readOnly === false` 决定是否挂载。复用两项现有查询，补齐 vault 查询类型。组件内部用 `useEngine()` 与 `useHasCapability("tasks.drafts.write")`，核实未知写入时还要确认读能力，错误、待确认、停用、撤权、只读时暂停。`hasPluginContributions` 还包含 awaiting-activation（`packages/contracts/src/plugin-status.ts:39–41`），仅凭期望启用、贡献可见或工具开放不足以授权写入。保留引擎实际校验。
- 使用 provider 创建的客户端（`engine-client/react.tsx:36–38,102–115`），外层 `workbench.tsx:227` 的 client 是另一实例。接入现有重连清空插件列表和重新确认流程（`workbench.tsx:85–99,194–201`）。列表重置立即暂停旧调度，确认恢复时即使客户端未换也重新唤醒。普通后台刷新不重复创建调度器。若资格查询失败，按现有刷新或重连重新确认，期间禁止带旧权限补写。
- 将 `useQuickRecovery` 拆成唯一的连接调度与快速栏只读失败订阅。可写绑定建立、连接代次更换或重新启用时，立即按当前 vaultId 扫描**所有**失败资源，每键一次，不等首个 3 秒。仍失败才保留一个 3 秒重试定时器，成功、失权或解绑即停。沿用 `subscribe/notify` 观察新失败，避免失败通知反复触发无延迟重试。`TaskQuickAdd` 保留读稿、输入、原错误提示和提交逻辑，不再带第二套补写。首页无待写时不读草稿，不发建单或更新。

### ④ 保护修订、连接和卸载顺序

- 沿用 `JSON.stringify([vaultId, resource])`、模块级 `WriteQueue` 和 `pending.get(key) === record`（`task-drafts.ts:36–60,76–101`、`shared/write-queue.ts:5–14`）。写前先登记完整快照，保留 revision、原序列化值、target、attempt 和清除用的 null。重试同步认领记录，按键串行。相同 revision 下 attempt 仍可能变化（`TaskQuickAdd.tsx:63–70,88–115`），不能只比 revision 或文本。旧记录的成功和失败都不可删除、覆盖或重新排入新记录。
- 每次作用域绑定与连接绑定各持独立对象令牌。连接归属到具体作用域、engine 和 generation。旧清理只撤销自己的订阅、定时器和令牌，比较身份后才能清空当前槽位。同库同代多次挂载也不能只按 vaultId 清理。作用域更换使旧连接立即失效。每次调度、队列真正出队、异步读取后写入前及回执处理时复核所有权。尚未发出的旧工作跳过且不得向提交方报保存成功。已发出请求不假定能撤回，保持原键串行，旧连接迟到时若记录仍是最新，只交回待核实状态，由新的合格连接接手。若重连扫描早于旧请求结束，结算后再唤醒新连接一次，避免记录永远留在“写入中”。
- 区分明确失败与回执未知。`tasks.drafts.write` 是桌面专用、不可对外开放的 handler 幂等写入（`plugins/tasks/src/engine/local-drafts.ts:15–33,53–72`，`packages/kernel/src/dispatcher.ts:541–553`）。明确失败可直接补写。结果未知时先在原库按 resource 用 `tasks.drafts.read` 核实完整值，不能用优先返回内存的 `taskDraftStorage.read()`，也不要在同一队列回调内再排队等待自己。值一致即确认，读失败保留，确需重写时复用该记录首次写入的 idempotencyKey（`engine-client/client.ts:114–118` 默认会生成新键）。成功清空返回 `saved:false`，不能误判为失败。业务建单、更新的原 intentKey 回查保持原状，恢复草稿绝不重放建单、更新或提醒。保护范围仅为存活的渲染进程，不承诺抗强杀、断电。

## 最小改动清单与授权

| 文件 | 变更范围 |
| --- | --- |
| `plugins/tasks/src/ui/task-drafts.ts` | 活动库绑定、单一退出参与者、连接调度、按记录确认与失败订阅 |
| `plugins/tasks/src/ui/index.tsx` | 公开绑定函数和连接组件，沿用 `@huhu/plugin-tasks/ui`，工厂与命令语义不变 |
| `plugins/tasks/src/ui/TasksModule.tsx` | 分离模块导航与全局详情离场，移除面板的全局快速稿职责 |
| `plugins/tasks/src/ui/TaskQuickAdd.tsx` | 只订阅失败提示，不再启动恢复 |
| `plugins/tasks/test/tasks-module.test.tsx` | 调整旧挂载夹具，补同键、代次和卸载时序 |
| `packages/workbench-app/src/workbench.tsx` | **Lead 追加授权**。同源绑定库身份，接入连接组件 |
| `packages/workbench-app/test/workbench-plugin-filter.test.tsx` | **Lead 追加授权**。复用真实工作台、模拟传输和假时钟，覆盖两个宿主断点 |

前五项位于上轮 [task08.md](../t1gn/task08.md) 的目录范围，仍由 Lead 另派实施。本方案不动 `packages/workbench/**`，乙方案若采用还须明确授权 `packages/workbench/src/state/flushers.ts` 和 `packages/workbench/test/vault-switch.test.tsx`。不碰 A05 Safe、A06 文档绑定、A08 账本，保留 A11 的贡献注册改造与 A17 的壳层、库菜单和首页边界。直接移除旧调度，不增加兼容入口、存储格式、权限、常驻隐藏任务页或依赖。

## ⑤ 最小回归设计

**共同夹具。** 工作台测试复用 `workbench-plugin-filter.test.tsx:11–88` 的 jsdom、Socket、fetch、act 和假时钟，保留真实 `WorkbenchApp`、`EngineProvider`、`PluginFilter`、任务贡献和退出注册表。按模拟库路径给 `WorkbenchApp` 加 key，同路径掉线不换 key，换路径则换 key。A1、B、A2 使用不同端点和凭据，A1/A2 同 vaultId。按请求来源映射回 `[vaultId, resource]` 分库存值（A1 与 A2 共享 A 的持久值）并记录调用、输入、修订和回执，不能只用 resource。传入真实切库回调入口 `onVaultChange` 和可观察的宿主 vault 替身，提供有效 `dateTime.zone`、可写库、已运行 tasks、草稿读写能力和空任务列表，首页不放任务卡片。初次经 `rail-module-tasks` 打开任务，在 `task-quick-title` 输入两版，捕获 `tasks-quick/next` 最新完整值并使其写入明确失败。

所有检查都 await 同一真实注册表的 `checkExitParticipants(localExitRequest("vault"))` 和 `checkExitParticipants({ ...localExitRequest("vault"), reason: "window" })`，每次新建请求。只用模块 leave 回调验证 navigation。不要 mock 检查结果、手工调 retry 或重置模块来模拟切库。

1. **同路径掉线，独立失败用例。** A1 写失败后渲染同 key、`endpoint={null}`、`state="crashed"`。确认 `tasks-module` 与快速栏已消失，在创建 B 之前立即断言两项均 false。推进 3100 ms，旧客户端零新增写入，两个检查仍拒绝。可再经 `vault-name` → `vault-close` 断言宿主 close 未调用。恢复可写并等最新值确认，清理本例。当前提交预期首个 vault 检查错误返回 true。
2. **已处 B → A 默认首页，独立失败用例。** 单独构造 A 留稿后外部重挂 B 的既成状态，不把 A → B 当作一次获准的正常切库。B 等权限已就绪并推进 3100 ms，确认未用 A 连接补写、未把 A 内容发到 B。B 的 window 为 false，**必须先取得 B 的真实 vault 结果为 true 才允许重挂 A**。A2 使用全新路径子树，先挂起插件列表，再确认可写。断言 `home-module` 已显示、`rail-module-home` 为当前页、`tasks-module` 和 `task-quick-title` 全程不存在。列表待定时零写且两项均 false（此处用软断言，避免首个错误遮住缺写证据）。放开列表后仅排空 React 和查询通知，未到 3 秒即应向 A2 发出一次最新写，挂起该响应，两项仍为 false。成功后核对 A 的持久替身完整值和 B 未变，两项均 true，再过 3100 ms 无重复写、无业务建单。当前提交预期首页写次数为 0，关窗仍拒绝。成功前不得为回读而打开任务页。
3. **停用和再启用。** 在第 2 例的首页路径参数化 inactive、只读或缺少写能力。保持 A 两项保护，跨 3 秒无草稿请求。恢复资格后无需输入即补写。再覆盖补写明确失败后停用、跨过原定时点、重新启用只发一次。通过现有 `plugin.stateChanged` 或 `entity.changed` 刷新列表与能力，不把 enabled 选择当运行状态。
4. **插件时序。** 改造 `tasks-module.test.tsx:197–204,2610–2657,2846–2893`，为桌面夹具补上草稿读写能力（第 15、123–124 行），独立装卸库绑定、连接和面板。原第 2863 行后保留 A 绑定、撤连接与面板，先查双拒绝。延迟 r1，输入 r2，分别让 r1 成功或失败，断言 r2 仍受保护。B 打开同名资源只读到 B 的哨兵值。新连接接管后再释放旧实例，推进时钟确认仅新连接可重试，旧卸载不撤新守卫。反向先卸载新绑定时也不能复活旧连接。补覆盖回执丢失但已保存、清空确认、重连早于旧请求结算。保留原 3 秒重试、页面错误消退、导航与重开回读断言。每例结束让最新记录确认，再卸载、还原时钟和替身，核对无残留参与者影响下一例。

实施后由 Lead 按项目串行规则分别验证上述两个文件，并复核 `plugins/tasks/test/task-quick-add.test.tsx` 与 `plugins/tasks/test/task-drafts-engine.test.ts`。工作台替身只能证明请求和回读顺序，真实落盘与桌面关窗仍需 Lead 在隔离宿主验收。本报告未执行这些验证。

## Lead 验收

- 清单决定：`done`（全面采纳顾问推荐的甲方案：在 `WorkbenchApp` 与 `bindVaultExitScope` 成对装卸 `bindTaskQuickDraftVault(vaultId)`，并在 `PluginFilter` 按 `ready + active + readOnly===false` 挂载无界面 `<TaskQuickDraftConnection />`；已明确追加授权 `packages/workbench-app/src/workbench.tsx` 与 `packages/workbench-app/test/workbench-plugin-filter.test.tsx`，派发 `t1gn/task09.md` 落地最终修复并交 `t1gq` 独立终审）。

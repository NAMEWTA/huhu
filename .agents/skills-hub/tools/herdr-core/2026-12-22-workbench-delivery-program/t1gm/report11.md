REQUEST_CHANGES

# A08 二轮精准修复独立终审

Windows · t1gm / task11.md · t1gp / wt-slot-2 · `feat/a08-ledger-undo-derived-index`

仅审 `f97844203234abd1faf079a2a6313a718e478127..522de494575c4acb774849e209ed417c36e9b498`。已对照首轮返修复审 report10.md、实施派发单和 t1gp/report11.md。下列行号均属目标提交，账本 UI 文件相对 `plugins/ledger/src/ui/`。

**结论**　2 个 Major，均属 M2 恢复路径。原批量绕过已拦住，主体键规则正确，M1 和 Minor 已关闭。新客户端缺少常驻接入点，临时流握手失败后也缺少可主动恢复的入口。建议修复后再合入。

## 规格审查

### Major 1 · 新客户端恢复时，复核和退出保护依赖账本页面或侧栏按钮挂载

**条件与影响**　未确认删除后切到首页或知识库，保持窄屏或专注模式，关闭导航抽屉。桌面同库重启引擎并恢复授权后，旧的退出拦截仍在，但没有复核入口。即使回执已经完成，尝试关窗和切库也不会查回，用户必须先打开导航或账本。Web 同页换键时，当前退出拦截还可能和登录主体不一致。

**代码依据**

- `record-deletion.tsx:16-22,71-109,371-383` 按稳定主体保存 unresolved，但全局 releaseBlock 只在新持有者 connect 或恢复提示时切换。旧提供者退出后，`deletion-connection.ts:51-69,123,145` 不会订阅新客户端的缓存。新客户端只能从 `Records.tsx:184`、`index.tsx:43-46,484-486` 的页面或 badge 钩子进入。
- `packages/workbench/src/shell/AppShell.tsx:183-190,373-415,502,546-564` 在其他模块活动时不常驻账本。宽度不超过 820 px 或开启专注模式时，侧栏只在抽屉中。该抽屉未设置 keepMounted，关闭后返回 null，见 `packages/ui/src/components/SlideDrawer.tsx:50-55,121,331`。因此 `ModuleRail.tsx:10-13` 的 badge 不执行。
- `apps/desktop/src/renderer/main.tsx:40-56,85-98` 和 `packages/workbench-app/src/workbench.tsx:227-229,408-438` 表明重启能替换提供者，窗体仍使用同一退出协议。切库检查返回 false 后直接返回，见 `AppShell.tsx:244-255`。Web 换键可在同一页面中重建工作台，见 `apps/web/src/main.tsx:40-52,87-94,192`。

**独立复现**　按上述挂载条件模拟。桌面首次回查 accepted，旧 plugins.list 最后一个观察者离场，新客户端三项授权数据全部成功，canDelete 为真。预置下一次查回 completed。未挂载账本入口时，活动提示为空，window 与 vault 均返回 false，累计查回仍为 1。挂载一次 badge 所用钩子后立即恢复原键，再检查退出即可完成。Web A 未决后切 B，B 绑定前两类检查仍为 false。B 绑定并独立删除成功后，切回 A 暂不挂载账本，两类检查均为 true，挂载后才恢复 A 原键并拒绝退出。这里验证的是工作台退出协议，未声称浏览器原生关窗调用了该协议。

**建议与验收**　将当前客户端与稳定主体的绑定放到提供者内的常驻位置，导航与页面仅消费状态。若需改动 workbench-app，交 Lead 另行核定范围。补测抽屉保持关闭、其他模块活动、同库引擎更换及 A → B → A。授权成功后无需打开导航即可复核，B 不继承 A 的拦截，A 返回时未确认即拒绝退出。现有 `plugins/ledger/test/record-deletion.test.tsx:721-762` 主动挂载了 Rail，未覆盖此条件。

### Major 2 · 临时流重建时握手失败，主连接健康也可能一直无法复核

**条件与影响**　原确认已发出且首次查回 accepted。仅临时流掉线，常驻工作台连接及 HTTP 可用。第一次自动恢复创建的新流在 hello 前关闭，此后没有其他授权缓存更新、浏览器在线事件或客户端替换。页面显示“等待恢复连接与权限”，复核按钮禁用，切库与关窗持续被拒。

**代码依据**　`deletion-connection.ts:51-69,122-129` 只在已收到 connected 后断开才主动刷新。未握手便关闭时只被动等待授权查询成功或 online。`record-deletion.tsx:71-80,93-116,191-209` 中 stopRecovery 已存在，同一持有者重挂也提前返回，recheck 只处理 review。`Records.tsx:515-525` 在 disconnected 时禁用入口。常驻查询没有定时刷新约定，见 `packages/workbench/src/engine-client/react.tsx:50,102-110`。

**独立复现**　使用活动 QueryObserver。第一次 hello 后断开，刷新 1 次，恢复原键。第二条流在 hello 前关闭，将 HTTP 原键回执设为 completed，模拟推进 30 秒并重挂同一持有者。canDelete 仍为真，临时套接字累计 2 个，刷新仍为 1 次，删除相关计时器 0 个。直接调用 recheck 及两类退出检查后仍为 disconnected，原键读取 1 次、确认写 1 次。额外触发一次外部 plugins.list 成功刷新后，才可复核原键并退出。现有测试 `record-deletion.test.tsx:669-697` 在 689-691 行手工写入成功缓存，跳过了恢复信号从何而来的问题。

**建议与验收**　保留防止立即循环刷新和禁止换键重写的约束。为仍有未决记录的活动主体提供受控重试，允许用户主动重新核权并按原键查回，断开或换主体后停止旧尝试。补测二次握手失败后不人工写缓存、不切页，连接恢复可完成原键复核，整个过程只出现一次确认写。

## 已通过的复核

- **M2 断连与批量防绕过**　`record-deletion.tsx:53-64,147-158,245-257,265-285` 及 `Records.tsx:267-297,405-408` 直接检查主体未决项，预览检查当前选择，确认检查冻结输入。单删首次 accepted 后模拟断连，同一客户端授权数据恢复前后都拦住单删、批量预览、批量确认以及 window、vault，普通导航放行。无需重新挂载即可从 disconnected 回到 review。最终查回 completed 后放行。全程 4 次读取均为原键，confirmBatch 仅 1 次。
- **M2 主体键**　`deletion-connection.ts:10-12` 按 desktop: 加 vaultId 或 browser: 加 [vaultId, draftScopeId] 的 JSON 分组，不含令牌或会话 ID。各主体正常绑定时，B 没有读取 A 的键，使用独立键删除成功，A 返回后只查原键。未绑定时的保护切换见 Major 1。
- **M1 已关闭**　`deletion-connection.ts:14-38,72-120,142-167`、`record-deletion.tsx:112-117,161-173,225-258` 复查连接、作用域、插件启用与 active、原库可写和三项能力。第 2 秒分别经 `packages/kernel/src/server/ws-workbench.ts:71-92` 订阅分支注入知识库策略变化、notes 状态变化。两次均产生 resync 并主动读取 plugins.list、vault.info 和能力目录。4999 ms 账本调用为 0，5000 ms 各确认一次。浏览器在帧前或帧后清除 vault.info、跨截止时间由新探测取代挂起探测，均只确认一次。停用、撤权、只读、库 ID 不符、探测超时均零写并给出取消说明。
- **Minor 已关闭**　`packages/workbench/src/engine-client/client.ts:202-207` 回调后复检 closed，`packages/workbench/test/engine-client.test.ts:162-181` 增加相应断言。探针捕获同步关闭后额外定时器 0 个，等待 580 ms 后新增套接字与业务请求均为 0。

## 规范与验证范围

- 直接父提交和合并基点均等于指定基线。git status --short --branch、git diff --numstat、git diff --check、git show、git grep 核对通过。目标检出干净，8 文件 +535 / -91，仅账本 UI 4 文件、账本测试 2 文件、共享客户端 1 行及其测试。未发现兼容别名、新增 any、TODO 或越界修改。
- 在 Windows 使用 `node <程序目录>/with-verify-slot.mjs -- node -` 串行执行内存探针。转译目标提交源码，使用实际 EngineClient、EventStream、查询缓存与观察者、退出协议及 Sonner 历史，提取 submitBatch、useLedgerAction 和服务端事件分支。模拟 React 挂载时序、表单、网络、时钟与 WebSocket。抽屉条件由源码核对，未启动真实宿主。首次隐藏入口探针误取无 description 的错误提示，修正探针只读取含 noticeId 的记录后重跑完成。未改源码或测试。
- 实施者报告定向 Vitest 47 + 25 + 53 = 125/125，跳过 0，8 文件 Oxlint 通过。该结果未独立重跑。独立探针已结束，无运行中验证。未执行真实引擎重启、浏览器换键、原生关窗、E2E、全仓检查、构建、打包或视觉取证。

## Lead 验收

- 清单决定：`done`（M1 与 Minor 已关闭，批量防绕过与主体键已通过；M2 恢复路径经两次修复仍余 2 项 Major。严格按全 GPT 团队失败升级规则暂停第 3 次修改，现移交只读顾问 `t1gr` 给出常驻连接挂点与握手失败可控恢复的最小方案后再派发最终修复）。

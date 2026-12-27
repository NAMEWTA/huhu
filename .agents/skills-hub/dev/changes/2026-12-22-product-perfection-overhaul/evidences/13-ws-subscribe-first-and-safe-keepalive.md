# A13 · 首连补偿与保活结算

分支定向实跑与复审已通过，试合并时 A05 快返两次失败，未合入。Windows，整合基线 `a4a190e3ea43e696263e3464df6e663187f1db19`，`feat/a13-ws-subscribe-first-and-keepalive`，`wt-slot-2`。明细在主检出[协作记录](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/topic.md)，随 main 汇合。

- 第一轮 `105869133`：实施 `t1gx/report01.md`，独立审查 `t1gz/report01.md` 要求修正 17 项。
- 第二轮 `1ab421c1d9ec03f1ce7db59dbc18aae116aeda23`：`t1gx/report02.md` 逐文件记录 `pnpm exec vitest run <文件>`、场景与首败修复。30 文件 445 通过，3 失败，48 名称筛选跳过。`HUHU_P06=1` 下 `packages/kernel/test/workbench-event-delivery.test.ts` 三例均在出站 ID 断言失败，须保留内部 ID 检查并按主体局部水印复验。Lead 核对提交、40 文件分支差异、与 A12 无同名文件，`git diff --check` 无输出。
- `t1gz/report02.md` 静态复审关闭 10 项；跨日去重、退出先后顺序、看板编辑与习惯输入、断线重同步、结算期间新编辑仍有反例。另需对齐 P06、停用指标卡验收，修复最近扩展命令回读。顾问 `t1h1/report01.md` 已给出八项诊断和定向复验清单。Lead 核对 `freeze` 的活动端点短路与结算中的 `dirty.includes(doc)`，第三轮 `t1gx/task03.md` 按原端点草稿范围和确认内容代次补测，未用静态推演代替实跑。
- 待 Lead：新提交独立复审，保活四槽及第 5 页结算、终端存活、失权清敏、Home/Notes 联动与水印验证，隔离桌面 `tests/e2e/workflows/keepalive-lru-settle.spec.ts` 和 `tests/e2e/shell.spec.ts` 相关用例，独立 Web 复验与 Wave 2 门禁。未合入。

- 第三轮 `e230068aa658e0bbcab96e542def284c4819ec54`，父 `1ab421c1d`。增量 32 文件，累计 53 文件。Lead 核对 A12、A13 分支全量文件交集为空，两个工作树干净。t1gx/report03 报告 24 个文件按末次结果 527 过，0 失败，1 跳过（Windows IPv6 回环）。`A13-r3/{red,probe}-packages_kernel_test_workbench-event-delivery.test.ts.log` 复核 P06 先 3 失败再 3 过，独立复审交 t1gy/task07。仍待整合验证。
- t1gy/report07 复核后仍有三个反例。t1hg/report01 只读诊断确认同一登录打开两页时后写版本可能使原页导出空集，同代重连暂时无法读原件可丢失未结写上下文，预览默认布局后取消可能卸载习惯输入与原键。已由 t1gx/task04 接手，要求真实双页、核对原键和保护登记。静态可达与实际复现分列，未合入。

### Windows 第四轮复核

t1gx/report04 提交 `dc39c7592d02148491ed586a62828e10ca68162b`，父 `e230068aa`，18 文件。Web 两页保留各自的草稿、同代布局读失败保留未结写、习惯预览取消保留原键与输入。A13-r4 首轮 web-logout 2 过 25 失败，keepalive-business 33 过 13 失败。修正测试前提后 web-logout 19 过 8 失败，browser-drafts 7 过 3 失败。Lead 对照 12 份 green 日志和 repro 的 ws-snapshot 日志，按每文件末次结果 13 个文件合计 417 过、0 失败、0 跳过。独立复审交 t1hd/task08。不能由单测推断双页、下载、真实焦点与首帧，未运行本版真实界面用例，未合并。
t1hd/report08 覆盖 B5、M1、M2 的原时序。原路径静态关闭，登录时临时无法枚举草稿会阻止本页此后所有主动退出，刷新可能损害未保存内容，复审未通过。先在 dc39c7592 实跑原版，再由 t1gx/task05 补新反例，不能把其他页后来创建的版本视为原页可清理内容。
Lead 于 Windows 在干净 wt-slot-2 `dc39c7592d02148491ed586a62828e10ca68162b` 上执行 `pnpm --config.verify-deps-before-run=false build`，退出 0，样式 A/B/C 为零，插件动静态重复导入警告留 A14。该槽未带 Electron 二进制，经相同依赖包核对后指向整合树同版本 Electron 44.9.1 dist，仅复用运行时。以独立桌面 `playwright test tests/e2e/workflows/keepalive-web-drafts.spec.ts tests/e2e/workflows/keepalive-lru-settle.spec.ts --workers=1`，11 过 0 失败 0 跳过，原件 a13-r4-build、a13-r4-keepalive。真实桌面第五页淘汰再打开和三种习惯预览 4/4。Web 四种双页退出和两种事件水印过期后同代恢复 6/6。四槽还焦与结算 1/1 为 AppShell 夹具，Vite 另报编辑器别名预扫描失败，未证明真实终端会话连续性。登录时短暂无法枚举的新增路径未跑。写权已交 t1gx/task05。
### Windows 第五轮复验

t1gx/report05，`0e0c38558637539727ebe4f70f45d737e9fdc91f`，父 `dc39c7592`，6 文件。首轮 web-logout 30 过 8 失败、browser-drafts 11 过 8 失败。A13-r5 五个定向文件末轮 38、19、3、123、116，合计 299 过、0 失败、0 跳过。独立审查 t1hd/task10。

Lead 复用整合线同版本 Electron，原 wt-slot-2 干净提交在 Windows 执行 `pnpm --config.verify-deps-before-run=false build` 退出 0，样式 A/B/C 均 0。独立桌面 `playwright test tests/e2e/workflows/keepalive-web-drafts.spec.ts tests/e2e/workflows/keepalive-lru-settle.spec.ts -g "A13 同一登录|A13 同代事件|A13 登录枚举|A13 四槽" --workers=1`，10/10 通过，0 失败、0 跳过，见 a13-r5-build、a13-r5-exit。空范围、本页未保存、他页后写三种登录枚举失败后的同页退出都走通，原双页四种时点和布局两种失败恢复也通过。四槽为组件夹具，原预扫描警告未再出现。
t1hd/report10 对登录枚举修复给出 APPROVE。无法确认归属的同范围记录存在时，同页仍阻止退出，不冒险清理他页草稿。

同产品补验 a13-r5-dashboard，Windows 独立桌面单 worker，shell.spec.ts、workflows/acceptance.spec.ts、workflows/web-host.spec.ts 的首页、健康、时区、版面、重试、草稿与刷新保护等 9 项，8 过、1 失败、0 跳过。完整过滤条件在主检出同批临时目录 a13-r5-dashboard.json。shell.spec.ts:2746 的 ACC-WB-06 填好喝水后，info 通知挡住添加按钮，普通点击 30 秒超时。下游勾选与重启回读没有执行。交 t1gx/task06 核对发出者与正常关闭路径，保留首败和追踪。

Windows 第六轮 ACC-WB-06。t1gx/report06 追溯为带 occurrence 的“专注完成”持久通知。测试提交 eed244da0a2af09efc97d5152aa196acbee66446 只在匹配这条提醒后点“知道了”，并补实际任务卡停用前后的断言。沿用同一产品，在隔离桌面单 worker 跑 tests/e2e/shell.spec.ts -g "首页：专注计时到点"，1 过、0 失败、0 跳过，见 a13-r6-acc。核过铃铛记录、暂停读盘、正常点击添加、勾选与重启回读、自定义保存读盘和任务卡停用。t1gx/task07 补真实 SSH 回环与本机终端跨槽场景，尚未实跑。

Windows a13-r6-cross。从 eed244da0 启动，仍使用 0e0c38558 桌面构建。独立桌面单 worker 跑 tests/e2e/workflows/{acceptance,alignment-workbench,tasks-conflict-drafts}.spec.ts，过滤 "W05-W06 最近笔记|组合 02 新建分类任务|Web 断线留稿切换身份"。3 过、0 失败、0 跳过。含最近文件失效与撤权卡内恢复、窄屏任务离线编辑回放一次及撤权后拒写、另一身份看不到草稿和原身份按原意图核实。运行期间同树仅追加新的独立终端 spec，未改产品与本轮文件。t1gx/report07 的 c698df8ca646542d6def1300505802f6c1b8316b 由 t1hd/task12 合审两次测试改动，测试需区分普通四槽满员和受保护四槽。

t1hd/report12 固定审查 0e0c38558..c698df8ca，接受两次测试变动。验收需另核真实终端未重连、节点连续、非终端槽计数和前后可交互。Windows 路径为 PowerShell，SSH 只用临时口令与本机回环，未连接用户主机。

Windows a13-r7-terminals，wt-slot-2 干净提交 c698df8ca646542d6def1300505802f6c1b8316b，相对 0e0c38558 只改两份测试。独立桌面单 worker 执行 playwright test tests/e2e/workflows/keepalive-terminals.spec.ts --workers=1，1 过，0 失败、0 跳过，16.1 秒。新建本机 Shell 与本机回环 SSH，四个普通非终端槽满员后打开第五页再返回，原 xterm 实例、会话 ID、进程号、终端地址与 SSH 连接 ID 保持，套接字未重建，回显及输入正常。四草稿保护的拒绝和结算另见 AppShell 夹具。此次只测 Windows，未测试真实外部主机。独立审查通过，差异空白检查通过，t1gx 交回写权并回收。后查未见测试 Electron 和独立 Herdr 遗留，专用临时根仍有 huhu-e2e-history-hsoxGh 空历史隔离目录，待清理。A12、A13 同批最终提交收齐后合入。

### A13 最终分支定向核对

Windows 原机 c698df8ca，Lead 按 pnpm --config.verify-deps-before-run=false exec vitest run 每次一个文件串行复验。packages/workbench/test/engine-watermark.test.tsx 18/18、packages/kernel/test/ws-snapshot.test.ts 17/17、packages/workbench/test/keepalive-security.test.tsx 7/7、apps/engine/test/home-summary.test.ts 6/6。合计 48 过，0 失败、0 跳过。见 a13-final-watermark、a13-final-ws、a13-final-security、a13-final-summary。核对同水印首连不重读、HTTP 后 WS 前写入补齐、撤权换代、Home 与 Notes 保活下双向新增编辑及完成任务。前述 huhu-e2e-history-hsoxGh 经创建时间和路径核实，四个空目录及其空父目录已逐个移除并回读不存在。

Lead 补跑真实四槽受保护与双终端组合。a13-four-live-01，1 过，0 失败、0 跳过。原件含 source，connected.spec.ts 的 SHA-256 为 c3824b418e3644478c64b26e244afc4d5dbe664dc1596ef436125c0af7b1b33b。以本分支 keepalive-terminals.spec.ts 为基础，使用独立测试资料库，在检出内 temp/lead-four 放入 source 的内容后执行 playwright test --config temp/lead-four/playwright.config.ts --workers=1。非提交诊断脚本，未改产品。真实工作台和两条真实连接，暂扣测试资料库的设置和笔记写请求，首页输入习惯，打开任务、设置和笔记。1 篇未保存文档按正式策略同时保护笔记与任务槽，不声称是 4 篇独立文档。第五页插件中心触发提示，按钮取消和 Esc 均还焦，原页输入仍在。保存首页并释放后第五页进入，另外三槽仍在。放行原请求后核对习惯与正文文件和设置回读，设置与正文各仅一次提交。全程原进程、连接、终端节点和回显检查通过。待 A24 同候选重跑。

### 试合并与暂停

2026-12-23，Windows 独立桌面。Lead 在干净的 wt-slot-2 分离检出 `6d068a5d125496d9f825d94c701a92403e228724`，以 `git merge --no-ff --no-commit --no-overwrite-ignore feat/a13-ws-subscribe-first-and-keepalive` 试合 `c698df8ca646542d6def1300505802f6c1b8316b`。自动合并无冲突，暂存树 `a2adcbfe61fc4aaa46e58c6939159dea5bcc264d`。下列日志在主检出 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/`。

- `merge-a13-safe`、`merge-a13-sessions` 单测分别 92/92、7/7。`merge-a13-build` 构建成功，CSS A/B/C 均 0。`merge-a13-four` 复跑四槽与双终端 1/1。
- `merge-a13-check` 1 过 1 败，`merge-a13-recheck` 对首败再跑 0 过 1 败。独立桌面单 worker 执行 `playwright test tests/e2e/workflows/safe-tags.spec.ts -g "A05 手动锁回执丢失后才收到锁事件|保险箱改密校验与回读"`，复跑只取前一个名称。A05 手动锁回执丢失后才收到锁事件，快返再次发令只核对，追平后可另行锁定。在 `safe.status` 仍不可用时放行锁事件，第 1071 行等待锁页出现空的主密码输入框，5 秒后仍显示“无法读取保险箱状态”和“重新读取”。此处没有证明重发、泄漏或具体根因。
- 恢复时先看两份 trace 和 error-context，核实 `packages/workbench/src/shell/keep-alive.tsx` 187–189、227 与 `AppShell.tsx` 552–560 的卸载重挂，再查 `plugins/safe/src/ui/useSafeStatus.ts` 374 附近接收锁事件时先前状态是否仍存在。保留未知回执按原意图核实和即时清敏。用户要求先暂停，Lead 已撤回本次试合并并恢复原分支，未改产品。再次试合后须兼过 A05 锁定、状态恢复与 A13 的槽位、撤权和真实终端场景。

### 15:16 Dot 真正组合的正式红绿（未原生验收）

原叶 c698df8ca 经ORCA原主线修正与5 lint修正（03788e7db），测试首败 39dc9531c；原分叉前A05状态机较早，因此此首败不代表最终组合。原叶双亲合入真实当前 origin/main `49eb603a6a80d901872e732e7c1942303415b311`（第一父39dc9531ca167c8b0bf73d27544691324de460f1、第二父3e0fc410d63664f1816c470ad691428bcbeb3a23）。A05 SafeModule/useSafeStatus、最新正式Change docs与 origin/main 完全一致；重跑原 AppShell/EngineProvider/SafeModule fixture，同 line417 空锁表单缺失，1fail/52未选、183ms。独立审查拒绝过早提示跨client、离页晚锁、断线和失权等交错；重新收口到真实provider/连接生命周期且只保存非秘密表单提示，绝不保留秘密或授权写。tests-only `56fa793a6`十模式全部红；`291b8c5b8`同样正式10模式全过；完整 keepalive-business62、personal-workspace92、keepalive-security7、engine-watermark19、engine-reconnect1（181/181，0失败/跳过）。`25ec8e1f2`两原测试对话框 this 的类型修正不改运行行为；workbench、plugin-safe、workbench-app三包类型均绿，web-logout38过。当前原叶仍未真实验证 Windows原 A05 safe-tags 1010/1071、新组合四槽和真实双终端、三平台，不声明 A13整票完成。总编排主线未推。


## 2026-12-24 18:15 UTC+8 · Dot QA 导航结算异常子切片

独立 reviewer 确认原 LRU dialog 完成后 `enter` 抛错使调用者 promise 永远未决，Web `popstate` 异步 admission/locator 回调拒绝可留下 restoring 状态或回滚新选择。基准 `7eb0d39973a33c21c51992a94bc55fb08242ca95`，tests-only `d89711c75`；运行 `pnpm exec vitest run packages/workbench/test/app-shell-motion.test.tsx packages/workbench/test/web-location.test.ts -t '实际四槽结算后目标回调抛错|failed deep-link restoration|a rejected admission|a late rejection'`，4 个失败、50 个名称筛选未运行、3 个未捕获拒绝。补真实页内 `ui.setSection` 在 Back 等待时选新 section 的独立 tests-only `8bc15a609`，`-t 'a real section selection supersedes'` 首败，1 失败/21 未选择，实际 URL `/home` 而应为 `/settings/shortcuts`。不缩减原 guard、不忽略异常、不改变 `onOpen` 真实路由含义。

产品 `d5a482744eba9a9b4831c9d4a56fd7a1d309bbff`。恢复原结算调用的真实 Exception，只有 store 未变且仍为本次保留槽位时回滚；浏览器以 generation + 当前 URL + 实际 activeModule 隔离被取代请求，保留真实新的 module/section，失败的具体 locator 不冒充成功。严格 `pnpm --filter @huhu/workbench run typecheck` 首败 TS18047（闭包引入 nullable `next`），局部真实 narrowing 后同命令 exit 0，未关闭严格选项。定向 `pnpm exec oxlint` 4 源/测试文件 exit 0，完整 `pnpm exec vitest run packages/workbench/test/app-shell-motion.test.tsx packages/workbench/test/web-location.test.ts packages/workbench/test/ui-store.test.ts` 最终 33/33、22/22、11/11，合计66/66、0失败、0跳过、无未捕获异常。所有源/测试经 oxfmt、git diff --check。直接 QA 双亲提交 `1fe4e9612fc877a682a97d0c2cc29681260f1a21` 保留旧 QA `7eb0d39973a33c21c51992a94bc55fb08242ca95` 与独立叶最终 SHA。此有界定向子切片不是新 WS/Safe/终端真实四槽原生或原 W2/A13 整票验收；跨 Change、真实宿主及最终产品提交仍必须实际复测。


## 2026-12-24 18:46 UTC+8 · A13 / A04 共享原离场许可组合

真实 Home 已批准干净退出，另一实际参与者等待用户时进入首页自定义并隐藏卡片，旧许可仍返回真，原 `keepalive-business.test.tsx` 新 vault/window 两例真红；用真实已接纳布局 session generation、待写/回执、生命周期的纯 current，使旧许可失效，不重放原保存/弃置，新真实修改保留直到显式保存。产品 `d51487d6f7643f602b5a89e7f1cf8aa4ee1c2bbd` 继承 A04 全局 gate。A13 四槽抛错/新历史真实测试与 A04 四 picker 的唯一 appended 冲突已保双方，独立积分树 `6c81583d31d20ae5e4d5c449a66f3b06c9e1da12` 原9套237/237（shell37、keepalive-business68 等），真实 build 与严格三包和全质量通过，主测试产品新 QA `523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c` 同树，build-info exact 同 SHA。双亲/首败及剩余窗口/IME/非发行 native gate 见 [A04 原票证据](04-mail-richtext-oversized-and-outbox-recovery.md)。A13原订阅、4槽真终端、全W2及其它领域全局相邻状态仍需真实同源，非整票签收。

## 2026-12-26 · 实际百页、目录中断与长文保存复核 9bec8ab27

[双端实测](../../2026-12-22-workbench-delivery-program/source/windows-e13-9bec8ab27.json) 六态各 60 秒。两端草稿和活动终端通过。无工作、计划到期缺内存样本，等待授权有未确认请求。保持原采样和成功条件，另行复验。

## 2026-12-26 · Windows 两宿主六十秒与入口 af29cfd2e

[Windows 实际 60 秒](../../2026-12-22-workbench-delivery-program/source/windows-e13-af29cfd2e.json) 无任务时桌面 0 个引擎调用，Web 各一次首页、焦点和任务，双端各 4 次套接字心跳。桌面 27 个工作集样本，Web 30 个，最后 10 秒中位 756.7/527.7 MiB，峰值 841.9/612.2 MiB。授权待定桌面/Web 稳态 854.6/629.6 MiB。进程工作集直接相加，含重复共享页，采样间隔可能受阻塞影响。未证明非必要唤醒为零，内存未达标。桌面到期计划两轮回执未通过。

## 2026-12-26 · Windows 增补回执 af29cfd2e

[Windows 桌面追加观测](../../2026-12-22-workbench-delivery-program/source/windows-e13-diag-af29cfd2e.json) 增记单个计划的脱敏回执，未改时间窗和原断言。本轮历史从 0 到 1，同一计划、scheduled 和预定时间均匹配。任务已经完成，按预期得到 skipped 与 task-completed，场景通过。无精确执行时刻，不能从本轮倒推前两轮失败原因。等调度改动后复验。

## 2026-12-26 · 目录与恢复机制 a0de99d2e

[调度与本地在线状态](../../2026-12-22-workbench-delivery-program/source/windows-unit-a0de99d2e.json) 原调度临近截止等 2 败，中间版 8a9baa5af 提前唤醒后计划和普通心跳偏移 3 败。a0de99d2e 保留单一计时器与原心跳，5/5，日志恢复 22/22，固定终端 3/3，自动化恢复矩阵 12/12。光标本地续期、休眠和换文档原实现 3 败，复用 Awareness 与恢复事件后 3/3，固定上游在线协作测试 5/5。到期与编辑实机另验。

## 2026-12-26 · Windows 整合版 62aff085f

[Windows 真实四槽与双终端](../../2026-12-22-workbench-delivery-program/source/windows-journeys-62aff085f.json) w32-slots 15/15，含取消和 Esc 还焦、保存释放、SSH 与 HomeCLI 连接保持、同账户双页、退出及过期事件日志。真实第五页与终端的验证只覆盖列出的状态，保密页卸载与重挂仍需纳入最终同版。

## 2026-12-26 · Windows 计划和入口 62aff085f

[Windows 到期计划](../../2026-12-22-workbench-delivery-program/source/windows-e13-diag-62aff085f.json)。桌面和 Web 分别 1 成 0 败，提交已含 ce540ca3d。两个宿主均在原 60 秒窗口内从 0 到 1，同一计划及预定时刻，scheduled、skipped 和 task-completed 符合断言。未记录精确领取时刻，不以观察区间起止代替。

## 2026-12-27 · 09:04 桌面六态、技能安装与同步反例

部分。d3ba3add8 独立桌面四槽、双终端和切回等 11/11。六种空闲态两端覆盖，桌面到期计划含一次失败及补验，稳定工作集 751–853 MiB 超限。 [空闲及首败](../../2026-12-22-workbench-delivery-program/source/windows-e13-d3ba3add8.json) [独立桌面](../../2026-12-22-workbench-delivery-program/source/windows-journeys-d3ba3add8.json)

## 2026-12-27 · 09:26 四槽、同步确认和减少动效

定向通过。d3ba3add8 四槽、SSH 与 HomeCLI 和保险箱快返 11/11，e22cac033 清敏、换身份等单测 13/13。六态桌面工作集仍超限，归入 E3 继续处理。 [快返及四槽](../../2026-12-22-workbench-delivery-program/source/windows-journeys-d3ba3add8.json) [清敏与切换](../../2026-12-22-workbench-delivery-program/source/windows-unit-9f2b16efc.json)

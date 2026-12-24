# A13 第二轮实施与复验回执

2026-12-23 · t1gx · [任务单](task02.md) · [独立审查原件](../t1gz/report01.md)

## 交付结论

B1–B6、M1–M8、N1–N3 共 17 项均已落实到新提交。**定向验证尚有 3 例失败，不能判为全绿。** 30 个单测文件中 29 个文件通过，按每个文件最后一次执行合计 445 例通过、3 例失败、48 例因筛选跳过。失败集中在 P06 的旧出站 ID 断言，授权范围和处理建议见下文。Playwright 只改 spec，未运行。

- 工作树为 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`，分支为 `feat/a13-ws-subscribe-first-and-keepalive`。开工时工作树干净。
- 父提交为 `1058691330e985dc0796fb5e4f4d8524620f8277`。新提交为 **`1ab421c1d9ec03f1ce7db59dbc18aae116aeda23`**，标题为「fix(workbench): 补齐首连会话同步，隔离敏感数据并复核保活结算」。仅追加这一个本地提交，未推送。
- 测试针对上述父提交上的本轮差异执行。新增或修订用例后逐文件复跑，后续只做格式化的文件沿用同一轮行为验证。已核对暂存区，`git diff --cached --check` 与 `git diff --check HEAD^ HEAD` 均无输出。提交后 `git status --short --branch` 仅显示目标分支。
- 32 个文件，新增 2 个、修改 30 个，共 +1793 / −240 行。已按两轮独占清单逐项核对，未修改 A12 独占路径、审查原件或第一轮回执。本文按指定位置写在主检出的任务目录中，不计入产品提交。

## 逐项实施与证据

### 阻断项

| 编号 | 实施及行为边界 | 定向证据 |
| --- | --- | --- |
| B1 | 对独立于 QueryCache 的真实 DocumentSession，EngineClient 按连接分发初次 hello 水印及恢复复核信号。notes.read 在途时保留待比较的 hello，响应回来后比较 epoch 和 seq。需要校准时走既有外部变更和冲突处理，断开或释放时取消订阅。 | engine-watermark 的四组时序覆盖无变化、读未结束、干净稿和脏稿。正文与首页摘要更新，无变化只读一次，脏稿保留且进入 conflict。document-session 123 例通过。 |
| B2 | 工作台和外部入口成功更新习惯后才发 entity.changed，kind 为 home-habits。看板及恢复保持 home-dashboard。习惯、专注卡只主动刷新对应键。相同水印只允许有生产事件和接收失效依据的能力跳过补读。 | ws-snapshot 用两个凭据经 HTTP 调真实 HomeStore 及能力处理函数，覆盖读中写、读后 hello 前写、hello 后写及无写，验证水印、事件和读回。HTTP 测试替代 Dispatcher 调用层，授权另由真实 Dispatcher 和引擎单测验证。engine-client 检查习惯变化不使专注或布局过期。 |
| B3 | 插件、发现、工具开放、保险箱状态和时区分支统一经 refreshQueries 协调后继读。已有值的权限后台请求即时取消，无初值请求完成后合并补读。 | engine-watermark 在 hello N 后发 N+1 plugin.stateChanged，清单和发现均只追加一次且显示新值。另测 safe.unlocked 到达时首次状态读仍在途，最终为 unlocked。未知覆盖的 storage.stats 在相同水印下也补读。 |
| B4 | SettingsModule 仅在外层页面和当前子页共同活跃时装入 safe 或标有 sensitive 的子页。敏感切换不保留退场副本，锁定立即移除内容。清理 safe 查询，SafeSettingsPage 用活跃态限定表单与 5 秒时钟的生命周期。 | keepalive-business 真实设置组件填入三个测试密码，分别切子页、切模块和锁定，检查旧节点与同一子树的 Portal 探针脱离、时钟清理、返回后空值。另跑保险箱工作区、外观密度和普通设置动效。 |
| B5 | Web 退出经 HTTP 确认后立即在同步提交中取最后输入并执行保留、导出或清除，断开草稿作用域、清登录态、中止 lifetime、卸载旧树与缓存。取消原 onClosed 依赖，失败仍可原位重试。 | web-logout 用真实 BrowserRoot、退出请求、EngineProvider 和草稿机制，工作台内容用含隐藏正文及 Portal 的编辑器夹具。冻结动画、延迟 WS 关闭，先 503 再 204，逐项核对请求中最后输入、下载内容、存储、缓存、DOM 和会话。 |
| B6 | 聚合返回前按原请求上下文检查授权有效性，再用当前 Dispatcher 发现结果、插件选择和运行状态逐路复核 tasks.list、notes.list、notes.read、automations.plans.summary。正文失权去掉所有摘要正文，列表失权连同路径、计数一起清除。home.notes.recent 同步处理。 | home-summary 使用真实 Dispatcher 等待第二条正文时分别撤销四路工具开放，断言剩余字段可用和返回体无失权内容。engine.test.ts 只运行 home.summary 两例，覆盖真实引擎、插件停用和调用者差异。 |

首连跳过补读的清单位于 `engine-client/query.ts` 的 `eventBacked`。设置对应 settings，任务对应 task 与文件事件，笔记及最近笔记对应文件或目录变化，首页汇总依赖任务、笔记、计划和插件状态，习惯、专注、看板分别对应各自的 home 实体，插件清单与发现对应插件状态、插件实体和工具开放变化。其他读保留逐键校准。缺少有效水印不能据此跳过补读，代次不一致按 resync 处理。

### 重要项与次要项

| 编号 | 实施及复验 |
| --- | --- |
| M1 | 从生产工作台传递 registerProtection 到 HomeModule、看板和习惯卡。看板登记草稿、写入及结果未明状态，未核实前不可丢弃。习惯输入按稿件保留提交键，设置登记排队写入和预览，保留原 leaveGuard。真实跨页输入、保存一次、放弃、设置等待和编辑器登记共同占满四槽均有测试。 |
| M2 | 普通 online、重连和唤醒刷新不再伪造撤权。Web 清理受限查询时保留非敏感看板数据与事务上下文。真实策略变更和 resync 仍同步撤销。测试覆盖看板编辑、丢回执、断连恢复、读回核对及原键重试，另由 keepalive-security 验证撤权与身份边界。 |
| M3 | 结算每次等待后检查当前会话和导航，重读保护方及版本，重新收集脏文档。若新增工作则更新选项并留在原页。避免重复执行同版本成功动作，退场结束再检查后提交。覆盖新增登记、中途新增脏文档、部分成功重试、等待中撤权。 |
| M4 | 命令面板直接订阅策略变化，resync 同样触发。取消检索，清空输入、结果、待执行动作和弹层状态。全局最近记录只读取模块与命令，不写入检索结果路径。打开中、退场中、关闭后撤权均检查 DOM、重新打开和存储。 |
| M5 | EventReplay 以作用域 epoch 和可见 seq 生成稳定出站 ID，实时与重放复用相同规则。内部投影仍使用总线原事件，业务 payload 内对象 ID 保持原义。客户端按 epoch 和 seq 续传。双主体测试安排可见、隐藏、可见三次变更，核对 HTTP、hello、实时和重放。P06 旧协议断言冲突见下文。 |
| M6 | filterEvent 返回 null 代表明确不可见，抛错单独使对应主体日志换代并向同组发 resync，不输出原载荷。覆盖 HTTP 至首连间异常、在线异常、重放复核异常、明确拒绝不计数、恢复后新代从 1 计数。 |
| M7 | 导航携带 returnFocus 控件或解析函数，命令面板和检索结果使用稳定入口，抽屉回导航按钮，Rail 与标签按 ID 解析。壳层覆盖键盘、指针焦点仍在编辑器、窄屏、取消和 Esc。 |
| M8 | enabled 只表达 desiredEnabled。逐项 status 区分 ok、disabled、denied、unavailable。真实指标卡只将 ok 展示为数值，其余显示停用、无权或暂不可用及重试入口。覆盖已启用零条、启用被拒、单路失败和停用，其他指标仍可读。 |
| N1 | followAppearance 独立记录是否跟随外观，读取实际主题宽度。测试验证从 260 拖至 261、经过或提交 220、取消、切页和重置。 |
| N2 | 日记的 30 秒时钟只在当前日记页活跃时运行，恢复立即取当前时间。用假时钟验证隐藏跨日及回到当日，不调整文档租约。 |
| N3 | E2E 通过稳定 pane 和标签 ID 判断重新打开的活动页。四方夹具的 layout effect 记录活跃数、历史峰值和卸载挂载顺序。为 SSH、HomeCLI 各记录独立实例 ID、打开和关闭次数，切页前后比较。仅静态核对，夹具计数不代表已验证真实终端网络连接。 |

## 未关闭的 P06 断言冲突

已显式设置 `HUHU_P06=1` 运行 `packages/kernel/test/workbench-event-delivery.test.ts`，三个场景均在比较帧 ID 时失败。所有已观察到的差异都在事件外层 id。受失败点阻断的后续断言仍待复验。

| 首次失败行 | 场景 | 本次差异 |
| --- | --- | --- |
| 167 | 按组投影、排除终端、离线授权重放 | 期望 evt-1、evt-21、evt-22，收到同一作用域下连续的 1、2、3，前缀为该组 epoch。 |
| 222 | 桌面多凭据共享历史、策略或 Notes 变化换代 | 期望 evt-1，收到原桌面 epoch 下的第 1 帧。 |
| 272 | 授权重放总量超预算后 resync | 期望 evt-3，收到该日志 epoch 下的第 3 帧。 |

第一轮只授权内核测试 `packages/kernel/test/ws-*.test.ts`，第二轮扩展清单未列 P06 文件，不能直接修改它。已向用户说明并申请单文件授权，交付时未获扩展授权。M5 要求禁止透出全局计数，故保留局部 ID，未引入测试分支、兼容路径或跳过。**建议 Lead 协调 P06 所有者**，让出站帧的预期在展开事件后显式设置 `id: epoch + "-" + seq`。同组用 hello.epoch，另一主体用 otherHello.epoch，桌面换代后用 desktopEpoch。保留内部投影调用对原 event.id 的断言，覆盖离线重放及超预算后的新帧。改完仍应启用 HUHU_P06 原文件重跑。

## 验证环境与范围

- Windows 11 Pro 10.0.26300 x64，2026-12-23，UTC+8。运行目录为上述 wt-slot-2，使用交付计划的 bin、共享验证锁，TEMP 和 TMP 均指向 `D:\Document\code\huhu\temp\win-tmp`。每次仅对一个文件运行 Vitest，等待上一条完成再启动下一条。下表每行是一个独立命令，P06 行运行前单独设置 `$env:HUHU_P06='1'`，仅该子进程环境生效。
- 各文件最终一次启动前可用物理内存 34.39–35.29 GiB。运行中复查约 34.39 GiB，C 卷可用 42.58 GiB、使用 82.07%，D 卷可用 247.57 GiB、使用 73.41%。收尾复核 df -h 显示 C 43G / 83%，D 248G / 74%。NTFS 的 df -i 无 inode 数据。已复核 git worktree list --porcelain 和 hc ls --all，已有 4 个检出。未开新 worktree 或派发代理，保留分配的检出和已有依赖供集成。未发现带 wt-slot-2 路径的 Node、Electron、esbuild、Chrome 残留。
- 界面行为已按 Modern Web Guidance 核对。按仓库要求执行 search 与 retrieve，涉及对话框还焦、表单与敏感信息、后台计时、元素宽度和可访问性。未更改 A12 独占实现、公共文档或截图。
- 未运行全量单测、构建、打包、安装包检查、全仓类型检查、全仓 lint、knip、开发服务器、Playwright 或截图取证。无仍在执行的本轮验证。定向通过只适用于实际运行的场景，未做性能比较。

### 逐文件结果

时间为 Vitest 输出的本地开始时间。引擎大文件通过 `-t home.summary` 选中两例，其他 48 例为名称筛选跳过。其余文件没有跳过。重复执行按最后一次计数。

| 开始 | 独立命令 | 通过 | 失败 | 跳过 |
| --- | --- | ---: | ---: | ---: |
| 10:09:48 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/kernel/test/home.test.ts` | 8 | 0 | 0 |
| 10:11:45 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/engine-reconnect.test.tsx` | 1 | 0 | 0 |
| 10:13:34 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/ui-store.test.ts` | 11 | 0 | 0 |
| 10:13:42 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/command-palette-search.test.tsx` | 18 | 0 | 0 |
| 10:13:51 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/dashboard-draft.test.tsx` | 5 | 0 | 0 |
| 10:14:00 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench-app/test/workbench-plugin-filter.test.tsx` | 9 | 0 | 0 |
| 10:15:01 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/keepalive-security.test.tsx` | 7 | 0 | 0 |
| 10:15:12 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run apps/web/test/web-host.test.ts` | 3 | 0 | 0 |
| 10:15:17 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/kernel/test/public-workbench.test.ts` | 5 | 0 | 0 |
| 10:15:27 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench-app/test/builtin-ui-registry.test.ts` | 1 | 0 | 0 |
| 10:18:59 | 预设 HUHU_P06=1，`node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/kernel/test/workbench-event-delivery.test.ts` | 0 | 3 | 0 |
| 10:19:19 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/kernel/test/home-dashboard.test.ts` | 3 | 0 | 0 |
| 10:19:34 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/browser-drafts.test.ts` | 4 | 0 | 0 |
| 10:19:44 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/dashboard-quick.test.tsx` | 4 | 0 | 0 |
| 10:23:08 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/palette.test.ts` | 4 | 0 | 0 |
| 10:23:43 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench-app/test/keepalive-business.test.tsx` | 15 | 0 | 0 |
| 10:24:01 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/engine-client.test.ts` | 63 | 0 | 0 |
| 10:24:16 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench-app/test/web-logout.test.tsx` | 3 | 0 | 0 |
| 10:24:50 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/kernel/test/capability-http.test.ts` | 3 | 0 | 0 |
| 10:24:55 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/app-shell-motion.test.tsx` | 31 | 0 | 0 |
| 10:25:06 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run plugins/notes/test/document-session.test.ts` | 123 | 0 | 0 |
| 10:25:26 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run apps/engine/test/home-summary.test.ts` | 6 | 0 | 0 |
| 10:25:59 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench-app/test/system-motion.test.tsx` | 22 | 0 | 0 |
| 10:26:12 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run plugins/safe/test/personal-workspace.test.tsx` | 45 | 0 | 0 |
| 10:26:26 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/tour-entries.test.tsx` | 3 | 0 | 0 |
| 10:26:35 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/plugin-center.test.tsx` | 10 | 0 | 0 |
| 10:26:45 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run apps/engine/test/engine.test.ts -t home.summary --testTimeout=60000 --hookTimeout=30000` | 2 | 0 | 48 |
| 10:27:25 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/appearance-density.test.tsx` | 12 | 0 | 0 |
| 10:27:33 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/engine-watermark.test.tsx` | 12 | 0 | 0 |
| 10:27:43 | `node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/kernel/test/ws-snapshot.test.ts` | 12 | 0 | 0 |
| 合计 | 30 个文件 | 445 | 3 | 48 |

### 首次失败、修复依据与复验记录

- engine-watermark 首次 10 通过、1 失败。发现请求有查询串，测试按完整地址末尾匹配导致错误解析。改按 URL pathname 匹配，原 11 例通过，补保险箱解锁后 12 例通过。
- engine-client 首次 61 通过、2 失败。权限后台重读取未及时中止，改为已有数据的后台请求立即取消，无初值首读保留后继读。加习惯精准失效断言后 63 例通过。
- keepalive-business 首次 9 通过、3 失败。夹具未显式选中保险箱设置，补设置分区及查询调度等待后 12 例通过。补日记、四槽实际保护和撤权等待场景后 15 例通过。
- web-logout 首次 3 例断言通过，但 jsdom 缺少 scrollIntoView 引发 3 个未捕获错误，不能算通过。补齐测试环境滚动方法，并断言冻结动画确有调用，复跑 3 例通过且无未捕获错误。
- appearance-density 首次 12 例失败。原测试完整替换了引擎模块，遗漏设置页新用的 useEngineEvents。改为保留原模块并局部替换测试读写接口，复跑 12 例全部通过。
- ws-snapshot 首批 11 例通过，补重放投影异常和恢复场景后 12 例通过。P06 的 3 个失败保留，详见上节。
- 非阻断输出包括 Vitest workspace 弃用提示、Node DEP0190 以及 system-motion 中 jsdom 对 search 标签和部分更新未包在 act 内的提示。system-motion 本次退出码 0、22 例通过。

## 文件清单与格式化

以下为 `git diff --name-status HEAD^ HEAD` 的结果。A 为新增，M 为修改。

```text
M  apps/engine/src/boot-home-summary.ts
M  apps/engine/test/home-summary.test.ts
M  apps/web/src/main.tsx
M  apps/web/src/session-screen.tsx
M  packages/kernel/src/capabilities/home.ts
M  packages/kernel/src/server/ws-events.ts
M  packages/kernel/src/server/ws-workbench.ts
M  packages/kernel/test/ws-snapshot.test.ts
M  packages/workbench-app/src/workbench.tsx
A  packages/workbench-app/test/keepalive-business.test.tsx
A  packages/workbench-app/test/web-logout.test.tsx
M  packages/workbench/src/command-palette/CommandPalette.tsx
M  packages/workbench/src/contributions.ts
M  packages/workbench/src/engine-client/client.ts
M  packages/workbench/src/engine-client/query.ts
M  packages/workbench/src/engine-client/react.tsx
M  packages/workbench/src/home/FocusCard.tsx
M  packages/workbench/src/home/HabitsCard.tsx
M  packages/workbench/src/home/HomeModule.tsx
M  packages/workbench/src/home/useDashboard.ts
M  packages/workbench/src/settings/SettingsModule.tsx
M  packages/workbench/src/shell/AppShell.tsx
M  packages/workbench/src/shell/keep-alive.tsx
M  packages/workbench/src/state/ui-store.ts
M  packages/workbench/test/app-shell-motion.test.tsx
M  packages/workbench/test/appearance-density.test.tsx
M  packages/workbench/test/engine-client.test.ts
M  packages/workbench/test/engine-watermark.test.tsx
M  plugins/notes/src/ui/NotesModule.tsx
M  plugins/notes/src/ui/documents/DocumentSession.ts
M  plugins/safe/src/ui/SafeSettingsPage.tsx
M  tests/e2e/workflows/keepalive-lru-settle.spec.ts
```

新增外观测试调整与两项竞态用例后，再对全部 32 个文件执行下列命令，退出码 0。

```powershell
node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec oxfmt packages/workbench-app/test/keepalive-business.test.tsx packages/workbench-app/test/web-logout.test.tsx apps/engine/src/boot-home-summary.ts apps/engine/test/home-summary.test.ts apps/web/src/main.tsx apps/web/src/session-screen.tsx packages/kernel/src/capabilities/home.ts packages/kernel/src/server/ws-events.ts packages/kernel/src/server/ws-workbench.ts packages/kernel/test/ws-snapshot.test.ts packages/workbench-app/src/workbench.tsx packages/workbench/src/command-palette/CommandPalette.tsx packages/workbench/src/contributions.ts packages/workbench/src/engine-client/client.ts packages/workbench/src/engine-client/query.ts packages/workbench/src/engine-client/react.tsx packages/workbench/src/home/FocusCard.tsx packages/workbench/src/home/HabitsCard.tsx packages/workbench/src/home/HomeModule.tsx packages/workbench/src/home/useDashboard.ts packages/workbench/src/settings/SettingsModule.tsx packages/workbench/src/shell/AppShell.tsx packages/workbench/src/shell/keep-alive.tsx packages/workbench/src/state/ui-store.ts packages/workbench/test/app-shell-motion.test.tsx packages/workbench/test/appearance-density.test.tsx packages/workbench/test/engine-client.test.ts packages/workbench/test/engine-watermark.test.tsx plugins/notes/src/ui/NotesModule.tsx plugins/notes/src/ui/documents/DocumentSession.ts plugins/safe/src/ui/SafeSettingsPage.tsx tests/e2e/workflows/keepalive-lru-settle.spec.ts
```

## 交 Lead 的 E2E 清单

仅编写和静态核对 `tests/e2e/workflows/keepalive-lru-settle.spec.ts`，本次没有启动 Playwright、Electron 或夹具服务。由 Lead 按单验证名额、桌面隔离要求并以 1 个 worker 串行执行。

```powershell
pnpm e2e tests/e2e/workflows/keepalive-lru-settle.spec.ts --workers=1
```

1. A13 桌面工作台第五页淘汰最久未用页，原标签仍能重新打开
2. A13 四槽受保护时取消与 Esc 精准还焦，保存释放一槽且 SSH 与 HomeCLI 保留

第一例核对桌面应用打开、隐藏、淘汰和重新选择的 pane 身份。第二例通过生产壳层夹具检查取消、Esc、保存、先卸载再挂载、全程峰值和两种终端实例的生命周期。真实宿主行为仍以 Lead 的 E2E 结果为准。

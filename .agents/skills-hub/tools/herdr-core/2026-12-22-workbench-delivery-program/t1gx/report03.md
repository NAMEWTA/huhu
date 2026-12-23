# A13 第三轮实施回执

回交时间为 2026-12-23 12:12（Windows，Asia/Taipei）。t1gx，codex-impl-2，唯一写入者。已核对 topic.md、manifest.tsv、身份、工作树、task01–03、独立复审 t1gz/report02.md 与 381 行顾问报告 t1h1/report01.md，承接已确认原型 32a9bf4d。使用 dev-build、dev-tdd 和 zh-modern-web-guidance，先完成 search 与 retrieve，核对浏览器存储、对话框、表单禁用和时区。界面行为已按 Modern Web Guidance 核对。

- 工作树为 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-2`，分支 `feat/a13-ws-subscribe-first-and-keepalive`。起始工作区干净，基线 `1ab421c1d9ec03f1ce7db59dbc18aae116aeda23`。
- 本轮唯一新增提交 `e230068aa658e0bbcab96e542def284c4819ec54`，32 个文件，新增 2650 行、删除 588 行。提交前逐一核对暂存清单和 git diff --cached --check，提交后工作树干净。未修改 A12、会话 Cookie 协议、票据文档、视觉样式及既有 E2E。
- 本轮共 47 次单文件运行，按每个文件最后一次结果去重为 **24 个文件，527 通过，0 失败，1 跳过**。无执行中的本轮验证。分阶段验证了构成上述提交的工作区差异，涉及后续修正的测试另行复验，未声称提交后重跑全部。
- 唯一跳过为 packages/kernel/test/server.test.ts 的 LAN 监听器 IPv6 回环场景，日志给出 Windows 拒绝本机 IPv6 回环连接。WS 及 P06 本轮均实跑。
- 原始日志目录为 `D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A13-r3/`。每个测试日志首行记完整命令，内含启动前检查、Vitest 输出与退出码，失败记录未覆盖。

## 问题、证据和处理

### B5　浏览器会话退出

- Web 入口在子树订阅之前登记会话失效回调。DELETE 204/401、引擎 HTTP 401、WS 断开后 bootstrap 401 以及切换密钥可能先后到达。先按原端点同步取最后一份笔记桥输入、任务编辑稿和未结标识，再冻结草稿写入、撤销 lifetime、卸载旧树及 Portal 并清查询。此过程不等对话框退场。断线本身不等于撤权。
- 确认按钮预检检查点。失败阻止发起退出，已先失效则隔离并提示未能确认保稿。当前退出只认一次意图，确认前不清除、不下载。远端失败时活会话可重试，已隔离时先重核身份再重试或仅保留。确认后的本机清除重试不再发 DELETE。当前标签的换密钥请求排在退出处理之后。
- 每次本机写入使用新物理版本号，先写成功再移除本页已有旧版本。确认清理只处置捕获到、原值未变且登录代次仍匹配的版本。相同内容的后写也有独立键。登录页“清除上一会话”也在打开询问时取键集合。本页只额外记住随机版本号，以原作用域和资源名精确找回枚举遗漏的写入。多份并发版本不擅自合并或覆盖，保留给用户导出核对。
- 验证对象包括早失效或正常响应先到时的保留、清除、导出，重复确认及通知、503、本机存储异常、换密钥和重新登录。导出断言检查 Blob 实际内容和触发次数，浏览器最终文件落盘不在本次证据内。

### B2　日期投影与水印

- 同事件水印不足以证明工作台时区的业务日。首连按查询键补读习惯、专注、摘要、任务详情和可能含开放任务的列表。仅已完成任务的列表、设置等已证明覆盖的键不随日期额外请求。保留旧 epoch 优先清敏、迟到响应按 Query 实例合并跟读和不活跃页只标记失效。
- 只认成功、有效、空闲的设置时区，按时区和日历日比较。首读跨日、可见恢复、focus、pageshow 和既有心跳校准，服务端时间与本地日期分别记基准，时差恒定不逐拍重取。无有效时区时显式唤醒补读，时区变更沿用取消旧读与定向刷新。

### M1、M2　首页保留与看板回执

- 去掉按编辑访问次数重挂整个首页的路径，返回时仅重置已结束的编辑控件、预览和提示。保留现有栅格宽度、习惯输入节点和原添加标识。第五页选择取消不丢稿。
- 仅服务端经投影的日志在同代有效旧游标缺历史时发出 history-gap。闲置主体也响应授权换代。客户端校验前序 epoch 和序号方向，普通重同步、撤权、登出和换引擎均清除事务。两类重同步都会先清敏及中止旧结算，未给整个首页添加豁免。
- 按 EngineClient 实例保有编辑基线、布局与未结标识，不把受限查询、预览备份或组件保留在事务中。缺口先封存，浏览器重新查 bootstrap，比对端点、库、库实例、登录代次、session 和 draft scope。再取新能力和布局，验证当前 epoch、序号、授权、库及可写原件。核对时保护退出，断网保持封存可重试。旧代请求和迟到响应不能清新稿或覆盖缓存。相同基线恢复原稿，不同版本要求比较。
- **供 Lead 纳入 HTTP 清单**　工作台 names 发现响应附加 x-huhu-dashboard-intent，桌面跨域暴露同名响应头，JSON 结构不变。按当前可见定义与账本支持返回 1 或 0。实际首页缺少授权或缺少有效标志时拒绝写入。Web 会话 Cookie 协议未变。
- 看板提交固定输入、基线和原键。支持持久回执时 intentKey 与 idempotencyKey 相同，普通宿主沿用幂等写。未知结果只按原意图或已知操作号查回执，校验能力、操作号、状态、输出和资料库，再读最新原件。仅在没有已知操作号且查无记录、同基线且再次证实支持原方式时，允许用户显式按原键重试。普通模式以布局回读说明当前状态。恢复写入独立保留标识，不自动重放备份，也不转为布局更新。
- 真实 WS 测试覆盖最后一条连接关闭、日志过期后正常重连及期间撤权。真实 Dispatcher、幂等库与 OperationReceipts 配合受控的看板写处理器核对查无记录、同键同输入只执行一次、异输入拒绝和回执回读。真实布局文件保存另由引擎测试覆盖，未将两者描述为同一次端到端写盘。

### M3　确认内容与退场

- 两种 DirtyDoc 生产者均提供实际内容代次与受限保存。第五页选择绑定当前导航、模块保护版本、活动注册对象和内容代次。排空桥后重新取样，逐项动作前后、退场后和最终导航前均复核。已成功步骤不重交，新增或原地改稿则留页重选。四槽上限、取消与 Esc 还焦沿用原逻辑。
- 笔记单次捕获，出队及 beginFileWrite 同步通知之后再验许可。已发出的 A1 仍吸收真实版本，后来的 A2、B2 等重新确认才由结算提交。等待期间暂缓未发自动保存，释放后恢复。任务详情稳定登记，跟踪字段、标签及富文本端口，读桥、暂存和调用前复核，受限写不追写。新任务只接受同一代次的本机草稿回执，结算不创建任务。

### M5、M8、N4

- P06 保留内部事件原 ID，按主体局部 epoch 与 seq 验证出站 ID。三例分别覆盖分组投影、终端排除与离线授权重放，桌面凭据共享历史与策略换代，以及合计超预算时完整重同步。运行时显式设置 HUHU_P06=1。
- 指标仅在 ok 时有可操作的 card-open，数字零仍可进入。停用、拒绝和异常使用独立状态节点，只有异常显示重试。保留原 shell.spec 负向断言。
- 最近项仅接受结构有效的模块、命令及扩展标识，排除结果路径和控制字符，去重限量。与当前可见集合相交，扩展声明绑定当前客户端和注册表快照，退场执行前重查可见性。

## 首败及处理依据

以下首败与中间结果均保留日志，不计入末轮去重数。

| 日志前缀与文件 | 首跑或排错结果 | 依据及处理 |
| --- | --- | --- |
| red / web-logout | 6 过、6 败 | 失效先到时最后输入和草稿策略未被可靠保留。将捕获和隔离前移，校正 WS 模拟器的关流记账。b5 12 过，再扩到 17 例。 |
| red / engine-watermark | 11 过、6 败 | 同事件水印漏补日期投影。probe 6 过、11 败，定位时区校验导出入口，改用 @huhu/contracts/vault-time 后 boundary 17 过，再补无效时区和设置变更。 |
| red / ws-snapshot | 12 过、2 败 | 真实过期与闲置撤权不能区分。加缺口证明和闲置换代。probe 14 过、2 败为发现标志缺失，补齐服务端响应及跨域暴露。 |
| red / keepalive-business | 12 过、11 败 | 原确认追写 A2 或 B2、首页重建习惯节点、缺口后没有身份复核、非操作指标仍占用操作标识。调整测试调用契约后的 probe 仍 11 败。按各项根因修复再扩充矩阵。 |
| red / workbench-event-delivery | 0 过、3 败 | 旧出站期望沿用内部 ID，改为验证局部投影并核对原始 ID 仍在。HUHU_P06=1 三例全部执行。 |
| red / command-palette-search | 18 过、1 败 | 混合最近项中的合法扩展被忽略，按有效结构与当前可见集合筛选。 |
| review / tasks-module | 113 过、3 败 | 原身份重登的任务详情、新建草稿和未受理意图未找回。该存储仅支持精确读写，不能枚举。保留随机版本号以按作用域和资源精确核对，未改任务模块测试。 |
| review / dashboard-save | 0 过、1 败 | 默认 5000 ms 超时。保留原文件、场景及断言，单文件重跑使用 --testTimeout=90000 --hookTimeout=30000，用例本身 5194 ms 通过。 |
| candidate / use-dashboard | 3 过、2 败 | 已完成解码的旧读被误标取消，桌面观察者卸载后最后已提交布局丢失。让 observeRead 返回原读取 Promise，不加中间等待层。桌面卸载时取消所有在途读取，在分离的原 QueryClient 仅保留当前库已提交的布局，其他查询和变更均清理。后续端点使用独立客户端。Web 卸载仍清空全部，策略重同步仍先清敏。5 例复验通过。 |

## 验证命令与逐文件结果

每次只运行一个文件，使用主检出的同一验证槽。各次启动前检查可用物理内存、C/D 空间和进程，本轮日志所记最低可用物理内存约 32.6 GiB。C/D 可用空间约 42/247 GiB，使用率约 82%/73%。NTFS 无可用 inode 用量。未新开工作树、CLI 或独立服务器。

```powershell
$env:PATH='D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/bin;'+$env:PATH
$env:TEMP='D:\Document\code\huhu\temp\win-tmp'
$env:TMP=$env:TEMP
$slot='D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs'
node $slot -- pnpm --config.verify-deps-before-run=false exec vitest run <表中单个路径>
# P06 在独立进程启用
$env:HUHU_P06='1'
node $slot -- pnpm --config.verify-deps-before-run=false exec vitest run packages/kernel/test/workbench-event-delivery.test.ts
# 单文件超时复验
node $slot -- pnpm --config.verify-deps-before-run=false exec vitest run apps/engine/test/dashboard-save.test.ts --testTimeout=90000 --hookTimeout=30000
```

| 文件 | 通过 | 失败 | 跳过 | 最后日志 |
| --- | ---: | ---: | ---: | --- |
| apps/desktop/test/use-dashboard.test.ts | 5 | 0 | 0 | final-apps_desktop_test_use-dashboard.test.ts.log |
| apps/engine/test/dashboard-save.test.ts | 1 | 0 | 0 | retry-apps_engine_test_dashboard-save.test.ts.log |
| apps/engine/test/home-summary.test.ts | 6 | 0 | 0 | boundary-apps_engine_test_home-summary.test.ts.log |
| apps/web/test/web-host.test.ts | 3 | 0 | 0 | b5-apps_web_test_web-host.test.ts.log |
| packages/kernel/test/capability-http.test.ts | 3 | 0 | 0 | boundary-packages_kernel_test_capability-http.test.ts.log |
| packages/kernel/test/event-log.test.ts | 3 | 0 | 0 | boundary-packages_kernel_test_event-log.test.ts.log |
| packages/kernel/test/public-workbench.test.ts | 5 | 0 | 0 | boundary-packages_kernel_test_public-workbench.test.ts.log |
| packages/kernel/test/server.test.ts | 22 | 0 | 1 | review-packages_kernel_test_server.test.ts.log |
| packages/kernel/test/workbench-event-delivery.test.ts | 3 | 0 | 0 | probe-packages_kernel_test_workbench-event-delivery.test.ts.log |
| packages/kernel/test/ws-snapshot.test.ts | 16 | 0 | 0 | boundary-packages_kernel_test_ws-snapshot.test.ts.log |
| packages/workbench-app/test/keepalive-business.test.tsx | 30 | 0 | 0 | final-packages_workbench-app_test_keepalive-business.test.tsx.log |
| packages/workbench-app/test/web-logout.test.tsx | 17 | 0 | 0 | final-packages_workbench-app_test_web-logout.test.tsx.log |
| packages/workbench/test/app-shell-motion.test.tsx | 32 | 0 | 0 | candidate-packages_workbench_test_app-shell-motion.test.tsx.log |
| packages/workbench/test/browser-drafts.test.ts | 7 | 0 | 0 | candidate-packages_workbench_test_browser-drafts.test.ts.log |
| packages/workbench/test/command-palette-search.test.tsx | 19 | 0 | 0 | boundary-packages_workbench_test_command-palette-search.test.tsx.log |
| packages/workbench/test/dashboard-draft.test.tsx | 9 | 0 | 0 | candidate-packages_workbench_test_dashboard-draft.test.tsx.log |
| packages/workbench/test/engine-client.test.ts | 69 | 0 | 0 | candidate-packages_workbench_test_engine-client.test.ts.log |
| packages/workbench/test/engine-reconnect.test.tsx | 1 | 0 | 0 | final-packages_workbench_test_engine-reconnect.test.tsx.log |
| packages/workbench/test/engine-watermark.test.tsx | 18 | 0 | 0 | final-packages_workbench_test_engine-watermark.test.tsx.log |
| packages/workbench/test/keepalive-security.test.tsx | 7 | 0 | 0 | final-packages_workbench_test_keepalive-security.test.tsx.log |
| packages/workbench/test/settlement-revision.test.tsx | 6 | 0 | 0 | candidate-packages_workbench_test_settlement-revision.test.tsx.log |
| packages/workbench/test/vault-switch.test.tsx | 6 | 0 | 0 | review-packages_workbench_test_vault-switch.test.tsx.log |
| plugins/notes/test/document-session.test.ts | 123 | 0 | 0 | review-plugins_notes_test_document-session.test.ts.log |
| plugins/tasks/test/tasks-module.test.tsx | 116 | 0 | 0 | candidate-plugins_tasks_test_tasks-module.test.tsx.log |

## 提交文件及格式化

以下清单与提交文件一致。执行 `pnpm --config.verify-deps-before-run=false exec oxfmt <以下全部文件>`，完整命令见 final-oxfmt.log，退出码 0。Git 差异检查无空白错误。

```text
apps/web/src/main.tsx
apps/web/src/session-screen.tsx
packages/kernel/src/server/capability-http.ts
packages/kernel/src/server/http-app.ts
packages/kernel/src/server/ws-workbench.ts
packages/kernel/test/workbench-event-delivery.test.ts
packages/kernel/test/ws-snapshot.test.ts
packages/workbench-app/test/keepalive-business.test.tsx
packages/workbench-app/test/web-logout.test.tsx
packages/workbench/src/command-palette/CommandPalette.tsx
packages/workbench/src/engine-client/client.ts
packages/workbench/src/engine-client/query.ts
packages/workbench/src/engine-client/react.tsx
packages/workbench/src/home/Dashboard.tsx
packages/workbench/src/home/HomeModule.tsx
packages/workbench/src/home/dashboard-session.ts
packages/workbench/src/home/useDashboard.ts
packages/workbench/src/index.ts
packages/workbench/src/shell/keep-alive.tsx
packages/workbench/src/state/browser-drafts.ts
packages/workbench/src/state/flushers.ts
packages/workbench/test/app-shell-motion.test.tsx
packages/workbench/test/browser-drafts.test.ts
packages/workbench/test/command-palette-search.test.tsx
packages/workbench/test/dashboard-draft.test.tsx
packages/workbench/test/engine-client.test.ts
packages/workbench/test/engine-watermark.test.tsx
packages/workbench/test/settlement-revision.test.tsx
packages/workbench/test/vault-switch.test.tsx
plugins/notes/src/ui/documents/DocumentSession.ts
plugins/notes/src/ui/documents/useDocumentSession.ts
plugins/tasks/src/ui/TaskEditor.tsx
```

已核对提交树 `dde3e674e5d19ba81aa6cb814bb6207708f5f6f0` 与暂存树相同，`git diff HEAD^ HEAD --check` 通过。A12 对照检出为 wt-slot-1，其相对 a4a190e3ea43e696263e3464df6e663187f1db19 的 42 项文件清单与本轮 32 项无交集。收尾核对 git worktree list --porcelain、hc ls --all、磁盘与进程。保留既有四个检出，不清理预置依赖或其他任务资源。按 wt-slot-2 命令行匹配的测试、Electron、Playwright 或开发服务器残留为 0。收尾可用物理内存约 32.5 GiB，C/D 盘可用 42.7/247.5 GiB。

## 交 Lead 复验

本轮没有运行 E2E。沿用已交付的 Playwright spec，未改动原 shell.spec 及其断言。请在隔离测试库和隔离桌面上分别运行 `pnpm e2e <spec> -g '<名称片段>' --workers=1`。无桌面隔离时交 CI。

| spec | 用例或过滤片段 |
| --- | --- |
| tests/e2e/workflows/keepalive-lru-settle.spec.ts | A13 桌面工作台第五页淘汰最久未用页，原标签仍能重新打开 |
| tests/e2e/workflows/keepalive-lru-settle.spec.ts | A13 四槽受保护时取消与 Esc 精准还焦，保存释放一槽且 SSH 与 HomeCLI 保留 |
| tests/e2e/shell.spec.ts | 首页：专注计时到点、首页与健康中心、时区改变后页面显示 |
| tests/e2e/workflows/acceptance.spec.ts | ACC-WB-05、旧看板任务卡保留独立筛选、概览读取失败由卡片重试、窄屏调整顺序时保留草稿、其他会话先保存后 |
| tests/e2e/workflows/web-host.spec.ts | F06 浏览器刷新前询问 |

请在同一候选版本复核工作台挂载峰值、取消与 Esc 焦点、终端实例生命周期、停用前后可操作指标和实际桌面/Web 会话恢复。夹具不能证明真实 SSH 网络连续。既有 F06 直接发 DELETE，BrowserRoot 的退出策略时序另由定向测试覆盖。

## 边界及余项

- 同源标签页共享 Cookie。本次按要求未改 Cookie 或 DELETE 协议，无法原子绑定服务器处理 DELETE 时的 Cookie 与原标签的登录身份，也不能阻止另一标签页并发登录的 Set-Cookie 竞态。当前标签串行登录、隔离和版本级清除解决客户端可控范围。多标签并发版本需要人工核对，未做旧格式迁移。浏览器存储禁用或配额不足时不能保证最后输入落盘。
- 布局未结状态仅在本次引擎客户端内存内保留，不能跨进程重启、换库或登录代次恢复。普通幂等写与无操作号的恢复只反映回读状态，不能从内容相同推断某一笔特定调用已提交。测试中的任务编辑器使用真实表单与本机存储，隔离了 Markdown 输入组件。笔记桥、队列、输入代次另有真实 DocumentSession 和受控桥测试。
- 未运行全量单测、全仓类型检查或 lint、knip、构建、打包、安装包检查、性能、E2E、截图。未声称速度收益、端到端桌面行为或完整交付验收。未派发、未切分支、未合并、未推送。保留分配的工作树和本会话由 Lead 复核。

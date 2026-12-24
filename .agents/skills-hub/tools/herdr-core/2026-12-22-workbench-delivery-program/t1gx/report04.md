# A13 第四轮实施回执 · t1gx

已在 Windows 的 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-2` 完成 B5、M1、M2 本轮返修。分支 `feat/a13-ws-subscribe-first-and-keepalive`，起点 `e230068aa658e0bbcab96e542def284c4819ec54`，追加提交 `dc39c7592d02148491ed586a62828e10ca68162b`。共 18 个文件。按每个文件的末次结果计算，13 个定向单测文件，**417 通过、0 失败、0 跳过**。本任务未结束的验证为 0。下文保留首败和重跑依据，未计入末次合计。

## 范围与判断

按 `task04.md` 和 `task03.md` 继承约束核对 t1gx / codex-impl-2、topic、manifest、原票、根 AGENTS 和前轮证据。完整阅读 [独立审查](../t1gy/report07.md) 与 [复核建议](../t1hg/report01.md)，回到源码确认这三条路径。入口为 Web 会话退出、首页历史缺口复核、习惯卡和布局自定义。先用 dev-build、dev-debug 和 dev-tdd 的流程核对状态、复现、修复与复验。客户端在确定实现前完成 zh-modern-web-guidance 离线 search 与 retrieve，版本 `2026_12_03-43a3eefc`，覆盖 privacy、security、forms、ime-safe-enter-submit、dialog、html、accessibility、js。界面行为已按 Modern Web Guidance 核对。

### B5　退出时保全本页笔记

- A 编辑为 A1，打开退出框选策略，B 同源同登录随后才启动，读到 k1 后恢复再改成 B2。B 的新物理键 k2 替换了 k1，A 的内存去重仍命中。旧版在确认前和等待 DELETE 两种顺序下都能下载空数组，保留后也只剩 B2。
- 沿用原本每次写入生成的不可变物理键。平时发出状态仍做内容去重。显式检查点先收取编辑器同步输入，再核实加载状态与访问资格、笔记版本、正文、基线、未知结果和提交匹配标记。精确副本不换版。缺失时只补本页版本并更新缓冲区所关联的草稿版本。异常原值、版本不符、并发歧义、读写失败或未核实访问资格均不能作为成功依据。
- 打开弹框、发出 DELETE 前、隔离撤树前分别取当前快照。笔记桥将本轮实际读到的必需键和值交给封存函数。以同一轮从本页集合取得的原始字符串完成比对、导出和原值清除判断，其他草稿不能掩盖缺失。保留策略也核实但不在退出意图里持有正文。预检失败不发 DELETE。先失效时同步冻结、清缓存并撤树，末稿失败会明示且不下载、不清除。一次匹配的退出确认只消费对应快照。
- 单测通过两个独立模块图共享同一份存储，使用真实 DocumentSession、browserNoteDraft、BrowserRoot 和退出按钮。检查 k1 消失、k2 原值、A1 脏态、Blob 两层 JSON、重登并发提示与单版本恢复。覆盖在途保存及提交后再编辑，退出不新增 notes.save。原件已损坏、配额不足和隔离早于 DELETE 响应均有对照。存储层另覆盖核验之后被删除、被改写或换代，仍留无关稿的场景。

### M1　预览布局不结束习惯编辑

- 原实现在预览隐藏或确认草稿恢复默认后会卸载卡片，同时丢失标题、原添加键和保护。现在由当前 HomeDashboard 持有未结工作，操作绑定最初输入的习惯实例。可见卡片独立读取数据。预览和取消不写习惯、不写布局，不为保稿创建隐藏卡片。布局提交或恢复备份将移除、隐藏有未结工作的原卡时先提示用户处理。
- 复用保活结算登记，覆盖输入、添加在途、勾选与待撤销删除。忙时拒绝重复添加和结算放弃。标题实际改变才换键，旧成功只清掉对应输入。卸载注销计时和回调，策略撤回后旧工作不能写回新首页。未把习惯草稿写入布局、全局缓存或历史缺口封存。
- 真实首页先输入或先发生传输失败，预览后重新查找已连接的表单。经第五页阻止、取消、回访和保存释放验证原输入、原键和相同请求体。另测待决期间的新输入、撤权、替换实例、勾选和删除。内核以同一 desktop 主体通过 Dispatcher、IdempotencyStore、HomeStore 与真实习惯能力，在首次成功后模拟丢响应。换传输请求号、同添加键再试，处理函数和变更通知各一次，查询仅有一个相同 ID。

### M2　原件暂不可读时保留未结布局

- 原实现先判断 writable，导致一次同身份、同代的不可读回退销毁封存。现在先判断身份、库、能力及事件代次，再要求目录与原件两份足够新的水印和可信来源。unreadable、invalid、unrecognized、缺少或落后水印保持锁定和离开保护，不把占位布局写成新基线。stored 或 default 确认只读、换身份、撤权、跨库、换代仍清除。
- 真实客户端以旧游标重连，夹具送入同代 history-gap 帧，身份核实之后给原件读取注入回退。检查旧正文、Portal、受限缓存、请求键不可见，beforeunload 和模块导航被阻止。手动复核，同版恢复原稿、基线与请求键，异版进入对照。未决提交首先只解除封存，下一次再按原能力与意图键查回执并验证已知操作号。仅有操作号时按原号查。NOT_FOUND、错号、尚未终结不放行。完成后读回新版，全程原提交只有一次。
- 组件测试通过完整 HomeModule 操作“核对已提交布局”。内核文件覆盖真实日志过期和服务端回读。端到端的真实浏览器断连与单次读取失败组合交 Lead 复验。

## 变更文件

```text
M	apps/web/src/main.tsx
M	apps/web/src/session-screen.tsx
M	packages/kernel/test/ws-snapshot.test.ts
M	packages/workbench-app/test/keepalive-business.test.tsx
M	packages/workbench-app/test/web-logout.test.tsx
M	packages/workbench/src/home/HabitsCard.tsx
M	packages/workbench/src/home/HomeModule.tsx
M	packages/workbench/src/home/dashboard-session.ts
M	packages/workbench/src/home/useDashboard.ts
M	packages/workbench/src/index.ts
M	packages/workbench/src/state/browser-drafts.ts
M	packages/workbench/src/state/flushers.ts
M	packages/workbench/test/browser-drafts.test.ts
M	plugins/notes/src/ui/documents/DocumentSession.ts
M	plugins/notes/src/ui/documents/browser-note-draft.ts
M	plugins/notes/src/ui/documents/useDocumentSession.ts
M	tests/e2e/workflows/keepalive-lru-settle.spec.ts
A	tests/e2e/workflows/keepalive-web-drafts.spec.ts
```

未修改 A12 文件、其他票据、产品文档、引擎契约、原 shell.spec 或验证基础设施。未删减既有场景。核查了 `git status --short --branch`、`git worktree list --porcelain`、`hc ls --all` 与 A12 路径交集。暂存前后核对清单，`git diff --check`、`git diff --cached --check` 通过。提交后本工作树干净。

## 复现、修复与定向复验

测试和格式日志目录为 `D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A13-r4/`。各日志首行记录完整命令，单测原件包含资源检查、Vitest 结果、退出码。按 topic 使用 Windows shim 路径和临时盘。每次进入同一共享槽，冲突等待，逐一执行，一个进程只指定一个测试文件。下表每一行的文件路径代入命令末尾，不批量传入多个文件。

```powershell
$env:PATH = 'D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/bin;' + $env:PATH
$env:TEMP = 'D:/Document/code/huhu/temp/win-tmp'
$env:TMP = $env:TEMP
node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run <单文件>
```

### 首败记录

| 原件 | 通过 | 失败 | 跳过 |
| --- | ---: | ---: | ---: |
| `red-packages_workbench-app_test_web-logout.test.tsx.log` | 2 | 25 | 0 |
| `red-packages_workbench-app_test_keepalive-business.test.tsx.log` | 33 | 13 | 0 |
| `repro-packages_workbench-app_test_web-logout.test.tsx.log` | 19 | 8 | 0 |
| `repro-packages_workbench_test_browser-drafts.test.ts.log` | 7 | 3 | 0 |

- `red` 的 Web 夹具拆分时漏接 response，原有 17 例均因此报 ReferenceError。补传后先保持旧 Web 产品实现重跑，`repro` 的 19 例通过含全部原用例。其余 8 例仍分别出现两种顺序导出空集、保留缺 A1、补写配额失败仍发 DELETE、两种隔离失败未提示、访问待核和损坏原件被放行。之后接入实物校验和封存，增加在途、随后编辑、版本不符等对照。
- `red` 的首页中，4 组预览取消后读到空输入，1 组仍提交移除卡片的布局，6 组回退丢锁，2 组完整首页找不到核对按钮。旧版渲染占位板时也触发了夹具未提供概览数据的组件错误，故另用直接读取控制器锁和水印的断言定位。修复后补充未结工作保护、原实例、迟到回调及水印对照。
- `repro` 的存储层中，移除、替换和切换作用域均未拒绝不完整捕获。补入显式必需记录与代次检查后复验。内核文件的 `repro` 是能力层对照，一次通过，内核实现未改动。

### 每个文件最后一次执行

| 命令参数 | 通过 | 失败 | 跳过 | 原件 |
| --- | ---: | ---: | ---: | --- |
| `packages/workbench-app/test/web-logout.test.tsx` | 30 | 0 | 0 | `green-packages_workbench-app_test_web-logout.test.tsx.log` |
| `packages/workbench-app/test/keepalive-business.test.tsx` | 52 | 0 | 0 | `green-packages_workbench-app_test_keepalive-business.test.tsx.log` |
| `packages/workbench/test/browser-drafts.test.ts` | 11 | 0 | 0 | `green-packages_workbench_test_browser-drafts.test.ts.log` |
| `packages/kernel/test/ws-snapshot.test.ts` | 17 | 0 | 0 | `repro-packages_kernel_test_ws-snapshot.test.ts.log` |
| `packages/workbench/test/dashboard-draft.test.tsx` | 9 | 0 | 0 | `green-packages_workbench_test_dashboard-draft.test.tsx.log` |
| `plugins/notes/test/document-session.test.ts` | 123 | 0 | 0 | `green-plugins_notes_test_document-session.test.ts.log` |
| `packages/workbench/test/settlement-revision.test.tsx` | 6 | 0 | 0 | `green-packages_workbench_test_settlement-revision.test.tsx.log` |
| `apps/desktop/test/use-dashboard.test.ts` | 5 | 0 | 0 | `green-apps_desktop_test_use-dashboard.test.ts.log` |
| `packages/workbench/test/keepalive-security.test.tsx` | 7 | 0 | 0 | `green-packages_workbench_test_keepalive-security.test.tsx.log` |
| `packages/workbench/test/app-shell-motion.test.tsx` | 32 | 0 | 0 | `green-packages_workbench_test_app-shell-motion.test.tsx.log` |
| `apps/web/test/web-host.test.ts` | 3 | 0 | 0 | `green-apps_web_test_web-host.test.ts.log` |
| `packages/workbench/test/vault-switch.test.tsx` | 6 | 0 | 0 | `green-packages_workbench_test_vault-switch.test.tsx.log` |
| `plugins/tasks/test/tasks-module.test.tsx` | 116 | 0 | 0 | `green-plugins_tasks_test_tasks-module.test.tsx.log` |

### 格式、资源与收尾

- 仅对上列路径执行 `pnpm --config.verify-deps-before-run=false exec oxfmt <逐一展开的改动路径>`。原件为 `candidate-oxfmt.log`、`review-oxfmt.log` 和补入未决写场景后的 `web-spec-oxfmt.log`，均退出 0。两次 diff 空白检查通过。核对暂存树 `ccf157abcf57d3c74990300c37d298eb1e3e6d8d`。
- 包括首败在内共 17 次单文件验证。各次排队前检查物理内存、C/D 卷和进程，最低可用物理内存 31.68 GiB。C 盘最低可用 42.65 GiB，最高使用 82.04%。D 盘最低可用 247.41 GiB，最高使用 73.43%。NTFS 无可用 inode 使用率指标。资源检查与执行之间可能有其他任务持锁，日志中的进程号记录排队前状态。排队期间复查资源，未强行释放他人任务或锁。
- Vitest 工作区和共享启动器有弃用警告。已保存首次失败和所有复验日志，未修改共用配置。工作树、终端和共享缓存由 Lead 统一管理。
- `plugins/tasks/test/tasks-module.test.tsx` 的 116 例均通过。“接下来 1000 项首组前插后保留第二行的展开与焦点”和“详情只保留截止日期日历，并在取消后回到属性按钮”分别输出 VirtualRowGroups 与 ForwardRef(Button) 的 React act(...) 警告。已留原件，未改动该测试文件。
- 提交后 `git diff HEAD^ HEAD --check` 通过。收尾核对 4 个工作树和 Herdr 终端，未发现本工作树残留的 Vitest、Electron、浏览器或开发服务器进程。相关目录的忽略项为现有 node_modules。Git for Windows 的 `df -h /c /d` 末次显示可用约 43 G、248 G，`df -i /c /d` 的各项为横线。

## 交 Lead 的 E2E 清单

本轮只编写和静态核对，未启动 Playwright、Electron 或开发服务器。Lead 在隔离桌面、测试资料库与独占名额中串行执行，无法隔离时交 CI。按 `pnpm e2e <spec> -g '<用例名或片段>' --workers=1` 选择。Web 测试需可用的 Playwright Chromium 或 Edge，缺失时会按现有夹具规则跳过。

| spec | 用例或筛选片段 |
| --- | --- |
| tests/e2e/workflows/keepalive-web-drafts.spec.ts | A13 同一登录双页改写，退出只处理 A 末稿 · 确认前、等待响应、保留、清除（4 例） |
| tests/e2e/workflows/keepalive-web-drafts.spec.ts | A13 同代事件日志到期，布局原件一次不可读后手动核实恢复原稿、手动核实未决提交（2 例） |
| tests/e2e/workflows/keepalive-lru-settle.spec.ts | A13 习惯先输入再预览并取消 · 隐藏、恢复默认、服务端已添加但响应丢失（3 例） |
| tests/e2e/workflows/keepalive-lru-settle.spec.ts | 原 A13 桌面工作台第五页淘汰最久未用页，原标签仍能重新打开、A13 四槽受保护时取消与 Esc 精准还焦，保存释放一槽且 SSH 与 HomeCLI 保留 |
| tests/e2e/shell.spec.ts | 首页：专注计时到点、首页与健康中心、时区改变后页面显示 |
| tests/e2e/workflows/acceptance.spec.ts | ACC-WB-05、旧看板任务卡保留独立筛选、概览读取失败由卡片重试、窄屏调整顺序时保留草稿、其他会话先保存后 |
| tests/e2e/workflows/web-host.spec.ts | F06 浏览器刷新前询问 |

## 限制与遗留

- Web Storage 不提供跨标签页事务。保证止于本轮实际核实的本页快照和原值清除条件。无法阻止其他标签页在快照之后继续编辑或直接清空站点数据。保留后同一路径出现多个版本时需导出核对，不自动合并或选边。登录时若无法枚举，草稿范围视为未确认，需恢复存储权限后重新初始化。未修改 Cookie 协议、权限规则或引擎契约。
- 习惯输入保存在当前首页实例内。页面被明确释放、换身份或策略撤回后的恢复不在本轮承诺范围。布局未结状态仅在同一客户端内保留。无法证明身份与原件有效时保留核对入口，不自动反复请求或另键重发。
- 单测的两套页面模块、注入事件和读取回退不能证明真实双页的全部跨进程时序。Web spec 以真实事件流过期及实际响应水印为前提，注入一次不可读返回，未在文件系统制造 EIO。真实下载、页面焦点、断线时序和桌面渲染待 Lead 验证。前轮 M8 的桌面验收仍由 Lead 承接。
- 未运行全量单测、全仓类型检查或 lint、knip、构建、打包、安装包检查、性能、E2E 和截图。没有性能结论。未派发、切分支、合并或推送。保留分配的工作树和共享依赖供 Lead 复审。

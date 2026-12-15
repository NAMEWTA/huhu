# P01 · 开工版本与测量输入

[原票](../tasks/01-baseline-and-invariants.md) · [协议](../validation.md)

2026-12-13 核实本地和远端 main 均为 `429675fd3cbb01436078e01055377609d304f8d3`。开工前无产品修改或其他检出。Linux x86_64，Node 24.22.1、pnpm 12.10.1、hc 0.1.22。锁文件 SHA-256 为 `4c487029d9e20e592018cc8be762cf7a104e6144f0544209be1d8d9d203734b9`。本机 `temp/dev/2026-12-13-program-system-alignment/integration/start-429675fd3/` 保存 open.txt、prechange.diff、p7.txt 和 preexisting-build-info.json。开工时桌面 out 来自 `2772cebf47b865a15b17b0605852a8e15ce20159`，排除作为 A。

原先的 [Web 1280](../../process_2026-12-13-seven-integrated-verification/evidences/01-web.md)、[实包 SSH](../../process_2026-12-13-seven-integrated-verification/evidences/02-traces.md)、[全量异常和跳过](../../process_2026-12-13-program-system-alignment/validation.md)分别追踪。尚未取得本次严格万篇结果、独立与固定前序各五轮、受限查询及各旅程的 A/A，未建立可用的容量比。

## 2026-12-13 起始构建和原样严格用例

在上述版本执行 `pnpm build` 成功，覆盖 CLI、Web、Electron 和 CSS 冲突检查。Electron 44.9.1 的实际 Chromium 为 152.0.7977.167。前述目录的 `build/sha256` 含 1,549 个输出文件的摘要，清单 SHA-256 为 `118d73b82bfa0da812f056a0921d3f9f8a055789cd6a8825e6df987c137ff482`。构建期间采样最低可用内存约 22.26 GiB。

用隔离 D-Bus、Secret Service、Xvfb 执行 `HUHU_PERF_STRICT=1 pnpm e2e tests/e2e/perf.spec.ts -g scale-vault --workers=1 --retries=0`，通过 1/1。生成 10,000 篇、1,000 项任务和 1,000 份档案耗时 127,114 ms，未计入启动。启动到展开文件夹 0 后首个文件行可见为 4,236 ms（门槛 6,000），索引结束 13,537 ms，任务数 1,000，Engine RSS 436 MiB（门槛 600）。本机原件在 `temp/dev/2026-12-08-whole-system-performance/tasks/01-baseline-and-invariants/strict-429675fd3/`，含 argv、run.log、resources.log 和 exit。

这是原样检测。原断言只读 indexing 和首行可见，不能证明目标路径、正文可编辑及命中正确，也没有排除前序干扰。下一步按相同种子交错测试，单独核对上述结果。混合组以[既定协议](../validation.md)规定的 60 次查询、一次 Web 保存读回、一次附件校验和一次计划回执为单位，期限依次 250、1,000、2,000、2,000 ms，预热 1 分钟、正式窗口 5 分钟、排空 2 秒，错漏或逾期整组不计。保持原定负载档、重复次数、停止条件和资源否决条件。

## 采样入口审阅

[万篇驱动交回](../../../../../../tools/herdr-core/2026-12-13-alignment/t2rp/report01.md)覆盖独立进程与固定前序交错、种子散列、误命中及错误落盘否决。复核发现 perf 项目配置原先不收集单测，现纳入本目录的 *.test.ts，运行目录统一为本机 `temp/dev/2026-12-08-whole-system-performance/tasks/01-baseline-and-invariants/run-*/`。运行时按 summary.json 的 desktopBuild、desktopOut、harnessCommit 三项核对。未实测前不计入 A/A 结果。

`scale-unit-1/` 用 `pnpm exec vitest run tests/perf/scale-baseline.test.ts` 通过 5/5。恢复开工版桌面、Web 和 CLI 后用开工清单逐文件核验，`aa-first/` 为同一构建的交错采样。另接收[混合驱动](../../../../../../tools/herdr-core/2026-12-13-alignment/t2rv/report01.md)，客户端和服务端的请求 ID 无法直接等同，未测的服务端时点不反推。

首轮 `run-QJzysW/1-alone` 的树为 4,185 ms，读取、命中与清单完成，但保存字节校验失败，后续 9 轮中止。检查样例和 SHA-256，富文本将独立段落 `#发布` 写作 `\#发布`，其余字节与标题改动一致，回执为 `9ab9af65ecbdaf9e`。这条是正文，索引的标签来自 frontmatter。更新独立预期，限定样例前缀，仍比较整篇字节摘要和回执版本。`scale-canonical-red/` 回归样例 1 失败 4 通过，修正后 `scale-canonical-green/` 5/5。后续以 `HUHU_SCALE_SEED=run-QJzysW` 复用原始种子，清单摘要 `e64965425c1ffbe047a56c2353673dd861a9da9dce2070a7e20433158792ccec`。

[回执量测入口](../../../../../../tools/herdr-core/2026-12-13-alignment/t2rp/report02.md)已交回。Lead 将其原件目录设为 `temp/dev/2026-12-08-whole-system-performance/tasks/03-vault-watch-receipts/`。受限检索对照仍在准备。

`run-YiDuQf` 首个独立样本树 4,687 ms，完整保存通过。固定前序 4 过 1 失败，5,000 行输入 P95 为 16.3 ms，80 条样本，最大 29.4 ms，超过 16 ms。该轮后续 9 个启动缺测，原件 `aa-edit/`。后续允许收完仅末项时间断言超限的文档打开或输入前序，保留失败且整体退出非零。终端在时间断言后仍需验退出，故不能视为前序完成。

混合负载协议初次单测 5/5，全树采样单测 5/5，分别见 `mix-unit/` 和 `proc-tree-unit/`。[独立审查](../../../../../../tools/herdr-core/2026-12-13-alignment/t2s9/report01.md)发现短窗口、MCP 两种输出、审计覆盖与执行制品身份的验证缺口。先修正再作正式采样。

`aa-ten/` 对应 `run-9OeSTm`。独立首次 6,345 ms，超出 345 ms，首个前序输入仍为 16.3 ms。判据读取 Playwright JSON 的 errors 数组时缺少堆栈，中止后续。已改从主错误取堆栈，仍要求仅有一个错误。用两个真实 prefix.json 回放均识别超限，详见 `scale-check-json/`。单测 `scale-json-green/` 6/6，`mix-green/` 9/9。`d81201932` 固定正式测量时长、MCP 文本和结构化响应、审计窗口限制及制品检查，使用同一种子重新采样。

[受限检索夹具](../../../../../../tools/herdr-core/2026-12-13-alignment/t2rp/report03.md)按可见集合独立核对排名。运行 `pnpm exec vitest run packages/<包名>/test/search-restricted.test.ts`，vault 6/6、kernel 4/4，分别见 `vault-scope/`、`kernel-scope/`。审计过 500 条后仅检查尾部窗口，整轮持久性由 P07 另验。

[第二轮独立审查](../../../../../../tools/herdr-core/2026-12-13-alignment/t2s9/report04.md)确认 `d81201932` 已堵住短窗、双表示和前序早退反例。审计最后 500 条只支撑计时，整轮逐项耐久性转 P07。

`aa-record` 和 `run-CxVZN0` 为同一轮，取开工构建、`run-QJzysW` 种子与 `aa copied`。单独启动 5/5，树可用 4,340、4,461、4,924、4,757、4,587 ms。固定前序后 4/5，4,309、4,427、4,877、3,988 ms。第 3 对的前序打开文档 517 ms 超 500 ms。第 5 对编辑用例在 60 秒超时，隔离显示器的 `window.txt` 捕获“无法确认退出”对话框。保留 `edit-at-timeout.md`，核对私有 profile 后停止卡住的夹具 Electron，进程组已退出。后两项前序完成，但前序不完整，测量正确拒绝缺项，整体退出 1。不能据此认定性能达标或将原因归于编辑输入延迟。

## Windows 进程树取样 · 交回待验

[原票](../tasks/01-baseline-and-invariants.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1db/report04.md)

2026-12-14。已核对派遣、提交范围和 git show --check。5f2d96b32 在 merge-wiki4/sample 中 4/4，包括真实子进程、PID 重用、缺样和命令退出。工作集和逻辑 IO 各自列示。 混合负载、实测样本和独立审查待执行。

### Windows 混合校准首轮

eded7bca8，构建 b846a126e。tasks/01-baseline-and-invariants/win-mixed-calibrate 下 argv、run.log、business、resources。Playwright 混合校准 0/1。9 次预排均发起，两主体 6 次检索和外写、编辑完成，但检索均超过 250 ms。注册时计划可用，未观察到通知事件，60 s 等待取消，磁盘对账缺 notifications.ndjson。保留错误，不以接收代替送达。采样 333 轮、15 进程，无失败扫描、未识别身份或残留，但 5 个读数缺项，汇总 incomplete。记录到的总工作集峰值 1,636,712,448 B，含共享页重复及驱动，非 PSS。校准不满足正式计时前提，G 不计。

## 混合校准诊断 · 交回待验

[原票](../tasks/01-baseline-and-invariants.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1dh/report01.md)

2026-12-14。已核对派遣、提交范围和 git show --check。5bb0210121738ab26f0127ed4f891e09332d9981 只在校准采样及裁定失败后记录脱敏诊断。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

### Windows 混合校准第二轮

merge-wiki6 的 diagnostics 4/4、mixed-list 2。win-mixed-calibrate-r2 在正式动作之前失败，6 次预探测之后，单次计划创建的 nextAt 与预期一致，但完成时刻已越过起点。此次没有完整负载或收益读数。后续按协议提前启动登记，保持动作相对计时、正确性、到期时刻相对偏移与判断期限。

### Windows 混合校准第三轮

5b41be61a，win-mixed-calibrate-r3。提前 30 s 开始登记。校准 1/1，九次业务均正确，包含通知唯一性和文件对账。按 samples.ndjson 九次全部逾期。六次查询约 1877、2407、2993、6015、5115、8063 ms，附件 44992 ms，保存 47191 ms，提醒 55310 ms。主机采样无跳轮、无失败，两个产品进程各缺一次读数，incomplete。登记和到期时的时序不同，不能由此断定首轮未送达已修复。此轮不能作为容量估计。

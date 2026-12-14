# t297 阶段二效率票执行报告

正式阶段一基线 A 为 `d9b3eb9a7551c2053fb0cbd8175a3572578951b6`。Lead 在测量中更新基线。仓库提交差异只有 Tasks 的 TaskQuickAdd UI、其单测与 external-task-web spec，Engine、Kernel、Vault、Guide、技能和外部样例的源码与夹具相同。已完成的源码探针与 Guide A/B 原件保留原有 `dd60c31b` 标识，本次 Linux 尺寸和散列直接读自新制品。相关差异在 `baseline-update.diffstat` 及 `unchanged-baseline-inputs.diff`。

ef18 完成完整摘要复用，ef08、ef09、ef19 有证据保留。候选生产文件只有 `packages/vault/src/write.ts` 和 `plugins/agent-guide/src/engine/service.ts`，增加一项回归用例，四份同名证据已更新。共享 Vault 读取边界改动事先写入临时报告，目的为从同一文件读取同时取得完整摘要和原修订。默认读取者的入参、返回形状与写入路径沿用现有接口。工作树交付，无提交。

以下命令在 `/home/wta/projects/huhu-program-work` 仓库根运行。探针脚本、JSON、单测原始日志及退出码均收在 `$D`。Node 24.22.1，Linux x64，验证和测量使用同一把锁。探针复用已安装的依赖和生产入口，包数据只读统计。

```bash
D=/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t297
LOCK=/home/wta/projects/huhu/temp/dev/verify.lock
BASE_TREE=/home/wta/projects/huhu/.agents/dev/worktree/huhu-s1
A=d9b3eb9a7551c2053fb0cbd8175a3572578951b6
```

## ef08　冷启动插件装配和作用域释放

**有证据保留。** Engine 实际 boot 对七份新建空 Vault 完成 12 个作用域的注册与启用，首个 HTTP 目录返回 744 项（含 Kernel/MCP）。注册合计中位数 0.604 ms（0.463–1.197），apply 合计 151.24 ms（146.36–181.88），占 boot 时长的成对中位比例 65.76%（63.58–69.00%）。登记本身占比约 0.26%。同进程 boot 中位数 234.14 ms（219.84–263.60），首个插件列表 13.16 ms（6.65–44.40），关闭 11.78 ms（9.56–17.41）。每次关闭都删除端点文件，旧端口请求失败。单次源码导入量得 2,251.47 ms，包含 Node TS loader、自身转译及所有依赖。它与内置 apply 计时使用不同起止。未把该数值用于产品冷启动或纯模块解析估算。

| 不宜推迟到界面打开的职责                                          | 实现锚点                                                                                  |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 静态声明、作用域所有者与默认启用                                  | `apps/engine/src/boot.ts:158`、`:712`、`packages/kernel/src/plugin-manager.ts:35`、`:221` |
| Guide 首开安装和维护，apply 中位数 74.09 ms                       | `apps/engine/src/boot.ts:370`                                                             |
| Automations 排期和启动恢复，apply 中位数 55.28 ms                 | `plugins/automations/src/engine/index.ts:439`、`:495`                                     |
| Notes 回执恢复。Mail、Ledger、Notes、SSH、Versioning 提供周期计划 | `plugins/notes/src/engine/index.ts:556`、本 Change `boundaries.md` 的来源映射             |
| Tasks/Inbox 跨领域首调、MCP 初始目录和授权、Safe 健康状态         | `apps/engine/src/boot.ts:342`、`:362`、`:376`、`:401`、`:542`                             |
| homecli 观察器重连与终端桥                                        | `plugins/homecli/src/engine/index.ts:271`、`:1077`                                        |
| 先挡住新调用，再结束作用域与在途资源                              | `packages/kernel/src/plugin-manager.ts:137`、`apps/engine/src/boot.ts:837`                |

候选是把完整 apply 推迟到首次打开模块。Guide、计划恢复和首调都可在 UI 打开前发生，并行激活也会重排状态事件。冷点击的 B5 首反馈和转场不能等 import。待发布构建轨迹证明存在独立的纯模块解析热点，且用冷桌面、CLI/MCP 和恢复检查验证首次调用时序后，再考虑仅拆该部分。Guide 重复摘要由 ef18 单独处理。

改动文件仅 `evidences/08-plugin-lifecycle.md`。静态描述单测 4 项通过，外部启停、回执和资源证据与 ef18 共享。正好 13 次空安装记录查询在此夹具可见，尚未定位为显著成本。基线探针用 Node 24.22.1，夹具散列 `a33520af500819497136ff84927a679d19ad6472b8c5a3d2602f82c52b915ebf`，原件 `engine-startup.log`。原件记录 `dd60c31b`，与 `d9b3eb9a` 的 Engine 源和夹具一致。这是 A 侧工作量与占比，保留决策未引入 B 改动。 Lead 的阶段一基线另通过了常驻 Engine 附着、关闭桌面和 Web 后按原计划仅递送一次及 Notes 停用重开，见 `baseline-d9-e2e-excerpt.log`。

```bash
flock "$LOCK" volta run --node 24.22.1 pnpm exec vitest run packages/kernel/test/capability-catalog.test.ts
flock "$LOCK" bash "$D/verify.sh" --locked "$BASE_TREE" --clean-base volta run --node 24.22.1 node "$D/engine-probe.mjs" startup
```

- Lead 重放以下 E2E 用例。`tests/e2e/workflows/engine-lifecycle.spec.ts -g 'TW7 桌面附着当前常驻 Engine|AW7 AU18 桌面和获邀 Web 全部关闭'`、`tests/e2e/shell.spec.ts -g '插件中心：停用知识库后 rail 项消失|03/04 转场'`、`tests/e2e/perf.spec.ts -g '冷启动到工作台可交互'`、`tests/e2e/motion-perf.spec.ts -g 'mo11 交互动效首反馈'`。
- Lead 在以下视口对照连续帧。桌面 1280×900、获邀 Web 640×900。首开首页后点 Notes、Tasks、SSH 图标，快速切换，停用再启用 Notes，核对首反馈、图标展开连续帧、终态、减少动效和 P95 ≤100 ms。采相同资产、主题和数据。
- 建议 `measurement.md` 登记源码 boot/注册/apply 比例及样本范围。初次 Electron 进程导入、定时恢复完成、首个 CLI/MCP、启动全树 PSS 与退出残留分别定界。K1 在 `invariants.md` 增补外部启停实测及旧 disposer 与新世代交错仍须证明的范围。

## ef09　交付包组成与重复资源

**有证据保留。** 正式基线 `d9b3eb9a` 的 ASAR 已读出构建标识并核对双端文件。Renderer 为 505 个文件、46,684,589 字节，Web 为 505 个文件、32,036,752 字节。按同相对路径和 SHA-256 得到 280 个文件、11,823,744 字节的第二份原始内容。

| 目录           | 重复文件 | 重复原始字节 |
| -------------- | -------: | -----------: |
| assets         |       78 |    6,736,922 |
| api            |        4 |    1,575,955 |
| cmaps          |      169 |    1,167,747 |
| standard_fonts |       16 |      798,046 |
| wasm           |       13 |    1,545,074 |

`assets/elk-worker.min-J_vVZCZ4.js` 的 1,631,868 字节解释了相对前期 10,191,876 字节清单的全部增加量。它由关系图按需访问。桌面 `huhu-app` 从 renderer 根解析请求，独立 Web 由 Engine 从 Web 根提供 `assets`、PDF 字体、cmaps 和 WASM，两端 PDF 加载从各自基址生成 URL。直接删除其中一套文件会使对应入口缺失，桌面端还会进入 Vault 媒体回退。位置见 `apps/desktop/src/main/index.ts:322`、`apps/desktop/src/main/engine-supervisor.ts:197`、`packages/kernel/src/server/web-assets.ts:18`、`plugins/notes/src/vendor/orca/pdf/pdf-js-document-options.ts:7`、`plugins/tasks/src/ui/graph-layout.ts:5`。等能以同一份资源保留双方路径、MIME、HEAD/404、授权和离线结果时，再比较 AppImage、deb、NSIS、DMG 真实成品体积。

ASAR 内置标识为正式基线。ASAR 728,710,961 字节，SHA-256 `e399e67e09c17858c6192b31644355dfd31abd08167b6e4d3093a8fe9cf3e2a3`。头部记录的 `node_modules` 逻辑大小为 678,498,299 字节，旁置的 ASAR unpacked 项为 52,356,033 字节。整个解包目录规则文件合计 1,086,560,313 字节，Electron 等运行时 296,418,145 字节，另置资源 9,075,174 字节。11.8 MB 双端重复占解包总字节约 1.09%。同一构建流水线中的 AppImage 指纹和 Lead 日志一致。

| 正式 A 的 Linux 制品 |        字节 |    减半预算 |   1% 预算 | SHA-256                                                            |
| -------------------- | ----------: | ----------: | --------: | ------------------------------------------------------------------ |
| AppImage             | 334,749,404 | 167,374,702 | 3,347,494 | `65afa81916e71f9e42328f12a6cca2a2e4378826f911f3d314be9fae00c1759e` |
| deb                  | 256,752,996 | 128,376,498 | 2,567,529 | `36f90bca2400c228aa9355dbb3a99ba86bc78dafa802c34fcddffdb96a8e8d60` |

历史同配置 Linux 空窗口分别为 125,178,800 和 99,743,900 字节，为当前两个 1% 预算的 37.4 和 38.8 倍。按这组空窗口参照，减半预算的剩余分别约 42.20 MB 和 28.63 MB。当前包未经同版空窗口重新取样，该对照只说明量级。解包重复字节和压缩后的收益各有自己的分母。上一阶段一候选的双端清单 `distribution-out.log` 与历史包 `distribution-reference.log` 继续保留。

- 改动文件仅 `evidences/09-distribution.md`。本票为只读测量，单测和 B 样本不适用。正式基线原件见 `distribution.log` 与 `distribution-out-new.log`。

```bash
flock "$LOCK" volta run --node 24.22.1 node "$D/distribution-out.mjs" "$BASE_TREE/apps/desktop/out" "$A"
flock "$LOCK" volta run --node 24.22.1 node "$D/distribution-probe.mjs" "$BASE_TREE/apps/desktop/release" "$A"
```

- Lead 的 `d9b3eb9a` 打包完成，Linux smoke 通过，CLI smoke 两次失败，打包 E2E 的 6 项全部跳过。各条离线入口需要用实际启用的打包用例复核。
- Lead 重放以下 E2E 用例。`tests/e2e/packaged/packaged.spec.ts -g '打包后：CLI 版本、离线操作手册、Vault 自带技能与 vault.info|打包后：SSH 连接回环主机|打包后：CLI 与 HTTP MCP 逐项授权'`。`tests/e2e/knowledge/local-reference-blocks.spec.ts -g 'B01：已有 PDF 逐页渲染'`、`tests/e2e/knowledge/editor-parity-shell-mounts.spec.ts -g '表情选择器离线可用'`、`tests/e2e/workflows/tasks-layout.spec.ts -g '分类轨道与关系图共用依赖'`。基线与整合候选均用同视口重放，至少覆盖桌面 1280×900、独立 Web 640×900，核对 PDF 翻页、表情插入、关系图打开后的连续帧与终态。打包后实测向量、平台 PTY、字体和平台冷启动仍由 Lead 收集。
- 建议 `measurement.md` 录入正式双端逐文件表、Linux A 的成品字节与散列，保留历史参照，D1/D3 在 `invariants.md` 分记双路由、按需 worker 和打包层压缩义务。Windows x64 NSIS、macOS arm64 DMG 和三平台冷载入及离线使用待 Lead。正式 Linux 候选是基线 A，本票未引入 B 包。

## ef18　指南与外部示例

**已验证优化（Guide）。** 外部插件资产、登记及启停路径有证据保留。定向回归覆盖文件修订、冲突、恢复与授权。

### Guide 对照

- 共用读取改动理由与范围已在临时报告中预记。Vault 一次读取计算完整 SHA-256，常规结果仍只返回 `bytes/version`，Guide 可读完整摘要。旧 Guide 侧重复哈希已移除。见 `packages/vault/src/write.ts:14`、`:64`、`plugins/agent-guide/src/engine/service.ts:67`、`:110`。
- 对任意成功读取的字节串 b，原修订与新修订都是 SHA-256(b) 的 16 个十六进制字符前缀，完整比较仍使用同一个 b 的全长摘要。读边界、错误、版本条件写、状态顺序与回执沿同一路径。回归用 CRLF、缺失路径和前缀相同而尾部不同的基线检查公开修订与完整冲突判定。见 `plugins/agent-guide/test/guide.test.ts:94`。
- Linux x64、Node 24.22.1，真实发货指南 11 个文件、31,844 字节，夹具 SHA-256 `7613ef63a661660f5e66f6f0608fe8eb55ee896d2c9f652b8bb82f98b8e440fe`。每组 3 轮预热和 25 对交错样本，同一个临时 Vault，保留页缓存。每轮 80 次 status 或 50 次 maintain，比较有序 DTO、状态文件和每份指南字节。初装提交 2 个事务，未变维护时探测到 0 次新事务及 0 次直接写入。哈希计数独立运行，每边各一次，其调用数由实际 crypto 入口采集。

| 旅程       | A/A 中位数 ms | A/B 中位数 ms | A/B 范围 ms，A / B        | A/B 成对 B−A 中位数 ms | SHA-256 次数 A → B |
| ---------- | ------------: | ------------: | ------------------------- | ---------------------: | -----------------: |
| `status`   | 1.775 / 1.760 | 1.749 / 1.711 | 1.669–1.957 / 1.635–1.835 |                 −0.034 |            23 → 12 |
| `maintain` | 3.843 / 3.819 | 3.772 / 3.694 | 3.578–3.983 / 3.569–4.152 |                 −0.088 |            47 → 25 |

工作量下降约 48% 和 47%。两组计时范围交叠，成对差有正有负，局部常用路径中位数分别下降约 2.2% 和 2.1%。整机启动和 UI 感知延迟仍待验收。A/B 内仅替换这两个生产模块，具体源码散列和样本见 `guide-aa.log`、`guide-ab.log`、`guide-counts.log`。计时版本的源码 diff SHA-256 为 `6b5372513056f9d95ba3d7178346c5efa47940ba697dcc917f70705be3b732c8`。首次单包类型检查发现重载实现签名不兼容，交付版补上实现返回类型注解，执行语句不变。最终代码和用例 diff SHA-256 为 `88843b628ccc42fab2d9d7bbaf64e06a6b6331dd33be8c05ecbca99576df5151`。首轮类型日志在 `guide-types-first.log`。

复跑以下命令，`$D` 和 `$LOCK` 在报告开头定义。

```bash
flock "$LOCK" volta run --node 24.22.1 node "$D/guide-bench.mjs" --aa
flock "$LOCK" volta run --node 24.22.1 node "$D/guide-bench.mjs"
flock "$LOCK" volta run --node 24.22.1 node "$D/guide-bench.mjs" --counts
flock "$LOCK" volta run --node 24.22.1 pnpm exec vitest run plugins/agent-guide/test/guide.test.ts
flock "$LOCK" volta run --node 24.22.1 pnpm exec vitest run packages/vault/test/operations.test.ts
```

补齐类型注解后，Guide 12 项重跑及 Guide、Vault 单包类型检查均通过，见 `guide-rerun.log`、`guide-types-rerun.log` 和 `vault-types.log`。用正式基线重跑的摘要计数一致，见 `guide-counts-rerun.log`。

```bash
flock "$LOCK" volta run --node 24.22.1 pnpm --filter @huhu/plugin-agent-guide run typecheck
flock "$LOCK" volta run --node 24.22.1 pnpm --filter @huhu/vault run typecheck
```

### 外部插件

静态信任绑定包版本和包内容，命令描述符修订也引用此绑定。首次执行前既检查源目录，也检查复制后的安装目录。重启时检查本机信任和当前包字节，许可撤回继续由 Dispatcher 复核。复用源目录检查结果会省一次扫描，却无法验证已复制到目标的那份字节。相关路径见 `packages/kernel/src/plugins/external.ts:158`、`:207`、`:329`、`:357`。等待重复扫描在真实扩展启动中成为可测瓶颈，再评估既有内容绑定和命令描述符在同一快照内的复用空间。

`apps/engine/test/external-plugins.test.ts` 19 项通过，覆盖示例发现、快速剪藏写入、同名冲突、失败回滚、缺权限、改包、再启用及 CLI/MCP。每日回顾的直接入口按原意图重试失败的保存步骤。附加探针首次用桌面代理走每日回顾得到 `PERMISSION_DENIED`，见 `engine-external-proxy-attempt.log`。该观察与直接入口作对照，代理的授权失败原因和界面可见范围待 Lead 确认。

正式基线 `d9b3eb9a` 上直接访问三条按 manifest 声明的命令。每日回顾创建实际回顾笔记，便携导出产出 Markdown，快速剪藏产出原标题的捕获。每个安装各 2 次 inspect、2 次包摘要、1 次声明、1 次子进程启动。重复安装返回 `NAME_CONFLICT`，停用后返回 `PLUGIN_DISABLED`，再启用恢复。停用 Notes 后便携导出返回 `PERMISSION_DENIED`。探针实际观察每个停用的宿主退出，Engine 关闭时共收回 3 个子进程，重新打开后 3 个宿主全恢复并在关闭时退出。重开中 `inspect` 3 次、`declare` 3 次、`trustKey` 6 次，其中登记修订绑定和自动启用各自读取。复用到同一次磁盘快照需要等价约束，当前保留。源文件与样例夹具 SHA-256 `a33520af500819497136ff84927a679d19ad6472b8c5a3d2602f82c52b915ebf`，一轮诊断，原件 `engine-external-rerun.log`。安装、首调与再启用分别为 58.80／78.31／42.50 ms（每日回顾）、43.91／18.46／42.41 ms（便携导出）、42.94／23.26／40.35 ms（快速剪藏）。

```bash
flock "$LOCK" volta run --node 24.22.1 pnpm exec vitest run apps/engine/test/external-plugins.test.ts
flock "$LOCK" bash "$D/verify.sh" --locked "$BASE_TREE" --clean-base volta run --node 24.22.1 node "$D/engine-probe.mjs" external
```

- Lead 重放以下 E2E 用例。`tests/e2e/shell.spec.ts -g '设置·Agent 接入：指南文件自动创建|外部扩展（ACC-PL-03/04）'`、`tests/e2e/packaged/packaged.spec.ts -g '打包后：CLI 版本、离线操作手册、Vault 自带技能与 vault.info'`。桌面 1280×900 在设置中打开 Agent 接入后手改、备份、保留和恢复，记录相同状态与连续帧。插件中心发现、安装、命令执行和卸载，复核列表状态和动作确认。Guide 后端改动涉及到的状态与终态应随 D12 重放。
- 建议 `measurement.md` 登记哈希次数、进程内中位数及发布包离线入口。`invariants.md` 的 D3 可以补上同一 Buffer 完整摘要与版本前缀等式，D2 记录外部失败回滚以及老命令名称保留与新占用释放的反例。正式包内三示例、整机启动和视觉尚待 Lead。

## ef19　公共写入、网关与进程生命周期

**有证据保留。** 条件写第一次校验在任何暂存创建之前，第二次在写入暂存、同步及钩子执行之后、真正替换之前。两个观察点之间可发生外部替换、改名或撤权。省掉任意一个都会改变副作用或业务结果。路径键同时覆盖 NFC／大小写归一后的逻辑路径、真实路径与父子范围，释放遵循 `finally`。参考 `packages/vault/src/write.ts:159`、`:220`、`packages/vault/src/commit-queue.ts:12`、`:37`。

持久意图的受理和结算各做一次同步追加，重放读取同一 Vault 实例和主体的行。合并追加会消除受理成功但结果未知的可对账状态。缓存跨主体或跨撤权会改变结论。入口向前走到当前授权、输入、受理、发布、回执，向后从端点断开重开查询。参考 `packages/kernel/src/dispatcher.ts:178`、`:235`、`:367`、`:476`、`packages/kernel/src/operation-receipts.ts:52`、`apps/engine/src/boot.ts:837`、`packages/kernel/src/server/ws-workbench.ts:147`。

- `apps/engine/test/write-boundaries.test.ts` 2 项通过。桌面和获邀 Web 用真实 HTTP 写入，然后客户端丢弃已成功响应，改收损坏响应。按原意图查询和重交，验证同一操作 ID、Vault 提交日志、附件字节及另一主体查不到。另一项人工持久化仅受理行再重启，原 HTTP 主体区分未受理、完成和未知。未知不重做，完成重放得到原结果，只存一份任务。见该文件 `:56`、`:68`、`:143`。
- `packages/vault/test/operations.test.ts` 46 项通过，实际覆盖发布后确认前退出、替换碰到外部写入、父子路径排队和再次重启核实。`apps/engine/test/external-plugins.test.ts` 19 项通过，含 CLI 与 MCP 委托执行、同一主体、子调用撤权、分步骤持久重放、停用、重启和换库。原始记录在对应 `.log`。
- 本票生产代码无改动。补充 `engine-probe.mjs receipts` 观察真实任务写入、失联重开、重放时的实际持久行和工作量。正式基线 `d9b3eb9a` 使用七份新 Vault。每份的新写均形成两条 `accepted/completed`，同主体重放、重启前后查询及撤权拒绝对该意图新增零行，磁盘只留下原任务。其他主体返回 `NOT_FOUND`，撤权后原主体请求返回 `CAPABILITY_NOT_EXPOSED`，关闭后端点消失且旧端口拒绝。

| HTTP 与生命周期观察        | 中位数 ms |       范围 ms |
| -------------------------- | --------: | ------------: |
| 初次写入                   |     50.89 |   33.13–92.27 |
| 同进程重放                 |      9.10 |    7.81–14.92 |
| Engine 重开                |    183.39 | 143.89–214.24 |
| 重开后回执查询             |     54.24 |  30.36–127.51 |
| 有写入和重放的 Engine 关闭 |     29.33 |   21.07–56.82 |

夹具 SHA-256 `a33520af500819497136ff84927a679d19ad6472b8c5a3d2602f82c52b915ebf`，原件 `engine-receipts.log`。保留决定未引入 B。再次调查的触发点为大回执账本、频繁提交或高路径竞争时，剖析定位到可复用纯计算或可证明无外部改变的区间。

```bash
flock "$LOCK" volta run --node 24.22.1 pnpm exec vitest run apps/engine/test/write-boundaries.test.ts
flock "$LOCK" volta run --node 24.22.1 pnpm exec vitest run packages/vault/test/operations.test.ts
flock "$LOCK" volta run --node 24.22.1 pnpm exec vitest run apps/engine/test/external-plugins.test.ts
flock "$LOCK" bash "$D/verify.sh" --locked "$BASE_TREE" --clean-base volta run --node 24.22.1 node "$D/engine-probe.mjs" receipts
```

- Lead 重放以下 E2E 用例。`tests/e2e/workflows/web-share.spec.ts -g '#19 10 桌面、获邀 Web、CLI 和 MCP SDK 发现同一 homecli 工作区并按入口撤权'`、`tests/e2e/workflows/engine-lifecycle.spec.ts -g 'TW7 桌面附着当前常驻 Engine|AW7 AU18 桌面和获邀 Web 全部关闭'`、`tests/e2e/states.spec.ts -g 'Engine 断开：显示未连接 Banner，可重启恢复|只读 Vault'`。用同视口 1280×900（桌面）和 640×900（Web）冷开已授权会话，执行写入后断连，复连核对 Banner、结果、回执与恢复终态。没有本票专属渲染改动。
- 建议 `measurement.md` 记录受理、结算、重放、日志载入与关闭各自读写次数，`invariants.md` 的 K2/K3 分记丢客户端回复和受理后未调用 handler 两类故障。当前证据建立了本机持久账本与 Vault 附件/任务对账，外部副作用、实际超时的晚提交、跨进程写者与订阅 PID/FD 回收还需各自验证。

## 需 Lead 整合验收

五个单测文件在共享工作树下逐一持锁运行，合计通过 83 项。Vault 与 Agent Guide 的单包类型检查通过。外部代理的补充测量失败与直接入口复跑的结果已登记。没有新增渲染进程、CSS、客户端 TS 或打包改动。本轮 E2E、打包、安装后检查、全仓类型检查、全仓 lint、knip 和视觉取证均属整合验收。D12 仍要求同一整合候选和正式 A 的连续帧、终态与减少动效核对。所有留待 Lead 的用例及原因见各票。

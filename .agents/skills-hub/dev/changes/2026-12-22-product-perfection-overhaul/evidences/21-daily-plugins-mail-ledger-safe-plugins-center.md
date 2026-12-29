# A21 · 21 邮件、账本、保险箱与插件中心体验精修、K06 开关收口与超大文件拆解 · 分项验收

## 2026-12-29 · Windows 同一 MIME 回读

`869752210`，`w556-hist-mail` 的 `perf.spec.ts -g 'F12 同一 MIME'` 1/1，合成邮件 106843 B 一封。首次读取 21.78 ms，五次重复读取 14.83、17.26、18.46、14.66、17.80 ms。这组数据不能替代多账户、多封邮件的尾延迟。

## 2026-12-28 · 三目录与插件中心复验

Windows 独立桌面干净检出 `47780cfab2f4deb5ee9f1ad7f4d18f8abe357372`。目录逐个执行 `pnpm exec vitest run plugins/<插件>/ --maxWorkers=1 --no-file-parallelism`，插件中心执行 `pnpm exec vitest run packages/workbench/test/plugin-center --maxWorkers=1`。核过首尾提交、退出码和日志摘要。三个插件共 549 项，另有中心 23 项。

| 本机批次 | 测试文件 | 通过 | 失败 | 超时 | 跳过 | 退出码 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| pl379-mail | 30 | 219 | 0 | 0 | 0 | 0 |
| pl379-safe | 6 | 159 | 0 | 0 | 0 | 0 |
| pl379-ledger | 22 | 171 | 0 | 0 | 0 | 0 |
| w379-center | 1 | 23 | 0 | 0 | 0 | 0 |

原 8 个超大入口按该提交重数 LF，与下表一致，最大 923 行。保留此前邮件子进程退出超时和回调禁用端口两次首败。此次邮件 account-dialog 重试未投递收件人及账本目录有 React act 警告。三组目录均正常退出，未放宽时限。该项满足 A21 最后一条，跨 Change 及整仓仍以 A24 候选结论为准。

## 2026-12-28 · 描述符与真实注册

`7428cbae0` 按同模块惯例将授权能力和输入输出定义分离，保持入口和注册表一致。行数与类型复验见 [A23](23-repo-gates-ts-coverage-and-ci-sharding.md)。`47780cfab` 在 Windows 独立桌面执行 `pnpm exec vitest run packages/workbench/test/plugin-center --maxWorkers=1`，w379-center 的插件中心 23/23 通过，0 跳过。完整目录按 pl379 批次分别核对。

## 2026-12-28 · 邮件回调端口与取消

Windows 独立桌面逐文件 Vitest。u368、u370 在 `8193e384e` 加工作区差异，u373 至 u375 在 `1f4dd388c` 加差异，修复收于 `77e05923d`。

- u368-mail-red 把首次临时端口固定为 10080，旧实现仍将该端口交给浏览器。复用内核 listenHttp 分配允许的回环端口后，u370-outlook 真实临时回调和切换传输 1/1。引擎已登记所有 OAuth 描述符，移除夹具补登记，u370-catalog 实机引擎停用和重开 1/1。
- 锁定 Safe 时保存账号、通过测试资料库迁移到新设备的用例在 u368-accounts 原时限复跑 2673 ms。u368 与 u370 的账号文件均为 2/2。首轮超时原因尚未单独证实。
- 独立审查提出停用时正在释放禁用端口的反例。u373-cancel-red 确认错误地监听两次。绑定期间纳入清理等待，每次申请前检查取消。启动浏览器后，单次调用的取消不再控制已启动的授权会话。
- u374-oauth 全文件 16/16，u374-listen 内核端口分配 1/1，u374-cancel 回调文件 4/4。u374-lint 指出测试把 this 保存到局部变量。改为核对侦听对象，u375-lint 和 u375-cancel 4/4 均通过，无二次监听或浏览器启动。

## 2026-12-28 · 三插件完整目录

Windows x64 独立桌面，验收检出 `a81263c060887cfedef3b13bac8c912b24f9d395`，各组前后均无工作区改动。由 Lead 分插件执行 `pnpm exec vitest run plugins/<插件目录>/ --maxWorkers=1 --no-file-parallelism`，临时库在 C 盘。工作目录 2026-12-26-delivery-0948 中按批次名读取 .log、.err、.gate.jsonl，逐一核对退出码、日志摘要与检出提交。超时从失败数中单列。

| Windows 批次 | 文件 | 通过 | 断言失败 | 超时 | 跳过 | 退出码 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| pl358-mail | 30 | 218 | 0 | 0 | 0 | 1 |
| pl360-mail | 30 | 216 | 1 | 1 | 0 | 1 |
| pl358-ledger | 22 | 171 | 0 | 0 | 0 | 0 |
| pl358-safe | 6 | 159 | 0 | 0 | 0 | 0 |

邮件 30 个文件的断言均通过，但 Vitest 报 `[vitest-worker]: Timeout calling "onTaskUpdate"`，进程退出码 1。数项 React 状态更新另有 act 警告。保留首败，复验要覆盖原 30 个文件并确认退出码。首轮无业务用例超时。账本和保险箱分别为 171/171 与 159/159。

pl360-mail 在相同提交上保留 30 文件，临时库和日志都在 C 卷。216 通过，2 失败。Outlook 重新授权时回调的 fetch 返回 bad port，追到 oauth-engine.test.ts 的 callback 与本地授权监听器。Windows 的 TCP 动态端口为 1024–15000，包含 Fetch 禁止的端口。原日志无具体分配值。另一项为锁定 Safe 后迁移邮件账号，26960 ms 超出 5000 ms。按原时限分别回归，整组还须重测。


按上述提交的 Git 对象核对 LF 数。拆分前数据与全仓统计见 [A23](23-repo-gates-ts-coverage-and-ci-sharding.md)。

| 入口文件 | LF |
| --- | ---: |
| `plugins/ledger/src/ui/Budgets.tsx` | 491 |
| `plugins/ledger/src/ui/Records.tsx` | 810 |
| `plugins/ledger/src/ui/ledger.css` | 377 |
| `plugins/mail/src/engine/message-cache.ts` | 889 |
| `plugins/mail/src/ui/MailComposer.tsx` | 897 |
| `plugins/mail/src/ui/MailModule.tsx` | 32 |
| `plugins/mail/src/ui/mail.css` | 6 |
| `plugins/safe/src/ui/PersonalWorkspace.tsx` | 923 |

## 2026-12-27 · Windows 安装身份和停用恢复

`d6dcebef4` 将卸载和擦除绑定到安装实例、包版本和内容摘要。重装同一包会有新的实例标识。撤授权与重新信任沿用当前标识，迟到的确认不能删除替换后的数据。结果不明先收起确认并重读。形成该提交的工作区用 Vitest 跑 `external-plugins` 34 过 1 条件跳过、`plugin-center` 23/23。定向 `keepalive-business`、`system-motion`、CLI 分别 6、1、1 项通过，另有 74、22、17 项未选。`plugin-startup` 首跑 HomeCLI 初始化超时，5/6，保持时限重跑 6/6。

快捷菜单首败发生在权限发现前，暂时只有 2 项，菜单关闭后再有 3 项。`b5cfac191` 先等启停控件可操作、各项重新可用，保留菜单内容变化即关闭的产品行为。`dashboard-quick` 4/4。在干净检出 `68b364e8d` 独立桌面运行 `plugin-center-layout.spec.ts` 的插件选择，`shell.spec.ts` 的安装保留数据、同版本换包拒绝旧擦除、P04、P42，以及 `automation-registration.spec.ts` 真实到期交付，6 过 0 失败 0 跳过。另跑 `ui09-touch-targets.spec.ts` 的 Electron 1280px 粗指针和邮件分隔条，2/2。

原票：[同名任务](../tasks/21-daily-plugins-mail-ledger-safe-plugins-center.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation missing（非当前已通过）。原要求：Mail/Ledger/Safe/PluginCenter 统一布局和状态、去轮询、4大文件拆解。
- 当前具体收口：后续 eventful Mail 观察候选不在 f542 旧报告范围。A04/A05/A08历史各有独立原行为，不替代本票 Mail/Ledger/Safe/Plugins Center 全体视觉、规模与生命周期。冻结联合无本票专有真实验证。

## 实际来源与分支边界
- 实际本机 remote-tracking fix/a21-eventful-mail-observation-20261225 → [7ef0907f15a07c8174f6197a18d290400fd451f4](https://github.com/NAMEWTA/huhu/commit/7ef0907f15a07c8174f6197a18d290400fd451f4)；tree 978cae1ddba8a2b4a4a42916102f019e68afc3d1；Git原始父链顺序 69b183070c6d216ec62d0ed15e517aa28c56bba2；非 f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [7ef0907f15a0](https://github.com/NAMEWTA/huhu/commit/7ef0907f15a07c8174f6197a18d290400fd451f4) 的普通测试登记：tests/e2e/workflows/mail.spec.ts；登记不代表执行。

## 已执行与未执行的真实入口
- #483 无本票独立真实阶段；其它票 scoped pass 不能补齐本票。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：原 Mail、Ledger、Safe、插件中心普通入口与单测。
- 原后续缺口（历史记录，不替代已知新事实）：独立按插件拆解、不跨A19/20；普通同SHA组合；已有邮件原收据仅作回归对照。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-26 · Windows 实机与边界复验

部分。邮件两处分栏、断网重试和响应丢失、保险箱锁定时模块调用及撤销已有定向复验。待最终同版与跨页。 见Windows 回执。

## 2026-12-27 · Windows 回程、SSH 与 Git 复验

部分。邮件快捷键、可见 60 秒无轮询和外部插件重新信任通过。插件权限定位首败后在活动面板复验通过。保险箱锁定时模块调用及撤销已有回执。待同版跨页。 本机分轮实录。

## 2026-12-27 · 09:45 凭据迁移、派遣与界面验收

设备目录不可用仍可使用库内持久凭据。独立复核发现无回执库时报可用却不能开始授权，邮件 OAuth修复后 3/3。

## 2026-12-27 · 11:07 原生标题栏、崩溃恢复和检索停放

分文件单测插件中心 20 过，邮件 27 过，账本 29 过，保险箱 101 过。插件中心另核对回执丢失、版本和工具开放、外部包摘要与启动重试及MCP 停用与入口。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

报表与图表 5+8 通过。邮件列表按事件刷新，MailPresentation 使用绝对时间。mail-observation 的 30 秒时钟只会在日期窗口发生变化时改变范围，不循环刷新邮件。未将绝对时间报为相对时间。

## 2026-12-27 · 13:29 历史授权、附件重试和解包字节

Mail 保存与观察覆盖三个快捷键和健康时不轮询，内搜、安全表格、余额动效与保险箱配合金额精度、Safe 组件边界回读。专项补验覆盖日期窗口与图表 memo。邮件显示绝对时间，30 秒仅核对日期边界。余额按现有动效规范小幅位移，未引入滚轮动画。保留原全量门槛。

## 2026-12-27 · 17:48 · 文件树抽屉菜单、界面职责和手册

共享职责检查和Windows 工作台已覆盖插件中心、账本输入与保险箱锁梁。保险箱两项定向单测，仍须全量验收。

## 2026-12-27 · 19:13 · 已切至独立检出，目录提交时机与分片前提复验

原推送检查与本机修正。Mail 向导、MCP 来源和策略目录共 41/41。

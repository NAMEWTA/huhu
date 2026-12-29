# A04 邮件富文本双轨发信、大信占位按需拉取与 K06 未知发信回查验收报告

## 2026-12-29 · 窄屏邮箱的时间范围

`f1bb10b0f`，独立桌面，H5 390，使用测试库和本机回环 IMAP，未启用 SMTP。`w617-ux12` 切换域名自动检测提供商通过。保存邮箱并打开、关闭邮件设置后，页面仍显示“还没有邮箱账户”，原 5000 ms 内没有找到“时间”选择器。该轮没有证实保存结果或默认范围，未在原库重发。`w618-ux12` 另起空库，沿用相同操作、同一提交和时限，核对默认全部时间、同步旧邮件、正文和返回列表焦点。未使用真实邮箱。首败原因仍未证实。

## 2026-12-28 · 随库账号写入保护

Windows 独立桌面，主检出 `3e50732e0`，本项范围附 accounts-engine.test.ts 新用例。分别运行 Vitest 的 plugins/mail/test/accounts-engine 2/2、apps/engine/test/module-credential-host 4/4、plugins/mail/test/tool-exposure 5/5、outbox-engine 的回环 IMAP 重试 1/1。末项按标题筛掉 20 项。首次建立保护材料失败时没有创建账号，原设置可重试。只读资料库保存被拒，写入侧重读定义与原凭据均不变。覆盖独立保险箱锁定、恢复后认证、设备目录不可用、暂时无法读取随库密钥、不暴露秘密编辑工具。未使用真实邮箱。

- **原票**：[04-mail-richtext-oversized-and-outbox-recovery.md](../tasks/04-mail-richtext-oversized-and-outbox-recovery.md)
- **分支与提交链**：
  - 实施分支 `feat/a04-mail-richtext`（父分支 `feat/workbench-delivery-integration` 基线 `4c4800fe99c692d84eb3a25a090021156e1dc6cb`）：`916f304046933e7d89ddba2380c0ab4cf09423e4`（首版交付）→ `2fdeab776b9d44b6c3f6098530c98a9f0ff5c82d`（首审 6 项返修）→ 终提交 `db49a893fa582a051fdae28d416afa2f0f7ef360`（M2 原文多发件人唯一性修复）
  - 整合双亲合并提交：`2c4dc2cedd47b2c9cb6d9ca82797b68fe67fd74e`（`parents = be6249b42 db49a893f`，验证树 `b7db7855275a90f886f867d5c82d30e5a3a486e5`）
- **实施与独立审查回执**：
  - 实施（`t1gp` / `gpt-6.3-astra` `xhigh`）：[report04.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gp/report04.md) · [report05.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gp/report05.md) · [report06.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gp/report06.md)
  - 独立审查（`t1gm` / `gpt-6.3-astra` `high`）：首审 [report04.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gm/report04.md)（`REQUEST_CHANGES`：B1 Blocker + M1–M4 Major + T1 Minor）→ 二审 [report05.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gm/report05.md)（`REQUEST_CHANGES`：5 项关闭，仅余 M2 原文多发件人反例）→ 终审 [report06.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gm/report06.md)（**`APPROVE`**，15 组独立内存反例全部通过，0 新问题）
- **平台与环境**：Windows 11 x64，Node `v24.21.0`，pnpm `12.10.1`，Vitest `3.2.7`，空闲 RAM `34.0+ GiB`。

## 交付与实测结果

1. **B1 富文本安全 HTML + 可读纯文本双轨发信**：
   - `plugins/mail/src/engine/draft-content.ts` 从冻结草稿一次生成白名单转义安全 HTML（协议限 `http`/`https`/`mailto`，忽略外图与任意属性，禁用本地文件与外网读取）及保留自定义 `href` 的可读纯文本；`Message-ID` 使用发件人邮箱域名。
   - 保持 `smtp.ts` 信封 Bcc 与 `graph-send.ts` MIME Bcc 各自语义及附件/回复线程头；`outbox.ts` / `outbox-storage.ts` 在落盘与传输前统一按 `2,097,152` UTF-16 码元上限及 `parseOutboxRecord` 校验，阻断超长 URL 百分号编码或 HTML 实体膨胀破坏发件箱（超限拒单零残留，后续正常草稿不受阻）。
2. **B2 >2 MiB 大信占位按需拉取与跨账号/自发自收归组**：
   - `imap-message.ts` / `message-cache.ts` 对未缓存或尺寸变化的 >2 MiB 大信保存公开摘要与 `pendingBytes` 占位；本地读返回 `download-required`；新增仅工作台可用、禁止外授（`exposable: false`）的 `mail.messages.downloadSource` 按需串行抓取并校验账号版本、UIDVALIDITY、UID、删除标志与字节数；满窗 200 封按实际窗口序号补缺回扫（每页 25 封），旧 UID 受水位限制不误报新到通知；18 MiB 正文预算仅回收可重抓正文，不删草稿与发件事实。
   - `conversations.ts` / `public-mail.ts` / `mail-copies.ts` 修复自发自收与本机跨账号公开往来归组：仅在原始 `From` 头与原始邮箱数量严格唯一且校验通过、匹配原 `Message-ID` 与本机收件受理关系时沿用已受理公开参与者（不带出未受理外部联系人，不破坏多发件人同 ID 独立归组，不泄漏密送）；无有效公开地址大信在下载前后与刷新后均沿用所属账号兜底可见。
3. **K06 未知发信状态回查、离开守卫与游离文件归位**：
   - `plugins/mail/src/ui/outbox-recovery.ts` / `MailComposer.tsx` / `MailModule.tsx` 在断网、`TIMEOUT` 或缺 `operationId` 时按 `(vaultId, draftId, revision)` 持久保留未决标记（不含正文/地址/回执），不向普通能力传 `intentKey`；关闭重开在列表失败/为空/过期下仍禁发与禁建定时计划（`MailDraftPlans`），按原版本经 `mail.outbox.list` → `mail.outbox.status` 复核身份并区分 `committed`、`partial`（仅列未达地址）、明确未投递与仍未知；卸载/切库取消并丢弃晚到响应。
   - 离开守卫在草稿保存前后核对分栏宽度保存与取消信号，取消时保留草稿与栏宽；两处错域反馈修正为 `useWorkbenchFeedback("mail")`。
   - 6 个游离根文件零兼容迁入 `plugins/mail/src/shared/`（`desktop-attachments.ts`、`mail-ai.ts`、`mail-calendar.ts`、`mail-folder-visibility.ts`、`mail-html-tree.ts`、`mail-subset-limit.ts`），`plugins/mail/src/` 根下仅保留 `engine/`、`shared/`、`ui/`。
4. **验证结果与待办边界**：
   - 实施者定向单测累计：首版 9 文件 **69/69 通过**；首审返修 5 文件 **43/43 通过** + 16 文件定向 Oxlint 通过；M2 外科修复 3 文件 **14/14 通过** + 2 文件定向 Oxlint 通过（0 失败，0 跳过；备注：`tool-exposure.test.ts` 与 `outbox-engine.test.ts` 在 Windows 深层临时路径曾遇 SSH 凭据存储/测试密钥清理失败，使用短临时目录 `D:\tmp` + `GIT_CEILING_DIRECTORIES` 后全绿）。
   - Lead 整合树 `wt-integration` @ `2c4dc2ced` 实跑核验：`node scripts/check-lint-rules.mjs`（91/91 + 规则删除反证通过）、`node scripts/check-css-classes.mjs`（1,738 类 / 55 例外通过）、`node scripts/check-css-duplicates.mjs`（27/27 通过）。
   - 新增 2 条 Playwright E2E 用例留待 Lead 在 Wave 1 组级门禁与 A24 串行执行：
     - `tests/e2e/workflows/mail.spec.ts`：`富文本发信已受理但响应丢失时保留草稿，按原版本回查且只投递一次`
     - `tests/e2e/workflows/mail.spec.ts`：`IMAP 大信仅缓存摘要，断网保留占位并可重试下载完整正文`

## 原实施分支结论

A04 全部交付与三轮独立审查闭环（终审 `APPROVE`），已双亲合入 `feat/workbench-delivery-integration`（`2c4dc2ced`），**验收通过**。

### Windows 整合复核 · 2026-12-23

首批 `wave1-e2e/a04-a10-mail.out.log` 运行 24 条，7 成功，17 失败。7 条缺少浏览器，在已有 Playwright 浏览器位置上以 `fix-mail-graph-web.out.log` 单独重跑 7/7，含原版本发信回查、Graph 停用与恢复。其余 10 条中 8 条在桌面创建 IMAP 账户时 `mail.accounts.save` 未返回成功，另 2 条等界面关闭失败。原实施分支的通过记录不能替代整合版验收。
12:42–12:45 在 `a9b99ddd4336aa48c5e1a9257b77fdc0a808abcb`（仅另有本批资料）重建版用 Win32 独立桌面、单 worker，在 `tests/e2e/workflows/mail.spec.ts` 中按 10 个用例前缀定向复跑，0 成功、10 失败、0 跳过。8 条在 `mail.accounts.save` 返回失败，2 条弹窗未关闭，后者的 error-context 均提示保存失败、检查本机凭据存储。完整选择器、输出、上下文均保留在主检出总编排临时目录 w1-mail-ten-01.json 和本批 A 临时目录 w1-mail-ten-01。尚未验证保存后的行为。引擎 account-setup.ts 的兜底消息会覆盖多种异常，不能由消息推断具体配额。需隔离核对测试适配器，并在干净 Windows 验证这些场景。
12:45:49 单槽、同一 Win32 独立桌面启动器和整合构建依赖，在仅有文档增量的 `5f879b47e` 以 `mail-local-storage-check.cjs` 核对引擎使用的 @napi-rs/keyring Entry。新建独立随机测试服务名，仅检查全新标记位并尝试写入 32 B 公开测试数据。初始空位检查通过，单次创建失败，返回 GenericFailure、Windows error code 8。未读写已有用户条目，没有成功写入的测试项。原件 `w1-mail-storage-01/out.log`。确认本机同接口存在写入失败，不把错误码或条目数当作配额证明。等待隔离的正常宿主或 Windows CI 原生用例，不下调断言。
## 2026-12-24 17:41 真实 Windows 复验（同产品范围，W1仍开）

[官方复验 attempt2](https://github.com/NAMEWTA/huhu/actions/runs/51554529426/attempts/2) source619、QA da500，Windows native 完整 mail.spec 22/24、0 skip。行1451分栏权限/离场保存/迟到读取8881ms失败，行1674草稿保存失败/重试/原草稿33809ms失败；原认证/投递等22项真实过，旧0/10不算当前。公开报告无原始断言或敏感内容，不能猜根因、需要同真实宿主查证两条。见[总交接](../../2026-12-22-workbench-delivery-program/handoff.md)。

## 2026-12-24 18:24 UTC+8 · A04 已知 native 首败牵引的局部回执/迟到编辑修复

原 Windows 非发行候选源 `619869305d915367dc2c1cf361bfcbd86b486d09`，[CI 51554529426 attempt 2](https://github.com/NAMEWTA/huhu/actions/runs/51554529426) 原完整 mail.spec.ts 22/24，失败真实 1451 邮件分栏（迟到设置、离开等两笔写）和 1674 草稿失败保留、重试离开后继续编辑。同一候选 package 58/58、operations 98/98、S1 pipe 1/1；不是 A04 或组合通过。Linux 原候选 45/45 亦不适用于最终 SHA。恢复时优先复验真实原两旅程，不能只用源码 jsdom 代替。

- `fix/a04-mail-lifecycle-guards` 在 QA 原 `b15b52830` 上独立主题、吸收远端 QA `7eb0d39973a33c21c51992a94bc55fb08242ca95`。原 `03e7fbe66` 真实共享设置查询两个观察者 coalesce 同一在途物理读（仍证实原读未完成、两次独立真实写和最后持久宽度），更正 E2E 物理调用假设不删原权限/离场/迟到状态断言。`7716dd7d1` 原 Activity/错 owner 7 首败21过，`b5977a497` V3 限定 guard 的最终身份复核，原 pane 与 store 14+15 回归通过；工作台 ES2023 fixture 延迟 Promise `aab9ba7a4` 纠正新增测试的真实 TS2550，未调编译目标。
- 附件原测试 `393037ccf` 真实 7/16 fail、9 pass：立即撤权后原请求体前没有持久 handle，正常中断 POST 未知被误取消，sessionStorage 不能写仍发 POST。实现 `b52eb91ac` 前置同标签原请求标识、旧 session 即时失权、匹配原 receipt 后处理、未知无盲重传或发送、不能写零 POST、只取消未使用申请，成功清除存储时也释放内存记录，不把 POST 后未知称作已取消。原完整附件 16/16、原 Web logout 38/38、Mail 严格类型通过。sessionStorage 不证明跨关窗持久性。
- tests-only `29c989249` 首跑8红，其中 geometry 6项及 discard 1项当时是 fixture 路径错误（jsdom Range 无 getClientRects、确认请求时序超时），保留首败但不能当产品红。纯测试 `de431b6ba` 补几何/恢复 descriptor、实际确认 dialog 和 bounded 原 POST 观察，复跑在未含 V4 产品时真实8业务 fail/14旧 pass、无未捕获异常：四 reason 对旧快照收到真实回执仍允许离场、原确认发送时吞后到编辑关闭、实际 LRU protection 缺、原 durable unknown 不能 idle 停靠、原稿已确认删除时关闭丢新正文。`5a37c4131` 显式等实际回查按钮 idle 后单独仍真实 1 fail/21 名称筛选未运行。没有绕过真实编辑/提交路径。
- V4 首复验四正式文件 90/91，唯一真实产品首败 LRU React Activity 隐藏后 Tiptap 销毁并从最初正文重建，新编辑内容未恢复。修正为本地已接受真实正文快照（不伪造 DOM），同完整 pane 22/22。首复验同时发现原 Web test 模拟 URL 提前卸载导致延迟真实 revoke 未捕获异常；独立 tests `0d04d96ed` 保留原全量、等真实 revoke 次数与 URL 后才清测试环境，不改生产。最终同产品源 `5e513a7f1583aae0deee5ba354b7a3c3ca37e1df`：`pane-save` 22、`composer-attachments` 16、`web-logout` 38、`ui-store` 15，91/91、0跳过、无未捕获异常。包括真实 paste/input/真实已提交服务器回执（合成 fixture），不等同真实平台 IME。
- `pnpm exec vitest run --project @huhu/plugin-mail` 真 176/180（24文件，21通过/3失败），`ai-settings-engine`、`ai-selection-engine`、`tool-exposure` CLI/HTTP MCP 四网络能力失败，实际原因包括连接 AI 服务。只逆向本批自有四文件 V4 patch（恢复后 SHA256 `747c05ee695eb05f0079dcbfb66d3786e8d55796e9a729385ec66ec7c9d3b3b2` 逐字节一致），在相同旧产品真实运行三原失败文件 4fail/3pass；环境实际 NODE_USE_ENV_PROXY=1，但不改网络传输或 mock 判绿，不能据此证明完整套件。待合格 native CI 原三文件和原全套。
- 同源严格 `pnpm --filter @huhu/plugin-mail --filter @huhu/workbench-app --workspace-concurrency=1 --no-bail run typecheck` 双包 exit0（84s）；`pnpm lint` 全量、`pnpm format:check` 2303 文件、`pnpm knip`、git diff--check 均真实通过。此仅 A04 本地 settlement 子阶段，独立保全开发分支；另一个已知边界为 global exit 多参与者先过者在后参与者等待期间有真实新编辑，需要共同 actuation 许可的纯最终 current 复核、真实宿主窗口过程和原 Vault switch 的独立回归，未宣称整个 A04 完成。待 final 合入、真实 Windows 原两旅程、原 IME、同产品提交 A24 和整体 E2/Wave。


## 2026-12-24 18:46 UTC+8 · 全局离场纯许可与确切 QA 组合

`fix/a04-global-exit-current` 直接父 A04 `775f1f0bf9b5cc8754b9483ebe514ba39bcfac9e`。tests-only `dd933544e` 三原文件6失败32通过：真实 Mail 后续参与者等待时旧批准仍返回true、全局等待与重新登记旧回调、实际 flusher 缺原许可、真实 Vault 备份等待后错误调用宿主、实际文档保存后没有拒绝失效。`05c1e36fbbd945da5616ea7e48596dfe19c5ab9c` 每实际参与者只执行一次、后续纯 current 许可，不重放原保存/确认/丢弃、窗口 inert 前后与真实 Vault open/close 前再判断；原六套123/123，新增 fixture act 调整后 pane23/23无警告，Desktop/Workbench/Mail严格99s及全 lint/format/knip 通过。

独审发现确切 scope 同名重绑或解绑后旧许可仍有效，tests `c8bead7b4` 真3失败7过，`b579211eb6cade155e530ecdd901f92796a536c1` 私有真实 scope 对象捕获、同key重绑也不能复活且不改变允许已完成参与者注销的语义；原exit+Vault18/18。独审又发现 native/title 原生选择器跨实际新 EngineSession 后可触发当前新范围参与者，及 Home 布局在另一参与者等待时新草稿漏保护；`63f8f6ebd` 四种 picker 同/异 Vault + 两真实 Home 界面 6首败/98通过，`87f05b5081e225fcea1613c0f85670ada1e4cf3d` exact shell+scope owner，`d51487d6f7643f602b5a89e7f1cf8aa4ee1c2bbd` 真实 Home layout current，候选五原文件145/145，严格四包138s通过。全 lint 首败仅测试 Set 冗余拷贝，`4c9c83556` 直接真实 listener 迭代，原 shell36/36复验和全 lint/format/knip 通过。

按 dev-worktree 实际独立积分检出，唯一冲突 `packages/workbench/test/app-shell-motion.test.tsx` 是双方末尾追加的真测试，明确保留 A04 四picker和A13四槽抛错；同卷设备一致，真实8.85 GiB/15.65 GiB起步，冻结离线 hardlink install 27 workspace，pnpm12.10.1，2.9s exit0，未改锁。组合树 `6c81583d31d20ae5e4d5c449a66f3b06c9e1da12`：9原文件 shell37/web-location22/exit10/Vault8/store15/keepalive-business68/pane23/attachments16/Web logout38，237/237、0失败、0跳过、无未捕获异常；生产 build18s、CSS A/B/C0。清洁类型首跑真实 vendor cordis/cosmokit 源码错误，因为未生成 exports 指向的声明；根 typecheck 明确先 `pnpm --workspace-concurrency=1 --filter './vendor/*' run build:types`，按同实际命令（3 vendor）完成后 strict Desktop/Workbench/Workbench-app 93s exit0，不改 vendor、TS 选项或忽略；全 lint、format 2303文件、knip exit0。实际 staged tree 逐次同一。

双亲最新 scope `b86983cd3a4995afb356e19c84ccde1690c8c8b9` = d51487d6 + 旧QA d6b8142e；子叶→直接A04 `684dd41d947ceefb0c5e5488801960f2898c2878` = 775f1f0b + b86983cd，开发保全 `c5a28890949248b1041a5c0bfd44ad3568b2f12f` 已非强推实际远端回读/该head Actions[]（不是CI绿）；直接A04→QA 产品 `523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c` = d6b8142e + c5a28890，各父检出只 fast-forward 到实际验证双亲对象，各树完全相同；以实际新 product SHA 再 `pnpm build` exit0、CSS A/B/C0、build-info commit **523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c**、原版本0.0.23（未升版）。

未通过原 Windows 22/24 的两真旅程仍必须按该固定 product 的 workflow-only 新 Windows QA（先两条完整原名/source line，再原24，原全 Mail project，原 session-flush 35）实测。之前原 Dot 四AI/CLI/MCP网络红保留。其它模块未登记业务current、主进程多窗口最终actuation/停Engine边界、真实IME/native三平台不能由Mail/global容器或合成界面等价；待 A13/A20 等归属逐票与 A24 同源真实检查。不签收 A04 整票，不推主线。


## 2026-12-25 09:14 UTC+8 · Windows原native v2 实测（未签收）

原产品 `523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c`，新exact候选 `4826027886bee204ea8be8c355621aee7024f9a0` 唯一父为该产品、只变3授权CI/guard路径。[CI 51570193849](https://github.com/NAMEWTA/huhu/actions/runs/51570193849) (Windows [job159386735957](https://github.com/NAMEWTA/huhu/actions/runs/51570193849/job/159386735957)) 实际失败；资源准入、install/build/Chromium、两个原A04定向 Windows 首败见证2/2、完整Mail项目24文件均通过，完整原生Mail旅程和完整session-flush均实际exit1；其余4job skipped。官方原脱敏[artifact17762591325](https://github.com/NAMEWTA/huhu/actions/runs/51570193849/artifacts/17762591325)，65,178B，SHA256 `2238fbd56622f47b875785d4324ccbd8f13ae51da39245b548fe1fddb243cf16`，2027-01-07 11:08:41 UTC期满。阶段结果真实核，逐case数/失败名称仍待原artifact内容验证，不按推测写数。旧v1 [51569180500](https://github.com/NAMEWTA/huhu/actions/runs/51569180500)因额外vendor超scope取消且Win旧PS context guard拒新ref，未跑任何原生真实见证。恢复先取并核官方summary/cases，不重触旧run。当前 scoped 本地组合237/237与build不等于native整体/A24通过。

## 2026-12-25 09:18 UTC+8 · #446 原case真实回读补证

原产品 `523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c`；CI `4826027886bee204ea8be8c355621aee7024f9a0`（[run51570193849/job159386735957](https://github.com/NAMEWTA/huhu/actions/runs/51570193849/job/159386735957)）。原两定向见证2/2；Mail Vitest精确24文件181/181，0skip/todo。完整native Mail23/24，唯一失败 `tests/e2e/workflows/mail.spec.ts:1805`「窄屏 Web 工作台流式上传 9 MiB 邮件附件，重开草稿验证哈希并可取消」，13,571ms；session-flush33/35，原224、293两条组合输入恢复用例失败；均0skip/todo。实际 [官方artifact原字节与SHA、结构化case及接续说明](../../2026-12-22-workbench-delivery-program/handoff.md)。不能将局部通过作整票通过；三个原失败均需真实复现、修复、全量同候选复验。

## 2026-12-26 · Windows 实机与故障复核

Windows 独立桌面，e67894e5a 双端产物加 686fd6eaf 测试。原三条均在清退时失败。关掉 Playwright 的 Electron 实例后，取 process() 已不能回读原句柄。51dca1675 增加三项反例，d725ea34e 在首次取窗口前绑定本次启动的子进程，同时保留 Linux 独立进程树检查。eef63659a 构建后 restartable-lifecycle 12/12。五项实机 通过 3 项。双夹具停放重开、草稿离场失败与重试、Web 9 MiB 流式上传哈希和取消通过。邮件分栏的跨重开与迟到读取仍在 mail.accounts.save 失败。脱敏探针只记录 INTERNAL 与凭据类别。

本机接口复核 独立桌面用桌面依赖 @napi-rs/keyring 2.1.2 在全新随机命名的测试项写 32 个公开固定字节，写前空位确认、写时 GenericFailure / Win32 8、写后仍为空。没有读取或清除已有凭据，未据此推断配额。恢复条件为本机受控的系统凭据存取、删除均成功，重做两项及整套真实验证。历史其他机器或 CI 通过不能替代。

## 2026-12-26 · Windows 整合版 62aff085f

Windows 独立桌面第三轮复查。2026-12-26 21:45 全新合成目标初查为空，使用桌面实际 @napi-rs/keyring 写入 32 字节时仍返回 GenericFailure、Win32 8，随后原位核实为空。未读取或清退其他凭据。不能据此判断具体系统原因。恢复条件为同一隔离方法可成功创建、读回与删除，再重跑邮件两条分栏及依赖凭据的 UI09。

## 2026-12-26 · 凭据存储、计划与 Windows 独立桌面复核

整合线 c4bf15152 的定向回读 中，邮件保存及恢复 2/2，账号 22/22，AI 1/1。草稿清理用了已关闭的写入器，普通分享两组断言用到了已改名的变量，均待修正后复验。

## 2026-12-26 · Windows 实机与边界复验

定向通过。f02392ae8 两处分栏、K06 原版本回查与大信断网重试 4/4。UI09 两个 H5 窄宽、Web 和 Electron 4/4。已解除 mail.accounts.save 对系统凭据的依赖。 见实机。

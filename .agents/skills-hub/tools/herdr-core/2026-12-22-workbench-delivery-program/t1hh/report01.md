# t1hh · W1 A05 第三轮前故障诊断

**三条反例在指定提交上均可达，建议返修。以下是源码推演，三条均未实测。** 最可能的共同根因在 `plugins/safe/src/ui/useSafeStatus.ts`。端点共享的锁定状态能遮住旧视图，却没有分别记录等待中的手动命令、回执对应的代次和写入结果是否确定。

Windows 主检出，已核 `git status --short --branch`、`HC_TERMINAL_ID=t1hh`、`hc get`、`topic.md` 和 `manifest.tsv` 的 `task01.md active`。主线起查为 `main@a00bde66f`，已有协调资料改动。用 `git show`、`git grep` 对照 `temp/skills-hub/worktree/wt-integration` 的 `feat/workbench-delivery-integration@a9b99ddd4336aa48c5e1a9257b77fdc0a808abcb`，排除工作区差异。依据 A05 票第 6、8、13、15、21 行及 Change A `spec.md:17,31`。已离线执行 Modern Web Guidance 的 search 和 retrieve。

## 调用和权限

- `plugins/safe/huhu-plugin.json:16,21` 声明命令和能力。工作台按插件运行状态过滤贡献，命令面板关闭后调用 `ui/index.tsx:15–16`。在主页也能执行。命令和视图各有一个客户端，共享同一 endpoint 对象，故共用锁定状态。见 `packages/workbench-app/src/workbench.tsx:113–118,280–285,478`、`builtin-ui-registry.ts:241,283–288`、`packages/workbench/src/command-palette/CommandPalette.tsx:193–198,281–289,365–374` 及 `engine-client/react.tsx:44`。
- 下文用 I、G 表示原保险箱实例和代次。工作台传 `session={instanceId:I,generation:G}`。手动锁省略 `reason`，仅离场传 `"leave"`。锁是 `admin`，回执仅含 `locked,generation`，实例须由原请求绑定。工作台不靠工具开放授权。外部调用仍须开放、主体证明和访问复核，保留 reveal 前后检查。见 `plugins/safe/src/engine/index.ts:72–85,114–123,193–209,220–242,255,261–279`。
- **未知写入只核实，不重发。** `engine-client/client.ts:191–214` 的 `write:true` 会生成幂等键，但 `packages/kernel/src/dispatcher.ts:59,272–282,751–778` 对该 admin 能力直接执行，不提供持久意图回执。仅用原端点、原主体调用 `safe.status({})`，本地核对原请求、I、G。当前锁态不能证明某笔写成功、拒收或跳过。不得换键、复用原键重发或改用新代补写。

## 三条时序及最小修正

### 1. 高 · 离场待决时丢失手动命令

已解锁 G 离场，先卸载再发离场锁。让请求停在引擎收到前。此时在主页发全局命令，或快返等待时发令，均无登记视图，`pending` 直接返回。另一客户端在 G 关闭离场策略不换代。放行后引擎按新策略回 `{locked:false,generation:G}`，没有锁事件。本地解除等待，个人页可用，手动写共零次。见 `SafeModule.tsx:65–85,98`、`useSafeStatus.ts:85–95,120–123,143–153,193–220`、`engine/safe.ts:250–263,333–348`。

在原离场请求上合并记录一次明确手动意图。仅原请求明确同代跳过，且命令客户端、插件、I 和 G 仍有效、核实仍未锁时，保持遮挡并直接转入一次手动锁。中间勿发布空状态。已锁、换实例、换代或结果未知均不补写。没有手动意图时保留原跳过行为。

### 2. 高 · 已重新解锁仍弹出旧锁成功

引擎处理手动锁 G，先发布 G+1 锁事件，再返回 HTTP 结果。只延迟响应，事件与状态先到，G+1 已越过 G 的遮挡。用户正常解锁，状态到 G+2。此时放回 G+1 成功回执，`finish` 仅检查发布归属，刷新仍会执行，外层仅看客户端相同就提示“保险箱已锁定”。**引擎与个人页仍为已解锁，错误在通知。** 见 `engine/safe.ts:206–215,333–355`、`engine-client/react.tsx:68–77`、`query.ts:198–209`、`useSafeStatus.ts:104–107,125–127,156–162,184–199`、`packages/ui/src/components/feedback.tsx:120–128`。

让请求标识跨阶段保持稳定。发布、刷新和通知前都核对请求归属、当前连接、实例及已观察到的最新代次。成功按实际回执代次比较，G+1 同次回补保留新输入和正常反馈。G+2、替换请求或实例变更后丢弃旧成功及失败提示。不能只看待决对象是否仍在，解锁本身不会替换它。

### 3. 中 · 未知写后同代已锁仍卡在重读

已锁页或空库初设 G 前读成功，锁写送达前断流。引擎仍在 G，客户端只知结果未知。`read` 同时表示已成功待回补和未知。即使新读多次返回 I、G、`locked:true`，等代仍命中 `invalidates`，同端点重进也不挂表单。见 `useSafeStatus.ts:35–43,125–134,172–175,189–206`、`SafeModule.tsx:140–176`。另有同一恢复缺口，视图卸载会移除 `recovering`，全局命令直读到 G+1 后可能绕过第 86 行再写。

分开记录已知成功和未知。把只读恢复绑定到原请求，覆盖无视图、设置页及主模块。仅原先已锁且未知，在写失败后发起的新读成功确认同 I、同 G、已锁且未损坏时，允许重建空表单并重置确认。保留原写未知的记录。缓存、失效调用返回、旧读或同代未锁都不能解除保护。已确认成功须等回执代次追平。迟到真实锁仍清敏。

## 可判别的复验（未运行）

产品修正集中在 `useSafeStatus.ts`，按需让 `SafeModule.tsx:143`、`SafeSettingsPage.tsx:28–39` 共用只读恢复。沿用引擎契约。单测用 `plugins/safe/test/personal-workspace.test.tsx`，每例独立 endpoint，例内两客户端共享它。Lead 在 `tests/e2e/workflows/safe-tags.spec.ts` 用真实命令面板和独立状态回读。

| 场景 | 单测停点与断言 | E2E 停点与断言 |
| --- | --- | --- |
| 离场与手动 | 扩展 604、677 行，挂起离场，连续发令。明确跳过时恰好先离场后手动，均带原 I、G。手动完成前不挂个人页。已锁、未知、切实例均无第二写。 | 复用 689–746、799 行，在放行前发令并切换策略。策略开只写一次，关时写两次，终态均锁于 G+1。保留无手动时跳过后 G 可用和离场当帧清敏。 |
| 迟到反馈 | 扩展 1199、1350 行，延迟回执，先事件再回补，再实际提交解锁到 G+2。监听反馈，旧成功和失败均零次。用停在 G+1 的正常成功作阳性对照。 | 用 `route.fetch()` 先完成真实锁，等个人页可用且独立读证实 G+2 后再 `fulfill`。记录通知直到响应处理后，断言无过期提示、无重锁。 |
| 同代恢复 | 扩展 1516、1546 行，两类表单均测。旧读、读失败保持遮挡，新读同代已锁恢复空框，重进可用。迟到 G+1 清新稿一次，重复回补不再清。 | 在 810 行场景改拦锁写，转发前中止。先阻断回读，再放行同代成功读。核对空值、未勾选和重新输入后可手动提交。另测已送达丢回执、离页再发令只读 G+1。两支原锁均仅一次。 |

已对照 [首修](../t1h1/report03.md)、[首审](../t1gy/report05.md)、[二修](../t1h1/report04.md) 和 [二审](../t1hd/report02.md)。保留 `4dbcffb49` 的首次及重复锁定清敏、`a9b99ddd4` 的初设和前读失败处理、状态追平前禁提交、错密留值、改密回读与旧详情中止。二修记录单测 58/58。Lead 的 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/w1-f123-e2e-01/out.log:6–10` 记载 Safe 5/5 通过，未覆盖上表新增交错。本轮仅只读诊断，未派发、联网、运行验证或启动服务，仅写本回执。

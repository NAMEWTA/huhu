# A05 前读与跨卸载锁事件 · t1hd 独立复审

**REQUEST_CHANGES。两条原反例静态关闭。另有 1 项 Major，未确认锁写期间，跨卸载保留的事件代次可能使重复全局命令再写一次。** 需要用户再次发令，未发现自动重放或明文泄露。以下交错依据源码推演，未实跑。

| 审查轴 | 裁定 |
| --- | --- |
| 规格 | 请求修改。主页前读快返与单独他端事件均有首帧保护。未知写只读核对的约束在两条路径组合时仍可失效。 |
| 项目规范 | 请求修改。同一问题涉及根 AGENTS 的未知写处理和保留既有能力。未发现其他独立阻断、接口或权限变更、兼容层及原断言删减。 |

## Major · 已收锁事件，状态尚未追平，重进后再次发令会多写一代

U 为 `plugins/safe/src/ui/useSafeStatus.ts`，M、S 为同目录 `SafeModule.tsx`、`SafeSettingsPage.tsx`。T 为 `plugins/safe/test/personal-workspace.test.tsx`，E 为 `tests/e2e/workflows/safe-tags.spec.ts`。I/G 表示原实例和代次。下列行号指目标提交，另注父版处除外。

1. 在 I/G 未锁的个人页手动锁定。引擎已经锁到 G+1，HTTP 回执丢失，**先让客户端进入结果未知，再送达该次锁的 WS 事件**。保持当前端点和插件有效，让页面的状态回补失败或延后，查询仍带 G。U:209–216,250–256 留下原 G 的 read，未设 awaitGeneration。HTTP 和 WS 分开处理，`packages/workbench/src/engine-client/react.tsx:68–76` 不等查询成功才通知订阅者，`query.ts:198–209` 仅失效状态查询。
2. 挂载中收到合法 I/G+1，随后去主页再重进。U:99–114,347–379 按实例保留事件。此时 `covers(pending, st)` 为真，原未知记录仍在。但展示与登记用的是 `session = observed ?? st`，故 `covers(pending, session)` 为假。解锁表单仍禁止提交，U:383–403 却把 G+1 登记为可见已锁视图，未登记只读恢复。
3. 在页面查询仍为 G 时再发“立即锁定保险箱”。U:297–316 优先取视图，绕过 recover 和未确认写的只读分支。U:150–166 以 G+1 比较也未命中原 G，184 行用新请求覆盖原记录。让此次命令直读正常返回 I/G+1 已锁。视图已清敏撤下，U:197–222 的检查通过，发送第二笔 `safe.lock({session: {instanceId: I, generation: G+1}})`。此时没有一次页面查询追平，也没有明确拒收。问题在重复发令时的请求归属，点击“重新读取状态”本身只读。
4. `engine-client/client.ts:200–214` 为这次写另建键。`plugins/safe/src/engine/index.ts:114–123,276–279` 允许当前已锁会话手动再锁，`packages/kernel/src/dispatcher.ts:59,751–772` 对这个 admin 调用直接执行。`plugins/safe/src/engine/safe.ts:333–348` 手动再锁仍递增代次并发事件，故可到 G+2，其他页面刚输入的 G+1 新稿也可能被清掉。实际界面影响未实测。

**归因。** 父版 U:288–326 只在组件内留事件。完全卸载再进后只见 G 和原 read，进入 recovering，父版 U:237–249 再发令只刷新。新版本将事件带过卸载，也把原来限于未卸载视图的判定带到了重进路径。只将跨卸载增量列为回归。权威状态已追平后用户另行明确再锁，仍应保留。全程没有订阅者而漏收事件不在本项内。

**最小复验与修正。** 组合 T:1777–1801、1849–1898。首写抛传输错误，先确认显示重新读取，再送 G+1 事件。冻结页面 G，卸载重挂，令命令直读可返回 G+1。执行一次全局命令，断言总锁写仍为 1、无旧目录读、无过早认证。再让查询追平，另一次明确锁定应能发出第二写。桌面可组合 E:908、1010 的停点，控制事件在失败之后放行，独立读应停在 G+1。建议以原请求和页面实读代次判断是否仍处于只读恢复，事件代次继续用于首帧遮挡、清敏和表单隔离。重复命令仍须先清敏，不能借此次直读直接转写。

## 原反例与证据判别力

- **主页前读。** `packages/workbench-app/src/workbench.tsx:280–285,478`、`builtin-ui-registry.ts:241,283–288` 与 `engine-client/react.tsx:43–60` 确认命令和视图客户端共享端点。U:131–138,260–316 首次等待前登记 lookup，合并连按，保留快返观察和刷新函数。U:366–403、M:108–124,150–205、S:26–46 首次渲染即挡住个人页和设置表单。同 I/G 交给 U:143–199,218–222，先撤敏再单次无 reason 写。已见换代或换实例再卸载也不会追写，失败提示，失效客户端静默退出。离场明确同代跳过才可转手动的分支仍在 U:223–237。
- **仅他端事件。** U:99–114,353–382 校验库、载荷与实例，取同实例较高代。原 G 会话结束回调不能压低 G+1。重进未追平时无个人页，空框可输入但不可提交。同代锁态回补保留新稿，更高代可用，异实例隔离。M:195–204,364–402 与 `PersonalWorkspace.tsx:168–209,232–244` 仍清理目录、详情和在途读取。
- **测试。** T:42–47,136–171 用多订阅替身和受控查询。T:1460–1525 七例区分首帧插入、写前清敏、一次读写、换代、换实例、断开和失败。T:1849–1898 三例记录插入及目录读增量，但无本地写。E:832–960 两例经命令面板或独立 HTTP 调用，记录 DOM 插入、渲染端请求和引擎终态。E:1010–1047 在主页丢回执，缺少挂载中收到事件再重进的前提。单测和 E2E 都未覆盖上述组合。

## 核对范围与未验

Windows，先查 `git status --short --branch`，主检出 main 领先 1，已有协调资料改动。核对 t1hd、[任务](task09.md)、[topic](../topic.md)、[manifest](../manifest.tsv) 的 active 项、根 AGENTS、A05 原票第 6、8、13、21 行、[前审](report07.md)、[顾问](../t1hn/report02.md)、[实施单](../t1hk/task02.md)和[回执](../t1hk/report02.md)。依 dev-review 两轴审查，zh-modern-web-guidance 已检索敏感内容、表单、请求取消及报错，取回 accessible-error-announcement。指南 CLI 自动生成的临时输出已读完并清理。

固定检出 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-integration`。用 git merge-base、show、diff、grep 核实 `ac3a40bbceaf9460ef6bcb64ecdb75700b3c4f12..3c2a178c8ac55a0e7ced74eb0b75f715f180ec4d`，起点为唯一父提交和合并基点，目标树 `bbfaef80473eb9928fc117fc053502deba7e8d11`，仅 U、T、E 三文件 +370/−21。

只读主检出 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A05-r4/`。实施者逐次运行 `pnpm --config.verify-deps-before-run=false exec vitest run plugins/safe/test/personal-workspace.test.tsx`。01-home-red 为 79 过 5 败，02-home-event 为 84 过 3 败，03-event 为 87 过 0 败 0 跳过。日志 HEAD 均为父提交叠加工作区修改。本轮未派发、未运行验证或服务，无本人在途验证。候选版 E 中回执列明的 12 例及上述新增交错仍待 Lead 在隔离桌面串行验证。未裁定其他 A05 功能。

# t1h1 · Wave 1 跨票整合修复 F1–F3 回执

**三项反例均先复现、后修复，已分三次本地提交。** F2 原环境 55/55 通过。F1、F3 分别在临时隔离两个未用日期控件后通过 47/47、4/4。隔离已撤掉，整合树的 `react-aria` 缺件仍在。请 Lead 恢复依赖后在交付提交上复验两个文件并运行下列 E2E。当前证据不能作为原环境全绿或 Wave 1 验收结论。

## 范围与提交链

- Windows，2026-12-23（台北时间），`HC_TERMINAL_ID=t1h1`。已查 `hc ls --all`、`topic.md`、`manifest.tsv` 的 active 派单、根指令、`t1gy/report03.md`、Change A 05/09/06 票和实现。沿 `93f1da5fa..6bbeae09f` 核对引入差异与 A10 整合记录。
- 唯一产品工作树为 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-integration`，分支 `feat/workbench-delivery-integration`。起点 `cfcd785d1ff0cc11de43303d10cbc048cdc21822`，初始暂存为空。因 F1 首跑收集失败，先完成独立的 F2。
- 每次提交前检查 HEAD、分支、暂存路径和 `git diff --cached --check`。下表按实际父子顺序排列。

| 修复 | 提交 SHA | 本次写入 |
| --- | --- | --- |
| F2 | `57dc4d911d4c314cc9edcad2819923aa47443c4c` | `plugins/mcp/src/engine/index.ts`、`plugins/mcp/test/mcp-sources.test.ts` |
| F1 | `4dbcffb492c742204b0380c501bc4cd96132202f` | `plugins/safe/src/ui/SafeModule.tsx`、`plugins/safe/src/ui/useSafeStatus.ts`、`plugins/safe/test/personal-workspace.test.tsx`、`tests/e2e/workflows/safe-tags.spec.ts` |
| F3 | `7c5ec87fc553e231638c1699062bbe32bd2dfc56` | `packages/workbench/src/resources/candidates.ts`、`packages/workbench/test/resources.test.ts`、`tests/e2e/workflows/archives-tabs.spec.ts` |

## 反例、修复与保护范围

### F1　已锁状态再次锁定

同一实例上，解锁框只用实例标识作 key。已锁视图又未登记到写入前的清理队列。首次锁定后输入主密码，再次收到新锁事件时仍能看到原值，全局命令调用 `safe.lock` 时旧框也仍在。

- `useSafeStatus.ts` 将已锁视图纳入卸载确认。全局命令仍优先使用解锁中的视图会话，无该视图时读 `safe.status`，待旧视图清理后才写锁。按实例保留最新锁定事件，滞后状态不能让旧事件倒退解锁框代次。命令待决只遮断它所覆盖的会话。
- `SafeModule.tsx` 用实例和本次锁定的表单代次区分输入框。会话先失效、权威状态后到时，预留的下一代仅用于表单身份，不构造写入凭据。保留真实会话校验、认证失败输入、冷却、解锁态刷新、详情晚到防护与离场处理。
- `personal-workspace.test.tsx:1305,1343` 覆盖解锁态 60 → 事件 61 → 输入 → 状态 61 保留，事件 62 清空并禁用提交，旧 61、重复 62、回补 62 不误清新输入，单独状态 63 和更换实例再次清空。注册的全局命令在已锁 70 时写入前卸载，事件 71 后新输入跨回执和回补保留。既有同代先通知再加一、认证等待与失败、离场快返和旧详情用例均保留。
- 真实工作台 spec 在原改密流程再次执行命令面板“立即锁定保险箱”，核对同实例代次加一、空值和禁用，随后保留旧密码失败与新密码成功回读。
- 已按 Modern Web Guidance 核对密码输入、提交状态和键盘可达性，保留现有原生表单语义。

### F2　停用来源与本机许可写入交错

来源文件已提交为停用，原实现仍等 `advanceApproval` 完成才撤销运行时连接。普通 MCP HTTP 主体已经送达上游且等待回复的请求会被拖住。此处证实撤销延迟，未声称上游动作可以撤回。

- `plugins/mcp/src/engine/index.ts:464–479` 保留来源写入成功这个边界。停用后先调用 `runtime.invalidate` 和 `oauth.cancelSource`，再推进许可。启用仍先等待原许可校验及推进，再通知目录。许可失败时沿用精确版本和配置指纹判定，旧许可不能授权新版本。未改配置变更重授、公开选择、主体权限、重试或写入标识。
- `mcp-sources.test.ts:2254` 复用真实 stdio 夹具和普通 HTTP 主体，固定 `echo` 已记入上游日志且回复被挂起，再只阻塞本机许可文件写入。等待点回读来源版本与开关，检查连接已中止、旧调用及新调用均以 `source-disabled` 拒绝、监听清零。重新启用等待时目录版本未提前推进，新调用要求许可。
- 三组分别覆盖正常、停用推进失败、启用推进失败。失败后重启用仍需明确授权，两条失败路径均验证重授恢复。上游日志最后仅有原 `echo` 与恢复后独立的 `other`。既有配置改回仍需重授、已发请求结果未知保留审计 ID 且不重放的用例也通过。确定性停点在单测内完成，未改 MCP spec。

### F3　类型模板误入引用

只有类型、没有任何记录时，`.huhu/notes/archives/校样往来/index.md` 被当作可选文件。类型下的二段目录和二段文件含义不同，原判断只看段数。

- `candidates.ts:34–38` 在内部路径分支复用 `archiveSegments`。目录至少两段，文件至少三段。记录目录、正文、子目录及嵌套附件保留，模板和类型层其他文件排除，普通 `Archives/` 不受影响。共用候选源继续服务 `useReferenceIndex` 的 search、exists 和 pages，未改变后端索引与权限。
- `resources.test.ts:114` 检查纯模板为空、最近项完整允许集合、同名普通目录及其 index、记录目录与正文、嵌套附件、类型层其他文件、隐藏路径、node_modules 和内部状态文件，保留原大树用例。
- E05 新增同一菜单的正负对照。输入 `@通讯录` 时先确认记录目录和正文出现，再确认类型模板不存在。回退查询词后按原路径键入“可引用”，核对唯一选项和实际相对路径，用 Enter 插入附件，回读磁盘并排除模板链接。保留关闭笔记、从档案反链重开、查链接目标与打开 HTML 查看器的原断言。

## 定向单测原始结论

所有运行均在整合树中按 topic 前置指定 pnpm 包装目录，TEMP、TMP 指向 `D:/Document/code/huhu/temp/win-tmp`，依赖仓库在 D 盘。Node v24.21.0，Vitest 3.2.7。每次启动前查询 Windows 可用物理内存、C/D 可用空间及占用并用 Git 的 df 复核，七次启动前分别至少有 32.01、42.48、247.49 GiB，使用率均低于 85%。NTFS 的 inode 栏为 `-`，不提供计数。全程通过共享验证锁逐次执行，一个命令只跑一个文件，未自行删锁。

```powershell
$env:PATH = 'D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/bin;' + $env:PATH
$env:TEMP = 'D:/Document/code/huhu/temp/win-tmp'
$env:TMP = $env:TEMP
node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run plugins/safe/test/personal-workspace.test.tsx
node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run plugins/mcp/test/mcp-sources.test.ts
node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/workbench/test/resources.test.ts
```

各次基点均叠加当时未提交的对应测试，绿灯另含对应实现。F2 运行时整合树还保留了 F1 的测试差异。时间取 Vitest Start at，不含等锁时间。

| 本机开始 | 基点与场景 | 原输出摘要 | 首个失败或结果 |
| --- | --- | --- | --- |
| 11:43:38 | cfcd785d1 · F1 原环境 | `Tests  no tests` | 退出 1。收集失败，`Cannot find module`，缺 `react-aria/dist/exports/mergeProps.mjs`。无业务结论 |
| 11:48:13 | cfcd785d1 · F2 红 | `Tests  3 failed \| 52 passed (55)` | 退出 1。三组均在 2284 行 `expect(connection.lifetime.aborted).toBe(true)` 收到 false |
| 11:50:57 | cfcd785d1 · F2 绿 | `Tests  55 passed (55)` | 退出 0，69.35 s |
| 11:53:25 | 57dc4d911 · F1 隔离红 | `Tests  2 failed \| 45 passed (47)` | 退出 1。1327 行仍为夹具值，预期空串。1359 行写前清理标志为 false，预期 true |
| 11:54:49 | 57dc4d911 · F1 隔离绿 | `Tests  47 passed (47)` | 退出 0，11.54 s |
| 11:59:47 | 4dbcffb49 · F3 隔离红 | `Tests  1 failed \| 3 passed (4)` | 退出 1。124 行预期空数组，实际含校样往来类型的 index.md |
| 12:00:21 | 4dbcffb49 · F3 隔离绿 | `Tests  4 passed (4)` | 退出 0，6.02 s |

**证据边界。** 整合树的 `react-aria@3.53.1` 补丁包的 dist 下仅见 private、types，缺 exports。两个前端文件都经 UI 聚合入口间接引入日期组件。F1 首次收集失败后，在 F1 和 F3 各自的测试文件中临时用空模块隔离 `packages/ui/src/components/DateFields.js` 和 `TimeArc.js`，红绿使用相同隔离，未模拟待修逻辑，未删减或跳过用例。F1 红灯另报 React act 警告，绿灯将全局命令触发包在异步 act 中，原断言不变。运行还见 Vitest workspace 弃用及 Node DEP0190 提示。

两处临时隔离已从工作区和提交中移除。F1 最终无隔离版本未重跑，F3 未执行无隔离版本。没有安装、修改依赖或使用其他树产品。业务红灯合计 6 项，另有一次收集失败，三次修复后各自所跑场景均通过，跳过 0，仍在执行 0。没有在最终 HEAD 上连跑三个文件。

## 交 Lead 的复验与工作区

先恢复整合树依赖，确认上述导出真实可读，按资源门槛重新排队。原样复跑 F1、F3 两个文件。以下 Playwright 全部未运行，按根指令由 Lead 单 worker 在隔离桌面逐条执行。

| 路径 | 用例全名 |
| --- | --- |
| `tests/e2e/workflows/safe-tags.spec.ts` | 保险箱改密校验与回读，在工作台使用全局命令锁定 |
| `tests/e2e/workflows/safe-tags.spec.ts` | J14 初设、错误解锁与访问记录只使用隔离的演示库 |
| `tests/e2e/workflows/safe-tags.spec.ts` | 保险箱离场当帧清除明文，锁库回执前快返也无法复用会话 |
| `tests/e2e/workflows/safe-tags.spec.ts` | 保险箱离场后另一客户端关闭锁定策略，快返收到同代跳过回执才恢复操作 |
| `tests/e2e/workflows/mcp-aggregation.spec.ts` | P3 正式来源页面添加服务、预览发布并访问真实资源和提示 |
| `tests/e2e/workflows/mcp-aggregation.spec.ts` | P2 导入三个本地来源、聚合同名工具、刷新分页目录并即时撤权 |
| `tests/e2e/workflows/mcp-aggregation.spec.ts` | A09 三页签键盘导航、脱敏诊断复制与配置变更重授 |
| `tests/e2e/workflows/archives-tabs.spec.ts` | E05 档案附件使用统一查看器，笔记 @ 引用与档案反链使用真实相对路径 |

最终 HEAD 为 `7c5ec87fc553e231638c1699062bbe32bd2dfc56`。起点到 HEAD 共 9 文件，+227/−24，`git diff --check` 无输出，暂存为空，排除 .agents 后工作区干净。整合树保留 Lead 的 6 个已修改文档（A01 票和证据、A06/A07/A11 证据、program.md）及未跟踪的 A12/A13 两份证据。本人未改动、暂存或清理这些文件。未操作旧采样、未派发、未新开检出、未切分支、未合并或推送。未实跑 E2E、截图、全仓检查、构建或打包。本单仅在主检出原子交回本文件。

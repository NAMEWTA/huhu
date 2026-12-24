# t1hk · A05 手动锁回执不明、迟到锁事件与快返

**已提交 `48f850cd4f3fc6a310887d6c7e26dd1f1d72d4e6`。定向单测 92/92 通过，失败 0，跳过 0，在途 0。** 首轮 5 个反例全部复现重复写，第一轮修复后关闭。新增 1 个 Playwright 用例，连同原 12 个用例交 Lead 实跑。

## 基线与范围

2026-12-23 台北时间，Windows 11 Pro。首查 `git status --short --branch`，核对 `HC_TERMINAL_ID=t1hk`、hc、主检出 topic 和 manifest 中的 task04 active。整合树为 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-integration`，分支 `feat/workbench-delivery-integration`，直接父提交 `5a7ee7071ff9df8fd3bc4dfeb31c1e95aa36c396`。父版的 `plugins/safe` 与 `tests/e2e/workflows/safe-tags.spec.ts` 相对 `3c2a178c8ac55a0e7ced74eb0b75f715f180ec4d` 无差异。

已读根 AGENTS、A05、dev-build、dev-debug、dev-tdd、[独立复审](../t1hd/report09.md) 和 [顾问复核](../t1hr/report01.md)。依 zh-modern-web-guidance 检索异步事件协调及表单禁用，取回 JavaScript、表单和无障碍指南。沿用现有遮挡、提示和提交保护，同时验证按钮禁用和强制提交。

仅提交以下 3 个文件，共 +233/−6。未改引擎、契约、授权、宿主接口、离场策略、界面文案和用户数据。

- `plugins/safe/src/ui/useSafeStatus.ts`
- `plugins/safe/test/personal-workspace.test.tsx`
- `tests/e2e/workflows/safe-tags.spec.ts`

## 首败与修复依据

1. 从真实插件命令进入 `SafeModule` 的锁定流程。测试让第 140 代手动锁的传输先报错，等页面出现“锁定结果尚未确认”后再发同实例第 141 代锁事件。保留页面查询的第 140 代数据，让命令若走直接读取就能取得第 141 代已锁。分别覆盖快返、留在原页、核对失败、切换实例、已锁初设。五项均在后续分支前的同一个断言失败，首败日志对应单测第 1847 行。预期锁写代次仅 `[140]`，实得 `[140, 141]`，两笔均无离场 reason。
2. 原查询仍受第 140 代未确认记录保护，但页面用锁事件的第 141 代登记已锁表单。旧命令优先取可见表单，覆盖原记录，直接读匹配后发出另一笔锁写。`packages/workbench/src/engine-client/react.tsx` 第 68–76 行允许事件通知先于回补完成。`plugins/safe/src/engine/safe.ts` 第 333–348 行表明已锁时再手动锁也会递增代次，故不能只数审计记录。
3. 现在按页面查询的实际实例和代次，把仍覆盖该查询的原请求登记到视图。事件继续负责遮住旧内容和隔离表单。当事件已经越过原请求、查询仍未追平时，重复命令核对请求引用，撤下相同请求下的表单，等待布局清理后精确刷新本库 `safe.status`。核对期间连按不再启动另一轮。无论读到什么，本次命令都不转写。结束时仅在请求仍相同时恢复原记录，换实例或新状态不受旧回调覆盖。
4. 保留原先已锁表单的同代新读条件、确认锁定的等待代次、明确拒收、离场明确同代跳过后兑现排队手动命令等路径。原本未锁的未知写不会获得同代恢复资格。读取失败时空表单可重新输入，无法提前认证。重复事件及同代已锁回补保留新稿。页面实读追平后，下一次独立命令才可按新代前读并再次手动锁。

第 1803 行起的 5 项新单测保留首败断言，并增加核对在途再按的检查。验证刷新开始前表单已撤下、只精确刷新一次、无命令直读和新锁写、无旧个人页插入和目录读取、无初设或解锁提交。换实例后旧读不得动新稿。其余分支追平后独立发令，才允许一次直读和 `[140, 141]` 两笔写，初设确认框须重置。原有 87 项及断言均保留。

## 实跑证据

日志目录为 `D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A05-r5`。均为上述父提交叠加各轮工作区差异，Vitest 3.2.7。红测时产品源码未改，复验覆盖本提交的实现及单测。Playwright 仅编写和静态核对。

```powershell
$env:Path = 'D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/bin;' + $env:Path
$env:TEMP = $env:TMP = 'D:/Document/code/huhu/temp/win-tmp'
node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run plugins/safe/test/personal-workspace.test.tsx
```

| 原始日志 | 实跑开始 / 耗时 | 通过 / 失败 / 跳过 | 退出码 | 排队前可用 RAM / C / D，GiB |
| --- | --- | --- | --- | --- |
| 01-unknown-event-red.log | 14:16:35 / 17.51 s | 87 / 5 / 0 | 1 | 34.62 / 42.61 / 247.14 |
| 02-unknown-event-green.log | 14:21:11 / 11.95 s | 92 / 0 / 0 | 0 | 34.82 / 42.30 / 247.10 |

每轮复测物理内存、两卷、临时路径及 pnpm 缓存 `D:/.pnpm-store/v11`，共享验证槽串行执行。Git df 复查 C/D 使用率 83%/74%，NTFS inode 指标为 `-`。日志含 Vitest workspace 弃用提示与 Node DEP0190 警告，首败日志另有 PowerShell 合并 stderr 的 RemoteException 标记。保留两轮原件。

## 交 Lead 验收

在此候选版本上由 Lead 复验定向单测和完整构建，再用 Windows 独立桌面、1 个 worker 串行执行下列 13 项。上一版构建与 12 项桌面结果仅为基线。

```powershell
pnpm e2e tests/e2e/workflows/safe-tags.spec.ts -g 'A05 |保险箱离场|保险箱改密校验与回读|J14 初设、错误解锁'
```

| 行 | 用例 | 本轮 |
| --- | --- | --- |
| 661 | 保险箱离场当帧清除明文，锁库回执前快返也无法复用会话 | 回归 |
| 662 | 保险箱离场后另一客户端关闭锁定策略，快返收到同代跳过回执才恢复操作 | 回归 |
| 663 | A05 离场期间执行全局锁定，离场已锁时不重复写 | 回归 |
| 664 | A05 离场期间执行全局锁定，策略关闭后同代跳过才转手动锁 | 回归 |
| 775 | J14 初设、错误解锁与访问记录只使用隔离的演示库 | 回归 |
| 867 | A05 主页全局锁前读时快返，首帧不挂个人页且原代只写一次 | 回归 |
| 908 | A05 他端锁事件后回读失败，快返首帧无旧代个人页和目录请求 | 回归 |
| 961 | A05 解锁已进入下一代时，迟到的全局锁定回执不再提示已锁 | 回归 |
| 1010 | A05 手动锁回执丢失后才收到锁事件，快返再次发令只核对，追平后可另行锁定 | 新增 |
| 1113 | A05 工作台锁写已送达但回执丢失，再次发令只读新代状态 | 回归 |
| 1152 | A05 锁写送达前断流，同代已锁只读恢复空表单，初设和解锁仍可提交 | 回归 |
| 1228 | A05 全局锁定先清空初设与解锁表单，状态回补失败只重读 | 回归 |
| 1319 | 保险箱改密校验与回读，在工作台使用全局命令锁定 | 回归 |

新增例暂扣真实 WebSocket 锁事件，首写经 `route.fetch()` 成功后让渲染端丢失回执。核对事件实例、G+1 和 manual 原因，等未知提示和自动回补失败后再交付。快返读仍失败时尝试 Enter，重复发令时放通并暂扣一次真实状态响应。检查表单已撤下、放行后空框恢复可用、零解锁、零旧个人页插入和目录请求、渲染端仅一笔无 reason 的 G 写。用独立 `desktopCall` 核对仍为 G+1 已锁，再次明确发令才允许第二笔 G+1 写和终态 G+2 已锁。

**未验及风险**　本轮未运行 E2E、截图、构建、打包、其他测试文件、类型检查或全仓验证。jsdom 使用受控查询和事件，真实 Electron 网络时序、WebSocket 暂扣与引擎终态需以上述桌面结果为准。保障范围限于订阅者已接收有效事件，未覆盖全程无人订阅而漏收事件。回读只能确认当前状态，无法证明原写是否送达。

提交前已核独占暂存清单，`git diff --check`、`git diff --cached --check` 和提交后 `git diff --check HEAD^ HEAD` 通过。提交后暂存为空，仅保留 Lead 的 4 份未暂存 .agents 资料。复查 4 个既有 worktree、hc 会话、两卷和进程，无本任务单测残留。未新增检出、派发、切分支、合并或推送。交回暂存区和整合线。
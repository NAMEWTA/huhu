# t1hk · A05 手动锁定第三轮回执

**本地提交 `ac3a40bbceaf9460ef6bcb64ecdb75700b3c4f12`，单文件最终 77/77 通过，失败 0、跳过 0、在跑 0。** 其中原有 58 项、新增 19 项。原有 5 个相关 Playwright 场景保留，新增 5 个，本轮 10 个均未运行，交 Lead 验收。

## 交接和改动范围

2026-12-23，Windows 11 Pro，台北时间。首查 `git status --short --branch`，确认 `HC_TERMINAL_ID=t1hk`、`hc ls --all`、topic、manifest 及派单。已读根 AGENTS、A05 原票、t1h1/report03、t1gy/report05、t1h1/report04、t1hd/report02、t1hh/report01 和指定技能，先行核对调用路径。按 Modern Web Guidance 搜索和读取异步协调、表单及无障碍指南，沿用现有表单提交、按钮和状态提示。

- 工作树为 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-integration`，分支 `feat/workbench-delivery-integration`。起查基准 `a9b99ddd4336aa48c5e1a9257b77fdc0a808abcb`，已有 Lead 文档。核实 `D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/safe-r3-write-ready.txt` 明确放行 t1hk 后才编辑、测试和提交。直接父提交为 `5f879b47e07fabe631703dd0f7c23c06b085989b`，相对基准只有 17 份 .agents 文档，交接时工作区和暂存区干净。
- 仅修改、格式化和提交 `plugins/safe/src/ui/useSafeStatus.ts`、`plugins/safe/src/ui/SafeModule.tsx`、`plugins/safe/src/ui/SafeSettingsPage.tsx`、`plugins/safe/test/personal-workspace.test.tsx` 和 `tests/e2e/workflows/safe-tags.spec.ts`，合计 +629/−61。提交前核对暂存路径与测试副本一致，`git diff --cached --check`、提交后 `git diff --check HEAD^ HEAD` 均通过。提交后暂存为空，产品树干净，Lead 另有 7 份未暂存 .agents 文档，原样保留。
- 入口为工作台命令面板 `safe.lock`、离场与快返、初设与解锁、设置页。命令和页面各自取得客户端，按同一 endpoint 协调。保留原 `safe.status` 读取、`safe.lock` admin 权限及实例和代次校验，只有离场写携带 `reason: "leave"`。未改描述符、引擎接口、主体授权、reveal 复核、加密存储或模块运行凭据。未添加依赖、整包替身或兼容入口。

## 反例与处理

1. **离场期间的手动命令**。原请求待决时已没有可操作视图，全局命令直接返回。现在原请求合并一次手动意图，只有明确同代跳过才检查命令客户端和插件仍有效，并直接读取同实例、同代、未损坏且未锁的状态。期间保持清敏，随后用原会话提交一次手动锁。无命令时保留原跳过快返，已锁、未知、换代、换实例或断开均无追加写。单测第 1423 行起。
2. **迟到回执**。原先只有共享锁状态发布检查归属，旧请求仍可触发刷新或通知。现在同一请求跟踪已观察到的实例与最新代次，核对回执代次、连接和请求归属。同次事件与回补保留新稿和正常反馈，实际提交解锁进入下一代、换实例、新请求、再次锁定及迟到失败均不发过时提示或多余刷新。第 1483 行起。
3. **结果未知**。原先明确成功和未知共用读状态，既可能卡住原代已锁页，也可能在页面卸载后借新代直读再写。现在明确成功等待回执代次，未知只查状态。页面通过读前后查询成功状态与更新次数区分缓存、失败及有效新读，主页直接读绑定原请求。仅原先已锁且新读确认同实例同代仍已锁、未损坏时允许空表单，重置初设确认，保留原写未知记录。重复命令先清敏，只读核对，迟到真实锁继续清敏。同代未锁不能复用个人页。设置页与主模块均显示“重新读取状态”，明确拒收才提供“重试锁定”。第 1699、1761、1784、1801 行起。
4. **追加旧缓存反例**。直接读取发现实例或代次已变，或新锁事件先于过时回执到达后卸载重进，页面查询仍可能停在旧代。已按已知代次继续挡住旧缓存，等查询追平才开放对应页面。第 1423、1744 行起。未放宽原断言，保留普通认证错误留值、成功清空、初设与同实例再锁、详情中止、离场策略及精确刷新。

## 原始失败和定向复验

日志目录为 `D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A05-r3`。六次均在上述直接父提交叠加当时的工作区差异上运行，末次测试后五文件未再变化。Node v24.21.0，Vitest 3.2.7。每次先检查可用物理内存、C/D 使用率与空间、临时目录及 pnpm store，排队前最少约 32.01 / 42.65 / 247.41 GiB。依赖仓库在 D 盘，Git df 复查 C/D 使用率 83% / 74%，NTFS 的 inode 为 `-`，无指标。全程使用共享验证槽，未删锁或并发运行验证。

```powershell
$env:Path = 'D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/bin;' + $env:Path
$env:TEMP = $env:TMP = 'D:/Document/code/huhu/temp/win-tmp'
node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run plugins/safe/test/personal-workspace.test.tsx
```

每次完整运行该单文件，未用筛选或跳过。下表时间取 Vitest 开始时刻，耗时不含排队。

| 日志 | 开始 / 耗时 | 原结果 | 退出码与判据 |
| --- | --- | --- | --- |
| 01-leave-red.log | 12:55:06 / 12.07 s | 1 failed ｜ 63 passed (64) | 1，首败 1445 行，同代跳过后缺少手动写 |
| 02-leave-receipt.log | 12:59:19 / 11.52 s | 5 failed ｜ 65 passed (70) | 1，离场 6 项已绿。新增 5 种过时通知在 1506 行实际收到一次反馈 |
| 03-receipt-recovery.log | 13:02:13 / 11.90 s | 4 failed ｜ 70 passed (74) | 1，回执 6 项已绿。两类空表单均缺失，1738 行收到两次写，1749 行设置页仍见重试锁定 |
| 04-recovery.log | 13:05:09 / 13.48 s | 76 passed (76) | 0，补查自动回读与已成功等待分支 |
| 05-stale-cache-red.log | 13:06:48 / 13.75 s | 3 failed ｜ 74 passed (77) | 1，新增重进及加强换代、换实例断言，1464、1750 行仍挂载 safe-unlocked |
| 06-final.log | 13:08:54 / 11.65 s | 77 passed (77) | 0，含原 58 项，全部回归通过 |

每组失败均先于对应修复，同一问题没有两轮修复失败。日志含 Vitest workspace 弃用和 Node DEP0190 警告，PowerShell 合并 stderr 时保留了 RemoteException 标记。

## 交 Lead 的 Playwright 清单

在候选版本用独立桌面、单 worker 串行运行 `tests/e2e/workflows/safe-tags.spec.ts`，可用 `-g 'A05 |保险箱离场|保险箱改密校验与回读|J14 初设、错误解锁'`。行号为上述提交。

| 行 | 用例 | 本轮 |
| --- | --- | --- |
| 661 | 保险箱离场当帧清除明文，锁库回执前快返也无法复用会话 | 保留未跑 |
| 662 | 保险箱离场后另一客户端关闭锁定策略，快返收到同代跳过回执才恢复操作 | 保留未跑 |
| 663 | A05 离场期间执行全局锁定，离场已锁时不重复写 | 新增未跑 |
| 664 | A05 离场期间执行全局锁定，策略关闭后同代跳过才转手动锁 | 新增未跑 |
| 775 | J14 初设、错误解锁与访问记录只使用隔离的演示库 | 保留未跑 |
| 832 | A05 解锁已进入下一代时，迟到的全局锁定回执不再提示已锁 | 新增未跑 |
| 881 | A05 工作台锁写已送达但回执丢失，再次发令只读新代状态 | 新增未跑 |
| 920 | A05 锁写送达前断流，同代已锁只读恢复空表单，初设和解锁仍可提交 | 新增未跑 |
| 996 | A05 全局锁定先清空初设与解锁表单，状态回补失败只重读 | 保留未跑 |
| 1087 | 保险箱改密校验与回读，在工作台使用全局命令锁定 | 保留未跑 |

**证据边界与风险**。单测复用现有组件夹具，隔离每例 endpoint，在实际注册命令、表单和视图中控制读写、事件及查询更新，未实测真实桌面和浏览器的网络及渲染时序。状态查询只能证明观察到的锁态，不能确认未知写最终是否送达。无法取得有效状态时仍保持遮挡，避免重放。请重点核对 E2E 的请求 reason 与次数、真实引擎回读、迟到提示、键盘提交和快返清敏。未跑其他单测、E2E、全仓检查、构建、打包或截图。未派发、切分支、合并、推送或新建检出。已复核 4 个原有 worktree、hc 会话和磁盘，本任务单测进程已退出。交回整合树和暂存区。

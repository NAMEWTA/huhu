# t1h1 · A05 手动锁定清敏补正

**已提交 `a9b99ddd4336aa48c5e1a9257b77fdc0a808abcb`。** 完整依赖下定向单测最终 58/58 通过，含原 47 项与新增 11 项。Playwright 已补写，尚待 Lead 实跑。上轮临时隔离的结果未计入本轮。

## 基点、身份与边界

- Windows，2026-12-23，台北时间。已核 `HC_TERMINAL_ID=t1h1`、`hc ls --all`、`topic.md`、`manifest.tsv` 的 active 派单、主检出与整合树 Git 状态。依据根 AGENTS、A05 原票、`t1gy/report05.md`、`dev-build`、`dev-debug` 和缺陷回归流程实施。
- 产品仅在 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-integration` 的 `feat/workbench-delivery-integration` 修改。提交的直接父为 `7c5ec87fc553e231638c1699062bbe32bd2dfc56`。起始暂存为空。
- 仅提交 `plugins/safe/src/ui/useSafeStatus.ts`、`plugins/safe/src/ui/SafeModule.tsx`、`plugins/safe/test/personal-workspace.test.tsx`、`tests/e2e/workflows/safe-tags.spec.ts`。提交前已核暂存清单及 `git diff --cached --check`。父到子 +441/−72，`git diff --check` 无输出，提交后暂存为空、排除 .agents 后工作区干净。提交后检查时 Lead 的 .agents 文档 14 项已修改、2 项未跟踪，全部原样保留。
- 已按 Modern Web Guidance 搜索并读取表单、密码输入、无障碍和键盘提交指南，保留原生表单、自动填充与键盘操作，按钮和提交事件采用同一条件。

## 反例与修复

| 可达路径 | 根因和行为变化 | 定向单测位置 |
| --- | --- | --- |
| 已锁或未初始化时，命令前置读挂起、失败 | 原全局命令先等 `safe.status`，初设还绕过了挂起视图。现在登记含初设的视图，先发布锁定中状态，等布局清理完成后才读。读失败报告“无法确认保险箱状态，请重试。”，原表单销毁，恢复空框，确认未勾选，零写入。 | `personal-workspace.test.tsx:1408`，2 项 |
| 命令读取时断开或切换实例 | 读取前后核对引擎、请求归属、实例和代次。已有替换视图时放弃迟到读，不向旧实例或新实例写锁。工作区按连接代次、表单按实例及锁定代次隔离。 | `:1434`，断开、切实例后读到旧实例、读到新实例 3 项 |
| 初设成功再锁、外部事件先到 | `Setup` 和 `UnlockScreen` 共用真实锁定边界。初设双框和勾选均重置。事件先于权威状态时可输入，按钮与直接 submit 均拦旧代。重复、旧事件及同次回补保留新稿。追平后只恢复手动提交，写入仍用已读会话。 | `:1458`、`:1496`，2 项 |
| 写锁成功但无事件且回读失败，或回执丢失、结果未知 | 将待决、需回读、明确拒收分开。手动锁定和离场继续先清敏。主模块显示“重新读取状态”，只调用状态查询。显式 `rejected`、`not-accepted` 才开放拒收重试。离场同代跳过仍须对应请求的权威回执。 | `:1516`，3 项 |
| 恢复中再次发全局命令，直接读已能看到新代次 | 首次修正只能挡住同代重发。追加反例证明绕过页面缓存直读新代会再发一笔。现在恢复中的挂载视图提供精确刷新入口，全局命令只刷新该状态查询。追平后再由用户主动锁定才可提交新代。 | `:1546`，1 项 |

`useSafeStatus.ts` 继续按 endpoint 共享当前请求、视图清理和恢复状态。保留解锁态断流刷新、同代普通认证失败输入、登录成功清空、旧详情防回流、设置页改密与离场快返。未改变引擎访问、授权、状态格式、加密或 reveal 复核。已有“拒收后重试”用例用带 `outcome: "rejected"` 的 `CapabilityError` 明确表示拒收，保留原清敏、中止、两次写入及不重新显示旧详情的断言。普通断流另测，禁止从传输异常推断写未发生。

## 复现与复验

确认 Lead 标记 `D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/aria-restored.txt` 后才排队。标记记载 12:07:48 已恢复并比对 5145 个缺件，现场检查 `react-aria/dist/exports/mergeProps.mjs` 可读。本轮无临时依赖隔离、无安装，沿用原有组件测试夹具控制引擎读写和事件。四次均在同一整合树、同一基点的逐步工作区差异上运行以下单文件命令，每次先查内存、C/D 用量、依赖仓库和临时目录，再经共享验证锁排队。

```powershell
$env:PATH = 'D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/bin;' + $env:PATH
$env:TEMP = 'D:/Document/code/huhu/temp/win-tmp'
$env:TMP = $env:TEMP
node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run plugins/safe/test/personal-workspace.test.tsx
```

| Vitest 开始时间 | 工作区及实际结果 | 退出码 / 用时 | 排队前可用 RAM、C、D（GiB） |
| --- | --- | --- | --- |
| 12:11:21 | 原产品加 10 条反例，10 失败、47 通过 | 1 / 13.53 s | 31.26 / 42.70 / 247.55 |
| 12:18:45 | 第一组修正，57 通过 | 0 / 13.30 s | 32.95 / 42.69 / 247.55 |
| 12:22:00 | 追加新代直读反例，1 失败、57 通过 | 1 / 12.72 s | 32.45 / 42.67 / 247.55 |
| 12:23:49 | 加入恢复入口和恢复后再锁断言，58 通过 | 0 / 12.58 s | 32.96 / 42.66 / 247.55 |

首轮红灯行号为当次测件。1422、1468 行写读前清理标志为 false，1442 行待决时仍有两框，1500 行旧代仍可提交，1531–1532 行结果未知仍见重试锁定或成功后缺少恢复按钮。第二组红灯 1558 行实际两次写锁，预期一次。两组均先证明新增反例，再修复并通过，没有同一问题连续两轮修复失败。

```text
12:11:21  Tests  10 failed | 47 passed (57)
12:18:45  Tests  57 passed (57)
12:22:00  expected [ …(2) ] to have a length of 1 but got 2
          Tests  1 failed | 57 passed (58)
12:23:49  Test Files  1 passed (1)
          Tests  58 passed (58)
```

末次单测后未再修改四文件，随后提交。四次均无跳过，最终失败 0，仍在执行 0。C/D 使用率均低于 85%，NTFS 的 `df -i` 显示 `-`，未提供 inode 使用率。见 Vitest workspace 弃用和 Node DEP0190 警告，未绕开验证锁。

## 未验及交 Lead 实跑

请在上述提交或后续整合候选上单 worker、独立桌面串行执行 `tests/e2e/workflows/safe-tags.spec.ts`。本轮未实跑下列 Playwright，用例名可作 `-g` 筛选。

1. **A05 全局锁定先清空初设与解锁表单，状态回补失败只重读**。新增场景使用真实命令面板。拦住初设前读，核对清空和零写，放行一次真实锁定并阻断状态回补。检查实例不变、代次加一、两框及确认清空，先填新稿按 Enter 不创建，手动重读后再创建。解锁页前读失败不新增锁写，恢复后可正常解锁。
2. **保险箱改密校验与回读，在工作台使用全局命令锁定**。保留同实例再次锁定、空框禁用、旧密码失败与新密码回读。
3. **J14 初设、错误解锁与访问记录只使用隔离的演示库**。
4. **保险箱离场当帧清除明文，锁库回执前快返也无法复用会话**。
5. **保险箱离场后另一客户端关闭锁定策略，快返收到同代跳过回执才恢复操作**。

边界与遗留。单测覆盖渲染端事件和可控读写交错，不能替代真实桌面或浏览器网络时序。状态长期无法确认时只允许继续读取，不冒充已恢复。设置页沿用其既有“重试锁定”按钮，处于待核对阶段时文案说明只核对状态，处理函数仅刷新，不会重发。该按钮所在文件不在本单写入范围。没有运行截图、构建、全仓检查、其他测试或性能任务。未派发、未切分支、未合并或推送。

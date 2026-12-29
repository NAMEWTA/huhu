# A05 保险箱改密双框校验、移除 legacyRing、安全对象 GC 与代次清敏验收报告

## 2026-12-29 · 连续重试及异步锁定

Windows 独立桌面 `673bc5915`，`w573-ux12`。Electron 1280、Web 820 和 H5 390 在错误解锁后保留了输入，测试反而要求立即清空。按 A05 与 `personal-workspace.test.tsx` 保留原有行为。H5 320 在首次手动锁定时快照停在读取状态，未挂载主密码框。合成请求 `safe.lock` 耗时 7703 ms，期间有一次 `safe.status` 25 ms 成功。未据此认定焦点丢失。

`928b027fa` 修订走查。成功解锁并再次锁定后验证输入为空，只填一次错误值，五次提交逐次检验可访问错误描述、可编辑、焦点和保留原值。冷却倒数递减、正确口令不能提前提交。`w576-ux12` 四种环境均通过，手动锁定的焦点等待未延长。见 [A24](24-docs-skills-sync-and-final-acceptance.md)。

## 2026-12-29 · 保险箱全局锁定、重入与迟到回执

Windows 独立桌面 `c9c7952d414e9198f74b49ed0788e6fa7110d9e2`，`final488-e2e` 完整 `pnpm e2e --forbid-only --workers=1` 的 `workflows/safe-tags.spec.ts` 第 968 至 986 项 19 过、0 败、0 跳。包含改密、离场即时清空、快速返回、全局锁和手动锁竞争、回执丢失按代次回读、迟到回执不影响下一代解锁以及账号和条目操作。限合成测试库中的这些入口。

- **原票**：[05-safe-master-pw-gc-and-legacy-removal.md](../tasks/05-safe-master-pw-gc-and-legacy-removal.md)
- **分支与提交链**：
  - 实施分支 `feat/a05-safe-master-pw-gc`（父分支 `feat/workbench-delivery-integration` 基线 `0169d534dabb672d5949a4e146a07b5797c412f2`）：`89dd994a5b01b3be080db8205587f365b3b37e27`（首版交付）→ `9327d60c97191208b232e97d261d99f5340505e5`（首审 6 项返修）→ 终提交 `75524269460ca10585619eef45ae0996de00375f`（二轮复审 S1/S3/S4 闭环）
  - 整合双亲合并提交：`1a4595a7ee4f149191b4a7150842cbf30c3ec8e2`（`parents = ad6545586 755242694`，验证树 `a1898aacf8deffa1145bb1f5a300037cb261e5c3`）
- **实施与独立审查回执**：
  - 实施（`t1gn` / `gpt-6.3-astra` `xhigh`）：[report03.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gn/report03.md) · [report04.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gn/report04.md) · [report05.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gn/report05.md)
  - 独立审查（`t1gq` / `gpt-6.3-astra` `high`）：首审 [report01.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gq/report01.md)（`REQUEST_CHANGES`：S1 Blocker + S2/S3/S4/N1 Major + N2 Minor）→ 二审 [report02.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gq/report02.md)（`REQUEST_CHANGES`：S2/N1/N2 关闭，收窄至 S1/S3/S4）→ 终审 [report03.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gq/report03.md)（**`APPROVE`**，6 项全闭环，0 新问题，K03 完好）
- **平台与环境**：Windows 11 x64，Node `v24.21.0`，pnpm `12.10.1`，Vitest `3.2.7`，空闲 RAM `33.9–34.2 GiB`。

## 交付与实测结果

1. **K03 红线与 B4 零兼容 / 跨进程安全对象 GC**：
   - `plugins/safe/src/engine/index.ts` 原访问判定与 reveal 前后风险复核（原 138–151 行 → 现 140–153 行）**逐行完好保留**；新增 `safe.entries.summaryList` 仅限已授权当前会话读取（`exposable: false`），不返回密码明文、保留标题/网址/账号/手机/邮箱/标签/备注检索，同步更新描述符与 `huhu-plugin.json`。
   - 彻底删除 `legacyRing` 旧环读取器与旧环解锁测试；“仅有旧环”、“新旧环并存”、“清单损坏（含非法 JSON 及已判定认证失败的伪造 revision）”均显式拒绝解锁、初始化、修改、备份导出与 Git 快照，磁盘原文件字节零变更；进程内按 `(realRoot, manifestBytesSha256)` 登记认证失败指纹，不阻断正常锁定库备份。
   - 安全对象 GC：恢复单 `SafeFiles` 实例串行队列解除跨实例导出阻塞（原 Mail+Safe 跨插件测试 `plugins/mail/test/draft-attachments-engine.test.ts` 8/8 原封不动通过），新增 `plugins/safe/src/engine/export-lease.ts` 以同进程非阻塞计数 + 基于 `os.userInfo().homedir`（免疫 `TEMP`/`TMP`/`TMPDIR`/`HOME`/`USERPROFILE` 差异、零写入只读库、拒绝库内路径与符号链接/联接越界）的跨进程 PID 租约保护在途导出；存在活跃导出、存活 PID、`EPERM`、异常租约或 Git/同步配置时保守保留旧 `.bin`，无活跃占用且通过对象认证/硬链接/文件身份核验后安全回收。
2. **B3 改密双框、`<PasswordInput>` 与剪贴板诚实契约**：
   - `SafeSettingsPage.tsx` 强制新主密码双框一致与强度校验（≥10 字符含大小写字母与数字）；`UnlockScreen` 仅在认证真正成功后清空输入；`EntryEditor.tsx` 接入 `@huhu/ui` 的 `<PasswordInput>` 与 `<ConfirmDialog>`，存量密码不进草稿，显隐/生成不跳过重授；读屏标签与状态播报不含明文。
   - 桌面沿用宿主 30s 串行防误清并展示倒计时；Web 如实说明局限并提供手动清空，`plugins/safe/src/ui/clipboard-proof.ts` 为每次复制生成 16 字节随机盐与加盐 SHA-256 摘要（无明文落存，编码工作缓冲与未交付摘要在中止、拒权、迟到完成、替换与卸载全路径清零），清空前经 `safe.entries.get` 复核权限/会话而不重复 `reveal`，逐字节恒定时间比对原复制内容，区分密码变更前后且拒权不报假成功。
3. **全局 `safe.lock`、代次清敏与样式收敛**：
   - 按 Lead 授权将 `packages/workbench-app/src/workbench.tsx` 静态 `safeUi` 切换为 `createSafeContributions` 工厂模式绑定当前引擎，注册全局 `safe.lock` 命令；`safe.lock` 返回 `{ locked, generation }`，同步更新调用方与 `tests/e2e/shell.spec.ts:1001`（不补旧兼容字段）。
   - `SafeModule.tsx` / `useSafeStatus.ts` 锁定时先同步卸载敏感视图与内存、递增代次再发锁定请求，拦截旧代次晚到响应；离场锁定被引擎因策略关闭跳过时依据同代 `locked: false` 权威回执解除等待屏障；解锁态断流兜底仅精确刷新 `safe.status`。
   - 统一 `safe-*` 类名，按 Lead 授权同步删除 `packages/workbench/src/shell/shell.css` 失效 `.hu-safe-detail` 旧规则；未拆解 `PersonalWorkspace.tsx`（留归 A21）。
4. **验证结果与待办边界**：
   - 实施者定向单测累计：首版 6 文件 **91/91 通过**；首审返修 7 文件（含跨进程子进程测试与原封不动 `plugins/mail/test/draft-attachments-engine.test.ts` 8/8）**108/108 通过** + 14 文件定向 Oxlint 0 诊断；二轮修复 4 文件 **93/93 通过**（含 5 组独立覆写环境变量的跨进程租约测试与 48 字节摘要清零测试）+ 6 文件定向 Oxlint 0 诊断（0 失败，0 跳过）。
   - Lead 整合树 `wt-integration` @ `1a4595a7e` 实跑核验：`node scripts/check-lint-rules.mjs`（91/91 + 规则删除反证通过）、`node scripts/check-css-classes.mjs`（1,738 类 / 55 例外通过）、`node scripts/check-css-duplicates.mjs`（27/27 通过）。
   - 待 Lead 在 Wave 1 组级门禁与 A24 隔离桌面串行执行的 E2E：
     - `tests/e2e/shell.spec.ts`：`保险箱：多账号创建、编辑、显隐与锁定清除`
     - `tests/e2e/workflows/safe-tags.spec.ts`：全部 10 条用例（含改密校验与全局命令锁定、离场当帧清敏与策略变更快返恢复、复制连续防误清等）

## 原实施分支结论

A05 全部交付与三轮独立审查闭环（终审 `APPROVE`，K03 零削弱），已双亲合入 `feat/workbench-delivery-integration`（`1a4595a7e`），**验收通过**。

## 整合复核未通过

Windows 整合线 `4dbcffb49`。详见主检出协作目录 t1h1/report03 和 t1gy/report05。首跑 personal-workspace.test.tsx 因 react-aria 缺件未收集。临时隔离日期控件复现原问题，45 过、2 失败，修复后 47 过，未保留隔离。原同实例再锁反例已关闭。命令前置读取失败和初设双框仍可能保留旧输入，交 t1h1/task04 补测修正。实跑前已从同一补丁包仅补回 5,145 个缺失文件，7,258 个文件与主检出逐字节一致。须在无隔离的最终版本复验单测及 safe-tags.spec.ts。
### 2026-12-23 Windows 整合复验

Lead 在 `feat/workbench-delivery-integration` 的 `a9b99ddd4336aa48c5e1a9257b77fdc0a808abcb` 上执行。仅本批文档另有变更。主检出 A 临时目录 `w1-repair-build-01` 对应 `pnpm --config.verify-deps-before-run=false build`，退出 0，含桌面打包前构建与样式核对，A/B/C 均 0。随后 `w1-f123-e2e-01` 通过共享验证槽、独立桌面运行 Playwright，单 worker 共 11 过，0 失败，0 跳过。筛选、命令和原始结果见总编排临时目录同名 JSON、本次 out.log 和 monitor.log。仅覆盖下列本票相关场景。
- `tests/e2e/workflows/safe-tags.spec.ts` 5/5。初设、错误解锁、再次锁定、改密回读、读失败清敏与只读恢复、两种离场回执通过。t1h1/report04 定向原依赖单测首轮 47 过 10 失败，修正后 57 过，新增反例再现 1 失败，末轮 58 过 0 失败。
- t1hd/report02 复核原两项遗漏关闭，另列三项时序风险。离场策略改变期间手动锁定可能被忽略，迟到确认可能覆盖新解锁的提示，未知写结果后同代恢复可能卡住。尚未运行新顺序，不扩大前述结论。交 t1hh/task01 只读诊断，A05 保留未验。

### 2026-12-23 手动锁定第三轮

- 依据 t1hh/report01 诊断，t1hk 在整合树交回 `ac3a40bbceaf9460ef6bcb64ecdb75700b3c4f12`。Windows，主检出 A 临时目录 A05-r3 的 01–06 日志中，personal-workspace.test.tsx 分别通过/失败 63/1、65/5、70/4、76/0、74/3、77/0。05 的新反例为换代、换实例及快返缓存，末轮为提交前的实施者单测。
- Lead 对该提交运行 `pnpm --config.verify-deps-before-run=false build`，退出 0，样式 A/B/C 为 0。Windows 独立桌面 `playwright test tests/e2e/workflows/safe-tags.spec.ts -g "A05 |保险箱离场|保险箱改密校验|J14 初设" --workers=1`。10 通过、0 失败、0 跳过。包括离场后两种手动意图、迟到回执、写前与写后断流，日志在 w1-safe-r3-build 和 w1-safe-r3-e2e。
- t1hd/report07 的独立静态复核确认原三项对应修正。新增前读期间重进吞命令与无待决请求的锁事件跨卸载丢代次两项，交 t1hn/task02 诊断。未证明明文泄露，仍待新反例、修正及复审。此轮不代表整票通过。
### 2026-12-23 手动锁定第四轮

t1hn/report02 核实前读期间重进与他端事件两个场景。t1hk/report02，`3c2a178c8ac55a0e7ced74eb0b75f715f180ec4d`，仅三文件。Windows A05-r4 原始记录 01-home-red 为 79 过 5 失败，02-home-event 为 84 过 3 失败，03-event 为 87 过，保留原 77 项。Lead 在该提交另跑 `pnpm --config.verify-deps-before-run=false exec vitest run plugins/safe/test/personal-workspace.test.tsx`，87 过、0 失败、0 跳过，随后 `pnpm --config.verify-deps-before-run=false build` 含样式 A/B/C 均 0。日志见 w1-safe-r4-unit、w1-safe-r4-build。独立复审交 t1hd/task09。
Lead 以同版本同筛选在 Windows 独立桌面运行 safe-tags.spec.ts（w1-safe-r4-e2e，1 worker），12/12 通过，0 失败 0 跳过。新增 867、908 复验前读期间返回的首帧、原会话一笔写、另一客户端锁定后读失败、无旧代个人页与标签读取、回补后新稿可提交。t1hd/report09 静态复核原场景关闭，另见未确认写之后才收到锁事件，离开重进再操作可能第二次写。未发现自动重放，交 t1hr/task01 核对。暂不放行 A05。
### 第五轮 · Windows 锁事件先到

t1hr/report01 多因复核。t1hk/report04 提交 48f850cd4f3fc6a310887d6c7e26dd1f1d72d4e6，父 5a7ee7071。改动限于 useSafeStatus、personal-workspace 单测与 safe-tags E2E。A05-r5/01-unknown-event-red.log 实测 87 过、5 失败，未知回执后的锁事件加重复操作会多发一次。修复后同一个文件 pnpm exec vitest run plugins/safe/test/personal-workspace.test.tsx，02-unknown-event-green.log 92/92，0 跳过。覆盖快返、留页、核实失败、切换实例、已锁初设。t1hd/report13 双轴 APPROVE。

Lead 在同一提交上执行 pnpm --config.verify-deps-before-run=false build，桌面样式 A/B/C 均 0。独立桌面单 worker 运行 playwright test tests/e2e/workflows/safe-tags.spec.ts -g "A05 |保险箱离场|保险箱改密校验|J14 初设" --workers=1，13 通过、0 失败、0 跳过。首写已到引擎，暂扣锁事件并让渲染端丢回执，快返时重复锁定只清敏并核实，未用旧代再写。状态追平后可再次锁定。原件 w1-safe-r5-build、w1-safe-r5-e2e。此组回归在此提交关闭，未代表跨平台或最终候选结果。

### 组合验证仍有缺口

2026-12-23。`48f850cd4` 的 13/13 结论保留。另将 A13 `c698df8ca` 试合到整合线 `6d068a5d1` 后，上述丢回执再收到锁事件的快返场景连续两次未能回到锁页。试合并已撤回，详见 [A13 组合记录](13-ws-subscribe-first-and-safe-keepalive.md#试合并与暂停)。重做 A13 整合时一起复核。

## 2026-12-26 · Windows 实机与故障复核

Windows 独立桌面，tests/e2e/workflows/safe-tags.spec.ts 的 A05 与改密用例。686fd6eaf 测试 工作台手动锁写回执中断时丢失提示，连续两败。883be005a 的五种顺序中仅事件先到首败，61173f04f 只对仍有效的当次命令提示，不重写。eef63659a 9/10，他端锁事件在状态清退后丢失禁提交空表单，原限单跑再败。7c0770198 用真实查询重置复现两项，25e453fa3 仅在同实例已确认且事件紧邻时保留空表单，换实例、跳代、再次锁定与撤权均不沿用。工作台筛选 16/16、个人工作区 101/101、职责 3/3。dbb40d82c 重建双端实跑 10/10，覆盖手动锁、只读回查、迟到回执、他端锁后快返与改密。仍待最终候选。

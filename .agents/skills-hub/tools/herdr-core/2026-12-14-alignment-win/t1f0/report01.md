# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1f0（Windows 本机默认 Core，外部 Lead 通过终端及回执收取）
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1f0\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1f0\report01.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences\ 下的 [01-controls](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/01-controls.md)、[07-ledger](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/07-ledger.md)、[08-mail](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/08-mail.md)、[10-remote](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/10-remote.md)、[11-automations](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/11-automations.md)、[13-safe](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/13-safe.md)，仅 Lead 更新
- 执行结果 — done（源码与用例交回，待 Lead 验收）

## 成果与运行指针

- 工作目录 — D:\Document\code\huhu\temp\skills-hub\worktree\alignment-legacy
- 分支 — alignment/legacy
- 基准 — 6b6cd936e7f9597d117e3b74cd8f9045a65c103d
- 提交 — f4bef86592854f6fdb9222b044b51ded9df8829b
- 输入日志 — D:\Document\code\huhu\temp\skills-hub\dev\2026-12-13-program-system-alignment\integration\windows-1214\win-f1-authors\run.log
- 原日志分工内 42 条，涉及 39 条共享控件覆盖、2 条运行时动效及 1 条原生按钮。按诊断位置改动源码，未重跑检查，剩余诊断数待定。提交后 Git 工作树干净。无附件，终端回告。

### 交付范围

- U01、U13。为 Button 增加行外观，为 Field 增加分隔样式，Dialog 支持 410、540、590 像素三档表单宽度并沿用视口上限。保险箱复用以上能力。InitialAvatar 和 useInitialTransition 只用来源矩形与目标首字，保留 29 到 36 像素、380 毫秒和单栏偏移补偿。换项、隐藏、锁定、减少动效、滚动与缩放时撤下移动层。无页面截图或详情复制。
- U07。账本通过 CardActionButton 复用核心按钮事件和命名机制，保留标题层次与整卡命中。金额直接呈现终值，useValueChangeMotion 只在数值改变时移动 6 像素。无效输入复用核心错误边框和焦点色。
- U08、U10。搜索行由共享按钮处理伸缩和窄栏居中，保留搜索名称及快捷键。已连接行按 aria-current 显示选中标记。会话分段直接使用核心已有的宽度上限和横向滚动。
- U11。计划编号与运行回执复用 DisclosureSummary，沿用原生 details、默认开合状态和查看回执后的焦点。
- 未修改检查脚本、例外清单、凭据与读写逻辑、业务验收报告或清单。未合并、推送、派发或回收。
- Modern Web Guidance 已通过主树预置命令完成 search 和 retrieve，采用原生语义、可见焦点、容器适配与减少动效建议。桌面目标依据主树记录的 Electron 44.9.1 和 Chromium 152.0.7977.167，Web 按 Baseline Widely available。

### 提交文件（31 个）

- `packages/ui/src/components/ContentButton.tsx`
- `packages/ui/src/components/Dialog.tsx`
- `packages/ui/src/components/InitialAvatar.tsx`
- `packages/ui/src/components/ui.tsx`
- `packages/ui/src/components/value-change-motion.ts`
- `packages/ui/src/controls.ts`
- `packages/ui/src/styles/components/detail-controls.css`
- `packages/ui/src/styles/index.css`
- `packages/ui/test/native-author-controls.test.tsx`
- `plugins/automations/src/ui/OccurrenceDetail.tsx`
- `plugins/automations/src/ui/PlanDirectory.tsx`
- `plugins/automations/src/ui/automations.css`
- `plugins/automations/test/motion-adoption.test.tsx`
- `plugins/ledger/src/ui/ledger.css`
- `plugins/ledger/src/ui/presentation.tsx`
- `plugins/ledger/test/motion-adoption.test.tsx`
- `plugins/mail/src/ui/MailModule.tsx`
- `plugins/mail/src/ui/mail.css`
- `plugins/safe/src/ui/EntryEditor.tsx`
- `plugins/safe/src/ui/PersonalWorkspace.tsx`
- `plugins/safe/src/ui/SafeTags.tsx`
- `plugins/safe/src/ui/safe.css`
- `plugins/safe/test/personal-workspace.test.tsx`
- `plugins/ssh/src/ui/HostSidebar.tsx`
- `plugins/ssh/src/ui/workbench.css`
- `plugins/ssh/test/workbench-motion.test.tsx`
- `tests/e2e/workflows/automations-ux09.spec.ts`
- `tests/e2e/workflows/ledger.spec.ts`
- `tests/e2e/workflows/mail-ux10.spec.ts`
- `tests/e2e/workflows/p7-sessions.spec.ts`
- `tests/e2e/workflows/safe-tags.spec.ts`

## 阻碍与接续

实施无已知阻碍。Lead 集成时请保留其他切片在 packages/ui/src/styles/index.css 追加的样式导入，并保留本次 detail-controls.css 的 components 层及顺序。待确认 Windows 作者检查结果及桌面和 Web 实际表现，尤其是保险箱在 768／480 像素附近的焦点、遮蔽、锁定及连续换项，账本精度、整卡命中与动效中断，邮件窄栏、SSH 当前会话和自动化键盘开合。按 P7 在对应主题、密度和视口核对，另查粗指针、强制颜色及系统或应用减少动效。涉及账号的场景只使用隔离演示资料与本机夹具，不记录秘密或输入值。

### 未运行的验证

按 task01 的 Lead 独占约定，worker 未运行作者检查、单测、Playwright、类型检查、lint、格式检查、安装、构建、打包、视觉取证或其他验证。用例已写入，运行结果未知。

### 待 Lead 串行执行

在整合版本按主树资源门槛逐条执行，先核对作者检查输出中五个插件和新增核心样式，再按用例验收。全仓检查由 Lead 纳入整体验收。

```powershell
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
node scripts/check-ui-authors.mjs
pnpm exec vitest run packages/ui/test/native-author-controls.test.tsx
pnpm exec vitest run packages/ui/test/dialog-motion.test.tsx
pnpm exec vitest run plugins/safe/test/personal-workspace.test.tsx
pnpm exec vitest run plugins/ledger/test/motion-adoption.test.tsx
pnpm exec vitest run plugins/mail/test/motion-adoption.test.tsx
pnpm exec vitest run plugins/ssh/test/workbench-motion.test.tsx
pnpm exec vitest run plugins/automations/test/motion-adoption.test.tsx
pnpm e2e tests/e2e/workflows/safe-tags.spec.ts -g '保险箱标签：复用|J14 追加移除|保险箱离场当帧' --workers=1
pnpm e2e tests/e2e/workflows/ledger.spec.ts -g 'U07 快捷记账|U07 Web 跨月快切' --workers=1
pnpm e2e tests/e2e/workflows/mail-ux10.spec.ts -g '邮件自动识别服务商' --workers=1
pnpm e2e tests/e2e/workflows/p7-sessions.spec.ts -g 'P7 U10 组合03' --workers=1
pnpm e2e tests/e2e/workflows/automations-ux09.spec.ts -g 'U11 全局取消和批量取消|U11 知识库与自动化' --workers=1
```

## Lead 验收

Lead 已核实交回范围、提交 f4bef86592854f6fdb9222b044b51ded9df8829b 和差异检查。定向验证与集中验收由 Lead 在整合时执行，见整体编排 Windows 第二十九轮起的记录及组合 04。

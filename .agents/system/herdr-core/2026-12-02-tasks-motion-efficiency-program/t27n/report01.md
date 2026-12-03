# Stage 1 Pass 4 · t27n 回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端与任务 — `t27n` · [task01.md](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/task01.md)
- 回执 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report01.md`
- 工作树 — `/home/wta/projects/huhu-program-work`，`feat/tasks-motion-efficiency@f66bd24a`。本任务八个文件的改动留在工作区，供 Lead 统一提交。
- 执行结果 — `done`。8 个文件的定向单测共 91 项通过，六条 E2E 待 Lead 复验。

## 六项处理结果

1. **MO03 收件箱删除确认的 Esc 焦点。** Inbox 已取到该行的「更多操作」按钮，并经 `SystemDeleteDialog` 传给 `Dialog`。旧实现把显式目标和原生触发元素合用一个引用。原生 `close()` 恢复其他页面控件时，页面已有焦点，原来的手动恢复条件因此跳过。现在原生关闭后优先聚焦可用的显式目标。其他情况下沿用原生恢复，并在失焦时补回原触发器。测试覆盖退出动画完成和打开时直接卸载。原 E2E 断言沿用。[InboxModule.tsx:383](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/InboxModule.tsx:383) · [SystemDeleteDialog.tsx:98](/home/wta/projects/huhu-program-work/packages/workbench/src/resources/SystemDeleteDialog.tsx:98) · [Dialog.tsx:36](/home/wta/projects/huhu-program-work/packages/ui/src/components/Dialog.tsx:36) · [dialog-motion.test.tsx:226](/home/wta/projects/huhu-program-work/packages/ui/test/dialog-motion.test.tsx:226)
2. **MO08 记忆详情双击与跨断点焦点。** 候选行第一次 `click` 已选中记录并启动详情推入，列表随即惰性化。第二次按下尚未被详情覆盖的区域会命中容器背景，默认行为可使详情失焦。容器现在取消该背景按下的默认行为。缩放时保留仍可用的详情控件，原控件随布局移除时将焦点交给当前详情。单测复现了背景按下导致 `body` 获焦及跨断点丢失输入焦点。E2E 继续用双击并要求缩放前后焦点都在候选详情。[DataTable.tsx:276](/home/wta/projects/huhu-program-work/packages/ui/src/components/DataTable.tsx:276) · [KnowledgeMemory.tsx:526](/home/wta/projects/huhu-program-work/plugins/notes/src/ui/KnowledgeMemory.tsx:526) · [MasterDetailPane.tsx:169](/home/wta/projects/huhu-program-work/packages/ui/src/components/MasterDetailPane.tsx:169) · [MasterDetailPane.tsx:257](/home/wta/projects/huhu-program-work/packages/ui/src/components/MasterDetailPane.tsx:257) · [master-detail-pane.test.tsx:396](/home/wta/projects/huhu-program-work/packages/ui/test/master-detail-pane.test.tsx:396) · [unified-recall.spec.ts:129](/home/wta/projects/huhu-program-work/tests/e2e/knowledge/unified-recall.spec.ts:129)
3. **MO08 档案字段拖动取消归位。** Pass 3 的顺序已恢复，视口坐标差为 43.519px。旧用例在方向键重排提交 DOM 后随即读取坐标，前一次排序的位移动画仍可能在运行，对话框打开也有缩放。拖动拾起时会结束旧的排序动画，Esc 清除拖动位移再归位。现有证据最符合基准在过渡中采样，实际坐标仍需实机确认。用例现在等对话框子树的动画停下再量坐标，并在按 Esc 前确认行已被拾起。保留对话框可见、原顺序、归位小于 1px 和下一次拖动成功的断言。[Pass 3 日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass3/knowledge-journey.log) · [SortableList.tsx:247](/home/wta/projects/huhu-program-work/packages/ui/src/components/SortableList.tsx:247) · [SortableList.tsx:320](/home/wta/projects/huhu-program-work/packages/ui/src/components/SortableList.tsx:320) · [SortableList.tsx:359](/home/wta/projects/huhu-program-work/packages/ui/src/components/SortableList.tsx:359) · [journey.spec.ts:403](/home/wta/projects/huhu-program-work/tests/e2e/knowledge/journey.spec.ts:403)
4. **邮箱三步添加只新增一个账号。** 邮件确认原型和 M-01 规格都要求存在「全部账号」。有真实邮箱时，聚合入口和邮箱共用行测试 ID，首次保存后因此有两行匹配。用例现在以 `[data-mail-account]` 计数，继续检验保存前和取消后为 0、重复保存后为 1，并验证真实邮箱及「全部账号」都可见。[Mail M-01](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-11-19-issue-8-mail-module/spec.md:22) · [Mail 原型](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-11-19-issue-8-mail-module/prototype/prototype.js:225) · [MailModule.tsx:604](/home/wta/projects/huhu-program-work/plugins/mail/src/ui/MailModule.tsx:604) · [MailAccountRow.tsx:77](/home/wta/projects/huhu-program-work/plugins/mail/src/ui/MailAccountRow.tsx:77) · [mail.spec.ts:702](/home/wta/projects/huhu-program-work/tests/e2e/workflows/mail.spec.ts:702)
5. **邮箱 699px／700px 切换。** 旧调整函数用宽态的视口与邮件容器宽差换算一次。视口跨过 780px 后图标栏由 56px 缩到 48px，容器得到的是 699 + 8 = 707px。测试现在量测容器以修正视口，继续精确验证 699、700、650 和 920px。叠放检查详情打开及返回键可见，并排检查返回键隐藏。两种布局均检查原邮件、已选会话和写信草稿仍在。并排布局的 `MasterDetailPane` 省略叠放专用的 `data-detail`，用例用阅读内容验证该状态。[tokens.css:35](/home/wta/projects/huhu-program-work/packages/ui/src/styles/tokens.css:35) · [core.css:1475](/home/wta/projects/huhu-program-work/packages/ui/src/styles/components/core.css:1475) · [MasterDetailPane.tsx:244](/home/wta/projects/huhu-program-work/packages/ui/src/components/MasterDetailPane.tsx:244) · [mail.spec.ts:864](/home/wta/projects/huhu-program-work/tests/e2e/workflows/mail.spec.ts:864)
6. **账本 U05 宽窗类型／账户组合筛选。** Pass 3 只记录全用例 60 秒超时。快照是首轮未筛选的 4 条流水，没有勾选首行，也没有窄窗筛选对话框，符合桌面首轮等「按类型筛选」的状态。现有材料没有原 trace 或实测宽度，原生窗口被 Linux/Xvfb 裁剪是最符合证据的解释，待 Lead 复验。生产 hook 初值是 `false`，测量的是声明 `ledger-page` 的 `.ledger-content`。用例现在固定并检查 1400px 的桌面渲染器视口，桌面和宽 Web 均先检查流水容器宽于 760px，再打开内联筛选。580px Web 路径单列步骤并量测容器，继续覆盖嵌套筛选、取消、应用、勾选和 CSV。[Pass 3 日志](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass3/ledger-u05.log) · [Pass 3 快照](/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass3/ledger-u05.context.md:100) · [Linux 视口先例](/home/wta/projects/huhu-program-work/tests/e2e/screenshots.spec.ts:24) · [primitives.tsx:45](/home/wta/projects/huhu-program-work/plugins/ledger/src/ui/primitives.tsx:45) · [ledger.css:2](/home/wta/projects/huhu-program-work/plugins/ledger/src/ui/ledger.css:2) · [ledger.spec.ts:1557](/home/wta/projects/huhu-program-work/tests/e2e/workflows/ledger.spec.ts:1557)

## 验证

| 单文件命令 | 结果 |
| --- | --- |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/ui/test/dialog-motion.test.tsx` | 16/16。修前新增 Esc 用例复现焦点回到原生触发器，原 14 项通过。最终另覆盖直接卸载。 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/ui/test/master-detail-pane.test.tsx` | 18/18。修前两个回归检查失败，原 16 项通过。 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/ui/test/sortable-list.test.tsx` | 17/17 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/workbench/test/system-delete-dialog.test.tsx` | 11/11 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/inbox/test/inbox-navigation.test.tsx` | 12/12 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/mail/test/motion-adoption.test.tsx` | 5/5 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/mail/test/search-dialog.test.tsx` | 1/1 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/ledger/test/motion-adoption.test.tsx` | 11/11 |

单测串行加锁。八个任务文件的定向格式检查与 `git diff --check` 通过。桌面二进制报告 Electron 44.9.1、Chromium 152.0.7977.167。本任务的验证进程已退出。

## 未运行验证与 Lead 接续

按任务约定，未运行 E2E、构建、打包、全仓类型检查、lint、knip 或截图验收。以下命令由 Lead 在整合候选上串行执行。

```sh
pnpm e2e tests/e2e/knowledge/system-deletion.spec.ts -g 'MO03 收件箱行删除：初始焦点在取消'
pnpm e2e tests/e2e/knowledge/unified-recall.spec.ts -g 'MO08 记忆详情'
pnpm e2e tests/e2e/knowledge/journey.spec.ts -g 'MO08 档案列表 → 记录页'
pnpm e2e tests/e2e/workflows/mail.spec.ts -g '添加邮箱三步流程'
pnpm e2e tests/e2e/workflows/mail.spec.ts -g '邮箱账号行独立刷新与管理两个账号'
pnpm e2e tests/e2e/workflows/ledger.spec.ts -g 'U05 桌面与 Web 组合类型和账户多选'
```

## Modern Web Guidance

- **`dialog`** 我保留原生 `showModal()` 和 `close()` 的默认焦点往返。指南说明 “The browser returns it to the invoker”。对从临时菜单打开的删除确认，回到调用方指定的菜单入口。
- **`stack-drill-down`** 我保留非活动主栏的 `inert` 并取消暴露背景上的默认按下行为，让焦点留在当前详情。布局变化后按 “make sure focus ends up inside the active view after every active-view change” 保留或补交焦点。[HTML 惰性规则](https://html.spec.whatwg.org/dev/interaction.html#inert-subtrees) · [Pointer Events](https://www.w3.org/TR/pointerevents/#the-pointerdown-event)

## Lead 验收

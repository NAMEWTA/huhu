# 10 收回 Ledger、Mail 与 Safe 前端至 `packages/ui`（含 `echarts`、`mail-editor` 与安全红线）

- **规格**：[spec.md](../spec.md) S1、S2、S3、S4、S5、S8、S9（AC01、AC02、AC03、AC04、AC05、AC07、AC08、AC11、AC15、AC16）；[decisions.md](../decisions.md) D01、D05、D09、D14、D17
- **交付**：将 `plugins/ledger/src/ui/`（49 TS/TSX [10,843 LF]、3 CSS [830 LF]、7 测试）、`plugins/mail/src/ui/`（48 TS/TSX [9,539 LF]、5 CSS [1,013 LF]、9 测试）与 `plugins/safe/src/ui/`（15 TS/TSX [3,709 LF]、1 CSS [377 LF]、1 测试）完整收回至 `packages/ui/src/features/{ledger,mail,safe}/`、`packages/ui/src/surfaces/{echarts,mail-editor}/`、`packages/client-runtime/{src,test}/domains/{ledger,mail,safe}/`、`packages/ui/test/features/{ledger,mail,safe}/` 与 `tests/integration/{ledger,mail,safe}/`；实现 `LedgerDeletionConnection` 与 `MailNotificationConnection` 会话桥；按值保留 `@huhu/plugin-mail/desktop-attachments`；落实 Safe 明文零进 Tooltip 红线与 Mail 多阶段离场守卫；拆解 **10 个**超限文件；改接 `safe/test/personal.engine.test.ts`、拆分 `mail/test/sync-engine.test.ts` 并将 `pane-save.test.tsx` 与 `account-dialog.test.tsx` 改接共享 DTO 类型迁 UI 测试；Lead 串行接入 `echarts@5.6.0`、`echarts-for-react@3.0.6`、`@tiptap/react@3.22.3`、`@tiptap/starter-kit@3.22.3`、`parse5@8.1.1`（`ui`）及 `./domains/{ledger,mail,safe}`（`client-runtime`）。
- **直接依赖**：
  - [04](04-layered-layout-bindings-and-multiwindow.md)：`packages/ui/src/{layout,bindings}/`（可与票 05–09 并行，测试装配不依赖未来真实注册表）
- **边界**：
  - 唯一写入范围：`packages/ui/src/features/{ledger,mail,safe}/**`、`packages/ui/src/surfaces/{echarts,mail-editor}/**`、`packages/client-runtime/{src,test}/domains/{ledger,mail,safe}/**`、`packages/ui/test/features/{ledger,mail,safe}/**`、`tests/integration/{ledger,mail,safe}/**`、原 `plugins/{ledger,mail,safe}/test/**`（改接 `safe/personal.engine.test.ts`、拆分 `mail/sync-engine.test.ts`，将 `pane-save.test.tsx`/`account-dialog.test.tsx` 及全部 UI 测试迁出后清理旧副本）、对应 `tests/e2e/workflows/{ledger,mail}.spec.ts`；**Lead 串行依赖锁**（解决 R3 B2）：Lead 串行向 `packages/ui/package.json` 登记 `echarts@5.6.0`、`echarts-for-react@3.0.6`、`@tiptap/react@3.22.3`、`@tiptap/starter-kit@3.22.3`、`parse5@8.1.1`、向 `packages/client-runtime/package.json` 登记 `./domains/{ledger,mail,safe}` 并刷新锁文件（逐项核查保留后端仍消费的 `d3-dsv`/`xlsx`/`imapflow`/`nodemailer`/`@zone-eu/mailsplit` 于原插件包）；阶段验证消费 `@huhu/plugin-{ledger,mail,safe}/{shared,manifest}` 使用独立阶段目标解析环境（严禁造 `ui → 旧插件` 环）。
  - **按值保留非 UI 共享运行时**：`plugins/mail/package.json` 的 `./desktop-attachments`（导出运行时函数 `selectedFileFingerprint`，由 `apps/desktop/src/main/mail-attachment-picker.ts` 与 `apps/engine/src/mail-desktop-attachment.ts` 消费）完整保留值和类型，严禁迁入 React 包。全部文件 `<= 450/500/400 LF`。
- **当前代码指针**（观察于 `baee3560`，含 **10** 个超限文件 + **1** 客户端测试 + **1** 后端值混合测试 + **2** 仅引类型 UI 测试）：
  - Ledger 5 件：`Records.tsx (810)`、`record-deletion.tsx (686)`、`Budgets.tsx (491)`、`ImportWizard.tsx (484)`、`Recurring.tsx (483)`
  - Mail 3 件：`MailComposer.tsx (897)`、`MailAccountDialog.tsx (747)`、`MailReader.tsx (637)`；Safe 2 件：`PersonalWorkspace.tsx (923)`、`EntryEditor.tsx (643)`
  - 关键位置与测试：`ledger/{LedgerCanvas.tsx:1–9, LedgerChart.tsx:2–3,56, primitives.tsx:43, ImportReview.tsx:70}`（真实消费 `echarts-for-react/esm/core.js` + `echarts/*` 按需子路径）、`mail/{MailModuleController.tsx:260–338, useMailPaneWidths.ts:35–80, MailPaneSeparator.tsx:18, MailReaderContent.tsx:104, MailModuleMailbox.tsx:394, MailAccountRow.tsx:98, mail-notification-command.ts:9–31}`、`safe/PersonalSecretFields.tsx:50–211`、`plugins/safe/test/personal.engine.test.ts:12`、`plugins/mail/test/{sync-engine.test.ts:5–13,449–458, pane-save.test.tsx:25–29, account-dialog.test.tsx:2,8–10}`（注：`pane-save.test.tsx` 与 `account-dialog.test.tsx` 均仅对引擎符号作类型导入，改引共享 DTO 类型迁 UI 测试，不伪造后端场景，须与真实运行后端的 `sync-engine.test.ts` 区分！）

## 实施要点

1. **纯逻辑下沉与 `SessionScope` 会话桥**：
   - 账本跨页撤销与余额、导入映射、邮件发件箱恢复与 `useMailPaneWidths` 队列（晚到旧写与失败重试）、Safe 解锁状态与剪贴板 TTL 策略迁至 `packages/client-runtime/{src,test}/domains/{ledger,mail,safe}/`；
   - `LedgerDeletionConnection` 与 `MailNotificationConnection`（保留 `requestMailNotification` 与 `mail-notification-command.ts` 延迟打开失败校验，旧消息不跨库重放）挂于 `SessionScope`。
2. **两大受控专业表面（`surfaces/echarts/` + `surfaces/mail-editor/` · 解决 R3 M3）**：
   - `LedgerChart`/`LedgerCanvas` 归 `surfaces/echarts/`（独占 `echarts/*` 按需子路径与精确受控子路径 **`echarts-for-react/esm/core.js`**，严禁为过门禁换回会加载完整 `echarts` 的根入口 `echarts-for-react`，清裸 `ResizeObserver`）；`MailComposer` 的 `@tiptap/react`/`@tiptap/starter-kit` 与 `mail-html.tsx` 的 `parse5` 归 `surfaces/mail-editor/`，旁侧工具栏全用原语；附正例、根入口 `echarts-for-react` 必败、兄弟目录直引、深层重导与近似包名反例。
3. **Safe 秘密明文零进 Tooltip 红线与剪贴板安全**：
   - 秘密原值、主密码、恢复值绝不传入 `Tooltip`/`SharedTooltip`/`title`/ARIA/日志/截图；仅在授权可见节点排版；切项/覆盖层/返回/锁库/复制失败/晚到响应验证主树与 portal 零残值；桌面保 30s 清除请求，Web 清理前核验当前剪贴板仍匹配才清；测试只用合成值；消除 React lint 诊断绝不推迟 `PersonalSecretFields` 遮蔽时机。
4. **Mail 多阶段离场守卫、10 件超限拆解与后端/混合测试处理（解决 R3 M1）**：
   - 完整保留 `MailModuleController` 双排空 + 所有者/取消复核，验证复合离场场景（KeepAlive/只读/断线/关窗）；拆解全部 10 件超限至 `<= 450 LF`；`MailModuleMailbox.tsx:394` 宽度迁布局；清 4 处裸 `ResizeObserver`；`MailAccountRow`/`ImportReview` 空值走 `<EmptyDash />`；9 原 CSS 收敛为纯结构 `.layout.css`；
   - 将 `plugins/safe/test/personal.engine.test.ts` 改接票 01 的 `@huhu/client-runtime/engine-client` 与 `fake-transport`（保留引擎读写与身份断言）；拆分 `plugins/mail/test/sync-engine.test.ts`（保留真实同步后端断言，通知路由与跨包场景分入纯域/UI/`tests/integration/mail/`）；将 `pane-save.test.tsx` 与 **`account-dialog.test.tsx`** 改引共享 DTO 类型（含 `MailAccount`）后迁入 `packages/ui/test/features/mail/`（不平添假后端测试）；迁入其余全部 7 + 9 + 1 UI 测试并清理原已迁出旧副本，验 `@huhu/plugin-mail/desktop-attachments` 篡改拒绝与正常提交；同步 E2E。

## 验收

- [ ] `packages/ui/src/{features/{ledger,mail,safe},surfaces/{echarts,mail-editor}}/**` 与 `packages/client-runtime/src/domains/{ledger,mail,safe}/**` 通过阶段 `oxlint`、`check-import-graph.mjs <本票目标路径>`（`surfaces/echarts/` 仅走 `echarts/*` 与 `echarts-for-react/esm/core.js`，`features/` 零直引第三方图表/编辑器，且在独立阶段解析环境下验净 `@huhu/plugin-{ledger,mail,safe}/{shared,manifest}`）与 `check-css-governance.mjs <本票目标路径>`（0 错误）。
- [ ] Safe 秘密残值与剪贴板比对单测、`@huhu/plugin-mail/desktop-attachments` 篡改拒绝测试、Mail 复合多阶段离场守卫与延迟通知失败测试、改接后的 `plugins/safe/test/personal.engine.test.ts`、拆分后的 `plugins/mail/test/sync-engine.test.ts`、迁入的 7 + 9（含 `pane-save` 与 `account-dialog`）+ 1 UI 测试与纯 Node 域测试全绿。
- [ ] 10 个超限文件均已拆解，全部新文件 `<= 450/500/400 LF`。

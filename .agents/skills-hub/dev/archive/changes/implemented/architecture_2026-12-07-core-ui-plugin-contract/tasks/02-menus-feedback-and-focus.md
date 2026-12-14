# UI02 · 用同一套菜单、浮层和反馈完成一次操作

以任务分类菜单为首个真实消费者，键盘与触摸能选同一动作并回到正确位置。一次选择只触发一次业务回调。

[规格 AC1、AC2、AC4](../spec.md#实际验收) · 已签版本 `aceeaddf9a42` [P1](../prototype-review.md#p1) · [七项统一编排](../../process_2026-12-05-program-issues-21-24-25/program.md)

## 接手与写入边界

UI01 的公共调用面；UX03 交出的可打断浮层、单一 Toast 及回焦能力。

UX02/03 的唯一写者实现动效、焦点与浮层底层。UI02 基于该实现对外提供菜单项的稳定 ID、文案、可用状态、业务回调、可选后继焦点和反馈入口。如需改同一核心文件，由同一写者串行落地。先接分类菜单再把该消费点交给 UI03。菜单关闭、Dialog 卸载、屏幕切换与删除触发项均有可确定的回焦。

关联票据（含合做或交接） [UI01](./01-public-controls-and-author-contract.md) · [UX 03](../../feature_2026-12-06-whole-project-ux-and-apple-motion/tasks/03-overlays-popovers-and-interruptible-primitives.md)。

当前代码入口 [feedback.tsx](../../../../../../../../packages/ui/src/components/feedback.tsx) · [motion.tsx](../../../../../../../../packages/ui/src/components/motion.tsx) · [index.ts](../../../../../../../../packages/ui/src/index.ts) · [TaskFolderMenu.tsx](../../../../../../../../plugins/tasks/src/ui/TaskFolderMenu.tsx)。

## 通过条件

- [ ] 键盘跳过不可用项，Esc 回触发项。打开模态再快速关闭，焦点可继续操作；触发项已移除则回到业务指定的后继。
- [ ] 鼠标、纯键盘与触摸产生同一业务结果，正常及减少动效下中途反转无重复回调；宿主仅显示一次反馈。

实施者完善受影响用例并只运行定向单测。浏览器、全仓检查及共享验收由 Lead 串行执行。已有验证入口 [dialog-motion.test.tsx](../../../../../../../../packages/ui/test/dialog-motion.test.tsx) · [t3-ui-06-modules.spec.ts](../../../../../../../../tests/e2e/workflows/t3-ui-06-modules.spec.ts)。

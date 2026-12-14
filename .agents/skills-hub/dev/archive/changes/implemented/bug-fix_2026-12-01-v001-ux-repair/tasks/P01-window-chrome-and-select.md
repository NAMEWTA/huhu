# P01 桌面窗控与全仓选择框

打开模态时原生窗控与顶栏共同暗化，任务、账本及其余第一方选择框在各自密度下都能居中选择。

- **规格范围**　§2 R1、§3 R2，图 1、2、8、9，D02、D03。登记 82 文件中 90 个封装调用、104 个裸调用及 1 个封装实现，分别核实公共层与特例。[R1](../spec.md#r1) · [R2](../spec.md#r2) · [逐行清单](../../../../../../tools/herdr-core/2026-12-01-v001-ux-fixes-change/t24r/report01.md#附录--第一方-select-与裸-select-定位)
- **直接依赖**　须取得 [P00](P00-prototype-confirmation.md) 的用户确认版本，包含 `#chrome` 的亮/暗模态、标准和紧凑 Select。[原型画面](../prototype/index.html#chrome) · [版本记录](../prototype-review.md)
- **独占实施范围**　窗控建窗/重绘、可信 IPC、preload、Dialog 模态与 WCO/标签栏几何。`core.css`、`view-etc.css` 的选择器规则，九处局部 CSS 的 Select 相关选择器。优先共享 CSS 覆盖，按实需修正局部。与 P02–P05 共用的文件按计划移交写权，本票拥有 Select 相关代码与像素证据入口。[window-chrome.ts](../../../../../../../../apps/desktop/src/main/window-chrome.ts#L14) · [preload](../../../../../../../../apps/desktop/src/preload/index.ts) · [Dialog](../../../../../../../../packages/ui/src/components/Dialog.tsx) · [安全盒](../../../../../../../../packages/workbench/src/shell/WindowTitleBar.tsx) · [core.css](../../../../../../../../packages/ui/src/styles/components/core.css) · [view-etc.css](../../../../../../../../packages/ui/src/styles/components/view-etc.css#L397) · [共享文件分工](../plan.md#ownership)

## 验收清单

- [ ] Windows/Linux 初始化与主题、焦点、模态变化后，核实 `titleBarOverlay.color` 为透明 `#00000000`，符号对比清楚。打开/嵌套/取消/关闭模态，主区及右上角底色连贯，按钮仍能按平台规则操作。
- [ ] 在浅/深色、普通/最大化/全屏和窄窗测 WCO 安全盒与两排右侧按钮矩形，交叠面积为零。验证热区、模态惰性及归还焦点。Linux/Web 和用户 Windows/macOS 实机分开填报。
- [ ] 如 Windows 用户实测出现 DWM 合成/悬停异常，按 R1 二号方案记录原图、将受限状态经 IPC 发给 Main，逐窗计数并调 `win.setTitleBarOverlay`。验证嵌套、异常关闭、换主题和非可信来源拒绝。无异常时报告采用透明方案及实测范围。
- [ ] 全仓索引逐文件标出覆盖方式。核对 `ledger.css`、`inbox.css`、`versioning.css`、`tasks.css`、`automations.css`、`notes.css`、`homecli.css`、`safe.css`、`shell.css` 九处。P02 后已删除的业务时区项在合并复核中标明出处。
- [ ] `@supports (appearance: base-select)` 分支中关闭态与箭头的 display、align-items、两向 padding、gap、末端 auto margin 和 flex 与 R2 一致，25px 旧留白仅在原生分支。检查文字、箭头各自中线偏差 ≤1 CSS px，标准/紧凑/窄宽、中英文长短值、禁用/焦点/展开均有实例和量值。
- [ ] `DateFields.tsx:144` 的日历月/年选择器在专用行高中居中，能跨年选月、选日。原生回退分支的键盘、聚焦、打开、选值与表单提交可用。[独立日历入口](../../../../../../../../packages/ui/src/components/DateFields.tsx#L144)

## 验证入口

- **实施者定向单测**　从仓库根一次一个文件。窗控透明值与可信状态更新拟补 `apps/desktop/test/window-chrome.test.ts`，执行 `pnpm exec vitest run apps/desktop/test/window-chrome.test.ts`。涉及窗口/浮层焦点时单独运行 [host-ui-contract.test.ts](../../../../../../../../apps/desktop/test/host-ui-contract.test.ts)。像素和原生命中由实际渲染验收。
- **Lead E2E**　实施者在 `tests/e2e/workflows/window-chrome-select.spec.ts`（拟新增，Linux / Web 可运行）编写「P01 模态窗控与两排操作的安全区」「P01 选择框中线、月年导航与原生回退」。Lead 从仓库根运行 `pnpm e2e tests/e2e/workflows/window-chrome-select.spec.ts -g 'P01' --workers=1`，保存量值与同状态截图。
- **Windows 实机**　原有 [window-chrome.spec.ts](../../../../../../../../tests/e2e/window-chrome.spec.ts#L159) 全文件有 win32 守卫。更新 `four themes and system mode` 的不透明侧栏色断言，保留 `native caption tracks focus` 与最小窗命中测试。随 P06 交用户在 100% / 125% / 150% 验证。Linux skip 计为未测。

[本票验收报告](../evidences/P01-window-chrome-and-select.md)

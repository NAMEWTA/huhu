# P01 桌面窗控与全仓选择框 — 验收证据

- **结论**：Linux 整合候选 `main@10e28897` 验证通过；Windows 100/125/150% DPI 与 DWM 实机合成、macOS 交通灯保留为「未验证（用户自测）」。
- **实施提交**：`f99c1661`（合并 `01c9be07`）、`ff800458`、`22d48dfc`（合并 `e1da6fd4`）、`03aaf643`（合并 `ff9f52ad`）、`10e28897`。

## 实测结果（`main@10e28897`）

| 验证项 | 命令与范围 | 结果 |
| --- | --- | --- |
| 桌面窗控单测 | `pnpm exec vitest run apps/desktop/test/window-chrome.test.ts`（及全量 Vitest `NODE_OPTIONS="--no-webstorage" pnpm test`） | 通过；核实初始化、换主题、焦点/失焦时 `titleBarOverlay.color === "#00000000"`，聚焦态用 `palette.text`、失焦态用 `palette.muted` |
| WCO 安全区与选择框 E2E | `env -u WAYLAND_DISPLAY XDG_SESSION_TYPE=x11 xvfb-run -a pnpm exec playwright test --workers=1 tests/e2e/workflows/window-chrome-select.spec.ts` | 2/2 通过：`P01 模态窗控与两排操作的安全区`（深浅模式叠层透明、模态打开时顶栏不可点、WCO 交叠面积为 0、Esc 回焦）、`P01 选择框中线、月年导航与原生回退`（Chromium 152 `base-select` 块向居中与上下对称内边距、`44px` 窄容器 Notes 选择器、跨年选月选日、`appearance: auto` 原生回退键盘改值与表单提交） |
| 静态门禁 | `pnpm lint`（含 `check-ui-colors`、`stylelint`、`check-css-*`）、`pnpm knip`、`pnpm check:ok-css` | 0 错误（`window-chrome-ipc.ts` 透明色已登记白名单） |
| 视觉对照（pi） | `v001-chrome-task-modal`、`v001-chrome-ledger-modal`（`temp/dev/2026-12-01-v001-workbench-completion/pi-reviews-final/final-b2.md`） | `v001-chrome-ledger-modal` PASS；`v001-chrome-task-modal` 弹窗居中、选择框对齐无裁切（提醒项在真实实现中收于可折叠高级分区，按 U04/P02 规格设计） |

## 关键记录与用户实机自测项

- **R1 方案说明**：采用 R1 §2.1 透明叠加层方案（`#00000000`），R1 §2.3 二号方案（模态生命周期 IPC）按规格留待 Windows 实机若出现 DWM 合成/悬停异常时再触发。独立复核指出浅色失焦态经模态暗化后符号对比度约 2.19–2.52:1，列为 Windows 实机重点观察项。
- **未验证（用户自测）**：Windows 100% / 125% / 150% DPI 浅深主题下原生窗控合成/悬停/命中（`tests/e2e/window-chrome.spec.ts` 在 Linux 按 win32 守卫跳过）、macOS 交通灯与全屏行为。

[对应实施票](../tasks/P01-window-chrome-and-select.md)

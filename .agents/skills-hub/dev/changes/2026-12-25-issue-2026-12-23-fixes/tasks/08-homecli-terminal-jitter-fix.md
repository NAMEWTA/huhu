# 08 homecli 新建 AI CLI 或终端严重抖动修复（P0 严重缺陷）

无前置任务。

TerminalView.tsx 已处理隐藏窗格和 shell grid。新增 DEC 2026 分帧与 fit 守卫。C1.02 管租约，单次尺寸变更只能发一条 resize。

扩展已有定向入口 `pnpm exec vitest run packages/ui/test/terminal-view.test.tsx`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

- **优先级**：**P0（严重阻塞缺陷）**
- **所属规格**：[spec.md §S8](../spec.md#s8-homecli-新建-ai-cli-或终端严重抖动修复p0-严重缺陷) · [design.md §2.7](../design.md#27-s8--homecli-终端稳态渲染与视觉覆盖) · [decisions.md D6](../decisions.md#d6-homecli-终端防抖动全面复刻适配-orca-conpty--dec-2026--stablecellfit--webgl-方案s8)
- **来源**：[homecli-terminal-jitter.mp4](../source/homecli-terminal-jitter.mp4)（2026-12-25 10 FPS 逐帧分析实证）
- **复刻权威参考（固定提交 `f4cacbba06cf64c1c922c9570756f008156562b0`）**：
  - `temp/sources/orca/src/shared/terminal/protocol/escape/terminal-synchronized-output-scan.ts`
  - `temp/sources/orca/src/renderer/src/components/terminal-pane/pty-connection/output/write-pty-output-to-xterm.ts`
  - `temp/sources/orca/src/shared/terminal/pty/native-process/xterm-conpty-options.ts`
  - `temp/sources/orca/src/renderer/src/lib/pane-manager/terminal-fit/terminal-stable-cell-fit-addon.ts`
  - `temp/sources/orca/src/renderer/src/lib/pane-manager/terminal-fit/pane-fit.ts`
  - `temp/sources/orca/src/renderer/src/components/terminal-pane/terminal-xterm-overrides.css`
- **写入边界**：
  - `packages/ui/package.json`（引入 `@xterm/addon-webgl`）
  - `packages/ui/src/components/TerminalView.tsx`
  - `packages/ui/src/components/terminal-sync-output.ts`（新增：DEC 2026 同步帧扫描与聚合调度）
  - `packages/ui/src/components/terminal-stable-fit.ts`（新增：稳定单元格尺寸 FitAddon）
  - `packages/ui/src/styles/base.css`（合入 xterm 6 DOM 覆盖样式）
  - `plugins/homecli/src/ui/ScopedTerminal.tsx`、`LiveWorkspaceTerminal.tsx`、`WorkspaceCanvas.tsx`（传递宿主 Windows ConPTY 元数据并消除无关 `displayOptions` 重建）
  - `packages/ui/test/` 定向单测与 Playwright spec

## 实机视频与源码根因

10 FPS 逐帧核对 `homecli-terminal-jitter.mp4` 证实：静止状态下 Pi TUI 底部输入框横线、光标和两行状态栏（工作目录、`0.0%/262k`、模型名）以 100–300ms 频率反复消失/错位/重现，`00:03.200` 清晰拍到半帧撕裂态。对照 Orca 源码确认四大根因：
1. `TerminalView.tsx:459` 直接将每个 WS chunk 裸写进 `term.write(bytes)`，缺少 **DEC Mode 2026 (`\x1b[?2026h` / `\x1b[?2026l`) 跨分片同步帧聚合** 与 ConPTY 瞬态光标切换保护；
2. `TerminalView.tsx:240` 缺失 **`windowsPty: { backend: "conpty", buildNumber }`** 选项；
3. 缺失 **WebGL 渲染器 (`@xterm/addon-webgl`)**、**`StableCellFitAddon`**、**无变化跳过 `fit.fit()`** 以及 `displayOptions` 浅比较防抖；
4. 缺失 **xterm 6 DOM 覆盖样式**（`.xterm-viewport` 屏蔽原生滚动条防列宽抖动、`.xterm-helper-textarea { caret-color: transparent }` 消除 Windows 隐藏输入框残影光标）。

## 目标行为

1. **DEC Mode 2026 帧同步与防撕裂写入**：移植 Orca `scanSynchronizedOutput` 核心逻辑，跨 chunk 保留 `markerTail` 识别同步帧起止；帧打开期间合并分片并在闭合（或安全上限超时兜底）时原子写入 `term.write`，Windows ConPTY 同步帧内过滤冗余瞬态光标切换。
2. **Windows ConPTY 正确配置**：为 Windows 本机终端传递 `windowsPty: { backend: "conpty", buildNumber }`（`buildNumber < 21376` 时省略 `buildNumber`），非 Windows 远端终端不启用。
3. **稳定尺寸测量与零冗余 resize**：引入 `StableCellFitAddon`，在 `measure()` 中当 `proposed.cols === term.cols && proposed.rows === term.rows` 时直接跳过 `fit.fit()`/`term.resize()` 与 WS `resize` 发送；对 `displayOptions` 做字段浅比较避免父组件重渲染误触发 `term.options = ...` 与 `scheduleFit()`。
4. **WebGL 渲染与安全回退 + xterm 6 CSS 覆盖**：为可见终端按需挂载 `WebglAddon` 并在不支持或 `onContextLoss` 时自动平滑降级 DOM 渲染，隐藏/卸载时释放 WebGL 上下文；在 `base.css` 落地 xterm 6 滚动条与光标覆盖样式。

## 验收标准

- **AC8.1**：单测验证跨越 4 个 WS chunk（含跨 chunk 断裂 marker）的 `\x1b[?2026h ... \x1b[?2026l` 同步帧在闭合前不触发半帧 `term.write`，闭合后原子提交整帧；未闭合畸形流在兜底超时后自动释放不卡死。
- **AC8.2**：单测验证容器亚像素抖动及 `displayOptions` 同值新引用重渲染时，不重复触发 `term.resize()` 或 WS `resize`；验证 WebGL 不可用/丢失上下文时安全降级至 DOM 渲染不抛错。
- **AC8.3**：单测验证 Windows 本机终端携带 `windowsPty: { backend: "conpty", buildNumber }`，远程非 Windows 终端不误设。
- **AC8.4（Windows 实机验收）**：在 Windows 桌面端 `homecli` 新建 `pi`、`codex`、`claude` 及普通 PowerShell 终端静置 10 秒 + 连续输入，底部输入框横线、光标和底栏全程稳固，零半帧撕裂、零闪烁抖动。

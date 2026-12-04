# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task17.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task17.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report17.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/07-host-reconnect.md（由 Lead 写，你不改）
- 执行结果 — done

## 成果与运行指针

- `hc/core` 已快进到 `b7dc6f84`，并提交 `b0af5579dfce0ee87841da6b687ba420cc6616b0`（`fix(homecli): 统一机器连接状态点`）。工作区干净。
- `plugins/homecli/src/ui/HomecliModule.tsx` 将 Space 页头与提交图谱页头接入同一套机器状态点样式。Space 页头使用同一状态生成文字和状态点。图谱继续使用共享图谱组件，由 Home CLI 给其页头状态点提供样式。
- `plugins/homecli/src/ui/HcMachinesDialog.tsx` 和 `plugins/homecli/src/ui/SessionBrowser.tsx` 将机器管理及「未归类」页头接入共享样式。`plugins/homecli/src/ui/workbench-tools.css` 用灰色空心点表示未连接、绿色实点表示已连接、带横线红点表示连接失败、虚线圈表示连接中。强制颜色模式使用系统颜色区分形状，状态文字直接保留在 DOM。按 Modern Web Guidance 核对了装饰点与可访问状态文字，桌面环境核对为 Electron `44.9.1` / Chromium `152.0.7977.167`。[v5 四态样式](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.css#L967-L974) · [v5 Space 页头](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L89-L91)
- 侧栏机器行按 v5 使用状态文字。侧栏离线会话与窗格共用 `SessionMarker`，原有「待核对」是空心环。`plugins/homecli/test/workbench-motion.test.tsx` 读取实际样式，校验 Space 页头未连接时是透明填充、实线边框，重连后为绿色填充，并核对侧栏、窗格、图谱和「未归类」的离线状态。[v5 侧栏](https://github.com/NAMEWTA/huhu/blob/9489bc4d4182fe4b3386dfc2e748a67d94383f02/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/prototype/workbench.js#L65-L87)

### 已运行

- `volta run --node 24.22.1 pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx` 在共享验证锁内运行，38 项通过。日志含 Vitest workspace 弃用和 jsdom 不识别 `<search>` 的既有提示。
- `volta run --node 24.22.1 pnpm --filter ./plugins/homecli exec tsc --noEmit -p .` 在同一共享验证锁内运行，通过。
- 五个改动文件通过 `oxfmt`，四个 TSX 文件通过 `oxlint -c oxlint.json`，`git diff --check` 通过。[task17 运行附件](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task17/)

### 未运行，待 Lead 复验

- `tests/e2e/agents/homecli-machines.spec.ts`
  - `hc01 A14 窄窗的机器行展开完整 SSH 目标与原因，键盘重试一次并刷新当行`
  - `hc07 A5 A7 断线保留布局并撤销旧输入，同代重连、改名和地址复用逐一核对`
  - `hc07 A14 机器管理保持当前行，展示失败原因并重试到已连接`
- `tests/e2e/agents/homecli-workbench-tools.spec.ts` 中的 `hc05 同标签跨检出切换时文件、变更、图谱和下一次启动跟随原窗格`。
- `tests/e2e/visual-stage3.spec.ts` 重拍 `stage3-offline`、`stage3-reconnected`，核对 Space 页头从空心点恢复为实点。重拍 `stage3-machines`、`stage3-unclassified`、`stage3-graph`，核对共用状态点的呈现。实际 Electron 渲染及强制颜色模式留待 Lead 核对。
- 构建、打包、全仓类型检查、全仓 lint 和 `pnpm knip` 均未运行。

## 阻碍与接续

无。

## Lead 验收

2026-12-04 Lead：合入 `92475f36`：homecli 六 spec 47 全过（含 hc01 A14、hc07 A5 A7、hc07 A14、hc05）。[运行](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-09/summary.txt)。done。

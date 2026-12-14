# UX12 开发取证准备回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release`
- terminal_address — `t2dw`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dw/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dw/report01.md`
- 原票 — [UX12](../../../../dev/archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/tasks/12-integrated-verification-gpt-review-and-release.md)
- 执行结果 — `done`，取证夹具交回 Lead，候选终验待 Lead 执行。
- 检出 — `/home/wta/projects/huhu/.agents/dev/worktree/seven-ux-perf`，`batch/seven-ux-perf`
- 交付提交 — `f13c8ebab545b37a33d249c68a6317a2cc27fb5a`。从 `f6c41e22` 起依次为 `83307273`、`d6ca6396`、`9bc3fc62`、`038d3241`、`3acfbbbc`、`f13c8eba`。

## 实际改动

- 独立 `tests/e2e/workflows/ux-motion-budget.spec.ts` 与四个专属 helper。启动前通过现有任务夹具、Inbox 语义文件和 Ledger 写入校验生成临时 Vault。服务分别确认任务、收件、流水各 1,000 条。任务/收件列表通过实际搜索核对尾项可达，流水宽屏用真实筛选核对最早一笔。列表可使用虚拟化、分批或惰性挂载。
- 桌面基线和候选使用同一入口，记录实际应用构建 SHA、Electron/Chromium、内容窗口、显示模式、DPR、宿主资源和 Apple 浅深色。通过持久化设置并重载真实工作台使主题生效，保留前置条件失败记录。
- 其余桌面入口覆盖 Ledger 表单、锚定浮层、图表下钻与期间更新、任务完成预览与五秒后的行退出、命令面板和抽屉约 100ms 反向关闭、入场时切到系统减少动效。独立前台 Chromium 以 Web 1280×800 和 H5 390×844 分开采样。宽屏补跨断点，H5 标明真实触摸仿真输入与粗指针。任务折叠和中断记录独立观测字段，供核对动画是否确实发生。
- 每主题和动作预热一次并留 Chromium filmstrip，再取 20 次。测量 trace 保留输入、settled、运行任务、样式、布局、绘制和合成相关事件。按非零 `interactionId` 对齐可信 `pointerdown`，要求显式 Chromium 呈现事件、排除浏览器回退。刷新节拍从前台 rAF 实测，与应用反馈、Chromium 呈现、系统报告的显示模式分开记录。现代 Web Guidance 用于核对交互时序语义和 API 支持，测量直接用 CDP 证据。

## Lead 旧基线与重分析结果

应用构建为 `f6c41e2213d5184ffde6c3c3710c52e98e49eabc`，Electron 44.9.1 / Chromium 152.0.7977.167，Linux 桌面 1280×800、DPR 1、鼠标、Apple 浅色和深色、正常动效。两主题前台 rAF 中位间隔均为 16.7ms，渲染节拍约 59.88Hz。旧原件没有物理显示刷新率证据，120Hz 未采集。首轮在主题初始化失败，修正后 Lead 实跑了明暗两组，均超出预算。

| 主题 | 动作（按列表顺序） | 输入窗口 | 业务反馈 P95（ms） | 输入到呈现 P95（ms） | >33.4ms 间隔 / 总间隔 | 慢帧 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| light | 打开 0 | 20 | 369.100 | 385.310 | 40/40 | 100.00% |
| light | 关闭 0 | 20 | 344.300 | 363.770 | 20/40 | 50.00% |
| light | 打开 1 | 20 | 370.500 | 386.472 | 40/40 | 100.00% |
| light | 关闭 1 | 20 | 335.300 | 354.098 | 20/40 | 50.00% |
| light | 打开 2 | 20 | 363.600 | 379.489 | 40/40 | 100.00% |
| light | 关闭 2 | 20 | 331.500 | 349.192 | 20/40 | 50.00% |
| dark | 打开 0 | 20 | 423.700 | 441.061 | 40/40 | 100.00% |
| dark | 关闭 0 | 20 | 407.000 | 425.358 | 20/40 | 50.00% |
| dark | 打开 1 | 20 | 429.600 | 449.206 | 40/40 | 100.00% |
| dark | 关闭 1 | 20 | 394.900 | 416.026 | 21/40 | 52.50% |
| dark | 打开 2 | 20 | 438.000 | 454.651 | 40/40 | 100.00% |
| dark | 关闭 2 | 20 | 409.000 | 429.105 | 20/41 | 48.78% |

240/240 个输入窗口均能界定，240/240 匹配实际 Chromium 呈现。以第一笔浅色打开为例，输入跨帧实际为 367.695ms，输入前最后 rAF 回调到反馈 rAF 回调间隔为 371.112ms。原 rAF 间隔漏掉主线程长阻塞，旧 0% 结果作废。现在按相邻 Chromium `AnimationFrame::Render` 的单调时间戳计数，跨输入间隔从输入前最后一个渲染起点算起，同一窗口每个渲染间隔计一次。呈现 P95 按可信输入到与 `EventTiming` 结束对齐的具名呈现事件计算；若需确认具体画面变化，则检查对应 filmstrip。非 GC 长任务每组旧样本有 20–30 个，因果归属需核对 trace。

- [精确重分析 JSON](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux12-before-f6c41e22/trace-reanalysis.json)
- [原始旧基线指标与 trace 路径](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux12-before-f6c41e22/electron-baseline-1796897754444-366740/metrics.json)
- [第一次主题失败日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux12-before.log)
- [修正主题后 Lead 运行日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux12-before-theme.log)

用 Node 26 在交付检出只读复算。发布的 JSON 按 `3acfbbbc00afc255e3653eee4731c4072c4c8c22` 计算，交付版本继续使用同一统计函数。

```bash
cd /home/wta/projects/huhu/.agents/dev/worktree/seven-ux-perf
UX12_BASELINE_DIR=/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/ux12-before-f6c41e22 \
  node --input-type=module - <<'JS'
import { readFileSync } from "node:fs";
import path from "node:path";
import { summarizeUxMotionActions } from "./tests/e2e/helpers/ux-motion-trace.ts";

const source = path.join(process.env.UX12_BASELINE_DIR, "electron-baseline-1796897754444-366740", "metrics.json");
const { stages } = JSON.parse(readFileSync(source, "utf8"));
for (const { theme, cadence, journeys } of stages) {
  for (const { tracePath, summary } of journeys) {
    const samples = summary.actions.flatMap(action => action.samples);
    for (const { samples: details, ...action } of summarizeUxMotionActions(tracePath, samples, cadence.band)) {
      console.log(JSON.stringify({ theme, hz: cadence.estimatedRendererHz, ...action }));
    }
  }
}
JS
```

## 验证与接续

- worker 已核对指定文件、提交与工作树，格式化本票文件并通过 `git diff --cached --check`。用 Lead 的两组 CDP 原件运行只读重分析，确认 240 窗口重新得到表中指标。没有预留或启动本票的测试进程。
- 未运行 — worker 单测、E2E、构建、全仓检查及视觉矩阵。Lead 的旧基线实跑覆盖 `d6ca6396` 的主题修正与早期测量代码。最终搜索可达性、增强 trace 与额外旅程均待 Lead 实跑。120Hz、Windows/macOS、真机 H5 和安装包性能仍无证据。
- 使用 `HUHU_UX12_MOTION=1` 启用本票，`HUHU_UX12_DESKTOP_APP` 选应用构建根目录，`HUHU_UX12_OUTPUT` 可指定证据目录。准备原生显示可容纳 1280×800 内容窗口，并以同样条件量基线和候选。独立 Web 用例通过临时 Vault 的本地公开 Host 在前台 Chromium 运行。可用 `HUHU_UX12_DISPLAY_HZ` 填入另行实测的 Web 显示模式，渲染节拍仍现场采样。

```bash
HUHU_UX12_MOTION=1 pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts -g 'UX12 Electron baseline'
HUHU_UX12_MOTION=1 pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts -g 'UX12 Electron · Ledger dialog'
HUHU_UX12_MOTION=1 pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts -g 'UX12 Electron · task completion'
HUHU_UX12_MOTION=1 pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts -g 'UX12 Electron · command palette'
HUHU_UX12_MOTION=1 pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts -g 'UX12 Web 1280'
HUHU_UX12_MOTION=1 pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts -g 'UX12 H5 390'
```

## 仍由 Lead 承接的指南覆盖

| 项目 | 现有入口或待采项 |
| --- | --- |
| 三模块快速切换、收件箱大列表桌面分栏、图片目录往返、工作台拖拽 | 复用 `tests/e2e/motion-perf.spec.ts`。本票补 Web 的真实库存和跨断点窗口。 |
| 任务 1,000 行持续滚动、其它大库吞吐和输入专项 | 复用 `tests/e2e/perf.spec.ts`。本票尾项证据走真实搜索，独立统计详情开合和完成预览。 |
| 同轮五次快速反复开关、抽屉触屏跟手滑出、MasterDetailPane 左缘返回 | 本票测 20 个单次约 100ms 反向关闭窗口与 H5 触点开合。五连操作和物理手势需另跑。 |
| 任务五秒后折叠 | 本票留预览、退出 Mark、真实任务写入和 `data-collapsing` 观察。折叠自身帧指标及用户撤销点击的完整对照需另验。 |
| CollapsibleHeader 图片详情滚动 | 复用既有图片往返作为功能入口，详情头滚动专项留实机。 |
| Ledger 图表更新 | 流水下钻有 20 次采样，期间切换有画布变化和一次 filmstrip。ECharts 插值全过程预算需单独测。 |
| 动效期间临时切换应用设置、减少动效 Spinner、纯键盘完整旅程 | 本票触发浏览器系统减少动效与部分 Esc；应用设置切换、Spinner 和系统键盘走查待验。 |
| 320px、820px 精确视口及 1280px→390px 原生窗口拖拽 | 本票独立 Web 1280→390 改内容视口，桌面原生 1280×800。其余视口和原生拖拽需在按 G03 限制的入口走查。 |
| Vault 切换、全局草稿捕获、首页、通知、十模块主流程和全视觉矩阵 | 保留原 UX12 亲手验收和 C09 同候选串行验证。 |
| 独立 GPT 终审、实包、发布与归档 | 由 Lead 在冻结候选上完成。 |

## Lead 验收


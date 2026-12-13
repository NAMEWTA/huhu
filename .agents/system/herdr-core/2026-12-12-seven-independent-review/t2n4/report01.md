# t2n4 独立返工回执

| 项目 | 记录 |
|---|---|
| 身份 | Herdr Core `t2n4`，Codex 独立实施者，任务单指定 GPT 6.3 Astra xhigh |
| 任务 | P1-03 · UX12 正常动效测量与原件复算 |
| 原候选 | `758a21e44f124156a35f8b345d07e142fe7f44f2` |
| 独立提交 | `3ca61cbbaa016fff354fcf20f1d8feec49321fa0` |
| 分支 | `batch/recheck-normal-motion` |
| 状态 | **代码已交付，等待 Lead 集中复验** |

## 已交付覆盖

- **命令面板**独立采样正常开合、100ms Escape 打断和系统减动，检查搜索框实际展开、结果浮层、退场及回焦。通过 Chromium 动画轨迹区分正常完成和中途打断。
- **账本图表**保留明细弹窗测量，新增一月与二月的双向期间切换。每个方向在 Apple 浅深主题分别预热一次、正式采样 20 次，检查目标横轴、画布变化、后续绘制和 ECharts `finished`。
- **成本窗口**保留原始 `settled`，延伸至已关联的显式业务呈现及真实动画结束，重新统计帧、布局、样式和长任务。保留原预算阈值。
- **原件复算**新增 `--recompute`，提前打断的旧样本保留诊断成本并标为不完整，缺少正式输入的账本截图不能补算为合格样本。
- **单测**新增迟到呈现、跨界长任务、动画标识复用、打断时序、减动分类、图表完成标记缺失及错线程反例。

仅修改授权范围内六个文件，未修改产品代码。已执行 Modern Web Guidance 的 `search` 与 `retrieve`。提交后工作区干净。

## 待验命令

由 Lead 在满足资源准入条件后串行执行。

```bash
pnpm exec vitest run apps/desktop/test/ux-motion-trace.test.ts

node --test --test-concurrency=1 scripts/ux-motion-wheel.test.mjs
```

原候选的 60Hz、120Hz 原件可分别复算。

```bash
E=/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/frozen-758a21e44f124156a35f8b345d07e142fe7f44f2

node scripts/ux-motion-compare.mjs --recompute "$E/motion-metrics"
node scripts/ux-motion-compare.mjs --recompute "$E/120-metrics"
```

原件缺失或不符合新测量口径时，复算输出诊断 JSON 并返回非零退出码。

新候选专项采样命令如下，60Hz 和 120Hz 应使用各自实际显示环境及独立输出目录。

```bash
HUHU_UX12_MOTION=1 \
HUHU_UX12_OUTPUT="temp/dev/2026-12-06-whole-project-ux-and-apple-motion/recheck-$(date +%s)" \
pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts \
  -g 'command palette|Ledger dialog' --workers=1
```

整批布局对照继续使用：

```bash
node scripts/ux-motion-compare.mjs <对照原件目录> <候选原件目录> [同版对照补录目录]
```

## 未运行与未交付项

依派发单，未运行单测、E2E、原件复算、类型检查、构建或安装，未操作远端，未派发其他会话。

账本测量预载两个期间，覆盖同一图表实例的数据更新。探针通过 React 包装组件取得 ECharts 实例，依赖当前组件结构，需由 Lead 实测确认。

**尚未交付新候选实测指标、连续帧、布局无回归结论及独立终审结论。P1-03 的验收状态仍待复验。**
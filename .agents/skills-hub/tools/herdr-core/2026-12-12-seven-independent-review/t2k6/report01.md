# t2k6 · P1-03 独立返工回执

**实施完成，待 Lead 集中复验。**

| 项目 | 记录 |
|---|---|
| 身份 | Herdr Core `t2k6`，独立实施者 |
| 任务 | UX12 首次呈现、延迟退场及布局性能证据 |
| 原候选 | `2772cebf47b865a15b17b0605852a8e15ce20159` |
| 独立提交 | `83e8293f648624e57a9200a122e8b49e0fd65068` |
| 分支 | `batch/recheck-motion` |
| 工作树 | 提交后干净 |

## 一、交付覆盖

- **延迟退场**。跟踪同一任务行进入折叠、实际启动动画、完成动画和移除，独立统计退场帧间隔、边界停顿、长任务及布局耗时，排除撤销等待时间。
- **首次呈现**。按可信鼠标、触摸、Escape 键和滚轮分发关联业务反馈所在渲染帧及显式合成呈现。保留 Event Timing 独立结果，分类记录缺失、歧义、回退和无合成帧身份。正式呈现不足 20 次时不计算整组 P95，验收断言失败。
- **布局对照**。新增 `scripts/ux-motion-compare.mjs`，从原始 trace 复算逐样本 Layout 和 Recalculate Style，按相同条件比较总耗时、中位数和 P95。缺少可比样本退出码为 1，存在耗时增长待复核时为 2。
- **回归用例**。新增 `apps/desktop/test/ux-motion-trace.test.ts`，覆盖四类输入、错误帧关联、不完整样本、退场独立预算和布局裁边。

保留原 1,000 条夹具、浅深主题、每动作预热一次及正式 20 次、100ms P95、60Hz 慢帧低于 5%、非 GC 长任务为零和 120Hz 单列报告。未修改生产代码。

已执行 Modern Web Guidance 的搜索与获取流程，采用分离输入绘制、业务反馈及实际呈现的测量原则。

## 二、旧同机原件复用

```bash
R=/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release
E="$R/frozen-2772cebf47b865a15b17b0605852a8e15ce20159"
```

| 原件 | 可复用范围 |
|---|---|
| `$E/motion-metrics` | 60Hz 原入口窗口、布局、样式、长任务及帧数据 |
| `$E/120-metrics` | 120Hz 任务详情前后对照 |
| `$R/ux12-before-f6c41e22/electron-baseline-1796897754444-366740` | 动效改动前任务详情历史基线 |

旧原件可利用业务反馈时间及帧身份进行辅助重建，结果单列为 `reconstructed`。缺少精确反馈标记时不计入新正式呈现门槛。旧任务退场缺少开始标记，两组 Escape 缺少独立输入窗口，须补录。

读取时主检出 `apps/desktop/out/build-info.json` 仍指向 `2772cebf4`。建议 Lead 在覆盖该构建前完成对照补录。

## 三、待验命令

由 Lead 核对资源后串行执行。以下命令使用已整合本提交的测量代码。

```bash
O="$PWD/temp/dev/ux12-recheck-$(git rev-parse --short HEAD)"
mkdir -p "$O"

pnpm exec vitest run apps/desktop/test/ux-motion-trace.test.ts
```

**原候选补录**，使用上述仍对应原 SHA 的桌面构建。

```bash
/tmp/huhu-seven-keyring env \
  HUHU_UX12_MOTION=1 \
  HUHU_UX12_DESKTOP_APP=/home/wta/projects/huhu/apps/desktop \
  HUHU_UX12_OUTPUT="$O/reference-extra" \
  pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts \
  -g 'task completion and five-second departure|command palette and drawer interruption' \
  --workers=1 --output="$O/reference-results"
```

**最终候选复验**，沿用原件 `artifact-commands` 第 34、35 行的命令和显示环境，输出改至新目录。

```bash
/tmp/huhu-seven-keyring env \
  HUHU_UX12_MOTION=1 HUHU_UX12_OUTPUT="$O/motion-metrics" \
  pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts \
  tests/e2e/workflows/ux-motion-extra.spec.ts \
  --workers=1 --output="$O/motion-results"

/tmp/huhu-seven-virtual120 env \
  HUHU_UX12_MOTION=1 HUHU_UX12_OUTPUT="$O/120-metrics" \
  pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts \
  -g 'UX12 Electron baseline' \
  --workers=1 --output="$O/120-results"
```

**布局及样本对照复算**

```bash
node scripts/ux-motion-compare.mjs \
  "$E/motion-metrics" "$O/motion-metrics" "$O/reference-extra" \
  > "$O/layout-60.json"

node scripts/ux-motion-compare.mjs \
  "$E/120-metrics" "$O/120-metrics" \
  > "$O/layout-120.json"

node scripts/ux-motion-compare.mjs \
  "$R/ux12-before-f6c41e22/electron-baseline-1796897754444-366740" \
  "$O"/motion-metrics/electron-baseline-* \
  > "$O/layout-before-ux.json"
```

## 四、未交付及未运行项

按任务单授权，未运行单测、E2E、原件复算、构建、安装或其他验证，未操作远端，未派发其他会话。

尚无新候选实测结果，首次呈现完整率、实际退场预算及布局无回归结论均待 Lead 复验。**本回执交付测量实现和独立提交，不签收 P1-03 的最终性能验收。**

Lead 已核对并收取独立提交，运行结论由集成验收记录。

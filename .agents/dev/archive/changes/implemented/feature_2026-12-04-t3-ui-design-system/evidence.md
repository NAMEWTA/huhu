# Issue #22 设计系统 — 整体验收

- 规格 — [spec.md](spec.md) · 计划 — [plan.md](plan.md) · 确认原型 — [prototype-review.md](prototype-review.md)（指纹 `8654faf4da7942cb7e9cb9002a81129a46814f442af84968c0ac545563280877`）
- 实施 — Herdr Core 全 GPT 团队（Codex `gpt-6.2-sol` xhigh：t2c1–t2c6），Lead `t2br`。协作记录：[topic](../../../../../system/herdr-core/2026-12-04-t3-ui-design-system/topic.md) · [manifest](../../../../../system/herdr-core/2026-12-04-t3-ui-design-system/manifest.tsv)
- 集成分支 `t3/frame`（检出 `.agents/dev/worktree/wave-t3-settings`），依次合入 01→02→04→03→05→06（`3ac7b464`、`b9a127fe`、`3f8c29aa`、`a8c138a1`、`8c380c8c`、`4ffda3d6`），随后为全量验收修正。版本同步为 0.0.3（`0559f477`）。
- 最终候选 — `55d4e8b6acdf0d6a0c709f42ad3f39c3df8cfd07`，相对 `main@23e6baf1` 70 个提交、192 个文件 +6822/−2800。

- 归档 — 2026-12-05 按 `implemented` / `feature` 由 `.agents/dev/changes/2026-12-04-t3-ui-design-system/` 移至本目录；随 v0.0.3 发布。

## 票据验收

| 票据 | 报告 |
| --- | --- |
| 01 共享控件尺寸、状态与反馈 | [evidences/01-shared-controls.md](evidences/01-shared-controls.md) |
| 02 界面密度设置与设置组 | [evidences/02-appearance-settings.md](evidences/02-appearance-settings.md) |
| 03 数据表与阅读表 | [evidences/03-data-and-reading-tables.md](evidences/03-data-and-reading-tables.md) |
| 04 外壳、手机左侧抽屉与命令面板 | [evidences/04-shell-and-navigation.md](evidences/04-shell-and-navigation.md) |
| 05 homecli 与 SSH 工作区 | [evidences/05-homecli-ssh-workspaces.md](evidences/05-homecli-ssh-workspaces.md) |
| 06 其余模块接入与长期规范 | [evidences/06-module-adoption-and-standards.md](evidences/06-module-adoption-and-standards.md) |

## 最终候选全量结果（Linux，Lead 串行，`verify.lock`）

日志在 `temp/dev/2026-12-04-t3-ui-design-system/final3/`（不入库）。E2E 环境额外设置 `HUHU_CODEX_DISPATCH_BIN`（固定 Codex 0.170.0）与 `HUHU_HOMECLI_HC_BIN`（本机 herdr-core），因此比前两轮多启用了 Codex 与 homecli 实机用例。

| 套件 | 结果 |
| --- | --- |
| `pnpm test` | 342 文件通过 / 11 跳过；3667 例通过 / 43 跳过 |
| `pnpm typecheck`（逐包串行） | 通过 |
| `pnpm lint`（含 CSS 层、类名、归属、重复与颜色检查） | 通过 |
| `pnpm knip` | 通过 |
| `pnpm build`（含 OK 样式冲突守护） | 通过 |
| `pnpm e2e`（1 worker，xvfb） | 700 通过 / 1 失败 / 435 跳过（1.4h） |

唯一失败为 `editor-s3-parity.spec.ts`「B06：鼠标拖选…」，在实施前的 `main@23e6baf1` 上同样失败，非本 Change 引入，未处理。跳过项为需要安装包（`HUHU_U0_DESKTOP_APP`/候选安装包）或其他平台前置的用例，安装包级验收由发布 CI 的 `e2e:packaged` 承担。

前两轮全量（`final/` 候选 `4ffda3d6` 系列、`final2/` 候选 `94459d23`）暴露的失败均已根因修复并在最终候选复验：样式层顺序（入口页内联 `@layer`）、设置刷新并发导致密度单选失焦、触摸档行距、抽屉 Esc、详情转场抢焦（`MasterDetailPane`）、homecli 审查在辅助栏的差异列挤压（改为纵向 `hu-stack`）、accent-soft 对比度、homecli/SSH 归焦，以及大量窄窗测试改走 D3 抽屉入口。逐项记录见 [t2c5](../../../../../system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/) 与 [t2c6](../../../../../system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/) 的 task/report。

## 完成条件逐项

| ID | 结论 | 依据 |
| --- | --- | --- |
| [A01](spec.md#a01) 间距 | 通过 | 01/02/03/06 落地 token 与共享组件；`tests/visual` 计算样式与 widths 矩阵在整合候选通过（`final/visual-after.log`：计算样式失败项 0） |
| [A02](spec.md#a02) 状态与触摸 | 通过 | 01 共享控件逐态单测、`t3-ui-01`/`t3-ui-02` E2E；触摸档 44px 与命中层在全量 E2E 通过 |
| [A03](spec.md#a03) 图标图谱 | 通过 | 01/05/06 按 [图谱](research.md#3-图标图谱) 接入；homecli 图标尺寸修正 `c7182eee`；无障碍名称由 E2E 定位器覆盖 |
| [A04](spec.md#a04) 主题、字号、长内容 | 通过 | 主题生成器对比度测试（四主题浅深，`4eefe740`）、visual 四主题快照与 widths 矩阵 |
| [A05](spec.md#a05) 键盘/鼠标/触摸、复制回执、抽屉 | 通过（Linux） | `t3-ui-04-shell`、`t3-ui-05`、`t3-ui-06` E2E 与相关回归在最终候选通过；真实剪贴板经 Electron 宿主。Windows/macOS 实机触摸与原生窗控未验 |
| [A06](spec.md#a06) 宽度矩阵 | 通过 | `tests/visual/widths.spec.ts` 矩阵扩为 1920…300（含 819/820、390、320）；H5 部署与手机服务连通按 spec 由 #21 负责，未验 |
| [A07](spec.md#a07) DataTable 与工作区无回归 | 通过（Linux） | `t3-ui-03` E2E（199/200/201 阈值、滚底、列宽、粘头）、homecli/SSH/编辑器全量 E2E 通过（B06 为基线既有） |
| [A08](spec.md#a08) 性能 | 部分通过 | 最终候选 `55d4e8b6` 的 `motion-perf.spec.ts` 按 A08 口径采集 Chromium trace：60Hz、预热后每旅程 20 次，Electron 与 Web × 小/大夹具 × 5 个旅程（收件箱三条记录、共享图片往返、三个工作台标签切换、首页翻转与拖动、导航与通知抽屉）共 20 组全部达标：首反馈 P95 最大 59.5ms（≤100），>33.4ms 帧占比最大 0.96%（<5%），动效长任务 0。终端 10 MiB 期间输入 p95 32.6ms。表格滚动与主题/密度切换未单独成旅程采样，记为未验。指标与 trace 保存于 `temp/dev/2026-12-04-t3-ui-design-system/motion-perf-final3/` |
| [A09](spec.md#a09) 视觉 | 通过 | 实施前 `main` 建 `t3-ui` 基线，整合候选 `visual:compare` 的差异为有意设计变化，Lead 逐页对照确认原型后建立新基线 `t3-after`。两套基线与原型截图保存于 `temp/dev/2026-12-04-t3-ui-design-system/visual/`。与原型的已知差别：设置页保留主题预览卡和字号滑块（原型未列为变更）；原型首页为简化场景 |

## 未验与边界

- A08 中表格滚动与主题/密度切换两类场景的专项 trace；120Hz 样本；Windows/macOS 实机缩放、触摸与原生窗控；H5 部署连通（#21）。
- 虎虎动物动效按 D4 暂缓，首页使用静态 BrandMark。
- 三平台安装包与安装包级 E2E 由 v0.0.3 发布 CI 产出并通过，见 [发布记录](../../../../deploy/github/releases/2026-12-05-0.0.3.md)。

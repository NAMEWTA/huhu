# 跨模块、双宿主与流畅度验收 · 产品验收

**通过（Linux）。** 在阶段一候选 7 `9b593014ad783f85eb4d6c734183f9bd487e29aa` 上，Electron 与独立 Web、小／大两档 Vault 的动效预算全部满足，全量 E2E 与 Linux 视觉对照通过。阶段一基线为只改验收脚本计数的 `9eb5a629480a9f09b3203460e3994b462450a484`（批次 X3）。[原票](../tasks/11-integration.md) · [原型走查](../prototype-review.md)

## 动效预算

「mo11 交互动效首反馈 P95、慢帧占比与长任务预算」每个旅程重复 20 次，Chromium 152 / Electron 44.9.1，60 Hz。预算：首反馈 P95 ≤ 100 ms，慢帧（>33.4 ms）< 5%，动效引起的 >50 ms 长任务为 0。

| 夹具 / 宿主 | 旅程 | 最差首反馈 P95 | 最差慢帧占比 | 长任务（含 GC 归类） | 采样帧 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 小 / Electron | 5 | 30.7 ms | 0.00% | 0（0） | 3494 |
| 小 / Web | 5 | 32.7 ms | 0.00% | 0（0） | 5235 |
| 大 / Electron | 5 | 52.1 ms | 1.20% | 0（0） | 3687 |
| 大 / Web | 5 | 67.6 ms | 0.89% | 0（0） | 5519 |

五个旅程为收件箱三条记录、共享图片往返、三个工作台标签、首页翻卡与拖动、导航与通知抽屉，覆盖请求 02、03、06、12、14、16。候选 6 中大 Vault / Web 的「三个工作台标签」切回首页时，隐藏面板重新显示会重算整棵子树样式，产生 54 与 51 ms 两个长任务。候选 7 让已访问但未显示的 crossfade 面板保留样式与布局缓存（`visibility: hidden` + `content-visibility: hidden`，不支持时退回 `display: none`），该旅程长任务归零。[指标原件](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/tr-e2e/motion-perf-mo11-交互动效首反馈-P95、慢帧占比与长任务预算/attachments/stage1-motion-metrics-0c5b9360c0504a4394843676a9ba230467f11a14.json) · [trace 目录](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/motion-traces) · [样式](../../../../../../../../packages/ui/src/styles/components/overlays.css)

## 组合场景与跨模块

阶段一组合用例「Tasks 窄屏转场、筛选、跨夹删除收行与 Inbox 即时入列」、外壳与各模块 E2E、`a11y.spec.ts` 4 项在全量 E2E 中通过（671 通过，0 失败）。`ux-matrix.spec.ts` 的 144 项宽度／DPR／字号矩阵由环境开关门控，本次全部跳过，未运行。编辑器、终端保活、敏感视图（Safe）、切库与权限撤销分别由各自用例及包内验收 `workspace`、`credentials`、`close`、`gateway`、`web-terminal` 覆盖，均通过。[E2E 日志](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/e2e.log) · [阶段汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/summary.txt)

## Linux 视觉对照

29 个动效状态（含通用参照四项）与原型 v2 并排对照，结论见[第五轮判定](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r5/justification.md)。

## 未覆盖

不计为通过：`ux-matrix.spec.ts` 的 144 项矩阵（门控未运行）；16 项交互在全部模块与两端的逐项正常／减少动效连续帧（mo11 只采了 5 个旅程）；320、390、819/820、1280 全宽度与主题、字号、物理触摸、真实读屏及偏好中途切换的完整矩阵；mo01 真实中文输入法组合；mo03、mo06、mo08 的物理触摸；mo07 真实外部邮件提供商授权；mo09、mo10 列出的实机组合。[缺口清单](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#缺少直接自动化覆盖的复验项)

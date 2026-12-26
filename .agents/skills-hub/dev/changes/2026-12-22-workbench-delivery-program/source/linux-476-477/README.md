# Linux #476 与 #477：测试通过不等于指标达标

## [#476：原始 10k 搜索 A/B](https://github.com/NAMEWTA/huhu/actions/runs/51714801796)

同一标准 Linux 和相同输入，先运行未插桩 A/B 原件，再独立运行功能和成本诊断。旧、新分别 255/255 个测量，零超时、失败或跳过；22 个阶段有终态，新版定向用例 45/45。只有一对跑数，不代表多次可复现收益。

| 限制比例 | 旧 p95 / ms | 新 p95 / ms | ≤25ms |
| --- | ---: | ---: | --- |
| 0% | 40.84 | 46.04 | 未达到 |
| 1% | 69.14 | 61.82 | 未达到 |
| 10% | 199.31 | 190.94 | 未达到 |
| 50% | 708.36 | 705.79 | 未达到 |
| 100% | 1348.28 | 1345.5 | 未达到 |

独立阶段诊断有五档 90 个实际读取样本；高限制密度下物理路径取样是主要耗时，不是排序。不得复用过期可见性、放宽路径核查或改变可见语料排序语义使指标变绿。旧 `dc42f6dd0c0cbe7c65aed8ffeb7cb34d9757490f`，新 `f7d9fd95a88d07b29976e79dd7fbd06c1000259e`。[GitHub 原件](https://github.com/NAMEWTA/huhu/actions/runs/51714801796/artifacts/17820519805) · [已核对 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-476-477/476.zip)。

## [#477：同一整合源码的四个普通切片](https://github.com/NAMEWTA/huhu/actions/runs/51715831891)

产品 `fe4fa6a76859cd9b51d3dff878534b32eda891b6`。六个 Vitest 文件实际汇总 1+4+7+7+29+20，Node 原生报告清单 26/26；其中保存时间线文件聚合 7/7 且无未处理异常，但注册清单和实际逐名证据不符，不能称 94 项全部严格签认。产品构建通过。

普通 E2E 6/7。桌面版本历史、独立 Chromium 手机、已保存版本及 Git/Sync 既有旅程通过。另两个实际图谱用例中，工作区用例第 120 行原断言失败，同文件同步图通过；不预先假定断言过期或产品已修。B12 在 Linux Electron 真窗口 390→320 通过，并留有三张图各自的尺寸和摘要；未导出 PNG 二进制，不能拿摘要当图或称两个宿主。工作流严格失败。[GitHub 原件](https://github.com/NAMEWTA/huhu/actions/runs/51715831891/artifacts/17821585379) · [已核对 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-476-477/477.zip)。

[39 票逐项审计快照](../scope-matrix-f017/ticket-matrix.json) 是 f017accd2 与 b6ab2ecd3 当时的 Git 范围，不是最终产品。它区分历史原验、原生入口、源码剩余和下一组合；不能替代缺失平台实测或 A24。

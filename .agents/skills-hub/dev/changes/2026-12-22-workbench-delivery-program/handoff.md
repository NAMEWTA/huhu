# 工作台开发交接

## 2026-12-27 22:10 · 属性保存与宿主回归

Windows 干净检出 `87247535ee71e31c4aa9842be56ac6c6804bad9b` 已通过 `pnpm build`、`pnpm --filter @huhu/web run build` 及独立桌面 C04 两个相反编辑顺序，0 失败、0 跳过。实际末字丢失已复现并修复。详见 [A19](../2026-12-22-product-perfection-overhaul/evidences/19-flagship-notes-tasks-automations-polish-and-split.md)。同一检出 SSH 5/6，HomeCLI 和历史 5/5，工具栏 15/15。源码规模通过。监控侧栏切换周期后重新打开操作菜单失败。

旧例按文件和用例名归并。至 `fd68e1c6c` 的 126 个待核场景中，31 个最近一次通过、9 个失败或超时、86 个未复跑。至 `87247535e` 为 51 通过、1 失败、74 未复跑，后续回执另计。受限检索和内核检查 58/58，四入口采集 1/1，性能仍未达标。整合线及远端整合线各含 836/836 个登记头，主线各含 396/836。两轮主线交付、补丁发行和终验仍在后续阶段。

## 2026-12-27 21:30 · 整合线复验

在 `68b364e8df6a4809ffb547b00bf06f87a89b08b9` 干净 Windows 检出上串行完成双端构建、8 个包的类型检查和源码规模检查。独立桌面 6 组 16 项通过，0 失败、0 跳过。覆盖目标机补放、SSH 窄窗、插件启停和换包、自动化交付、四入口、粗指针、正文附件、MDX 和启动页导览。见 [A14](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md)、[A20](../2026-12-22-product-perfection-overhaul/evidences/20-terminals-homecli-and-ssh-virtual-sftp-split.md)、[A21](../2026-12-22-product-perfection-overhaul/evidences/21-daily-plugins-mail-ledger-safe-plugins-center.md) 与 [A23](../2026-12-22-product-perfection-overhaul/evidences/23-repo-gates-ts-coverage-and-ci-sharding.md)。恢复 Home CSS 167802，直达 Notes JS gzip 1393701、CSS 454677 字节。继续按实取口径处理超额。

历史三轮 Windows 中待核的 126 项，在宿主批次前已按名称逐项匹配到 22 项本机通过，覆盖不同版本，104 项仍需复验。宿主组在途，已见文件树选中边框、图谱提交选择及历史恢复失败。保留原失败，先对照当前产品和原票再改。A12 热检索、A14、A18、分波、同版全量与跨 Change 验收未闭合。两端仅保留 main 和整合线，两次正式推送、复盘、补丁发行及最终回收未开始。

## 2026-12-27 21:04 · 初次清理回读与 Windows 复验

主检出已切回 `integrate/workbench-completion-20261226`。原始 343 个本地头、102 个远端头均为 `4f23ef568` 或其祖先。清理提交 `546575934` 已快进至远端整合线，未触发普通 CI。按每个头的原值核验后回收本地 341 条、远端 100 条，两端各留 main 与整合线。主线未变，23 个远端标签、原本地标签和 stash 保留。两临时目录共 598 个文件已删除。清理前已提取[逐票结论](evidence.md)和[分支标识](branches.tsv)。旧提交可达，不重写历史。工作区以当前 Git 实测为准。

`a11282d6a` 修复 [外部提交 CI 594](https://github.com/NAMEWTA/huhu/actions/runs/52108027008) 的 Git 文件清单超限。该 CI 基于 1682974eb，另有编辑器测试环境、分片声明及端到端首败。Windows 原命令复验供应商交接 8/8、分片 21/21、项目覆盖与大清单 16/16。开发证据 57 项变更、730 对票与报告，CSS 类名及归属检查通过。完整套件和新候选普通 CI 待验。

`624330fe8` 移除编辑器未使用的第二套查询运行时。`9e75aa2e6` 的桌面、Web、编辑器样式检查及原始 MDX 3/3 通过。四入口实取见 [A14 报告](../2026-12-22-product-perfection-overhaul/evidences/14-single-graph-dual-entry-and-lazy-chunks.md)。插件页首布局通过，SSH 抽屉窄窗与插件快捷新建仍需复验。HomeCLI 和外部插件还在处理二次冲突、回执不明、重装及旧确认，按当前代码和实测更新。未推产品主线、未升版，三份 Change 原地保留。

## 2026-12-27 · Windows 整合

在 `integrate/workbench-completion-20261226` 接续。两端 main 仍为 `e39ebed98`。外部更新 `1b0c84e2c` 和 `1682974eb` 已分别经 `bd59d5d2f`、`4f23ef568` 双亲合入。对照[分支登记](branches.tsv)、[票据与证据](evidence.md)、[独立审查](review.md)和[验收契约](spec.md)。临时目录已从整合线移除，后续不依赖旧探针或原机器的日志。

## 开发验证与待办

- Windows 独立桌面 `9301c344e` 七组 20 项通过。后续 11 项中 6 项通过、5 项失败，涉及 HomeCLI、SSH 和插件操作。检查计划选择器、只读授权提示、窄屏抽屉与停用撤销。历史 [CI](https://github.com/NAMEWTA/huhu/actions/runs/52098040503) 及前一轮首败需按同名用例核对，本机开发期不触发新工作流。
- `540362a6d` 修复进程补放版本，原回读 5、预期 6，定向 13/13。目标工作区另一文件 20 项通过、3 项分别超出 5 秒，定向重试仍超时。需分析实际 Git 操作和磁盘等待。`f380d2250` 的自动化、转发、终端布局与检查器焦点两组各 3/3。
- `bf9d71242` 修复插件中心重同步后撤销消失。`5620f4233` 恢复 SSH 授权提示。`378623eae` 修复原始 MDX 冷打开后全选删除及粘贴错位。`97b0e0fa2` 修复窄屏菜单 Escape 连带关闭抽屉。定向测试通过，待重建桌面与 Web 后在独立桌面复验并处理审查发现。
- A01 旧端真实任务单读 30/30，原探针 0/30，不能推断提速。A12 非空检索与 A14 入口预算仍超标，A18 交互延迟待解。分波验收、39 票同版复核、A23、A24 全量及跨 Change 验收尚未结束。
- 两次正式主线推送、知识沉淀、补丁发行、制品校验和最终回收均待执行。三份 Change 不归档。

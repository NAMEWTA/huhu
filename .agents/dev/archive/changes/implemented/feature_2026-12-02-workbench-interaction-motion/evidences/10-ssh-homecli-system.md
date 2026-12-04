# SSH、HomeCLI、版本、插件中心、网关、设置与通知接入的验收记录

验收草稿，待 Lead 审定。[原票](../tasks/10-ssh-homecli-system.md) · [原型走查](../prototype-review.md)

## 实施提交

- 825cd5eb 实现 SSH、HomeCLI、版本、插件中心、网关、设置和通知接入。874ccde9 补外壳终端保活与通知旧样式清理，8367b52c 修复 mo10 审查项，0e9bbd87 将通知清已读改为逐行收缩，5e8a641a 补四项复审回归。14a8b3d7 合入。8330e11d 同步整合用例。[实施回执](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t264/report01.md) · [独立审查](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26b/report01.md) · [外壳收尾](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26c/report01.md) · [回归修复](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26c/report02.md) · [通知收行](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26c/report03.md) · [复审](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26k/report01.md)
- task04 的 SSH 窄窗文件面板改为共用左侧 SlideDrawer，task05 修改对应截图脚本。两项为工作树改动。实施者记录 11 项连接面板单测通过，实际窄窗截图待 Lead。[窄窗实现](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report04.md) · [截图用例](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report05.md)

## 覆盖的判据 → 证据

- SSH 工具切换和 HomeCLI 的终端保活、排序与高亮删除。SSH 单测验证切工具仍是原输入节点与选区、窄窗 Esc 保留文件会话、高亮取消和 Esc 不写、导入分步往返。HomeCLI 的「HomeCLI 标签切换保留缓存分栏的唯一终端、输入与选区」单测覆盖同一实例。所查 Lead 日志未定位到 SSH 生命周期和 HomeCLI 四终端专项结果。[connection-drawer.test.tsx](../../../../../../../plugins/ssh/test/connection-drawer.test.tsx#L218) · [SSH workbench-motion.test.tsx](../../../../../../../plugins/ssh/test/workbench-motion.test.tsx#L258) · [workspace-canvas.test.tsx](../../../../../../../plugins/homecli/test/workspace-canvas.test.tsx#L160) · [SSH lifecycle.spec.ts](../../../../../../../tests/e2e/ssh/lifecycle.spec.ts#L336) · [HomeCLI 专项用例](../../../../../../../tests/e2e/agents/homecli-terminal-canvas.spec.ts#L101)
- 设置草稿、插件中心、网关以及抽屉互斥。system-motion 单测覆盖互斥、设置未保存内容、回到发现卡片、策略筛选取消与应用、危险撤销及失败重试。Pass 2 的「mo10 设置换页保留草稿，工作台和通知抽屉互斥」通过，Pass 6 的编辑器与外观设置用例通过。[system-motion.test.tsx](../../../../../../../packages/workbench/test/system-motion.test.tsx#L84) · [设置草稿等用例](../../../../../../../packages/workbench/test/system-motion.test.tsx#L242) · [shell.spec.ts](../../../../../../../tests/e2e/shell.spec.ts#L1223) · [Lead Pass 2](../../../../../../../temp/dev/stage1-e2e-pass2/shell.log) · [Lead Pass 6](../../../../../../../temp/dev/stage1-e2e-pass6/shell-motion.log)
- 版本、HomeCLI 和网关的业务侧效应。单测覆盖版本历史及冲突编辑跨页保留、危险删除前确认、会话与凭据修订绑定。HomeCLI 测试覆盖新建 Space 保留非敏感草稿、历史分类提交后才查询。通知单测覆盖逐行收缩、失败保留和减少动效。版本恢复的实机专项待候选。[版本 workbench-motion.test.tsx](../../../../../../../plugins/versioning/test/workbench-motion.test.tsx#L80) · [HomeCLI workbench-motion.test.tsx](../../../../../../../plugins/homecli/test/workbench-motion.test.tsx#L108) · [通知回归](../../../../../../../packages/workbench/test/system-motion.test.tsx#L196) · [write-and-restore.spec.ts](../../../../../../../tests/e2e/workflows/write-and-restore.spec.ts#L27)

## 行为与副作用

- SSH 和 HomeCLI 的终端会话按稳定身份跨页保留。关闭终端标签、切 Vault 或失去 Engine 就绪时释放旧树。窄窗 SSH 文件面板复用模态抽屉，宽窗仍为可拖动的右侧面板。
- SSH 高亮删除、插件卸载、网关撤销及 Git 凭据清除须经有效确认。失败保留原对象。通知只收起已收到成功回执的已读行。

## 未验证/待最终候选复验

- 待最终候选核对多个真实 PTY 的输入、选区、尺寸、会话 ID 与释放时机。复跑 SSH 生命周期和 P05，其中窄窗脚本目前在 aside 内查「收起面板」，需要改为在原生「SSH 面板」对话框标题栏找「关闭」。重采 motion-ssh-drawer。[旧定位](../../../../../../../tests/e2e/ssh/lifecycle.spec.ts#L378) · [宽窗 P05](../../../../../../../tests/e2e/ssh/prototype-workbench.spec.ts#L73) · [视觉脚本](../../../../../../../tests/e2e/visual-stage1.spec.ts#L539)
- 待最终候选补全 SSH 五类排序与主机导入、HomeCLI 历史与新建、版本页、插件中心、网关授权和通知的宽窄、真实写入、触摸、键盘及减少动效走查。现有定向范围见实施与审查回执。

- 全量套件、打包与视觉验收待最终候选。

## Lead 最终候选验收（2026-12-03）

**通过（Linux）。** 阶段一候选 7 `9b593014ad783f85eb4d6c734183f9bd487e29aa`（基线 `9eb5a629`）：Vitest 3,562 通过 / 0 失败，Playwright 671 通过 / 0 失败，打包、冒烟与 15 项包内验收通过（`native` 一次性超时经 3/3 复跑通过，`dashboard` 计数已修正）。本票「待最终候选复验」各项的覆盖用例映射见 [pending-map](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md)，映射内用例在本候选全部通过。原型 v2 并排视觉对照见[第五轮判定](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r5/justification.md)。本票仍缺直接证据、不计为通过的项：[缺口 23](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-23)、[缺口 24](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-24)、[缺口 25](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-25)。 [阶段汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/summary.txt)

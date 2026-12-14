# 邮件、自动化、账本与保险箱接入的验收记录

验收草稿，待 Lead 审定。[原票](../tasks/09-mail-automations-ledger-safe.md) · [原型走查](../prototype-review.md)

## 实施提交

- 56a8373f 接入邮件、自动化、账本与保险箱动效原语。6dabf900 修复保险箱离场、邮件焦点及账本步骤回归。a8a084a1 处理重读反馈、换源预览与滑动阈值，随 b2770389 合入。8330e11d 同步阶段一用例，8bca8664 修正邮件窄屏焦点，58fcab16 修复桌面剪贴板回执。[首批实现](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25z/report01.md) · [独立审查](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t261/report03.md) · [修复回执](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t267/report01.md) · [末项修复](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26g/report01.md) · [剪贴板回执](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report03.md)
- task04 的邮件空态、账本紧凑向导和保险箱新建外观在工作树中。相关实机截图和 task05 邮件更新尚待 Lead 跑候选。[视觉调整](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report04.md) · [回归入口](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report05.md)

## 覆盖的判据 → 证据

- 邮件宽窄阅读、原行回焦与草稿。单测「单栏时选中对话推入阅读栏」检查列表节点、滚动和回焦。Pass 3、Pass 4 的邮箱行刷新和账号管理用例失败，Pass 5 通过。Pass 2 的 UX07 验证邮件设置、窄屏回复草稿及投递结果。[mail/motion-adoption.test.tsx](../../../../../../../../plugins/mail/test/motion-adoption.test.tsx#L132) · [mail.spec.ts](../../../../../../../../tests/e2e/workflows/mail.spec.ts#L778) · [Pass 3](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass3/mail-2.log) · [Pass 4](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass4/mail-rows.log) · [Pass 5](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass5/mail-rows.log) · [Lead UX07 日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass2/workbench-pages.log)
- 自动化目录进退、取消删除与防重复提交。定向单测覆盖目录在宽窄切换后保持同一节点、初始取消焦点及「状态观察保存中重复提交只生效一次」。Pass 4 的「任务解锁至自动派发仅受理一次」通过，证明引擎准入的实际路径。规则编辑重复保存和窄容器回焦另有验收入口。[automations/motion-adoption.test.tsx](../../../../../../../../plugins/automations/test/motion-adoption.test.tsx#L129) · [窄容器 E2E](../../../../../../../../tests/e2e/workflows/automation-center.spec.ts#L422) · [Lead 自动派发日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass4/auto-unlock.log)
- 账本四步导入、返回保留核对、筛选与卡片调序。单测验证第三步返回、换源失败可回原预览、取消/确认的写入次数、筛选暂存和调序。Pass 2 的 L3 与 P02 通过。Pass 3 和 Pass 4 的 U05 组合筛选超时，Pass 5 的桌面和 Web 组合用例通过。[ledger/motion-adoption.test.tsx](../../../../../../../../plugins/ledger/test/motion-adoption.test.tsx#L169) · [换源回归](../../../../../../../../plugins/ledger/test/motion-adoption.test.tsx#L296) · [L3 用例](../../../../../../../../tests/e2e/workflows/ledger.spec.ts#L116) · [Pass 2 日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass2/ledger.log) · [Pass 3](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass3/ledger-u05.log) · [Pass 4](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass4/ledger-u05.log) · [Pass 5](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass5/ledger-u05.log)
- 保险箱锁库清明文、拒收保行和提交隔离。单测覆盖锁库同次提交、离场详情清除、删除拒收与回执后收行。Pass 2 的「保险箱条目行」和「保险箱离场当帧清除明文」通过。Pass 3 和 Pass 4 的第三账号剪贴板用例失败，Pass 5 和 Pass 6 通过。[personal-workspace.test.tsx](../../../../../../../../plugins/safe/test/personal-workspace.test.tsx#L188) · [safe-tags.spec.ts](../../../../../../../../tests/e2e/workflows/safe-tags.spec.ts#L412) · [Pass 2](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass2/safe-tags.log) · [Pass 3](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass3/safe-copy.log) · [Pass 4](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass4/safe-copy.log) · [Pass 5](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass5/safe-copy.log) · [Pass 6](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass6/safe-copy.log)

## 行为与副作用

- Mail 与自动化目录跨断点时保留选中项与草稿。共享面板负责回焦，写入仍由各模块提交。
- Ledger 切换导入步骤保留预览和勾选。新来源有效才更换预览，筛选应用后才更新查询。保险箱离场清除明文并取消进行中的读请求，回执完成前不能从快返复用旧解锁会话。

## 未验证/待最终候选复验

- 待最终候选逐模块复跑真实入口的宽窄布局、键盘和减少动效。补核规则编辑的重复提交，以及保险箱拒收的真实回收站路径。单测的防重入覆盖观察保存入口。
- 重采 motion-ledger-import 和 motion-safe-entry。Ledger L3 的来源步骤需要更新既有焦点断言，当前焦点为「账单来源」选择框。新邮箱流程与合成账号验证见 07。[需更新的账本断言](../../../../../../../../tests/e2e/workflows/ledger.spec.ts#L169) · [邮箱报告](07-mail.md)

- 全量套件、打包与视觉验收待最终候选。

## Lead 最终候选验收（2026-12-03）

**通过（Linux）。** 阶段一候选 7 `9b593014ad783f85eb4d6c734183f9bd487e29aa`（基线 `9eb5a629`）：Vitest 3,562 通过 / 0 失败，Playwright 671 通过 / 0 失败，打包、冒烟与 15 项包内验收通过（`native` 一次性超时经 3/3 复跑通过，`dashboard` 计数已修正）。本票「待最终候选复验」各项的覆盖用例映射见 [pending-map](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md)，映射内用例在本候选全部通过。原型 v2 并排视觉对照见[第五轮判定](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r5/justification.md)。本票仍缺直接证据、不计为通过的项：[缺口 21](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-21)、[缺口 22](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-22)。 [阶段汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/summary.txt)

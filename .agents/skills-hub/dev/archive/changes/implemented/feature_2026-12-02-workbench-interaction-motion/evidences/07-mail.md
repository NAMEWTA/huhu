# 邮箱账户三步接入 · 产品验收

验收草稿，待 Lead 审定。[原票](../tasks/07-mail.md) · [原型走查](../prototype-review.md)

## 实施提交

- 9f6eb650 实现共享 StepFlow 与邮箱账户接入。6b584f1b 修复长表单切换步骤后的高度与焦点，随 9d07d56f 合入。8330e11d 同步整合用例。Pass 4 三步用例使用当时的关闭入口。[首批实现](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25x/report02.md) · [独立审查](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25y/report01.md) · [审查修复](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report05.md)
- task04 的单一区域空态与紧凑向导、task05 匹配新界面的用例仍在工作树中。task04 记录账号向导 19 项、分栏回归 7 项通过。task05 只发现用例，运行待 Lead。[界面回执](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report04.md) · [测试脚本回执](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report05.md)

## 覆盖的判据 → 证据

- 空邮箱、连接拒绝、旧验证失效、取消释放与双击保存一次。account-dialog 单测覆盖必填焦点、认证拒绝保留输入、连接参数修改释放旧 setup、关闭中止验证、选取文件夹及只保存一次。Pass 3 三步流程失败，Pass 4「添加邮箱三步流程」通过，覆盖真实回环 IMAP、清除旧验证、取消不留账号和保存只新增一个。[account-dialog.test.tsx](../../../../../../../../plugins/mail/test/account-dialog.test.tsx#L147) · [旧验证失效](../../../../../../../../plugins/mail/test/account-dialog.test.tsx#L259) · [双击保存](../../../../../../../../plugins/mail/test/account-dialog.test.tsx#L345) · [mail.spec.ts](../../../../../../../../tests/e2e/workflows/mail.spec.ts#L691) · [Pass 3](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass3/mail-2.log) · [Pass 4](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass4/mail-add.log)
- OAuth 与修复认证。单测验证两步授权、返回后释放会话、单页修复只保存凭据。Pass 2 的浏览器取消和迟到回执两条受控 OAuth 用例通过。Pass 2 首个 IMAP 邮箱同步及搜索通过，运行时使用旧空态布局。Pass 5 的邮箱行刷新、分栏及认证修复用例通过。[OAuth 与修复单测](../../../../../../../../plugins/mail/test/account-dialog.test.tsx#L383) · [OAuth E2E](../../../../../../../../tests/e2e/workflows/mail.spec.ts#L531) · [Pass 2 日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass2/mail.log) · [首个 IMAP 邮箱用例](../../../../../../../../tests/e2e/workflows/mail.spec.ts#L606) · [Pass 5 邮箱行日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass5/mail-rows.log)

## 行为与副作用

- 密码路径按账户信息、连接验证和选择文件夹推进。返回保留当前会话内的输入，修改连接参数时释放过期验证，保存才在账户列表增加条目。OAuth 沿用受控浏览器授权，修复路径只提交原账号新凭据。
- 工作树向导第三步由标题栏关闭，底栏为上一步和保存。单一空态提供首个账户入口，成功后回到会话工作区。

## 未验证/待最终候选复验

- 待最终候选运行新「邮件无账户时显示单一空态」「添加邮箱三步流程」与 UX07，检查关闭回焦、窄屏按键可见和保存结果。重采 motion-04-rail 及 motion-11-mail-account、motion-11-mail-verify、motion-11-mail-folders。真实外部提供商和 OAuth 凭据路径单列验收。[UX07 用例](../../../../../../../../tests/e2e/workflows/workbench-pages.spec.ts#L362)

- 全量套件、打包与视觉验收待最终候选。

## Lead 最终候选验收（2026-12-03）

**通过（Linux）。** 阶段一候选 7 `9b593014ad783f85eb4d6c734183f9bd487e29aa`（基线 `9eb5a629`）：Vitest 3,562 通过 / 0 失败，Playwright 671 通过 / 0 失败，打包、冒烟与 15 项包内验收通过（`native` 一次性超时经 3/3 复跑通过，`dashboard` 计数已修正）。本票「待最终候选复验」各项的覆盖用例映射见 [pending-map](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md)，映射内用例在本候选全部通过。原型 v2 并排视觉对照见[第五轮判定](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r5/justification.md)。本票仍缺直接证据、不计为通过的项：[缺口 17](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-17)、[缺口 18](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-18)。 [阶段汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/summary.txt)

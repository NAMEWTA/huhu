# 知识库图片展开与折叠阅读 · 产品验收

验收草稿，待 Lead 审定。[原票](../tasks/04-photo.md) · [原型走查](../prototype-review.md)

## 实施提交

- 323f7cb0 实现共享图片过渡、图片目录和折叠头图。6b584f1b 修复合法大图原图入口、迟到目标及加载状态，随 9d07d56f 合入。8330e11d 同步整合用例。[首批实施](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25x/report03.md) · [独立审查](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25y/report01.md) · [审查修复](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report05.md)
- t27n task04 的宽幅封面、正文与紧凑标题同区滚动和真实附件来源回退在工作树中。回执记录 image-view 24 项、collapsible-header 6 项、inbox-image-origin 5 项定向通过。[视觉调整回执](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report04.md)

## 覆盖的判据 → 证据

- 两图交替、切 Vault 和关标签时旧响应失效。单测包含「never shows an earlier image after a later one was opened」「drops the answer of the previous vault」「ignores a read that finishes after the tab was closed」。返回缩略图、原始记录来源和焦点也有单测。[image-view.test.tsx](../../../../../../../plugins/notes/test/image-view.test.tsx#L146) · [返回缩略图](../../../../../../../plugins/notes/test/image-view.test.tsx#L356) · [来源回退](../../../../../../../plugins/notes/test/image-view.test.tsx#L424)
- 折叠仍可读、无 API、无缩略图、超限或文件缺失时能继续操作。单测覆盖封面及正文共用滚动区域、按滚动折叠、超过缩略图预算、解码失败和 API 缺失时直接更新。Pass 2 日志中的「知识库查看器：文本 / JSON（带语法诊断）/ 图片 / SVG 直接查看」通过，只提供原查看器的历史证据。图片专项 E2E 已定义，所查运行记录未定位到对应结果。[collapsible-header.test.tsx](../../../../../../../packages/ui/test/collapsible-header.test.tsx#L62) · [shared-element.test.ts](../../../../../../../packages/ui/test/shared-element.test.ts#L96) · [image-view.test.tsx](../../../../../../../plugins/notes/test/image-view.test.tsx#L234) · [Pass 2 查看器日志](../../../../../../../temp/dev/stage1-e2e-pass2/acceptance.log) · [图片专项用例](../../../../../../../tests/e2e/workflows/viewers.spec.ts#L677) · [附件图片用例](../../../../../../../tests/e2e/knowledge/attachments.spec.ts#L149)

## 行为与副作用

- 图片归 Vault 的实际文件和读图请求。原图依旧从现有查看入口打开，晚到读图结果按当前文件及 Vault 身份丢弃。
- 封面折叠后展示实际尺寸、文件元信息及存在的反链。收件记录发起时回到同一记录内的文件条。缺少缩略图或过渡能力时仍可读状态并返回。

## 未验证/待最终候选复验

- 待最终候选在桌面与独立 Web 跑图片专项用例，核对窄屏滚到底仍能返回、限额及缺失文件。需要用真实有反链的图片重采 motion-02-image 和 motion-16-image-collapsed。原审查记录的封面被挤窄及折叠后正文近乎空白仍待新图复审。[视觉审查 B3](../../../../../../../temp/dev/stage1-visual/reviews/b3.md)

- 全量套件、打包与视觉验收待最终候选。

## Lead 最终候选验收（2026-12-03）

**通过（Linux）。** 阶段一候选 7 `9b593014ad783f85eb4d6c734183f9bd487e29aa`（基线 `9eb5a629`）：Vitest 3,562 通过 / 0 失败，Playwright 671 通过 / 0 失败，打包、冒烟与 15 项包内验收通过（`native` 一次性超时经 3/3 复跑通过，`dashboard` 计数已修正）。本票「待最终候选复验」各项的覆盖用例映射见 [pending-map](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md)，映射内用例在本候选全部通过。原型 v2 并排视觉对照见[第五轮判定](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r5/justification.md)。本票仍缺直接证据、不计为通过的项：[缺口 13](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-13)、[缺口 14](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-14)。 [阶段汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/summary.txt)

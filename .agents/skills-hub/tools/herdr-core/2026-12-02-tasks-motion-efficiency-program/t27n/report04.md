# Stage 1 · 原型 v2 收件箱与图片详情 · t27n 回执

- 主题 — `2026-12-02-tasks-motion-efficiency-program`。任务为 `t27n/task04.md`，执行者为 `HC_TERMINAL_ID=t27n`。
- 工作树 — `/home/wta/projects/huhu-program-work`，`feat/tasks-motion-efficiency`，实施基线 `58fcab16c41c1c77f9c1cf7bed2fefe1d0919cb6`。工作树交 Lead 统一提交。
- 执行结果 — `done`。7 项状态已在授权范围内实现，6 个定向单测文件共 79 项通过。视觉复验和 E2E 由 Lead 执行。
- 视觉基准 — v2 目录指纹 `05a7806cf8306c398d28a3be2b52a83d327cbb561050bcf1265bb250c7e14aed`，对应 2026-12-02 用户确认。对照了 6 张并排图、motion-15 实机失败诊断图及 b2/b3 审查。原型的照片文字、关联与演练数据由产品实际记录、文件元信息和笔记反链填充。[确认记录](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype-review.md) · [实现规格](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md)

## 逐状态交付

| 重采状态 | 修前观察 | 本次修改与原型依据 | 定向单测 |
| --- | --- | --- | --- |
| `motion-01-inbox-push` P0 | 窄栏详情上方仍有页头、捕获输入、待处理事项，首帧图片区为空。 | 页头、新建、筛选、捕获与待处理事项归入列表栏。窄栏沿用 `MasterDetailPane` 推入和返回焦点，详情依次显示返回、状态/来源/时间、标题、正文、附件及记录动作。已索引的独立 Vault 图片嵌入通过 `vault.readBinary` 填充横向预览及文件条，包括夹具用的 `![[岬角与海岸线.jpg]]`。点文件条进入现有图片详情，返回聚焦同一文件条。依据原型 `inbox.js:41`、`inbox.js:87` 和 `views.css:24`、`views.css:37`。 [InboxModule.tsx:507](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/InboxModule.tsx:507) · [InboxModule.tsx:815](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/InboxModule.tsx:815) · [inbox.css:390](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/inbox.css:390) | `inbox-navigation` 13/13，`inbox-image-origin` 5/5。 |
| `motion-15-inbox-split` | 实机失败诊断图中右栏独立页头与捕获把正文挤至下方。 | 左栏承担所有收件箱工具，右栏从面包屑和当前记录开始。左栏宽度按原型 `clamp(290px,29%,385px)`，右栏继承原型最大 840px 的阅读宽度。切换记录维持原列表节点，缩窄时继续读所选项。依据 `views.css:1`、`views.css:24`、`inbox.js:103`。 [InboxModule.tsx:495](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/InboxModule.tsx:495) · [inbox.css:350](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/inbox.css:350) | `inbox-navigation` 13/13。 |
| `motion-03-tabs` P1 | 返回收件箱标签后正文小、带大边框和重复页头。 | 标题按原型使用主题展示字体、权重和字号区间，正文沿页面文本流渲染，附件使用原型比例的横向图片与文件条。普通段落与更复杂的 Markdown 仍由现有 Compact/OK 阅读器渲染。依据 `views.css:24` 至附件样式和 `inbox.js:93`。 [inbox.css:357](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/inbox.css:357) · [inbox.css:441](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/inbox.css:441) | `inbox-navigation` 13/13，`inbox-image-origin` 5/5。 |
| `motion-09-category` P1 | 已归档正文叠着旧页头、描边阅读块与独立的「这条记录已归档」提示。 | 分类切换后直接呈现状态徽标、大标题和短正文。「放回收件箱」、删除和编辑与正文同一阅读区，归档面的重复提示块已删除。待处理转换仍通过正文下方的紧凑操作触发同一对话框。依据 `inbox.js:28`、`inbox.js:92` 和 `views.css:24`、`views.css:35`。 [InboxModule.tsx:579](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/InboxModule.tsx:579) · [InboxModule.tsx:601](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/InboxModule.tsx:601) | `inbox-navigation` 13/13，`inbox-actions` 13/13。 |
| `motion-13-reveal` P1 | 红块比原型更高，显示重复标题，选中底色在操作槽左侧截断。 | 选中底色、边线和分隔线落在完整行面。红块沿用原生横向吸附和键盘显露，宽度 78px，跟随行高并贴右沿。视觉只显示图标和「删除」，可访问名称仍含条目名，焦点轮廓内收。依据 `views.css:12`、`inbox.js:52`。 [inbox.css:221](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/inbox.css:221) | `swipe-action-row` 18/18，`inbox-actions` 13/13。 |
| `motion-02-image` P0 | 图片夹在目录和工具条右下方，文件信息被挤到首屏底外。 | 图片详情独占知识库工作区并从顶边呈现横向头图。返回图片目录时，原文件树、标签和详情入口恢复。沿用 `CollapsibleHeader` 和现有共享图，原图对话框、系统打开和在文件夹显示 Vault 均可用。依据 `library.js:35`、`views.css:48`。 [ImageAndUnknown.tsx:163](/home/wta/projects/huhu-program-work/plugins/notes/src/ui/viewers/ImageAndUnknown.tsx:163) · [viewers.css:23](/home/wta/projects/huhu-program-work/plugins/notes/src/ui/viewers/viewers.css:23) · [FileChrome.tsx:23](/home/wta/projects/huhu-program-work/plugins/notes/src/ui/viewers/FileChrome.tsx:23) | `image-view` 24/24，`collapsible-header` 6/6。 |
| `motion-16-image-collapsed` P0 | 滚到底后只剩紧凑标题，原来用 `100dvh` 给正文补滚动距离，文件信息已经滚到可见区上方。 | 正文最小高度随详情滚动区扣除吸顶标题高度，使短正文恰好能收完封面，紧凑标题下仍看得到信息。正文包含实际文件名、解码尺寸、大小、位置、修改时间，真实反链笔记存在时显示其说明与关联，从收件记录打开时提供返回来源。格式和分组按原型 `library.js:43`、`views.css:51`、`views.css:56`。 [collapsible-header.css:68](/home/wta/projects/huhu-program-work/packages/ui/src/styles/components/collapsible-header.css:68) · [ImageAndUnknown.tsx:218](/home/wta/projects/huhu-program-work/plugins/notes/src/ui/viewers/ImageAndUnknown.tsx:218) · [viewers.css:60](/home/wta/projects/huhu-program-work/plugins/notes/src/ui/viewers/viewers.css:60) | `image-view` 24/24，`collapsible-header` 6/6。 |

## 单测与静态检查

每个 Vitest 文件独占 `/home/wta/projects/huhu/temp/dev/verify.lock`。启动时主机可用内存约 23.8–24.1 GiB，各级 cgroup 无有限的 `memory.high` 或 `memory.max`。工作树、临时与依赖所用分区余约 139 GiB，磁盘占用 51%，inode 占用 16%。

| 测试文件 | 结果 |
| --- | ---: |
| `plugins/inbox/test/inbox-navigation.test.tsx` | 13/13 |
| `plugins/inbox/test/inbox-actions.test.tsx` | 13/13 |
| `plugins/inbox/test/inbox-image-origin.test.tsx` | 5/5 |
| `plugins/notes/test/image-view.test.tsx` | 24/24 |
| `packages/ui/test/collapsible-header.test.tsx` | 6/6 |
| `packages/ui/test/swipe-action-row.test.tsx` | 18/18 |

图片和折叠头图首次测试各有一个减少动效失败。当前分支的动效偏好集中在 `MotionProvider`，两个单测改为通过此入口指定偏好，重跑全过。14 个本任务文件的 `oxfmt --check` 和限定路径的 `git diff --check` 均通过。

## 未运行验证与 Lead 接续

- 待 Lead 重采 `motion-01-inbox-push`、`motion-15-inbox-split`、`motion-03-tabs`、`motion-09-category`、`motion-13-reveal`、`motion-02-image`、`motion-16-image-collapsed`。窄栏和宽栏要等海岸图 `naturalWidth > 0` 且文件条可见。标签返回与显露状态建议先显式选海岸记录，以便比较同一条记录。折叠用普通、减少动效各测一次，检查滚到底和反向恢复。
- 截图夹具 `seedCoast` 目前只写无图片反链的 Markdown，图片专用的两个状态也没建立收件记录来源。重采图片说明与关联时，给已有海岸笔记写入指向同一图的真实 `![[岬角与海岸线.jpg]]`，或从含图收件记录打开验证来源返回。现有 JPEG 用于图片与真实尺寸。说明无数据时按现有产品数据决定是否显示，原型例文未嵌入产品代码。[visual-stage1.spec.ts:335](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts:335)
- 建议按目标用例复验 `pnpm e2e tests/e2e/knowledge/compact-inbox.spec.ts -g 'MO02|G07'`、`pnpm e2e tests/e2e/knowledge/system-deletion.spec.ts -g 'MO03 收件箱'`、`pnpm e2e tests/e2e/motion-perf.spec.ts -g 'mo11 交互动效首反馈'`。
- 范围外用例有三类旧定位需要 Lead 按新布局复核。收件箱「快速捕获」对话框统一由「新建收集条目」点击打开，`compact-cost.spec.ts`、`workbench-baseline.spec.ts` 和 `workbench-pages.spec.ts` 的旧按钮定位需要更新。归档断言可定位「已归档」徽标和「放回收件箱」，不再查大空态标题。知识库 `acceptance.spec.ts` 的连续从文件树开图或二进制，打开图片后需先返回目录，再使用恢复的文件树。[compact-cost.spec.ts:67](/home/wta/projects/huhu-program-work/tests/e2e/knowledge/compact-cost.spec.ts:67) · [workbench-baseline.spec.ts:222](/home/wta/projects/huhu-program-work/tests/e2e/workflows/workbench-baseline.spec.ts:222) · [workbench-pages.spec.ts:341](/home/wta/projects/huhu-program-work/tests/e2e/workflows/workbench-pages.spec.ts:341) · [acceptance.spec.ts:2258](/home/wta/projects/huhu-program-work/tests/e2e/workflows/acceptance.spec.ts:2258)
- 本轮未修改 E2E 文件。未运行 E2E、生产截图、构建、打包、全仓类型检查、lint 或 knip。视觉像素比对与宿主性能仍未从实机验证。

## Modern Web Guidance

- **`css-layout`** 我让阅读栏和附件元信息按容器宽度收缩，并保持长路径所在的 Grid 轨道可收缩，遵循 “Use logical properties” 及弹性轨道的建议，实际使用 `max-content minmax(0, 1fr)`。
- **`same-document-transitions`** 我让图片详情取得程序焦点并使用 `preventScroll` 保留首屏封面。指南明确 “View transitions morph page layouts dynamically but do not manage programmatic focus.”
- **`shrinking-header-on-scroll`** 我沿用原生时间线与功能检测，并调整真实详情本身的滚动距离，遵循 “respect user preferences” 的规则。
- **`swipe-to-reveal`** 我用同一吸附轨道的自然行高显露删除块，保留可聚焦的真实按钮，遵循 “implement revealed actions and side-menu items as real focusable DOM controls”。

## Lead 验收

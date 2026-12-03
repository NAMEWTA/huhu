# Task 07 任务详情描述卡回执

- 执行人 Herdr Core `t27q`，对应 [task07.md](task07.md)。
- 工作树 `/home/wta/projects/huhu-program-work`，分支 `feat/tasks-motion-efficiency`，基线 `aa9213e1`。执行状态 `done`，改动留在共享工作树，由 Lead 提交。
- 第三轮窄屏失败图中，两段正文落在约 230px 高的编辑器框内，底部出现横向滚动条，后续关系落出首屏。宽屏截图中描述卡已挂载，正文尚未加载。原型 v2 的正文随段落撑开。 [窄屏失败图](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/app/tasks-detail-narrow-dark.app.FAILED.png) · [宽屏修前图](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/app/tasks-detail.app.png) · [窄屏原型](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/proto/tasks-detail-narrow-dark.proto.png)

## 改动

- 仅任务详情的「描述」接上 `CompactMarkdownReader` 的 `embedded` 阅读变体。普通段落同步投影。含 wiki 链接等标记的内容用原 OK 富文本阅读器渲染，加载期间显示状态，保留路径清单、现有打开笔记回调和 `detail-body` 测试 ID。 [描述接入](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskDetail.tsx:307) · [阅读回退](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/compact.tsx:25)
- 内嵌变体复用文章式阅读器的内容自适应尺寸。使用工作台正文字体、段落间距和卡片内边距，去除 OK 默认 200px 最小正文高度及两侧负边距，长文本可在栏内换行。OK 内部选择器都在 `@layer vendor.ok-host`，每条用 `[class~="ok-root"]` 锚定。此变体不会套用文章式图片裁剪或改变评论、编辑表单的展示入口。 [内嵌布局](/home/wta/projects/huhu-program-work/packages/editor/src/reading/compact-view.css:67) · [卡片](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/tasks.css:1426)
- `tasks-detail` 和 `tasks-detail-narrow-dark` 截图前都等到正文与 wiki 链接可见。390px 深色采集额外检查 OK 阅读容器横向溢出不超过 1px 的舍入误差，并要求后续任务按钮至少 75% 入屏。只修改本票两个采集块。 [采集条件](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts:270)

## 验证与重采

- 通过共享 `verify.lock` 逐个运行 `packages/editor/src/reading/reader.test.tsx`（2 项通过）和 `plugins/tasks/test/tasks-module.test.tsx`（50 项通过）。覆盖普通段落同步渲染、富内容使用同一阅读变体，以及描述中的 wiki 路径委托工作台打开。 [阅读器单测](/home/wta/projects/huhu-program-work/packages/editor/src/reading/reader.test.tsx:16) · [详情单测](/home/wta/projects/huhu-program-work/plugins/tasks/test/tasks-module.test.tsx:378)
- `node --check tests/e2e/visual-stage1.spec.ts`、`git diff --check` 均通过。
- 按派发约定，未运行 Electron E2E、构建、lint、knip 或实机截图采集。请 Lead 在下一候选版运行 `pnpm e2e tests/e2e/visual-stage1.spec.ts -g '^(tasks-detail|tasks-detail-narrow-dark)$'` 重采和复审两个状态。实际视口尺寸、富文本加载及构建产物中的 CSS 碰撞检查待验收。

## Lead 验收

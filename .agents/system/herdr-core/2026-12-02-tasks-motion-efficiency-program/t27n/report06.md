# Stage 1 · 收件箱新建与筛选 · t27n 回执

- 主题 — `2026-12-02-tasks-motion-efficiency-program`，任务 `t27n/task06.md`，执行者 `HC_TERMINAL_ID=t27n`。
- 工作树 — `/home/wta/projects/huhu-program-work`，`feat/tasks-motion-efficiency`，基线 `58fcab16c41c1c77f9c1cf7bed2fefe1d0919cb6`，包含 task04/05 的收件箱改动。实现留在共享工作树，交 Lead 提交。
- 结果 — `done`。两处弹窗使用紧凑原语，Inbox 的 OK 阅读样式已迁入 editor 所有的阅读变体。5 个定向单测文件共 36 项通过，CSS 归属检查通过。全仓类名与 OK 碰撞检查仍有范围外条目，已通知 Lead。

## 原型落位

| 状态 | 修前与本轮实现 | 依据 |
| --- | --- | --- |
| `motion-05-new` | 原实机有说明行、约 192px 的正文区和分隔的底栏。新建使用共享 `Dialog compact`，去掉说明，富文本编辑区初始高度 82px，继续可以纵向滚动或调整尺寸。标题、内容、来源沿用同一字段和草稿。标题标签与输入原生关联，空标题提示与字段关联。取消、Esc、遮罩、失败重试与成功回写仍走原有提交路径。新建标题和提交按钮沿用生产文案「快速捕获」「收进收件箱」。 | [原型表单](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/inbox.js:147) · [InboxModule.tsx:963](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/InboxModule.tsx:963) · [inbox.css:405](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/inbox.css:405) |
| `motion-05-filter` | 原实机有说明行，选择框边界和焦点弱，底栏有背景分隔。筛选接入 `FormDialog compact`，去掉说明，使用靠右且间距 8px 的底部操作。来源选择保留共享原生 `Select`，使用 `line-strong` 边界和明确焦点轮廓。可定制原生选择框沿用共享右端箭头定位，图标使用文字色。标题沿用生产文案「筛选收集记录」。取消和 Escape 丢弃本次改动，应用后才更新列表。 | [原型筛选](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/inbox.js:170) · [原型间距](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/workbench.css:79) · [InboxModule.tsx:1039](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/InboxModule.tsx:1039) · [共享紧凑原语](/home/wta/projects/huhu-program-work/packages/ui/src/styles/components/overlays.css:248) |

已对照 v2 确认记录和两张现有并排图，采用 t27p 在其报告中指明的生产入口及 compact 原语。[v2 确认](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype-review.md) · [t27p 回执](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report04.md:23)

## CSS 归属

- `CompactMarkdownReader` 新增 `variant="article"`，普通段落路径和富 Markdown 回退路径使用同一个 editor 自有变体。正文流、段落宽度、字体和嵌入图高度在 `vendor.ok-host` 内由编辑器实现，规则局限于 OK 根。Inbox 调用只选择变体，插件样式负责自己拥有的阅读栏与附件卡。默认阅读器保留原样式。[阅读器参数](/home/wta/projects/huhu-program-work/packages/editor/src/reading/reading.d.ts:4) · [阅读器入口](/home/wta/projects/huhu-program-work/packages/editor/src/reading/index.tsx:70) · [变体样式](/home/wta/projects/huhu-program-work/packages/editor/src/reading/compact-view.css:67) · [Inbox 调用](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/InboxModule.tsx:825)
- `check-css-classes` 首轮另报本轮范围内的 `.knowledge-inbox` 前缀。已同步改为 `.inbox-module`，更新收件箱所有引用，复验结果里已无 Inbox 项。[InboxModule.tsx:513](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/InboxModule.tsx:513)

## 验证

| 检查 | 实际结果 |
| --- | --- |
| `plugins/inbox/test/inbox-actions.test.tsx` | 13/13，覆盖 compact、初始焦点、原生字段标签、草稿、提交失败重试、筛选取消与应用 |
| `plugins/inbox/test/inbox-navigation.test.tsx` | 14/14 |
| `plugins/inbox/test/inbox-image-origin.test.tsx` | 5/5 |
| `packages/editor/src/reading/reader.test.tsx` | 1/1，验证文章样式在普通和富文本两条路径生效，默认阅读器样式保持。首轮夹具用了投影不接收的英文句点，改用明确的普通段落并断言投影节点后通过。 |
| `packages/editor/test/reading-parity.test.ts` | 3/3 |
| `node scripts/check-css-ownership.mjs` | 通过，登记例外 38 个 |
| `node scripts/check-css-classes.mjs` | 全仓仍报 4 处范围外问题。Dashboard 的 `.cssTransforms`、`.resizing`、`hu-dashboard-catalog-size`，以及 Tasks 的 `tasks-folder-more`。 |
| `node scripts/check-ok-class-collisions.mjs packages/editor/src/reading/compact-view.css` | 源级结果 A 2、B 0、C 0。A 的 `ProseMirror`、`tiptap-editor` 来自 Tasks 的 modules 层选择器，Inbox 中对应选择器已移除。该项只检查指定 CSS 文本与仓库源码相交的类名。 |
| `oxfmt --check`、`git diff --check` | 本轮 7 个文件的格式检查通过，限定路径 diff 检查通过 |

测试与三项 CSS 检查均通过 `/home/wta/projects/huhu/temp/dev/verify.lock` 串行运行。验证启动时主机可用内存约 23.4–23.8 GiB，各级 cgroup 无有限的内存门槛，相关分区约 138 GiB 空闲，磁盘占用 51%，inode 占用 16%。

范围外类名和碰撞位置已告知 Lead。[Dashboard 样式](/home/wta/projects/huhu-program-work/packages/workbench/src/home/dashboard.css:42) · [Dashboard 卡片目录](/home/wta/projects/huhu-program-work/packages/workbench/src/home/DashboardCatalog.tsx:64) · [Tasks 导航](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TasksNav.tsx:128) · [Tasks 编辑器选择器](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/tasks.css:188)

## 未运行与 Lead 验收

- 待 Lead 用安装产物重采 `motion-05-new`、`motion-05-filter`，并复验 `pnpm e2e tests/e2e/knowledge/compact-inbox.spec.ts -g 'MO03 收件箱新建弹窗|MO03 收件箱筛选弹窗|H05 收件想法|G07 收件正文'`。新建的紧凑正文需要在实机复查滚动、斜线菜单与输入法。
- 本轮未运行构建、`check-ok-class-collisions.mjs --desktop`、E2E、截图、打包、lint、knip 或全仓类型检查。完整构建和构建产物碰撞检查由 Lead 在各范围修复整合后验证。

## Modern Web Guidance

- **`dialog`** 我用共享原生弹窗的紧凑模式，沿用首字段焦点和原生关闭事件，遵循 “put autofocus on the primary control or first field” 的焦点原则。
- **`branded-select-styling`** 我使用带原生标签和 `name` 的共享 `Select`，以 `::picker-icon` 强化右端箭头。未支持该伪元素的浏览器沿用系统下拉框，遵循 “Use `select::picker-icon` to style or replace the arrow icon”。

## Lead 验收

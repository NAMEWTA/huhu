# Stage 1 · 第二轮视觉 P0/P1 · 收件箱与图片

- 任务 — `2026-12-02-tasks-motion-efficiency-program` 的 `t27n/task07.md`，执行者 `HC_TERMINAL_ID=t27n`。
- 工作树 — `/home/wta/projects/huhu-program-work`，分支 `feat/tasks-motion-efficiency`，基线 `58fcab16c41c1c77f9c1cf7bed2fefe1d0919cb6`。实现留在共享工作树，由 Lead 提交。
- 结果 — `done`。收件箱标签返回和删除显露采集固定到指定海岸笔记，图片详情和邮箱空态已按原型调整。6 个定向单测文件共 80 项通过，实机重采由 Lead 完成。

## 按状态交付

| 状态 | 审查依据与实现 |
| --- | --- |
| `motion-03-tabs`（P0） | 第二轮实机截图停在另一条记录。采集先在双栏选中「海岸踏查的取景笔记」，再依次进入工作台、知识库并通过顶部标签回收件箱。返回后直接断言该记录仍为当前选择、右栏标题可见、关联图片入屏且已解码。使用 t27p 已落地的收件箱保活。 [审查](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r2/b2.md:13) · [采集步骤](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts:433) · [保活单测](/home/wta/projects/huhu-program-work/packages/workbench/test/app-shell-motion.test.tsx:206) |
| `motion-13-reveal` | 第二轮截图打开了海岸记录的删除键，同时选中了另一行。现在先选同一行，再用指针点击行尾「…」。选中色设在整行并由滑轨和行面继承，红键保留原型 78px 宽、填满行高且无外边距。采集断言红键完全可见，右缘、顶缘、行高及与行面的接缝误差均在 1 CSS px 内。右侧原生纵向滚动条保留。 [审查](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r2/b3.md:12) · [样式](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/inbox.css:221) · [采集步骤](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts:516) · [键盘单测](/home/wta/projects/huhu-program-work/plugins/inbox/test/inbox-actions.test.tsx:313) |
| `motion-02-image` | 知识库图片详情实际由 `plugins/notes/src/ui/viewers` 提供。文件信息复用 790px 的内容容器上限和两侧 48px 的宽屏内边距，按原型调整为 28px 两列间距与 14px 正文字号，值列可收缩换行。1280px 采集断言表格宽 694 CSS px。 [审查](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r2/b2.md:12) · [原型正文与表格](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/views.css:56) · [样式](/home/wta/projects/huhu-program-work/plugins/notes/src/ui/viewers/viewers.css:65) · [采集步骤](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts:552) |
| `motion-16-image-collapsed` | 收起后路径行到文件信息之间的外边距收至 4px。真实笔记提供简介时仍给简介留出 14px 间距。采集等待封面完全退出视口，并检查返回入口、文件信息标题和整张表格入屏。原型「取景记录／现场备注／关联收集」来自示例数据。本次夹具只提供图片原件，实机显示真实文件信息，简介和关联入口由实际反链或来源记录决定。 [审查](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r2/b3.md:15) · [原型示例数据](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/library.js:45) · [详情渲染](/home/wta/projects/huhu-program-work/plugins/notes/src/ui/viewers/ImageAndUnknown.tsx:250) · [采集步骤](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts:562) |
| `motion-04-rail` | 邮件空态改用 36 × 36px 暖色徽标、16px 信封图标、44px 块向内边距和 8px 内容间隔。采集在 1280 × 800、14px 字号下检查卡片约 194px 高，允许 2px 误差。邮件工具栏和「添加第一个邮箱」入口保留。 [审查](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r2/b2.md:14) · [原型空态](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/setup.js:47) · [样式](/home/wta/projects/huhu-program-work/plugins/mail/src/ui/mail.css:272) · [采集步骤](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts:445) |
| `motion-01-inbox-push`、`motion-09-category`、`motion-15-inbox-split` | 保留窄屏详情转换操作行、已归档分类和宽屏收集输入、搜索条。 [收件箱详情操作](/home/wta/projects/huhu-program-work/plugins/inbox/src/ui/InboxModule.tsx:646) · [窄屏和宽屏采集](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts:431) · [分类采集](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts:499) |

## 验证

| 定向文件 | 实际结果 |
| --- | --- |
| `plugins/inbox/test/inbox-actions.test.tsx` | 13/13，选中行的展开、键盘焦点和删除确认路径 |
| `plugins/inbox/test/inbox-navigation.test.tsx` | 14/14 |
| `plugins/inbox/test/inbox-image-origin.test.tsx` | 5/5 |
| `plugins/notes/test/image-view.test.tsx` | 24/24，覆盖原件文件信息、关联笔记简介与窄屏返回 |
| `plugins/mail/test/pane-save.test.tsx` | 7/7，含空态的账户添加入口 |
| `packages/workbench/test/app-shell-motion.test.tsx` | 17/17，含收件箱跨标签保活与关闭后释放 |

6 个文件逐一加 `/home/wta/projects/huhu/temp/dev/verify.lock` 运行。各次启动时主机约有 23.6–23.8 GiB 可用内存，各级 cgroup 余量满足 12 GiB 门槛，相关分区约有 138 GiB 空闲，磁盘使用率 51%，inode 使用率 16%。

限定路径 `git diff --check` 已通过。6 个生产和单测文件的 `oxfmt --check` 已通过。共享采集文件用格式化输出比对，本轮块一致，Tasks 共享文件夹夹具和 `tasks-copy` 仍有别处的格式差异。

## 未运行与 Lead 验收

- 待 Lead 用最新桌面构建重采 `motion-03-tabs`、`motion-13-reveal`、`motion-02-image`、`motion-16-image-collapsed`、`motion-04-rail`，并复核 `motion-01-inbox-push`、`motion-09-category`、`motion-15-inbox-split` 的功能入口。确认目标 `.app.png` 均生成，采集日志无 `FAIL`，且目标目录中无对应 `.app.FAILED.png`。与第二轮现有并排图和已确认原型对照，实机核对红键接缝、折叠头图下间距、元数据列宽及邮箱卡高度。
- 待 Lead 复验 `tests/e2e/knowledge/compact-inbox.spec.ts` 的 `MO02 收件箱宽屏分栏`、`MO02 收件箱状态分类`、`MO03 收件箱行的 … 入口`。本轮未运行 E2E、构建、打包、lint、knip 或截图采集。

```bash
task07_shots_dir="$PWD/temp/dev/stage1-visual/task07-recapture"
HUHU_SHOTS_DIR="$task07_shots_dir" flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm e2e tests/e2e/visual-stage1.spec.ts -g 'motion-0[1-4]-|motion-09-|motion-13-|motion-1[56]-'
flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm e2e tests/e2e/knowledge/compact-inbox.spec.ts -g 'MO02 收件箱宽屏分栏|MO02 收件箱状态分类|MO03 收件箱行的'
```

## Modern Web Guidance

- `swipe-to-reveal` — 复用现有滚动吸附、末端原生按钮和键盘入口，让红键完整贴合滚动边缘。
- `css-layout` — 文件信息沿用正文宽度，以 `auto minmax(0, 1fr)` 对齐两列并允许长文件值换行。

## Lead 验收

# task04.md 集成修正第四轮：01–06 全量合入后的剩余 E2E 失败与图标尺寸

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system；terminal_address — t2c5；Lead 为 `t2br`
- 当前任务 — task04.md；任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task04.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report04.md
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings（`t3/frame`，HEAD 已由 Lead 合入票 06 `541d6b8d`，六票全部在内）
- 回告 — 回执发布后终端最后输出一行 `DONE t2c5 task04` 并等待

## Lead 复跑结果（`frame-all1`）

T3 专属 14 例 10 过 4 败；回归 27 例：24 过、3 跳过（需打包目录）、0 败。

1. t3-ui-01「粗指针命中」— 你加的附件已取得：`tapPoint {x:1089,y:46}`，pointerdown/touchstart/pointerup/touchend/click **全部落在「搜索与命令」**（标题栏搜索按钮），不是「标签排列」。即在完整应用里，标签工具 44px 命中区的角落与标题栏控件重叠/被其覆盖。这是相邻目标相交（spec A02、票 01「相邻 44px 目标不相交」）。请按 D2/D6 与原型决定产品修正（例如粗指针下标签条/工具区高度或内边距足以容纳 44px 命中、或标题栏与标签条之间的命中边界），而不是改测试落点。附件原件：`/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/frame-all1-t3-results/` 对应目录 trace.zip 的 attachments。
2. t3-ui-05「homecli 对齐…」第 61 行 — 抽屉外点击 `page.mouse.click(width - 4, 24)` 后 `homecli-sidebar-drawer` 仍 open。y=24 位于标题栏，Electron 的 `app-region: drag` 不派发点击；判定是测试点选错（应点遮罩可点击区域）还是抽屉遮罩确实不能关闭。
3. t3-ui-06「Tasks、Inbox、Mail…」第 46 行 — 点击行内 `task-status` 后任务状态 5s 内仍为 `open`（未完成）。判定产品（06 对 TaskPages 的改动是否破坏完成按钮）还是测试。
4. t3-ui-06「插件中心、网关及健康中心」第 210 行 — 内置来源下 `plugin-row[data-plugin="safe"]` 可见 **2 个**。判定是 06 的 Segmented 切换导致列表重复渲染（产品缺陷）还是测试定位范围问题。
5. **票 06 移交遗留（图谱 A03）**：homecli `WorkbenchSpaces` 机器图 15px、登出风险图 13px，图谱目标为 16px／12px；`SessionBrowser` 的 ListFilter 与 `SpaceActionsMenu` 文字菜单项图标核对为 14px。按 research.md 图谱与原型修正。

证据：`/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/frame-all1-t3.log`、`/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/frame-all1-reg.log`，结果目录 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/frame-all1-t3-results/`、`/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/frame-all1-reg-results/`。

## 要求、读写范围、提交、验证约束、回执格式

同 task01（根因优先；不放宽断言掩盖产品缺陷；只改修正所需文件；中文 conventional 提交，末行 `Refs: Issue #22 集成修正`；不跑 E2E/构建；单测加锁逐个；回执 .tmp 后 ln 发布，身份字段为 task04/report04）。

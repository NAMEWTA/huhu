# task02.md 原型返工：让设计改动可直观对照（Lead 审核意见）

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system
- terminal_address — t2c1；当前任务 — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c1/task02.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c1/report02.md
- 前序 — task01.md / report01.md（Lead 验收段已写审核结论）
- 业务 Change — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system；工作目录、读写范围、禁止项、验证约束与 task01 相同（只写 Change 与 `temp/dev/2026-12-04-t3-ui-design-system/`，不改产品代码，不提交）
- Lead 审核截图 — `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/lead-review/`（`*-target.png` / `*-current.png` / `*-390.png` / `homecli-panels.png` / `tabs-hover.png`）
- 回告 — 回执发布后终端输出 `DONE t2c1 task02`。上下文超过约 70% 时先 /compact 再继续。

## 审核结论

文档与原型结构合格。核心问题：用户要“直观确认整体设计改动”，但原型里“当前 huhu”与“目标设计”几乎看不出差别（Lead 同视口像素差：homecli 0.41%、SSH 2.5%、首页 3.2%、设置 3.5%、表格 6.2%），用户无法据此判断。逐项修改：

### R1 并排对照与变化清单（最高优先）
- 演示条「对照」增加 **并排** 选项：同一场景、同一模拟状态下左“当前 huhu”、右“目标设计”两个同步实例（窄于约 1100px 时上下排列）；两侧交互状态同步或至少场景/主题/密度/字号同步。单独“当前/目标”仍保留。
- 每个场景提供 **「本页变化」清单**（演示区的可折叠面板，不进业务界面）：逐条“元素 · 当前值 → 目标值 · spec/research 锚点”，点击条目在预览（并排时两侧）高亮对应元素（描边 + 标签，减少动态时无脉冲）。没有可见变化的场景要明确写“本页无可见变化，原因…”。
- 用户打开任何场景，几秒内就能看出“改了什么”。

### R2 homecli 体现 Issue 的三种 T3 对齐关系（目标模式）
参照 Issue 首图与 `/home/wta/projects/huhu/temp/sources/t3code-pin-5c9b36d` 的 Sidebar/ChatView/右面板源码：
1. **侧栏行**：项目组行与会话行共用固定图标槽、标题起点与尾部元信息列；时间右齐、等宽数字；hover/focus 时行操作占用尾部槽而标题起点不动；长标题截断且可读全名。
2. **正文与底部输入共用左右边线**：终端/会话正文的文字起点与底部输入框左右边对齐（现在输入框只有约 530px 宽，和正文边线无关）。
3. **右侧工具组共用一个外框**：打开 PanelRight 后显示多组工具（如 工作区文件 / Git 变更 / 预览或审查），它们在同一外框内，只在语义不同的组之间画横线；组标题行按“图标 · 名称 · 快捷键/计数”三列对齐（T3 工具选择器做法），名称长短不推歪快捷键列。PanelBottom 的底部终端面板要有合理高度和与右面板一致的头部工具条。
“当前 huhu”模式展示现状的对应排布作为对照，差异写入 R1 清单。

### R3 标签条
关闭槽位必须在标签自身的底色/命中区之内（现在 × 落在高亮底色外，标签间距不均，见 `tabs-hover.png`）。未悬停时槽位保留但隐藏，不引起位移；hover/focus 显示；触摸始终可见且在标签内。390 宽时激活标签完整滚入视野，左缘不出现被切半的标签文字（scroll-padding 或边缘渐隐）。

### R4 演示控件与产品界面分离
homecli「模拟失败」、设置「设置可用宽度」滑杆与“保存反馈/模拟保存失败”行、组件页「模拟失败」、表格「表格状态/展示行数」等都是演示控件，现在混在产品界面里，用户会误以为是要上线的设置。改为演示条里随场景变化的“场景控制”区，或在原位用统一、明显的演示样式（虚线框 +「演示」标签）。设置页不得出现非产品的设置行。

### R5 窄屏细节
- homecli 390：路径行不折行，路径截断（保留尾部）且复制按钮同行。
- 表格 390：保留全部列与列头（含“状态”“操作”），横向溢出在表容器内滚动，可选首列粘附；不能靠截断丢掉列头。

### R6 SSH
主机概览各行图标按语义（主机 Server、地址 Globe/Network 类、最近连接 Clock 类，或无图标），与 registry 一致。SSH 目标模式要能看出工具条同排上下边对齐等改动（并在 R1 清单列出）。

## 完成后
- 重跑你的自检脚本（加锁、查内存），覆盖并排模式、变化清单高亮、R2–R6，console/资源错误为 0；必要截图写 `temp/dev/2026-12-04-t3-ui-design-system/screens/`。
- 重算指纹；更新 `prototype-review.md`（覆盖表、走查顺序加入并排与变化清单、实际走查、旧指纹 `926edfbc…` 作为 task01 候选记录保留一行）、必要时同步 `design.md`/`spec.md` 中的定位与描述，保持文档与原型一致。
- 回执格式同 task01（task/文件名改为 02），列出 R1–R6 每项的改动位置与自检结果。

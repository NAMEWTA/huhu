# task06.md 按 Lead 切分写实施计划 plan.md 与票据 tasks/

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system；terminal_address — t2c1；当前任务 — task06.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c1/task06.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c1/report06.md
- 范围、禁止项同 task01（只写 Change 目录，不改产品代码，不提交）
- 回告 — 发布回执后终端输出 `DONE t2c1 task06`

## 背景

用户 2026-12-05 确认了文档与原型（见 `prototype-review.md` 新增的「用户确认结论」，版本指纹 `8654faf4…`，已提交 `28868215`），并授权进入实施：由 Lead 用 herdr-core 派遣全 GPT 团队（`.agents/dev/context/team/huhu-development-gpt.md`）实现，最终合回 main 并发布 0.0.3。

## 要求

加载 `dev-plan` 技能，按其方法依据 `spec.md`、`design.md`、`research.md`、`decisions.md` 与已确认原型，写 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/plan.md` 与 `/home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/tasks/NN-<slug>.md`。**切分、写者与依赖按下表，不要另行重切**；你负责把每张票写成可独立认领：目标、写入范围（具体文件/目录）、不得改动、承接的 spec 条目（A01–A09 与场景）、原型定位（文件+选择器/函数）、现有代码起点（文件:行，以 `main` 为准）、需删除的被替代代码、验收条件（可观察、可测）、定向单测与需 Lead 运行的 E2E spec/用例名、风险。

| 票 | 内容 | 主要写入范围 | 检出/写者 | 依赖 |
| --- | --- | --- | --- | --- |
| 01 共享控件尺寸、状态与反馈 | 控件尺寸角色与 D2 容器断点（36/32、紧凑 28、微型 20）、触摸密度尺寸变量（D6：44px、图标 18）、粗指针 44×44 命中层、按压 .97 与 aria-haspopup 例外、focus-visible 与程序化焦点标题、组合接缝与嵌套圆角、TabStrip 关闭槽在标签底色内与窄屏滚入、Copy→Check 反馈插槽、EmptyState 紧凑/整页（D7）、菜单/Tooltip/对话框细节、动效时序 | `packages/ui`（tokens.css、styles/components/*、controls.tsx、ui.tsx、TabStrip、Segmented、feedback、Dialog、motion、新增组件）；必要时 `packages/ui/src/themes` 生成器与 `pnpm gen:themes` 产物 | A：wave-t3-ui / W1 | 无 |
| 02 界面密度设置与设置组 | AppearancePage「界面密度 默认/紧凑/触摸」替换「紧凑显示」（D6，持久化，驱动根上的密度属性）、SettingsGroup/SettingsRow（固定 12px 外角、直角行、10/32/4/12/16、32rem 容器两列、列间 32，D1）、全部系统设置页与插件配置页接入、设置导航图标按 D5（Keyboard、Info、Bot、Settings2） | `packages/workbench/src/settings/**`、`packages/ui` 中新增的设置组组件文件与其样式（新文件，避免改 01 的文件）、各插件的设置页文件 | B：wave-t3-settings / W2 | 与 01 的接口约定：根属性 `data-density="default|compact|touch"` 与 01 定义的尺寸变量名写进 plan 的“接口约定”节，两票各自按约定实现，可并行 |
| 03 数据表与阅读表 | DataTable 表头 40、单元 8、首列同边、操作列、数字等宽右齐、最后行无重复底线、同级表外边 24、390 横滚限表内、虚拟化估算与 199/200/201、空/加载/失败/筛选无结果（D7）；自动化 RunsPanel、账本流水等密集表接入；Notes 阅读表（14px、7.2/12、表头 8.8/600、首末列贴段落） | `packages/ui` DataTable.tsx、data.css；`plugins/automations`、`plugins/ledger`、`plugins/notes` 的相关 UI/CSS（含 automations.css 局部值清理） | A / W1 | 01 |
| 04 外壳、手机左侧抽屉与命令面板 | ≤819px 左侧模态抽屉（D3，复用 SlideDrawer）用于工作台导航与 homecli/SSH/设置的模块侧栏（模块提供侧栏内容与触发，外壳/共享组件提供抽屉）；页边距 24/20/12；标题栏与功能栏边线；命令面板图槽/名称/快捷键列对齐与 Esc 回焦；插件中心 shell.css 局部值清理 | `packages/workbench/src/shell/**`、`packages/workbench/src/command-palette/**`、`packages/ui` SlideDrawer 及新增抽屉文件 | C：wave-t3-shell / W3 | 01（尺寸变量；可先按接口约定开工） |
| 05 homecli 与 SSH 工作区 | homecli 侧栏行（固定图槽、标题起点、尾部元信息列、hover/focus 操作同槽、触摸可见、截断可读全名）、正文与底部输入共边线、右侧工具组同框（工作区文件/Git 变更/预览与审查，三列对齐头部）、底部终端面板头部一致、PanelBottom/PanelRight/Maximize2/Minimize2 语义、路径 Copy→Check 与 390 同行；SSH 工具条同排同高与主机概览图标；两模块接入 04 的抽屉 | `plugins/homecli/src/ui/**`、`plugins/ssh/src/ui/**` | C / W3 | 01、04 |
| 06 其余模块接入与长期规范 | Tasks、Inbox、Mail、Versioning、Safe、插件中心、能力网关、健康中心按共享控件/空态/表格/图槽规则检查并修正；图标图谱 D5 之外的已定取舍落地；局部硬编码值按 research「局部值处理」逐处处理；把可复用规则补入 `.agents/dev/notes/context/design-system.md` | 各插件 UI、`packages/workbench/src/{gateway,health,plugins,home}`；notes 设计系统文档 | A / W1 | 01、03 |

另外在 plan 中写明：
- **合并顺序与集成**：各检出分支 `t3/ui`、`t3/settings`、`t3/shell` 从 `main`（`28868215`）开出；Lead 在集成分支 `t3/frame` 依次合入（01 → 02 → 03 → 04 → 05 → 06），解决冲突，最终候选合回 `main`。
- **Lead 负责的验证**：基线 `pnpm visual:baseline t3-ui`（在 `main` 上实施前运行）、候选 `pnpm visual:compare t3-ui`、各票 E2E spec、全量单测/类型检查/E2E/构建（串行、加锁）、Linux 真实应用截图与已确认原型逐页并排对照（dev-huhu-mode 前端复刻验收）、打包验收、发布 0.0.3（三平台安装包）。
- **实施者验证约束**：每次只跑一个受影响的单测文件（加锁 `flock /home/wta/projects/huhu/temp/dev/verify.lock`），可做改动包的单包类型检查，E2E 只写不跑。
- **未发布不兼容**：被替换的样式、组件、设置键、测试和文档同批删除；密度设置旧键不迁移。
- **追踪表**：spec A01–A09 与各场景 → 票号的覆盖表，确保每条都有归属；Issue 中被 D4 移出的虎虎动效列为非范围。

票据不得留 TODO/待补占位；查不到的代码位置写明缺口。完成后回执同前格式，列出文件清单与覆盖表摘要。

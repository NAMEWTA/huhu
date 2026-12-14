# 03 数据表与阅读表

**写者与检出** · A / W1，`wave-t3-ui`，`t3/ui`。直接依赖 [01](01-shared-controls.md) 的尺寸变量、EmptyState 与操作反馈。基线 `28868215`，沿同一分支继续。

**交付** · 自动化运行记录和账本流水的表格对齐、可滚动、可打开原详情，五种状态各自可辨。Notes 文档阅读表贴合正文，保留编辑路径。承接 D6 数据行、D7 及 [A01](../spec.md#a01)、[A02](../spec.md#a02)、[A04](../spec.md#a04)、[A06](../spec.md#a06)、[A07](../spec.md#a07)、[A08](../spec.md#a08)。

## 写入与清理

- 独占 `packages/ui/src/components/DataTable.tsx`、`packages/ui/src/styles/components/data.css`，`plugins/automations/src/ui/{RunsPanel,OccurrenceHistory,PlanDirectory,AutomationsModule}.tsx` 中运行/目录 UI 及 `automations.css`，`plugins/ledger/src/ui/Records.tsx`、`ledger.css` 和直接表格调用者，`plugins/notes/src/ui/{NoteDocument.tsx,documents/NoteEditorSurface.tsx,notes.css}` 的阅读路径。
- 02 独占设置组与插件设置贡献，06 落地账本分区图形。勿改领域记录、分页、权限与确认副作用。确保 Notes 阅读表与 DataTable 样式隔离。共享编辑器内核有实证阻碍时才交 Lead 核定范围。
- 同批移除被替换的运行记录行列表和旧空态分支，取消 DataTable 首列 20px 特例及重复末行边线。按[局部值处理](../research.md#局部值处理)清理自动化 nav／页头／扫描列表和账本相关等义值。通用原生表、规则栏宽、专有 Markdown 节奏按真实用途保留。

## 原型与代码起点

[用户确认的 task05](../prototype-review.md#用户确认结论)。[views.js](../prototype/views.js) 的 `tablePage`、`tableBody`、`notesView`，[app.js](../prototype/app.js) 的 `paintTable` 和 [scenes.css](../prototype/scenes.css) 的 `.data-pair`、`.table-scroll`、`.reading-table`。原型双表同页是度量对照，产品从各自模块进入。

- [DataTable](../../../../../../../../packages/ui/src/components/DataTable.tsx#L56) 的行高、[展示行口径与虚拟器](../../../../../../../../packages/ui/src/components/DataTable.tsx#L84)、[measureElement](../../../../../../../../packages/ui/src/components/DataTable.tsx#L249)。[data.css](../../../../../../../../packages/ui/src/styles/components/data.css#L25) 有首列 20px。
- [RunsPanel](../../../../../../../../plugins/automations/src/ui/RunsPanel.tsx#L31) 合并任务及终端运行，现为列表和独立详情。保留两源状态、任务停用提示、复合行键、时区未就绪占位、打开原任务。账本 [Records](../../../../../../../../plugins/ledger/src/ui/Records.tsx#L402) 已使用 DataTable。复用现有「新建计划」「记一笔」入口。
- [NoteDocument](../../../../../../../../plugins/notes/src/ui/NoteDocument.tsx#L407) 用同一编辑器切阅读，[notes.css](../../../../../../../../plugins/notes/src/ui/notes.css#L321) 和 [窄屏规则](../../../../../../../../plugins/notes/src/ui/notes.css#L722) 是阅读表定位点。

## 验收

- [ ] 两业务入口测表头 40px、数据格 8px、首列同边、固定操作列、数字右齐和 tabular-nums。末行无重复下边，两个独立表的外边 24px。390px 可键盘和指针滚至状态及操作列，完整保留表头且页面无横溢。
- [ ] 同夹具用包含组行与辅助行的 199／200／201 个展示行验证只有 >200 虚拟化。桌面三档行高以 36／32／44px 为起点，实际计算与估算一致。滚底能访问尾行，拖列宽、粘头、方向键、打开详情及取消回焦均有效。
- [ ] 原始空使用已有创建入口，筛选无结果可清除条件，失败说明原因并重试，加载仅提示。恢复正常后无残留骨架。部分源失败、插件停用与无业务数据各自可辨。
- [ ] Notes 默认 14px、格上下 7.2px 和左右 12px、表头上下 8.8px 且字重 600，首末列贴正文。长中文与混排路径可读。重开原文、选区、列操作、IME、草稿和保存没有回归。

## 验证入口与风险

- 实施者逐个加锁跑 `pnpm exec vitest run packages/ui/test/shared-layout.test.tsx`、`plugins/automations/test/runs-panel.test.tsx`。在既有测试补分组阈值、状态和原时区回归。Notes 的编辑与阅读隔离走真实入口。
- Lead 跑拟新增 `tests/e2e/workflows/t3-ui-03-tables.spec.ts`，用例「T3 双表 390px 五种状态与固定操作列」「T3 DataTable 199／200／201 阈值、滚底与焦点」「T3 Notes 阅读表对齐并保留编辑行为」。回归 [layout-tab-menu.spec.ts](../../../../../../../../tests/e2e/knowledge/layout-tab-menu.spec.ts#L211) 的「U01 窄容器数据表保留表头语义和可键盘滚动的命名区域」和 [editor-parity-closeout.spec.ts](../../../../../../../../tests/e2e/knowledge/editor-parity-closeout.spec.ts#L614) 的「B02 同一混合笔记的编辑、阅读与保存重开保留结构与内容」。
- 风险是行高估算漂移、复合行键混淆、虚拟滚动丢焦、编辑与阅读样式串扰。固定真实夹具及宽度，把测量日志交 Lead。[验证职责](../plan.md#验证与发布)

# 19 知识库、待办任务与自动化体验精修、性能治理及 11 个超大文件拆解

规格：[spec.md](../spec.md) 第一、三节、[plugin-experience-blueprint.md](../plugin-experience-blueprint.md) 第二节第 2–4 条（M04/M05/K10）、[architecture-and-code-audit.md](../architecture-and-code-audit.md) 第四节（口径 S 精确 LF）。
共享上下文：[plan.md](../plan.md) 共享上下文（拆解严格按状态所有权、公共接口、依赖方向与测试归属，绝不做机械行数切片；保留全部现有测试与行为契约）。
影响关系：完成三大高频核心插件的交互精修、渲染/查询性能优化与 11 个 >950 LF 超大文件拆解，大幅缩小后续维护半径；与 `20`/`21`/`22` 拥有完全不重叠的插件目录写入边界，可按宿主资源配额并行推进。
交付：
1. **知识库（`plugins/notes`）**：修复选中行右侧 `...` 与边框重叠、紧凑行内 `tags` 胶囊输入、批注单击直删；`ResourceTree.tsx:88-94` 精准事件过滤淘汰宽泛清空与全 Vault 失效；隐藏 `NoteInspector` 暂停大纲/反链/任务拉取；JSON 校验与记忆搜索合理防抖、审阅游标分页、平铺列表虚拟化、图片走受控协议/Blob URL；经 AST+渲染核实清理旧分栏死 CSS；按所有权拆解 5 个 >950 LF 文件：`notes.css`(2,083)、`KnowledgeMemory.tsx`(1,389)、`DocumentSession.ts`(1,370)、`NotesModule.tsx`(1,317)、`recall.ts`(1,115)。
2. **待办任务（`plugins/tasks`）**：`CompletedBody`/`SearchBody`/`FolderBody` 与 `RailList` 全量虚拟化（废除 `RailList` 每行 `ResizeObserver` + 同步读 `offsetHeight`）；合并重复 `tasks.dispatch.summaries` 查询，`TaskDispatchPanel` 仅 `busyTask` 时事件主导+断流兜底；`TaskGraphView` 节点/边全 memo；清除渲染期 `setState`、无依赖 `useLayoutEffect` 与越界 `.hu-tw-detail-section`；按所有权拆解 5 个 >950 LF 文件：`dispatch.ts`(1,649)、`tasks/engine/index.ts`(1,445)、`tasks.css`(1,271)、`TasksModule.tsx`(1,268)、`TaskEditor.tsx`(1,200)。
3. **自动化（`plugins/automations`）**：列表接口随单页返回计划操作权限标识与按去重 `planId` 聚合的 `planTitle`/`knowledgeReceipt` 摘要（逐主体权限过滤，历史名与当前名分离，彻底消灭原生 `<option>` 内嵌异步组件与延迟跳项）；行内轻暂停+5s 撤销；筛选激活计数与全量来源下拉；修复 `plan.png` 来源缩进错位；用标准窄屏卡片替代破坏表格 ARIA 的 `tr { display: grid }`；补齐终端审批拒绝与上游失权后的受控来源回读；搜索防抖与竞态取消、`NewPlanDialog` 远程分页；按所有权拆解 `plan-service.ts`(1,033) 与 `PlanDirectory.tsx`(885)。
直接依赖：[06](06-notes-inline-find-plaintext-and-editor-fixes.md) 的 Notes/Editor 修复；[07](07-tasks-visual-conflict-and-host-drafts.md) 的 Tasks 冲突与草稿契约；[11](11-builtin-plugin-registry-and-format-baseline.md) 的 120 列格式化基线；[12](12-restricted-search-bm25-and-read-models.md) 的读模型与 `PlanDatabase` 底座；[15](15-design-system-v2-themes-and-typography.md) 的 Design System v2 token。**体验放行前提**：须待用户最终确认本 Change 与固定原型版本。
边界：唯一写入者覆盖 `plugins/notes/**`、`plugins/tasks/**`、`plugins/automations/**`；严禁改动 `PlanDatabase` 排除规则、DELETE 日志模式或 `INDEXED BY plans_wall_clock`（K10）。
体验依据：离线确认原型 SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`——Notes（`views-core.js` `renderNotesView`）、Tasks（`views-business.js` `renderTasksView`）、Automations（`views-business.js` `renderAutomationsView`），走查截图 `03/07`（见 [prototype-review.md](../prototype-review.md)）。
当前代码指针：`plugins/notes/src/ui/{ResourceTree.tsx:88-94,NoteInspector.tsx,NotesModule.tsx,KnowledgeMemory.tsx,notes.css}`、`plugins/notes/src/ui/documents/DocumentSession.ts`、`plugins/notes/src/engine/knowledge/recall.ts`、`plugins/tasks/src/engine/{dispatch.ts,index.ts}`、`plugins/tasks/src/ui/{TasksModule.tsx,TaskEditor.tsx,tasks.css}`、`plugins/automations/src/engine/plan-service.ts`、`plugins/automations/src/ui/PlanDirectory.tsx`。

## 实施要点
- 拆解前先锁定现有行为测试，保持所有对外 capability / UI contribution 契约不变，按模块状态边界拆分并在每步后跑定向单测。
- Automations 的权限与来源回读必须经主体权限逐条过滤，上游失权后严禁伪造或透出被撤文档正文（M05）。

### 与 A01、A13 的联动核对

按 [性能规格](../performance-engineering.md) 第 37 行保留脏稿的外部冲突保护。A01 旧版手动保存时，桌面和 Web 各在 60 秒内发起 24 次 notes.read。拆分 DocumentSession 时应核对 A13 的实际订阅与断连状态，由事件通知外改，保留断流校准。分别实测事件正常、外改、正写入、重连和隐藏再返回。不得为降低读取数漏掉冲突、静默覆盖用户内容或清除草稿。验收见 [A01 旧端记录](../evidences/01-perf-baselines-e1-e3.md)。

## 验收
- [ ] Notes 文件树精准事件失效、隐藏侧栏暂停拉取、行内 `...` 不压边框、紧凑行内 `tags` 与批注直删均通过单测与 E2E spec；Tasks 虚拟化列表、memo 依赖图与无渲染期 `setState` 通过单测。
- [ ] Automations 无原生 `<option>` 异步组件、支持按历史/当前计划名搜索、行内轻暂停+撤销、终端审批拒绝与上游失权来源回读、窄屏标准卡片保留表格 ARIA；由单测及拟新增 Playwright spec 验证。
- [ ] 本票所列 11 个 >950 LF 文件全部按职责拆解至新 120 列基线目标以下，`plugins/{notes,tasks,automations}` 原有及新增单测全绿。

## 验证入口
- 实施者逐文件运行 `pnpm exec vitest run plugins/{notes,tasks,automations}/test/<文件>`；提交 E2E spec 名单交 Lead 串行执行。

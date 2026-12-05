# 08 统一工作台与 Tasks、Mail 来源视图

父项为 [Huhu #24 · 重构 Automations 通用定时插件](../source/issue-24.md)。[工作台行为](../spec.md#工作台与来源视图) · [D08](../decisions.md#d08-ui-原型前置门禁) · [T3 设计系统](../../../archive/changes/implemented/feature_2026-12-04-t3-ui-design-system/spec.md)

**直接依赖**　[04](04-tasks-chain.md) 的 Task 来源 planId/revision、可核对效果及深链接输入。[05](05-mail-chain.md) 的账户/草稿选择器、版本确认和 Outbox 来源投影。

**体验前置**　由 Lead 指派前端/原型实施者在 `.agents/dev/changes/2026-12-05-issue-24-automations-refactor/prototype/` 按 `dev-prototype` 交付交互原型并在 `prototype-review.md` 取得用户针对固定指纹版本确认后方可实施本票 UI。当前没有 #24 的确认版本。走查记录须定位原型文件、内容指纹、确认日期/范围，以及列表、详情、动态表单、冲突、历史、Tasks/Mail、窄屏与键盘返回的具体页面/状态。已有 #22 仅是设计系统依据。执行原型或前端实现前先按 `zh-modern-web-guidance` 完成 search 与 retrieve，分别核对桌面捆绑 Chromium 及 Web 目标（未指定采用 Baseline Widely available）。非 UI 票可独立推进。[交互原型方法](../../../../skills/dev-prototype/SKILL.md) · [Web 指南](../../../../skills/zh-modern-web-guidance/SKILL.md)

**交付**　同一用户可从 Tasks 或 Mail 打开中心原计划，识别固定参数和原因、预览并修改授权字段，再回到原对象看到新时间。在桌面双栏或窄屏均可用键盘完成。动作注册决定目录和表单，源插件只提供选择器及安全摘要。

**写入边界**　负责 Automations UI/共享展示、Tasks 和 Mail 来源页面以及受影响的其他来源 UI 调用点、被替换的旧前端专用分支与测试。07 负责旧后端与客户端协议映射，09 负责既有综合 E2E 迁入。保留现有导航、焦点和数据表。#25 的 PluginFilter 首屏可见性与 #21 WorkbenchApp 壳由批次负责人接续。[PlanDirectory](../../../../../plugins/automations/src/ui/PlanDirectory.tsx) · [历史](../../../../../plugins/automations/src/ui/OccurrenceHistory.tsx) · [Task 提醒](../../../../../plugins/tasks/src/ui/TaskReminderPlans.tsx) · [Mail 草稿](../../../../../plugins/mail/src/ui/MailComposer.tsx)

## 实施要点

- 列表保留“计划／触发记录／运行”和唯一“新建计划”。筛选为全部/内置/用户创建，可叠加来源、动作、状态、搜索。字段和筛选枚举来自登记目录。显示排期摘要、下次时间、最近结果。只读、暂停、停用、忙、目标不可达、加载失败、空库与无匹配各有文字及适当操作。
- 详情“可以调整／由模块固定”均用服务端字段策略，锁定可读/安全复制，全固定只展示详情。按授权显示暂停、运行、还原、删除。在新建/编辑选择动作和目标、设排期、预览最多三次、选择启用或先暂停并保存。明确“立即运行”将产生真实效果，对邮件显示确认版本、账户和收件人摘要。模板只填用户草稿。
- 处理过期修订、混合字段错误、请求在途与响应丢失，保留编辑值和原 intentId，供比较或查询原操作。来源视图通过同一 PlanService 获取摘要、改期并深链接，保持原对象/planId/revision。历史展示领域回执及时间/原因，无变化可展开。删除旧显式动作/来源/模板枚举和 L7 旧版终端环境表单分支。
- T3 的 `SlideDrawer`、`<820px` 容器断点、`data-control-toolbar`、`appearance.density=default/compact/touch`、`DataTable` 及 `@layer theme, tokens, base, vendor, components, shell, modules` 顺序继续适用。窄屏返回到原行/触发按钮并恢复滚动与筛选，键盘全程可操作，状态颜色旁有文字。宿主能力通过既有接口取用。[共享数据表](../../../../../packages/ui/src/components/DataTable.tsx) · [抽屉](../../../../../packages/ui/src/components/SlideDrawer.tsx) · [样式分层](../../../../../packages/ui/src/styles/index.css)

## 验收

- [ ] 同一个新动作在列表/筛选/声明式字段和历史出现，中心零新增动作分支。默认扫描仅能编辑允许频率，模板和 Task 来源提醒都标为用户计划。
- [ ] 桌面双栏和窄屏（含 819/820 边界）能仅用键盘完成一次完整改期往返。全固定、无权限、来源停用、草稿变更/未保存、并发冲突、断线和目标不可达有可辨文字及焦点恢复。
- [ ] Task 与 Mail 来源各保存一次改期，中心重读同一版本。从中心回到原 Task/草稿，邮件详情仅现安全摘要，预览没有外部副作用。历史区分发生/受理/结果，去领域页能查到同一引用。
- [ ] 在固定指纹原型覆盖的状态、视口、主题与密度上，由 Lead 以 Linux 真实应用截图并排核对。处理明显差异，附实际截图位置和指纹。

**验证入口**　实施者分别运行 `pnpm exec vitest run plugins/automations/test/plan-directory.test.ts`、`pnpm exec vitest run plugins/tasks/test/task-reminder-plans.test.tsx` 等受影响文件。编写拟新增 `tests/e2e/workflows/automation-workbench.spec.ts` 的“全固定与混合修改反馈”“窄屏键盘改期返回原行”“Task 与 Mail 往返同一计划”。E2E 执行和截图均由 Lead 串行负责。

**下游交接**　将同一 planId 的提醒、操作权限、来源导航和返回任务的行为交给 [#27 05](../../2026-12-05-issue-27-task-tree-and-detail/tasks/05-inline-detail.md)。#27 接手详情字段及脏草稿，直接在来源区改期只增加同一计划的修订，保留 Tasks 草稿和任务版本。进入中心才走任务离开选择。只读来源保留查询与跳转，提交处理须保证零写。[原型入口](../prototype/index.html) · [候选版本与确认记录](../prototype-review.md)

# 09 自动化（Automations）术语统一、反馈闭环与流畅布局动效

规格：[spec.md](../spec.md#s08--自动化automations术语统一与反馈闭环)、[design.md](../design.md)、[decisions.md](../decisions.md)（D01、D02、D07、D08）
共享上下文：[research.md](../research.md)（Automations 发现）、[guide.md](../guide.md)
交付：把刚经历 Issue #24 重构后的自动化模块彻底打磨成型——统一单一用户术语、接入全仓 Toast 与撤销反馈、精简页头与筛选条、消除双滚动条，并补全 10+ 弹窗与全模块零过渡的动效断层。
直接依赖：[02 统一动效令牌](02-motion-tokens-and-reduced-motion-engine.md)、[03 唯一 Toast / 浮层原语](03-overlays-popovers-and-interruptible-primitives.md)。 同时接 UI02 公开接口与#24 07/08 的新计划工作台与审批界面；与 UI07 按目录共用同一写者、提交和证据。
边界：独占写入 `plugins/automations/src/ui/**` 与 `plugins/automations/test/**`。
当前代码指针（`main@b2b1352b`）：
- `plugins/automations/src/ui/{AutomationsModule.tsx,PlanDirectory.tsx,OccurrenceHistory.tsx,RunsPanel.tsx,CronScheduleFields.tsx,AutomaticRunControl.tsx,use-draft-dismissal.tsx,automations.css}`

## 实施要点
1. **术语统一与反馈闭环（P0）**：
   - 全模块统一使用「**计划 / 触发记录 / 运行结果**」，彻底清除混用的「规则 / 自动化 / 激活记录 / 原发生 / 受理检查结束 / 子运行待处理」；`PlanInspector` 展示目标对象标题而非原始 `plan.source.object.id`；`RunsPanel` 折叠 `sessionId`；草稿冲突对比改为人可读差异展示而非裸 `JSON.stringify`。
   - 接入全壳层唯一 `WorkbenchToaster`：新建、编辑、启停（附 5 秒撤销）、立即运行、恢复默认、删除与全局暂停/恢复全部给出明确 Toast 反馈。
2. **交互减负与控件一致（P1）**：
   - 合并页头 4 按钮为「新建计划」（内含常用模板与状态观察选择），去掉手动「刷新目录」；把 6 项常驻筛选收敛为搜索框 + 紧凑「筛选」弹层 + 全局开关；在 #24 08 交付的用户计划编辑器内按动作的授权状态显示启用或待批准；内置计划保持字段锁定并在提交校验失败时给出清晰行内错误与聚焦（告别静默禁用提交按钮）。
   - 行 `...` 操作菜单由全屏 `<Dialog title="计划操作">` 改为就地 `AnchoredPopover` / `ContextMenu`；补齐侧栏「触发记录」「运行结果」图标；`OccurrenceHistory` 换用 `<SearchBox>`，统一分页文案与计数；`AutomaticRunControl` 确认弹窗主次按钮样式清晰（`取消` + 主/警告确认）。
3. **状态变化动效与消除双滚动条**：
   - 3 个子视图（计划/触发记录/运行结果）接入 `CrossfadeSwitch` 保留筛选与滚动位；
   - 修复 `PlanDirectory`、`AutomationsModule`、`AutomaticRunControl`、`use-draft-dismissal` 全部 10+ 处条件挂载 `<Dialog>`，并为 `OccurrenceHistory` / `RunsPanel` 详情弹窗接入 `useRetainedValue` 消除退场闪空；
   - 废除 `automations.css:487` 写死的 `clamp(24rem, calc(100dvh - 17rem), 56rem)`，改用 `flex: 1; min-block-size: 0` 彻底根治窄屏/短屏双滚动条；清理遗留的旧版死 CSS 规则；
   - 为宽屏检查器显现、计划启停状态徽标切换、编辑表单切换动作类型/调度预设的条件区块、行悬停选中补齐统一 `--motion-*` 过渡。

## 验收
- [ ] 全模块主界面统一为「计划 / 触发记录 / 运行结果」，无原始 ID、裸 JSON 冲突转储与多义词混用。
- [ ] 新建、启停、立即运行、删除计划均弹出对应 Toast，启停支持 5 秒撤销；行「更多操作」在触发按钮旁弹出而非居中遮罩大窗。
- [ ] 320px/390px/800px/1280px 视口下无嵌套双滚动条；全部 10+ 弹窗开关平滑退场且无内容闪空。
- [ ] 定向单测逐文件通过，补写自动化核心交互与反馈 Playwright spec 清单交 Lead。

## 验证入口
- 实施者定向单测：`pnpm exec vitest run plugins/automations/test/<受影响测试>`。
- Lead 后续整合验：自动化全路径 E2E 与窄屏/短屏布局检查。

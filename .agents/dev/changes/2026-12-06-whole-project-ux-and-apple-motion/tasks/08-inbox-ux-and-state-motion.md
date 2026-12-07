# 08 收件箱（Inbox）无阻收集、对称撤销与动效补齐

规格：[spec.md](../spec.md#s07--收件箱inbox无阻收集与对称反馈)、[design.md](../design.md)、[decisions.md](../decisions.md)（D01、D02、D08）
共享上下文：[research.md](../research.md)（Inbox 发现）、[guide.md](../guide.md)
交付：修正收件箱的确认/撤销摩擦倒挂、原始来源键泄漏、转笔记/档案缺跳转与双入口冗杂问题，并为 613 行零动效的 `inbox.css` 注入流畅的状态变化动效。
直接依赖：[02 统一动效令牌](02-motion-tokens-and-reduced-motion-engine.md)、[03 唯一 Toast / 浮层原语](03-overlays-popovers-and-interruptible-primitives.md)。 同时接 UI02 公开接口与现有收件箱队列和跨模块打开契约；与 UI03 按目录共用同一写者、提交和证据。
边界：独占写入 `plugins/inbox/src/ui/**` 与 `plugins/inbox/test/**`。
当前代码指针（`main@b2b1352b`）：
- `plugins/inbox/src/ui/InboxModule.tsx:88-133,280,460,477-497,544-599,614-809,992-1084,1174-1190`
- `plugins/inbox/src/ui/HomeWidget.tsx:27`
- `plugins/inbox/src/ui/i18n.ts:8,14`
- `plugins/inbox/src/ui/inbox.css:88-93,221-241,573-603`

## 实施要点
1. **UX 八项原则修复**：
   - **修正摩擦倒挂**：单条归档与批量归档立刻执行并经全壳层唯一 `WorkbenchToaster` 弹出 5 秒撤销 Toast（移除 Inbox 独立 `<WorkbenchToaster>`）；批量归档补 `busy`/`loading` 防连点，合并请求并改为单次精准 `inbox.*` 缓存失效；「撤销处理」改为一步直达 + 撤销提示，移除多余模态确认框。
   - **消灭原始键与补全深链**：全处（`FilterDialog`、来源标签、`HomeWidget`）统一应用 `sourceLabel()`（`homecli` → `"Agent 终端"`）；已转换卡片展示目标标题而非原始 `result.id`，并补齐「打开原笔记」（`requestOpenPath` + `onNavigate("notes")`）与「打开原档案」直达按钮。
   - **收敛新建与转换一致性**：以行内快速收集为主入口（提供「展开完整编辑」小入口），移除新建弹窗里冗余的手动「来源」下拉（系统自动标注手动来源），未填标题时与行内收集一致按首行自动推导；把「安排整理提醒」收进头部菜单释放 `inbox-list-head` 高度；`ConvertDialog` 转为任务/笔记/档案全部统一使用 `CaptureBodyInput`；统一「归档」动作命名，去掉文案中裸路径 `Archives/` 并提供直达链接。
2. **状态变化动效补齐**：
   - 清理 `inbox.css:573-603` 重复/僵尸 `.hu-resource-pane` 规则与单边 `@media` 减少动效块。
   - 待处理 `<details>` 补齐单 Chevron 旋转过渡 + 内容平滑展开；列表行悬停/选中左缘强调条加 `--motion-fast` 过渡；宽屏切换详情加轻柔交叉淡入；批量条与筛选胶囊平滑显现不硬推列表；转换完成状态加对勾微弹现庆祝；加载态换用共享 `.hu-skeleton`；修复 `convert`/`delete`/`undo`/`scheduling` 4 处条件卸载弹窗改由 `open` + `useRetainedValue` 完整退场；分类计数补 `tabular-nums` 与变化微脉冲。

## 验收
- [ ] 单条与批量归档立即收拢行并弹出 5 秒撤销 Toast，点击撤销完整恢复原条目与未处理计数；「撤销处理」一键完成不再弹冗余确认框。
- [ ] 筛选器、卡片详情、首页收件箱卡片均无 `quick` / `note-excerpt` / `homecli` / 原始 `result.id` 裸键；转任务/笔记/档案后均可一键直达目标对象。
- [ ] 待处理折叠、批量条、所有 6 个弹窗开关与行悬停选中均平滑自然无 0ms 硬跳；转换 3 种目标均使用统一富文本输入器。
- [ ] 定向单测逐文件通过，补写收件箱撤销与深链 Playwright spec 清单交 Lead。

## 验证入口
- 实施者定向单测：`pnpm exec vitest run plugins/inbox/test/<受影响测试>`。
- Lead 后续整合验：1,000 条收件箱夹具滚动/筛选/归档/转换 E2E 与性能 trace。

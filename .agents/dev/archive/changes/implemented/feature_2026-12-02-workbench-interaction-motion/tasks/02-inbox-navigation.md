# 收件箱分类与宽窄阅读

对应请求 01、09、15。状态为待实施。[行为规格](../spec.md) · [确认范围](../prototype-review.md) · [本票验收记录](../evidences/02-inbox-navigation.md)

**交付行为**　同一组选中身份在窄屏以推入/返回呈现，在宽屏更新右侧详情。内容轨道和分类线条用同一进度。保持筛选、滚动、焦点和已有整理回执。

**直接依赖**　无。

**代码入口与归属**　plugins/inbox/src/ui/InboxModule.tsx、inbox.css。复用 packages/ui 的分段选择语义。推入/分栏与滑动分类以 `packages/ui` 原语交付，供 08–10 与 tasks-nexttodo 调用。选中状态归 Inbox，回执中的对象可离开当前状态组。

**界面依据**　[列表与阅读](../prototype/inbox.js) 中 selectRecord / backInbox / selectCategory。可见行为以用户实际确认的候选版本为准。

**验收路径**　按鼠标、分类栏拖动、Home/End 与方向键选择。宽窄跨阈值后身份一致。窄屏长列表第 30 项返回仍在原位。重复选中长记录保持阅读位置。分类空态和处理后详情均可退出。

**生产验证入口**　tests/e2e/knowledge/compact-inbox.spec.ts、tests/e2e/workflows/workbench-knowledge.spec.ts。

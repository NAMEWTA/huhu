# 新建筛选、行操作与删除回执

对应请求 05、07、13。状态为待实施。[行为规格](../spec.md) · [确认范围](../prototype-review.md) · [本票验收记录](../evidences/03-inbox-actions.md)

**交付行为**　新建和筛选在工作区居中弹出，微缩放淡入，关闭后草稿保留。行左滑或更多按钮进入同一删除确认。以回执区分拒收、永久确认、错误和成功，仅收起已删除的行。居中弹窗的动效直接加在共享 `Dialog`/`FormDialog` 上，行左滑以 `packages/ui` 原语交付，供全部模块调用。

**直接依赖**　[02 收件箱导航](02-inbox-navigation.md) 的行身份、相邻焦点落点和列表承载位置。

**代码入口与归属**　plugins/inbox/src/ui/InboxModule.tsx。packages/workbench/src/resources/SystemDeleteDialog.tsx。现有 Dialog/MotionDialog 和表单错误反馈。

**界面依据**　[表单与行操作](../prototype/inbox.js) 中 createForm / filterForm / confirmRemoval，[弹窗](../prototype/workbench.js) 中 openDialog。可见行为以用户实际确认的候选版本为准。

**验收路径**　新建关闭后重开恢复草稿、保存失败重试、筛选取消。左滑后反向收回，纵向滚动不误触发。只读不可写。两次确认之间改动对象时按实际版本拒绝。重复点击、部分成功后失败、重试时记录写入次数和实际剩余行。

**生产验证入口**　tests/e2e/knowledge/system-deletion.spec.ts、tests/e2e/knowledge/compact-inbox.spec.ts。系统回收站测试使用临时 Vault。

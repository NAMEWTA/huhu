# 邮件、自动化、账本与保险箱接入

按[全工作台适用规则](../spec.md#全工作台适用规则)接入：Mail 列表与阅读、Automations 计划目录、Ledger 各子页、Safe 工作区。状态为待实施。[行为规格](../spec.md) · [确认范围](../prototype-review.md) · [本票验收记录](../evidences/09-mail-automations-ledger-safe.md)

**交付行为**　Mail 会话列表与阅读器、Automations 计划目录、Safe 条目按 01/15，断点沿用各模块现有容器查询；Mail 平级面板、Ledger 子页用 03；撰写、规则/观察/模板、记录/账户/预算、Safe 条目的新建与 Ledger、Mail 的筛选用 05；删除与危险操作用 07；Ledger 固定/借贷用 09；Ledger 导入向导改用 07 交付的分步条（11）；Safe 行用 13；Ledger 总览卡片排序用 14。只调用首批票交付的 `packages/ui` 原语，不另写过渡、抽屉或手势。

**直接依赖**　[01](01-shell.md)（同级渐变、抽屉）、[02](02-inbox-navigation.md)（推入/分栏、滑动分类）、[03](03-inbox-actions.md)（居中弹窗、删除确认、行左滑）、[05](05-home.md)（排序）、[07](07-mail.md)（分步条）交付的原语。

**代码入口与归属**　plugins/mail/src/ui/MailModule.tsx、MailComposer.tsx、MailSearch.tsx；plugins/automations/src/ui/PlanDirectory.tsx、RuleEditor.tsx；plugins/ledger/src/ui/Records.tsx、Recurring.tsx、ImportWizard.tsx；plugins/safe/src/ui/PersonalWorkspace.tsx。业务数据、排序规则与回执仍归各模块。

**界面依据**　原型中对应规则的参考实现：[外壳](../prototype/workbench.js)、[收件箱](../prototype/inbox.js)、[首页](../prototype/dashboard.js)、[分步](../prototype/setup.js)。可见行为以用户实际确认的候选版本为准。

**验收路径**　Mail 缩窄时保留选中会话与草稿；规则编辑重复提交只生效一次；账本导入在第 2、3 步返回不丢已核对的行；锁库时转场快照不含明文；Safe 左滑删除拒收时保留条目。每个模块逐项核对规格适用表中列出的落点和例外，宽窄两侧、键盘、减少动效各走一遍。

**生产验证入口**　tests/e2e/workflows/mail.spec.ts、tests/e2e/workflows/automation-center.spec.ts、tests/e2e/workflows/ledger.spec.ts、tests/e2e/workflows/safe-tags.spec.ts。

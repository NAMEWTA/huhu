# SSH、HomeCLI、版本、插件中心、网关、设置与通知接入

按[全工作台适用规则](../spec.md#全工作台适用规则)接入：SSH 与 HomeCLI 工作台、Versioning、插件中心、网关、设置、健康与通知。状态为待实施。[行为规格](../spec.md) · [确认范围](../prototype-review.md) · [本票验收记录](../evidences/10-ssh-homecli-system.md)

**交付行为**　SSH 主机目录→概览与插件中心发现→详情按 01/15；SSH 右侧面板、Versioning 标签、插件中心分区、网关标签、设置页用 03（终端标签例外）；SSH 主机/转发、HomeCLI Space/机器/环境、网关导入/邀请的新建用 05；危险操作用 07，终端高亮规则补确认；插件中心状态、SSH 传输、HomeCLI 历史筛选用 09；SSH 主机导入用 11；SSH 与网关、HomeCLI 环境的持久行用 13；SSH 五处可排序列表用 14；SSH 侧栏抽屉与通知中心改用 06 的抽屉原语，删除各自的旧实现。只调用首批票交付的 `packages/ui` 原语，不另写过渡、抽屉或手势。

**直接依赖**　[01](01-shell.md)（同级渐变、抽屉）、[02](02-inbox-navigation.md)（推入/分栏、滑动分类）、[03](03-inbox-actions.md)（居中弹窗、删除确认、行左滑）、[05](05-home.md)（排序）、[07](07-mail.md)（分步条）交付的原语。

**代码入口与归属**　plugins/ssh/src/ui/HostDirectory.tsx、SshModule.tsx、ConnectionWorkspace.tsx、HostImportDialog.tsx、TerminalHighlightSettings.tsx；plugins/homecli/src/ui/HomecliModule.tsx、AgentEnvironmentSettings.tsx；plugins/versioning/src/ui/VersioningModule.tsx；packages/workbench/src/plugins、gateway、settings、notifications。业务数据、排序规则与回执仍归各模块。

**界面依据**　原型中对应规则的参考实现：[外壳](../prototype/workbench.js)、[收件箱](../prototype/inbox.js)、[首页](../prototype/dashboard.js)、[分步](../prototype/setup.js)。可见行为以用户实际确认的候选版本为准。

**验收路径**　终端输入、选区、尺寸与会话归属在任何转场中不变；主机拖动和上/下移结果一致；高亮规则删除需确认且取消无写入；切换设置页保留未保存的表单；通知抽屉与导航抽屉不同时打开。每个模块逐项核对规格适用表中列出的落点和例外，宽窄两侧、键盘、减少动效各走一遍。

**生产验证入口**　tests/e2e/ssh/lifecycle.spec.ts、tests/e2e/agents/homecli-terminal-canvas.spec.ts、tests/e2e/workflows/write-and-restore.spec.ts、tests/e2e/shell.spec.ts。

# 06 其余模块接入与长期规范

**写者与检出** · A / W1，`wave-t3-ui`，`t3/ui`。直接依赖 [01](01-shared-controls.md) 的控件、状态和反馈，以及 [03](03-data-and-reading-tables.md) 的 DataTable 与局部空态。沿 03 同一分支接续，基线 `28868215`。

**交付** · Tasks、Inbox、Mail、Versioning、Safe、插件中心、能力网关、健康中心及首页的已有操作使用共同的尺寸、图槽、空态与反馈，保持模块私有行为。完成图谱中其余已定取舍，补长期设计系统并就局部值保留依据。覆盖 [A01](../spec.md#a01)、[A02](../spec.md#a02)、[A03](../spec.md#a03)、[A04](../spec.md#a04)、[A05](../spec.md#a05)、[A06](../spec.md#a06)、[A07](../spec.md#a07)、[A08](../spec.md#a08)、[A09](../spec.md#a09) 的调用方与整合证据。

## 写入与清理

- `plugins/{tasks,inbox,mail,versioning,safe}/src/ui/**` 的业务视图、必要的 `plugins/ledger/src/ui/index.tsx` 账本分区图、`packages/workbench/src/{gateway,health,plugins,home}/**`、`.agents/dev/notes/context/design-system.md`、相应单测和专属 E2E。02 所有的设置页与设置贡献、04 的 `shell.css`、03 的共享表格与自动化布局、05 的 homecli/SSH UI 分别交原票处理。
- 严格以[图谱](../research.md#3-图标图谱)的已定采用项为准。功能入口、品牌和文件格式识别保留，未知文件用通用文件标记、未知 Agent 使用首字回退。账本分区设置和插件中心打开设置用 Settings2，Safe 复制密码、Mail 地址、网关访问地址／邀请链接／配置用 Copy→Check。自动化计划目录 CalendarClock 由 03，homecli 和 SSH 模块动作用 05，四个设置注册图用 02。06 核对这些调用与图谱一致，遗漏交实际写者修正。
- 按[局部值处理](../research.md#局部值处理)逐处删除等义硬编码、已替换的状态分支及过时规范。保留有实际作用的模块尺寸例外并写明用户行为依据。不批量替换 CSS 数字，不改业务服务、工具授权、敏感值读写或已有窗口与剪贴板策略。
- 在长期规范记录样式层序、生成主题、角色尺寸/密度、触摸命中、设置、表格/阅读、空态、图槽、焦点与动效。替换失效规则，链接真实共享实现及验证材料。只记录落地后的约定，未来计划不能当成已实现的规范。

## 原型与代码起点

[用户确认的 task05](../prototype-review.md#用户确认结论)。[views.js](../prototype/views.js) 的 `simpleModuleView`、`iconRows`、`componentView`，及 [registry.js](../prototype/registry.js) 中模块/动作分组。代表性列表使用同源示例数据。权限交互与真实调用以实际入口验收。

- [TasksModule](../../../../../../../../plugins/tasks/src/ui/TasksModule.tsx#L66)、[InboxModule](../../../../../../../../plugins/inbox/src/ui/InboxModule.tsx#L210)、[MailModule](../../../../../../../../plugins/mail/src/ui/MailModule.tsx#L106) 和 [Mailbox](../../../../../../../../plugins/mail/src/ui/MailModule.tsx#L903)。[VersioningModule](../../../../../../../../plugins/versioning/src/ui/VersioningModule.tsx#L39)、[SafeModule](../../../../../../../../plugins/safe/src/ui/SafeModule.tsx#L63)、[PersonalWorkspace](../../../../../../../../plugins/safe/src/ui/PersonalWorkspace.tsx#L59)。
- [插件中心](../../../../../../../../packages/workbench/src/plugins/PluginCenterModule.tsx#L28)、[网关](../../../../../../../../packages/workbench/src/gateway/GatewayModule.tsx#L36) 及 [复制配置](../../../../../../../../packages/workbench/src/gateway/GatewayModule.tsx#L95)、[WebSharePanel 复制](../../../../../../../../packages/workbench/src/gateway/WebSharePanel.tsx#L106)、[健康中心](../../../../../../../../packages/workbench/src/health/HealthModule.tsx#L55)、[首页](../../../../../../../../packages/workbench/src/home/HomeModule.tsx#L22)。[长期规范](../../../../../notes/context/design-system.md) 现有主题、CSS 分层和等价验收条目，从同文档原处更新。

## 验收

- [ ] Tasks、Inbox、Mail 用长标题和窄屏验证列表选行、完成／归档／回复／取消后的原上下文与焦点。Mail 保留草稿和逐收件人结果。局部空数据、筛选无结果、失败和首次使用空工作区用正确角色和唯一入口，已有权限错误保持可辨。
- [ ] Versioning 从历史进入同一版本的差异，取消仍定位到原行，切基准保持实际变更摘要。Safe 只复制所选字段并按真实成功反馈，拒绝剪贴板可说明并重试，切离及锁定及时清除明文，迟到回执不泄漏内容。
- [ ] 插件中心启停和来源可辨、设置入口正确。网关真实地址/配置通过原授权能力访问，复制反馈与失败一致。健康诊断、过滤、事件详情可键盘访问。窄屏列表与表格可见边界不破坏真实导航和可用操作。
- [ ] 图谱对实际页面检查图、中文名称、显示尺寸、状态与归属，功能栏入口图未改。四主题浅深与三档密度、12／14／18 字号实测没有焦点遮挡、非预期横溢或伪造成功。长期规范与代码、被保留局部值及 A09 差异说明可相互追溯。

## 验证入口与风险

- 实施者用共享锁逐个跑实际受影响的 `plugins/inbox/test/inbox-navigation.test.tsx`、`plugins/mail/test/motion-adoption.test.tsx`、`plugins/safe/test/personal-workspace.test.tsx`、`packages/workbench/test/tool-directory.test.ts`。各用 `pnpm exec vitest run <文件>`。需要时扩充现有相关用例，不给其他模块的人工路径记通过。
- Lead 跑拟新增 `tests/e2e/workflows/t3-ui-06-modules.spec.ts` 的「T3 Tasks、Inbox、Mail 的列表操作、空态与窄屏回焦」「T3 历史差异、保险箱锁定与复制反馈」「T3 插件中心、网关及健康中心的入口和状态」。回归 [Versioning 对比与网关](../../../../../../../../tests/e2e/workflows/acceptance.spec.ts#L1246) 中「版本历史：对比基准“与当前内容 / 与前一版”切换，标签与 +n −m 随之变化」及 [复制配置](../../../../../../../../tests/e2e/workflows/acceptance.spec.ts#L1308) 的「UX13 能力网关 MCP：保存本机端点、复制 HTTP 客户端配置、管理所属插件」，以及 [Safe 剪贴板](../../../../../../../../tests/e2e/workflows/safe-tags.spec.ts#L180) 的「保险箱只复制所选第三个账号，剪贴板拒绝有反馈且锁定拦截迟到复制」。
- 风险是把模块权限与领域副作用合并到纯 UI 抽象、把敏感剪贴板写入日志、表格/弹层失焦。只通过已隔离的测试 Vault 和测试账户触发动作，核对前后状态，不记录真实密码、邀请令牌或私有配置。[验证职责](../plan.md#验证与发布)

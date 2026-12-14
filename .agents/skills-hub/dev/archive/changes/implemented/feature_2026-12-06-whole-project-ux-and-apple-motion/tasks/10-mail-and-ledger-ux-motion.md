# 10 邮件（Mail）智能接入与账本（Ledger）丝滑记账深修

规格：[spec.md](../spec.md#s09--邮件mail智能接入与账本ledger丝滑记账)、[design.md](../design.md)、[decisions.md](../decisions.md)（D02、D07、D08、D12）
共享上下文：[research.md](../research.md)（Mail 与 Ledger 审计清单）、[guide.md](../guide.md)
交付：把邮件与账本两个高频生活核心模块打磨为「开箱即懂、零无谓步骤、丝滑可感知」的一流水准——修复邮件默认空箱与手动选服务商、账本割裂筛选与 4 步删单笔、ECharts 僵硬无动画等核心痛点。
直接依赖：[02 统一动效令牌](02-motion-tokens-and-reduced-motion-engine.md)、[03 唯一 Toast / 浮层原语](03-overlays-popovers-and-interruptible-primitives.md)。 同时接 UI02 公开接口与#24 08 的邮件定时草稿和同步设置；与 UI04 按目录共用同一写者、提交和证据。
边界：独占写入 `plugins/mail/src/ui/**`、`plugins/mail/test/**`、`plugins/ledger/src/ui/**`、`plugins/ledger/test/**`；移除 MailModule 与 Ledger 入口两处局部 Toaster，消费宿主反馈。共享公共文件由当前写者交接。
当前代码指针（`main@b2b1352b`）：
- Mail：`plugins/mail/src/ui/{MailModule.tsx,MailAccountDialog.tsx,MailReader.tsx,MailComposer.tsx,MailOutbox.tsx,MailAiAssistant.tsx,MailSubsetSettings.tsx,MailCacheSettings.tsx,MailAccountRemovalDialog.tsx,mail.css}`
- Ledger：`plugins/ledger/src/ui/{index.tsx,Records.tsx,RecordEditor.tsx,ImportWizard.tsx,Budgets.tsx,Accounts.tsx,Backups.tsx,presentation.tsx,report-chart-options.ts,ledger.css}`

## 实施要点
1. **Mail 体验与动效重构**：
   - **默认即合理**：默认 `period` 由 `"today"` 改为 `"all"`；`MailAccountDialog` 依邮箱域名（`gmail.com`/`outlook.com`/`hotmail.com`/`qq.com`/`163.com`/`icloud.com` 等）自动识别服务商与推荐认证，IMAP/SMTP 细节默认折叠；进入 Step 2 `verify` 自动启动 `testConnection()`（附取消按钮）成功直达文件夹选择。
   - **减步骤与去黑话**：`MailAiAssistant` 默认预选清洗正文（可选「仅发送选中片段」）；`MailSubsetSettings` 持久化中断恢复批次提供一键「继续上次未完成的恢复」并改名「邮件备份」；彻底替换「缓存代」「游标失效」「仅有元数据」「未携带字节」「Message-ID」等黑话（收进折叠技术详情）；字节数改为人类可读 `KB`/`MB`；全处换用 `<Button>` 与 `<Select>`。
   - **动效与数字稳态**：窄屏账号抽屉升级为 `SlideDrawer` 滑入与遮罩；内联写信栏平滑展开；定位高亮 4.3s 后柔和淡出；悬停刷新/未读切换、气泡操作、会话行、分隔条与单 Chevron 旋转全部接入 `--motion-fast`；同步旋转改用唯一 `hu-spin` 且兼容 `data-motion="reduced"`；补齐时间与往来数 `tabular-nums`。
2. **Ledger 体验与动效重构**：
   - **统一即时筛选与智能导入**：`Records.tsx` 统一所有筛选为即时生效（搜索防抖、日期区间选定即应用），单币种自动默认金额筛选币种，无筛选隐藏「清除筛选」；`ImportWizard` 改为先选/拖入文件→自动识别微信 XLSX/支付宝/京东/CSV 与默认工作台时区，修复页仅对转账显示转入字段、仅对有歧义诊断行显示 DST 重复时刻，隐藏文件编码；`Backups` 自动识别 ZIP 类型并自动联动勾选依赖模块。
   - **收敛表格行与去黑话**：6 个行尾按钮收敛为「编辑 + `AnchoredPopover` 更多菜单（含复制+撤销、凭证、笔记、平账、直接单条删除）」；预算无选中隐藏「批量编辑」，预算复制补移除目标月按钮与月份选择器；「账本字典」改名「分类与标签」，清除「受管凭证」「旧报表排除标记」「HomiBook v1」等内部词。
   - **图表与状态动效**：解除 `report-chart-options.ts:22` 硬编码 `animation: false`，按 `useMotionPolicy().reduced` 启用 Apple 风格轻量入场与更新动画（具名图表适配器读取核心语义时间并映射为 ECharts 参数，减少动效下关闭插值）；为 `RecordEditor` 收支/转账条件字段、`Records` 高级筛选、预算进度条与汇总卡片采用核心控件提供的过渡；全补 `ledger-record-totals`、`ledger-budget-totals`、预算进度与日历格 `tabular-nums`。

## 验收
- [ ] 打开邮件默认展示全部最近往来（不再因今日无新信显示空箱）；输入 `@gmail.com` / `@qq.com` 自动匹配服务商并自动启动 Step 2 连接验证；窄屏账号栏以 `SlideDrawer` 平滑滑出。
- [ ] 账本输入搜索词、选择日期区间或高级条件均统一即时筛选；单币种输金额区间不再报错；拖入微信 `.xlsx` 自动识别来源；行尾「更多」菜单支持一步直达单条删除与复制撤销；正常动效下切换报表 ECharts 平滑过渡、减少动效下立即落位。
- [ ] Mail 与 Ledger 主界面零「缓存代 / 游标 / 字节原始大数 / 账本字典 / 受管凭证」术语，全部汇总/预算/日历/时间戳启用 `tabular-nums`。
- [ ] 定向单测逐文件通过，补写 Mail 与 Ledger 核心路径 Playwright spec 清单交 Lead。

## 验证入口
- 实施者定向单测：`pnpm exec vitest run plugins/mail/test/<文件>`、`pnpm exec vitest run plugins/ledger/test/<文件>`。
- Lead 后续整合验：Mail/Ledger 端到端与 ECharts 正常/减少动效帧核验。

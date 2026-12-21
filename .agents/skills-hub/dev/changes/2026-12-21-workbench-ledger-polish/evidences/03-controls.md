# 统一文件控件与导航

Windows，基线 `e0cb4502e5` 加本次工作区差异。所有实际输入继续使用原生文件选择及业务方的格式、大小和权限校验。已有专用按钮触发的隐藏输入保持隐藏。

- 对照所有可见字段。工作台布局、浏览器数据包、离线节假日、账本附件、账本包、邮件备份、主机导入、客户端上传、密钥库共 9 个入口复用 FileInput。按钮和状态显示中文，真实输入覆盖整行。文件选择框由操作系统提供。
- 单独运行 `pnpm exec vitest run packages/ui/test/file-input.test.tsx` 与 `pnpm exec vitest run plugins/ssh/test/workbench-motion.test.tsx`，2 和 19 项通过。覆盖关联标签、必填、多选、取消、重置、禁用、同步清空重选。首轮 lint 发现专用样式移除后 SSH 还引用旧类，删掉两处多余类名后通过。
- `tests/e2e/shell.spec.ts` 指定整页切换，`workflows/ledger.spec.ts` 和 `ledger-ux10.spec.ts` 覆盖账本，另选 `ui09-professional-content` 的 AC4 ECharts、`mail` 的备份续跑、`p7-shell` 的布局备份、`web-file-transfer` 的大文件和数据包、SSH 的两项导入与两项客户端文件旅程。Playwright 独立桌面 1 个 worker，39 项通过，0 失败，0 跳过，耗时 5.2 分钟。未连接用户真实主机或导入用户文件，未对密钥库使用真实私钥。
- 日历导入节假日后核对业务日期与文件框清空，凭证保存重开，导出包再次预览恢复。预算等九页通过工作台导航回到总览和账户，窄屏用抽屉，跨月返回核对选中月份。报表的期间收入、支出卡直接打开明细，跨币转账打开独立的转账明细，弹窗关闭后可继续使用原页面。

完整版本与流水线状态单列在此次发行记录中。

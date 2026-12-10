# Wave 5 A · UX05 / UI07 设置与插件中心回执

- 执行者 t2dv，检出 `/home/wta/projects/huhu/.agents/dev/worktree/seven-ux-motion`，分支 `batch/seven-wave5-a`。
- 依据 `task04.md` 的 UX05 接续约定及 Lead 对共享用例的补充授权。
- UX05 产品、组件用例与专用旅程 `3d9b30a0f3ff154a0cf27f34645ec5c2fe3cc251`。
- 现分支头及独立消费迁移 `f4fbbc549a3c92e90ca894e9fceedc9379e6b445`。

## 交付

- 设置的密度使用共享分段控件，字号和导航宽度拖动时预览，松手或键盘停顿后提交，失败恢复已保存值。外观与编辑器恢复默认后支持五秒撤销。Web 的 macOS 快捷键标记通过浏览器平台信息回退。
- 网页访问关闭时收起网络字段，开启后把域名放在高级项。应用后显示反馈，访问密钥和本机及外部 MCP 地址沿用共享复制入口。资料库元数据保存有忙碌反馈，数据包使用一次原生保存选择即导出。存储四分区接交叉渐变。
- 插件停用支持五秒撤销，恢复时核对当前包版本并恢复原有默认或显式选择。详情交叉渐变，复核与卸载保留退场内容。健康中心的恢复失败可重试，导出诊断附忙碌和成功反馈，通知共享列表、时区、删除退场及撤销。
- 能力网关收起开发者测试台，MCP 端口保存提供取消和忙碌状态。MCP 服务和 SSH 管理授权弹窗以受控开关保住退场内容，批量策略菜单采用共享锚定浮层。
- `shell.spec.ts` 的消费迁移保留原生保存、相对路径拒绝、SHA-256、实际导入和重复导入错误。设置草稿用实际仍可编辑的导入路径。授权的密度与诊断等待文案定位一并迁移。
- 导航宽度的定向验证覆盖实际预览 token。壳层已有手动拖宽记录时，显示宽度取其记忆值，整合验收应明确这个手动布局场景。

## 已运行

均通过共享锁依次单文件运行。外观 8/8，系统动效 14/14，插件中心 7/7，合计 29/29。覆盖拖动只写一次、失败与取消恢复、网页配置隐藏字段、恢复失败重试，以及 MCP 表单在退场期间继续可见、退场后新草稿和回焦。系统动效夹具仍显示已有 React `act()` 和 jsdom `search` 提示。两个提交均通过 `git diff --check`。

## Lead 验证与合入点

- `tests/e2e/workflows/ux-system-settings.spec.ts` 的两条 Electron 旅程和一条公开 Web 旅程，分别覆盖外观和真实数据包、网页配置及插件与网关、macOS Web 快捷键。网关与健康旧旅程可并入同一候选复验。
- 消费迁移涉及 `shell.spec.ts`、`knowledge/theme-ok-tokens.spec.ts` 与 `workflows/{acceptance,http-lan-capabilities,plugin-center-layout,t3-ui-01-controls,t3-ui-02-appearance}.spec.ts`。完整 shell 套件及 Versioning 段留 Lead/C 的既定队列。
- 按 Lead 指定，`tests/e2e/workflows/web-host.spec.ts:684` 的插件开关定位单列合入。可访问名从「在此 Vault 启用」更新为「在此资料库启用」，保留各宿主的服务结果、权限、菜单及数据副作用断言。
- 实施者未运行 E2E、制品构建、类型检查或全仓检查。UI07 的自动化贡献与两端整合验收继续跟随 B 和 Lead。

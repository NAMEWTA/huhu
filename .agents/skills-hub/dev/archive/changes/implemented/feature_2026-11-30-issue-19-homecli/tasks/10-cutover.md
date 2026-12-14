# 10 一次切换 homecli 名称、权限和所有调用方

Desktop、邀请 Web、普通 CLI、MCP、Task 与 Automations 都能按同一目标和当前授权使用 homecli。切换前排空已受理任务，用户的项目和宿主原生会话继续可访问。

- **规格范围**　P5，规格 §5，来源 §10–11、§13.4。[本地规格](../spec.md) · [原 Issue](../source/issue-19.md)
- **直接依赖**　[03 首次使用时准备官方 HC 并退出随包分发](03-host-runtime.md) 提供宿主运行时与新的分发方式。[06 让 Task 和 Automations 使用目标机与可信回执](06-controlled-runs.md) 提供可信任务回执、自动化目标与撤销规则。[09 接通 Agents、历史、文件、变更与设置入口](09-workbench-tools.md) 提供已接通的新界面与核心能力消费者。
- **实施范围**　在同一整合版本切换生产包、manifest、service、路由/deep link、能力名、事件/缓存、首页、CSS/i18n、导出、文档/CI 与锁文件。同一提交切换所有已整合的 #18 历史消费者。后到的 M5/M10 直接调用新名。保全宿主原生历史、归档和上游原始术语。

当前实现可从以下位置查阅。[Engine 装配](../../../../../../../../apps/engine/src/boot.ts) · [插件清单](../../../../../../../../plugins/agent-cli/huhu-plugin.json) · [MCP](../../../../../../../../packages/kernel/src/mcp.ts) · [CLI](../../../../../../../../apps/cli/src/main.ts) · [Agent Guide](../../../../../../../../plugins/agent-guide/src/shared/guide-files.ts)。

## 验收

- [x] 从四个入口发现并调用同一操作，核对目标、权限、schema、版本冲突与错误。停用/撤权后重试原意图、旧会话和旧名称应拒绝。
- [x] 切换前排空在途 attempt。切换后不读取旧 agent-cli 数据，也不保留别名或迁移代码；旧插件的实现、样式、测试与文档在同一提交删除。冷导出不含机器秘密。
- [x] 生产代码和包内目录完成 agent-cli → homecli 切换，不提供兼容别名。核对保留的原生协议术语、归档与来源。

## 验证入口

扩展 [暴露策略测试](../../../../../../../../plugins/agent-cli/test/tool-exposure.test.ts)。Lead 从 CLI 与 MCP SDK 复读目录并与桌面、邀请 Web 交叉核对，用真实 Task/Automations 记录验证同批切换。

[本票验收报告](../evidences/10-cutover.md)

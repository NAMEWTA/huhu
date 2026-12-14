# 自带 Agent 技能的重构交付

2026-12-03 已由 [Vault 自动写入自带技能](../refactor_2026-12-03-vault-bundled-skills/evidence.md) 接替插件维护方式。

2026-12-02，按用户确认的设计在 `main` 工作区实施。用户指定将该工作区所有待提交改动一并提交并推送，跳过测试。

- [技能源目录与使用入口](../../../../../../../skills/README.md)说明插件开发和 CLI / MCP 操作的区别。两份文档与配套资源随应用分发。
- [资源发现与读取](https://github.com/NAMEWTA/huhu/blob/662f6b8f9d03d6a60d647f0e78e76b5634ab596b/plugins/agent-guide/src/shared/bundled-skills.ts)和[发行资源脚本](../../../../../../../apps/cli/scripts/bundle-skills.ts)为桌面打包与离线 CLI 提供相同的清单和文件。打包钩子在交付的资源目录按源码核对相对路径和摘要。
- [安装服务](https://github.com/NAMEWTA/huhu/blob/662f6b8f9d03d6a60d647f0e78e76b5634ab596b/plugins/agent-guide/src/engine/service.ts)在可写 Vault 首次安装时整包发布并记录基线，升级保留手改，遇到同名目录需要显式选择整包接管。[设置页](https://github.com/NAMEWTA/huhu/blob/662f6b8f9d03d6a60d647f0e78e76b5634ab596b/plugins/agent-guide/src/ui/AgentAccessPage.tsx)按技能展示状态、用途、路径、文件与备份。
- 现有单测、CLI 冒烟、桌面及发行物 E2E 的路径与预期已按新的安装布局调整。按用户要求，本轮只审阅源码、配置和提交内容，未运行测试、类型检查、构建或打包，也未发布安装包。

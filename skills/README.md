# Huhu 自带的 Agent 技能

| 技能 | 何时使用 |
| --- | --- |
| [Huhu 操作指南](huhu-guide/SKILL.md) | 通过 CLI 或 MCP 使用当前 Vault 已有的功能。例如“使用 $huhu-guide 把这条想法存入收件箱，并核对结果”。 |
| [Huhu 插件开发指南](huhu-dev/SKILL.md) | 为 Huhu 开发可安装的扩展，声明命令与权限，并用附带的示例完成安装和调试。例如“使用 $huhu-dev 编写一个会后跟进插件”。 |

Huhu 随应用打包本目录中的技能。在启用「Agent 接入」的可写 Vault 中，打开或初始化时会将完整技能包安装到 Vault 根目录的 `.agents/skills/<技能名>/`。在该目录打开新的 Codex 会话即可使用。运行 `huhu --skill` 可离线阅读操作指南。在「设置 → Agent 接入」可以查看安装路径、内容差异与备份。

也可以将某个技能目录整包复制到其他开发项目的 `.agents/skills/`。开发指南中的示例在 `assets/meeting-inbox/`，要运行示例，请从 Huhu 插件中心安装该示例目录。

## 维护技能

在这里新增一个直接子目录，提供含 `name` 和 `description` 的 `SKILL.md`，让 `name` 与目录名一致。相对引用指向技能自己的文件。构建会收录引用资料、Agent 元数据和示例，按文件内容生成发行清单。再次打开 Vault 时，Huhu 会补齐和升级其管理的文件，保留用户编辑过的内容。

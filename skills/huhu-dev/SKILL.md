---
name: huhu-dev
description: 为 Huhu 工作台编写、修改和验证可从文件夹或 zip 安装的插件。适用于定制笔记或任务命令，组合 Engine 能力，或让 CLI、MCP 调用扩展。需要随应用交付的侧栏模块、设置页和首页卡片时，按内置插件路径接入。
---

# HUHU 插件开发指南

先明确操作入口、输入和可见结果。日常查询和调用已有功能请用 `$huhu-guide`。

| 希望交付的行为 | 实现方式 |
| --- | --- |
| 用户在插件中心运行一条命令，或让 CLI、MCP 传入参数 | 按下文制作文件夹或 zip，使用[外部命令接口](references/external-commands.md)。 |
| 给工作台增加侧栏模块、设置页或首页卡片 | 修改 HUHU 源码，按[内置插件接入](references/builtin-plugins.md)登记贡献并验证桌面和 Web 入口。 |

## 跑通第一个命令

1. 把本技能内的 `assets/meeting-notes/` 整个复制到自己的开发目录。里面的两个文件就是完整插件。清单向 Huhu 声明命令和权限，入口导出 `activate(api)` 并注册处理函数。按项目级方式安装技能后，可在项目根目录用下面的命令复制示例。[插件清单](assets/meeting-notes/huhu-plugin.json) · [命令实现](assets/meeting-notes/main.mjs)

   ```sh
   cp -R .agents/skills/huhu-dev/assets/meeting-notes ./meeting-notes
   ```

   Windows PowerShell 可以改用 `Copy-Item -LiteralPath .agents/skills/huhu-dev/assets/meeting-notes -Destination ./meeting-notes -Recurse`。在 HUHU 源码仓库中，示例位于 `skills/huhu-dev/assets/meeting-notes/`。
2. 在桌面版打开可写的测试资料库，确认 **知识库** 已启用。进入 **插件中心 → 发现插件 → 从文件夹安装…**，选择包含清单的 `meeting-notes` 目录。扩展以本机用户权限运行，安装前检查包内容和来源。
3. 确认弹窗中 `notes.write` 包含 `notes.create`。示例默认关闭，勾选 **安装后显式启用** 再安装。也可在 **已安装 → 外部** 点击行尾开关。打开 **会后跟进**，核对 **权限与运行** 中的目标状态和实际运行状态。
4. 在 **扩展命令** 里找到 **收集会后行动项**，点击 **运行**。打开知识库，应看到「整理本次会议的行动项」。这次桌面调用的来源是 `plugin:meeting-notes`。也可按 Ctrl+K（macOS 用 Cmd+K）搜索命令标题。

## 改成自己的插件

1. **选能力。** 把用户的操作拆成实际要调用的 Huhu 能力。例如收集文字只需 `notes.create`，统计笔记数量只需 `notes.list`。先在桌面 **能力网关 → MCP → Tools** 查找能力。工具目录里的可见性、插件权限和调用方授权分别核对。要查看已开放给 CLI 的能力及其输入输出，在目标 Vault 目录运行 `huhu capabilities list --json`。
2. **写清单。** 为插件选择唯一的 `id`，在每个命令的 `owner` 填同一个值。在 `contributes.commandDescriptors` 声明命令的短 ID、输入输出、读写范围和子能力。在插件的 `permissions` 只申请覆盖这些调用的权限组。字段约束和权限映射见[外部命令参考](references/external-commands.md)。
3. **写入口。** 在 `activate(api)` 内为每个短 ID 调用一次 `api.registerCommand(commandId, handler)`。在 `handler(args, context)` 内逐步 `await context.call(...)`，最后返回符合命令输出声明的数据。桌面「运行」会传 `{}`，希望一键运行的命令应能处理空参数。需要调用者提供正文、路径等必填参数时，可从 CLI 或 MCP 传入。
4. **核对效果。** 用目标入口运行一次，核对实际写入的笔记或导出文件。对于支持重试的写命令，再用相同意图键和输入重试一次，确认只写入一份。停用插件后，再打开命令面板核对命令已撤下。[带参数调用、打包与排错](references/install-and-test.md)

交付插件时给出可安装的目录或所需的 zip、每项权限的用途，以及用户能照做的一次调用和预期结果。说明哪些步骤在测试 Vault 实际跑过。

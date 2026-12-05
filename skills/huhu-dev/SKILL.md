---
name: huhu-dev
description: 为 Huhu 工作台编写、修改和验证可从文件夹或 zip 安装的插件。适用于定制收件箱、笔记或任务命令，组合 Engine 能力，或让 CLI、MCP 调用扩展。需要随应用交付的侧栏模块、设置页和首页卡片时，按内置插件路径接入。
---

# Huhu 插件开发指南

日常使用已有功能时可以调用 `$huhu-guide`。编写插件时，先确定用户会在哪里运行插件、传入什么、运行后在哪里看到结果。例如「在插件中心点一下，收件箱就多一条会后跟进」。这个需求可以用一个外部命令完成，开发和分发只需一个文件夹。需要侧栏模块、设置页或首页卡片时，使用 Huhu 源码里的内置贡献接口。[内置插件接入](references/builtin-plugins.md)

## 跑通第一个命令

1. 把本技能内的 `assets/meeting-inbox/` 整个复制到自己的开发目录。里面的两个文件就是完整插件。清单向 Huhu 声明命令和权限，入口导出 `activate(api)` 并注册处理函数。按项目级方式安装技能后，可在项目根目录用下面的命令复制示例。[插件清单](assets/meeting-inbox/huhu-plugin.json) · [命令实现](assets/meeting-inbox/main.mjs)

   ```sh
   cp -R .agents/skills/huhu-dev/assets/meeting-inbox ./meeting-inbox
   ```

2. 在 Huhu 桌面版打开一个可写的测试 Vault。在插件中心启用收件箱。进入「发现插件 → 从文件夹安装…」，选择刚复制的 `meeting-inbox` 文件夹。确认弹窗显示 `inbox.write` 对应 `inbox.capture`。示例默认关闭，勾选「安装后启用」再确认安装。
3. 在「外部 → 会后跟进 → 扩展命令」点击「运行」。打开收件箱，应看到一条「整理本次会议的行动项」。这次桌面调用的来源是 `plugin:meeting-inbox`。也可以按 Ctrl+K（macOS 用 Cmd+K）搜索命令标题。

## 改成自己的插件

1. **选能力。** 把用户的操作拆成实际要调用的 Huhu 能力。例如收集文字只需 `inbox.capture`，统计笔记数量只需 `notes.list`。先在「能力网关 → MCP → Tools」查找能力。要查看已开放给 CLI 的能力及其输入输出，在目标 Vault 目录运行 `huhu capabilities list --json`。
2. **写清单。** 为插件选择唯一的 `id`，在每个命令的 `owner` 填同一个值。在 `contributes.commandDescriptors` 声明命令的短 ID、输入输出、读写范围和子能力。在插件的 `permissions` 只申请覆盖这些调用的权限组。字段约束和权限映射见[外部命令参考](references/external-commands.md)。
3. **写入口。** 在 `activate(api)` 内为每个短 ID 调用一次 `api.registerCommand(commandId, handler)`。在 `handler(args, context)` 内逐步 `await context.call(...)`，最后返回符合命令输出声明的数据。桌面「运行」会传 `{}`，希望一键运行的命令应能处理空参数。需要调用者提供正文、路径等必填参数时，可从 CLI 或 MCP 传入。
4. **核对效果。** 用目标入口运行一次，核对实际写入的收件项、笔记或导出文件。对于支持重试的写命令，再用相同意图键和输入重试一次，确认只写入一份。停用插件后，再打开命令面板核对命令已撤下。[带参数调用、打包与排错](references/install-and-test.md)

交付插件时给出可安装的目录或所需的 zip、每项权限的用途，以及用户能照做的一次调用和预期结果。说明哪些步骤在测试 Vault 实际跑过。

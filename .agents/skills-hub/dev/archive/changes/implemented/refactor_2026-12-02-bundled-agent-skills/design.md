# Huhu 自带 Agent Skills 的分发与安装方案

2026-12-03 已由 [Vault 自动写入自带技能](../refactor_2026-12-03-vault-bundled-skills/evidence.md) 接替插件维护方式。

**本方案已确认并实施。** 用户已确认安装位置为 `<Vault>/.agents/skills/`，供 Codex 从项目目录自动发现。本文将需求里的「CLI 和 CP」理解为现有的 CLI 和 MCP。使用 `huhu-dev`、`huhu-guide` 作为两个公开的技能名。

## 打开 Vault 后的使用方式

| 技能 | 负责的事 | 典型请求 |
| --- | --- | --- |
| `$huhu-guide` · Huhu 操作指南 | 帮用户和 Agent 使用已安装的 Huhu。说明如何确认 Vault、发现可用能力、通过 CLI 或 MCP 操作笔记、任务和收件箱，以及如何核对写入结果。 | 「把当前可做的任务列出来」或「通过 MCP 把这条想法存进收件箱」。 |
| `$huhu-dev` · Huhu 插件开发 | 帮开发者给 Huhu 增加功能。讲解插件清单、命令、权限、打包与测试，附可运行的「会后跟进」示例和内置模块接入参考。 | 「给 Huhu 写一个把行动项收进收件箱的插件，打成 zip」。 |

在两个入口的 `description`、显示名和示例提示中使用上述区别。操作指南负责「用现有命令完成一次工作」，开发指南负责「把这种工作做成以后可以安装、重复使用的插件」。开发指南里的示例随技能作为文件分发，真正启用示例仍走 Huhu 插件中心的安装和授权流程。

## 源码目录与资源归属

```text
skills/
├── README.md
├── huhu-guide/
│   ├── SKILL.md
│   ├── agents/openai.yaml
│   └── references/
│       ├── cli.md
│       └── mcp.md
└── huhu-dev/
    ├── SKILL.md
    ├── agents/openai.yaml
    ├── references/
    └── assets/meeting-inbox/
        ├── huhu-plugin.json
        └── main.mjs
```

- 把已有的 `skills/huhu/huhu-plugin-authoring/` 整包改名为 `skills/huhu-dev/`。同批更新 frontmatter 的 `name`、默认提示、模板复制命令及 README 引用。
- 把现有 `agent-guide` 的使用说明、CLI 手册和 MCP 手册抽成 `skills/huhu-guide/` 中的 Markdown。保留手册中的命令示例、知识读取、任务派遣、持久写入及错误恢复等内容。两个技能都可在仓库网页上直接阅读，也可以整目录交给其他支持 Agent Skills 的工具。[当前操作指南正文](../../../../../../../skills/huhu-guide/SKILL.md) · [当前插件开发指南](../../../../../../../skills/huhu-dev/SKILL.md)
- **动态信息单独处理。** 当前代码会把应用版本写进正文，并给 Vault 里的 CLI 手册拼一张可对外开放的能力表。建议让发行版本由 `huhu --version` 和设置页显示，在 Markdown 中写明实时查询方法。CLI 用 `huhu capabilities list --json`，MCP 用 `tools/list`，要看可配置的完整目录则打开「能力网关 → MCP → Tools」。这样切换 Vault 或调整授权后能查到当时的结果，安装到磁盘的正文可以与发布资源逐字节一致。

## 如何发现、打包和定位

1. **用文件夹定义技能。** 构建时枚举仓库 `skills/` 的直接子目录，以 `SKILL.md` 和其中的 `name` 识别技能包。校验名称与目录一致、无重名、包内引用有效，记录完整的普通文件相对路径和内容摘要。根 `README.md` 用于仓库导航。每个包下的入口、参考资料、示例和 Agent 元数据一起分发。项目内部用于开发 Huhu 本身的 `.agents/skills/` 由原有工程流程管理。
2. **共用一份分发资源。** 复用 Electron Builder 的 `extraResources` 将正式技能包放入应用的 `resources/skills/`。文件清单从实际包生成，新增第三个合法技能目录后，下次构建即可收录。包名、Markdown 内容和逐文件清单均无需在 TypeScript 中再维护一份。[现有资源打包配置](../../../../../../../apps/desktop/electron-builder.yml)
3. **由宿主传入资源位置。** 开发版从当前 Huhu 检出读取，发行版从应用资源目录读取。桌面启动的 Engine、CLI 单独启动的 Engine、Unix 和 Windows 的 CLI 启动器使用同一发行资源。路径锚定到应用或启动器自身，在任意工作目录运行都能找到。打包校验逐项对比源文件和资源，漏件即报告具体相对路径。[桌面宿主](../../../../../../../apps/desktop/src/main/engine-supervisor.ts) · [CLI 启动器](../../../../../../../apps/desktop/resources/bin/)
4. **保留离线手册入口。** `huhu --skill` 直接读取发行资源中 `huhu-guide` 的入口和 CLI、MCP 参考文档，按固定顺序输出。这个公开命令的职责就是展示操作手册，因此可以知道操作指南的名称。它可以在任意目录、没有活动 Engine 的情况下工作。[当前 CLI 入口](../../../../../../../apps/cli/src/main.ts)

## 怎样安装、更新与保护用户内容

操作系统安装 Huhu 时把技能资源放进应用。用户新建或打开一个可写 Vault 时，由现有 `agent-guide` 接管该 Vault，按技能名写入 `.agents/skills/huhu-guide/` 和 `.agents/skills/huhu-dev/`。目标是用户打开的 Vault 根目录。

| 情况 | 预期行为 |
| --- | --- |
| 首次打开 | 安装两套完整文件，记录 Huhu 写入的内容摘要。按技能提交文件和基线，遇到中断时沿用 Vault 操作日志恢复。 |
| 再次打开同一版本 | 内容相同就跳过，文件时间戳和备份数量均保持稳定。 |
| 应用更新、有新增文件或技能 | 补齐缺少的官方文件。磁盘内容仍匹配上次安装基线的文件，先备份再更新。 |
| 用户改过官方文件，或已有同名自建技能 | 保留现场，在设置页标出冲突。首次遇到同名自建包时，先处理该包的冲突，避免向其中混入半套官方文件。另一个技能可独立安装。 |
| 只读 Vault、用户另装了其他技能 | 只读 Vault 可以查看内置内容。可写 Vault 的维护范围限定为本版正式清单中的路径，用户自己的其他技能、附加文件和全局 Agent 配置由用户管理。 |
| 某份资源缺失或写入失败 | 指出技能名、相对路径和错误，设置页显示该包的实际状态。下次打开或重新检查时可核实并继续，只有完整安装过的文件集可显示为已安装且最新。 |

实现复用现有文件摘要、预期文件版本校验、只读判断、操作日志、备份和恢复能力。安装与恢复按文件原始字节处理，读写目标须属于正式清单并通过 Vault 路径检查。此次改名按未发布项目规则一次切换，旧名字和固定三文件逻辑从发行代码移除。已有 Vault 里的旧文件属于用户项目，本次初始化只管理新位置。[指南维护服务](https://github.com/NAMEWTA/huhu/blob/662f6b8f9d03d6a60d647f0e78e76b5634ab596b/plugins/agent-guide/src/engine/service.ts) · [Vault 操作日志](../../../../../../../packages/vault/src/operations.ts)

## 现有调用方一起调整

- **设置 → Agent 接入。** 用现有页面按两个技能分组，每组显示用途、实际安装路径和文件状态。沿用「当前 / 内置 / 差异」、保留当前文件及备份恢复操作。文件列表由正式技能资源产生，文本文件可比较正文。[当前设置页](https://github.com/NAMEWTA/huhu/blob/662f6b8f9d03d6a60d647f0e78e76b5634ab596b/plugins/agent-guide/src/ui/AgentAccessPage.tsx)
- **指南能力与版本历史。** 将 `guide.status`、`guide.view`、检查和恢复接口里的固定路径枚举，以及版本历史中硬编码的旧前缀，统一改为验证正式清单中的精确路径。经 CLI/MCP 修改时继续校验授权和预期版本，版本历史恢复的文件进入待检查状态。其他第三方技能文件不在这些接口的可管理范围里。[指南能力](https://github.com/NAMEWTA/huhu/blob/662f6b8f9d03d6a60d647f0e78e76b5634ab596b/plugins/agent-guide/src/engine/index.ts) · [版本历史](../../../../../../../plugins/versioning/src/engine/index.ts)
- **完成一次性替换。** 删除正文模板字符串及对应生成逻辑，将源代码检查、示例提示、CLI 冒烟和 E2E 的旧名称与路径同批更新。后续编辑一篇手册只需要修改对应 Markdown。

## 原方案的实施顺序与验收

本轮用户要求跳过测试，实际交付与验证范围见[实施记录](evidence.md)。

1. **整理内容。** 完成两个源包、职责描述和根目录索引。检查各自可独立复制，包内引用可解析，开发示例仍可从插件中心安装。
2. **接通分发。** 建好资源发现与打包，改造 `huhu --skill`。把产物移到源码树外，在空目录离线运行，核对手册正文确实来自随包文件。用临时第三个合法技能验证能自动收录。
3. **接通 Vault。** 用两次打开、版本升级、停用维护插件、只读、手改冲突、同名自建技能、备份恢复和中途写入失败覆盖安装行为。断言重复打开的实际写入次数为零，在真实资产上核对相对路径与摘要。
4. **联通设置与历史。** 从设置页查看两个技能的当前文件，手改其中一份并恢复，核对落盘文件和备份。通过指南能力及版本历史验证调换路径、过期预期版本和第三方文件不能越过现有权限。
5. **验收发行物。** 在 Windows、macOS 和 Linux 的发布流程检查两套资源完整。用真实安装包打开临时 Vault，核对两个目录、离线 CLI、桌面显示及在可信项目中新开 Codex 会话后的自动发现。开发阶段按根 `AGENTS.md` 串行运行受影响的测试，整合完成后再做最终验收。[发布工作流](../../../../../../../.github/workflows/release.yml)

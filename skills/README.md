# HUHU 随包 Agent 技能

在可写资料库根目录启动支持项目技能的 Agent，按要完成的事选择指南。以下技能由 HUHU 安装。开发 HUHU 仓库本身时，先看[项目指令](../AGENTS.md)。

| 任务 | 指南 | 可以这样请求 |
| --- | --- | --- |
| 查询资料、写笔记、处理任务，核对操作结果 | [`$huhu-guide`](huhu-guide/SKILL.md) | 使用 $huhu-guide，在当前资料库中找出带「周末」标签的笔记，列出标题和路径。 |
| 编写、安装和验证插件 | [`$huhu-dev`](huhu-dev/SKILL.md) | 使用 $huhu-dev，把会后行动项保存成笔记，在测试资料库验证重复提交只产生一份。 |

## 找到与当前应用配套的说明

- 新建或打开可写资料库时，Engine 将两个技能同步到 `.agents/skills/<技能名>/`。桌面重新连接常驻 Engine 时也会同步。只读资料库跳过写入。
- `huhu --skill` 直接读取随包的操作指南、[CLI 手册](huhu-guide/references/cli.md)和 [MCP 手册](huhu-guide/references/mcp.md)，无需启动 Engine。插件开发文档和示例另见 [huhu-dev](huhu-dev/SKILL.md)。
- 尚未安装终端命令时，也可给桌面安装包内的启动脚本传入 `--skill`。Windows 和 Linux 在应用可执行文件旁的 `resources/bin/` 下分别运行 `huhu.cmd` 和 `huhu`。macOS 使用 `HUHU.app/Contents/Resources/bin/huhu`。
- 需要在其他项目使用时，整包复制相应技能目录到目标项目的 `.agents/skills/`。把改编版放到独立目录并改名。重新同步会补齐清单中的文件并覆盖同路径修改，清单外的文件和其他技能保留。同步失败时检查 **健康中心**。
- 在工作台的文件树展开根目录 `.agents`，可预览获准读取的普通文本。随包安装的技能和来源未核对的文件只读。PNG、JPEG 在允许的大小和编码范围内可只读预览，其他非文本文件仅显示元信息。
- 要保存个人文本，可在桌面端的 `.agents` 下点 **新建个人技能文本**，避开预留的 `.agents/skills` 子树。要新建个人技能，在 `.agents/skills` 下点 **新建个人技能**，创建全新的目录和 `SKILL.md`。不能使用随包技能名，也不能覆盖已有目录。只可编辑本机明确创建且来源仍可核对的文件，后来放入同一目录的其他文件不会自动取得写入权限。迁移到新设备后，无法核对来源的文件只读。预览和创建不会改变 Agent 权限、索引或同步规则。
- 技能提供操作方法。实际能调用什么，请在目标资料库运行 `huhu capabilities list --json`，或在当前 MCP 会话请求 `tools/list`。

## 验证「会后跟进」示例

复制 [meeting-notes](huhu-dev/assets/meeting-notes/) 目录，在桌面版测试库按[安装步骤](huhu-dev/SKILL.md#跑通第一个命令)操作。扩展需要知识库插件和 `notes.write` 权限。通过 **插件中心 → 已安装 → 外部 → 会后跟进** 查看运行状态，再到 **权限与运行 → 扩展命令** 找到 **收集会后行动项**。

![会后跟进运行中，列出所需的知识库插件、本机信任、notes.write 权限和运行按钮](../docs/screenshots/meeting-notes.png)

上图是「会后跟进」示例的 **权限与运行** 区域。工具开放范围和 CLI、MCP 调用者的授权需分别核对。

检查写入的笔记和同一意图键的回执，参见[安装、调用与分发](huhu-dev/references/install-and-test.md)。需要侧栏模块、设置页或首页卡片时，读[内置插件接入](huhu-dev/references/builtin-plugins.md)。

## 在源码中维护

编辑本目录下的技能源文件。每个直接子目录使用与目录名一致的 `name` 和非空 `description`。检查 `agents/openai.yaml` 的名称、说明与默认请求。技能正文的相对链接必须在自己的包内解析。截图放在仓库 [docs/screenshots](../docs/screenshots/)，由本页和用户文档引用，避免向每个资料库复制图片。

[打包与离线手册](../packages/vault/src/bundled-skills.ts)读取技能目录中的普通文件并生成摘要。[同步逻辑](../apps/engine/src/bundled-skills.ts)按技能分别写入。新增命令或修改示例时核对下列入口。

| 改动 | 验证 |
| --- | --- |
| 指南、CLI 示例与包内链接 | 在仓库根运行 `pnpm exec vitest run apps/cli/test/cli.test.ts -t "便捷命令"`，再用对应构建的 `huhu --skill` 核对手册正文。 |
| 示例、权限与安装 | 在新的可写资料库安装实际示例，检查授权、写入、相同输入的重试和停用。改清单另跑 `pnpm exec vitest run packages/contracts/test/plugin-defaults.test.ts`。 |
| 内置插件的表单与样式示例 | 运行 `node --test scripts/ui-author-fixtures.test.mjs`。该测试直接读取文档中的 TSX 与 CSS。 |
| 发行资源或同步 | 由 Lead 检查 [首次安装与重新同步](../tests/e2e/shell.spec.ts) 和 [打包后的文件与手册](../tests/e2e/packaged/packaged.spec.ts)，区分源码结果与安装包结果。 |

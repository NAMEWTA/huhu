# 安装、调用与分发

## 从桌面和 CLI 验证同一个插件

在可写的测试 Vault 中启用知识库，再安装「会后跟进」。示例清单默认关闭。安装时选择 **安装后显式启用**，或安装完成后在 **插件中心 → 已安装 → 外部** 打开行尾开关。点击名称查看 **权限与运行**，分别核对目标状态、实际运行状态和本机信任。扩展进程具有本机用户的系统权限，安装时核对发布者、包内容和请求的 Huhu 权限。授权弹窗列出的权限组约束插件对 Engine 的调用。

要验证带参数的调用，在已安装的桌面版打开 **能力网关 → CLI**，选择 **安装到终端**。在桌面端 **MCP 管理 → 工具目录 → 工具** 分别开放 `extensions.meeting-notes.create` 和 `notes.create`。CLI 和 MCP 使用同一组工具开放设置，并分别检查调用方是否获准访问这些能力。在这个测试 Vault 的根目录运行下面的命令。

```sh
huhu capabilities list --json
huhu call extensions.meeting-notes.create --input-json '{"text":"发出会议纪要"}' --intent-key meeting-minutes-001 --json
huhu operation --capability extensions.meeting-notes.create --intent-key meeting-minutes-001 --json
```

第一个命令能查到扩展命令和子能力的名称及输入输出。第二个命令应得到 `ok: true`、`opId` 和包含笔记 `id`、`path` 的 `data`。第三个命令应返回 `data.state` 为 `completed`。原样重复第二个命令，应该拿到同一个笔记 ID，知识库里只有一篇「发出会议纪要」。收集另一条行动项时使用新的意图键。在其他目录执行时，给每条命令加 `--vault <测试 Vault 的路径>`。

### 用 MCP 验证同一命令

确认 **MCP 管理** 已启用，在 **MCP 管理 → 服务与策略** 启动服务。到 **设置 → 网页与远程访问** 为测试客户端创建单独的外部工具访问密钥，再从 **服务与策略** 复制客户端配置。网页访问密钥用于 Web 登录。连接目标 Vault 后，用 `tools/list` 查找 `extensions_meeting-notes_create`。工具名把能力名中的点替换成下划线，保留原有连字符。用 `tools/call` 新增另一项 `arguments: {"text":"整理会议议程"}`，把 `params._meta["huhu.dev/intent-key"]` 设为 `meeting-agenda-001`。在同一会话沿用该键和原输入重试，检查两次返回的笔记 ID 相同。若客户端选用转发能力 `plugins.commands.run`，还要开放该能力。转发时 Huhu 仍会检查具体命令及其每个依赖。

### 验证停用和恢复

在插件中心点行尾开关停用 **会后跟进**，核对命令面板不再显示 **收集会后行动项**。重取 CLI 或 MCP 目录，确认命令已撤下。重新启用后再核对授权。已创建的笔记应保留。

## 打包和更新

可以直接分发插件目录，也可以把运行所需文件打成 zip。在自己的 `meeting-notes` 目录运行下面的命令即可打包示例。

```sh
zip ../meeting-notes.zip huhu-plugin.json main.mjs
```

在新测试 Vault 的 **插件中心 → 发现插件 → 从 zip 安装…**选择这个文件。按前述步骤启用知识库和「会后跟进」，核对授权和运行结果。清单可以位于 zip 根，也可以位于唯一的顶层目录。包内最多 300 个文件，zip 条目数也以 300 为限，zip 本身和解包后的总大小各不超过 8 MiB。使用包内相对路径和普通文件，有依赖时随包交付运行所需的代码。加载器会拒绝含符号链接的源目录。

Windows PowerShell 可在示例目录运行 `Compress-Archive -LiteralPath ./huhu-plugin.json,./main.mjs -DestinationPath ../meeting-notes.zip`。先检查压缩包内的清单与入口都在根目录。

安装会把包复制进当前 Vault。修改开发目录里的代码后，先在测试 Vault 卸载同 ID 的扩展，再重新选择修改后的目录安装。分发新版时更新 `version`。默认卸载会保留 `api.dataDir` 中的配置和数据，单独勾选「同时擦除扩展数据」才会清除它们。Huhu 根据版本和内容摘要记录本机信任，从别处同步过来的包需要在本机核对并启用。

## 从现象定位问题

| 现象 | 核对位置 |
| --- | --- |
| 选择文件夹后提示缺少清单或入口 | 选择直接包含 `huhu-plugin.json` 的目录，核对 `main` 引用的文件在复制或解压后也存在。 |
| 提示「扩展注册的命令与清单不一致」 | 对照所有描述符的 `commandId` 和 `activate` 期间实际注册的短名，检查遗漏、重复和条件注册。 |
| 安装正常，点击「运行」提示输入无效 | 桌面按钮传空对象。检查命令输入的 `required`，给一键操作定义可用的默认行为，或从支持参数的入口传入必填值。 |
| `PERMISSION_DENIED` 或 `CAPABILITY_NOT_EXPOSED` | 核对插件当前获授的权限、命令的 `dependencies`、对应插件的启用状态，以及 CLI/MCP 调用者对具体命令和全部依赖的访问权。 |
| 同一次重试得到 `IDEMPOTENCY_MISMATCH` | 核对调用输入、插件版本、每一步名称和该步输入。若步骤输入依赖上一步读到的数据，给写命令中的该读步骤命名。 |
| 命令报输出不符合声明，或返回 `outcome: "unknown"` | 写入可能已经发生。先用原意图键查询操作并核对 Vault 里的记录，再修改返回值或决定是否重试。 |
| 停用后命令消失 | 这是生命周期的可观察结果。重新启用后打开命令面板，应再次找到该命令。 |

在 Huhu 源码内开发时，`apps/engine/test/external-plugins.test.ts` 展示了如何在临时 Vault 安装夹具、调用命令、检查写入与授权失败。修改扩展宿主契约时，可在仓库根目录定向运行 `pnpm exec vitest run apps/engine/test/external-plugins.test.ts`。验证自己的插件时，把安装来源指向实际交付的目录或 zip。

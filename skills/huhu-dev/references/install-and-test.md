# 安装、调用与分发

## 从桌面和 CLI 验证同一个插件

在可写的测试 Vault 中启用收件箱，再安装「会后跟进」。示例清单默认关闭。安装时选择「安装后启用」，或安装完成后在插件中心启用它。扩展进程具有本机用户的系统权限，安装时核对发布者、包内容和请求的 Huhu 权限。授权弹窗列出的权限组约束插件对 Engine 的调用。

要验证带参数的调用，在已安装的桌面版打开「能力网关 → CLI」，选择「安装到终端」。到「能力网关 → MCP → Tools」分别开放 `extensions.meeting-inbox.capture` 和 `inbox.capture`。CLI 和 MCP 使用同一组工具开放设置，并分别检查调用方是否获准访问这些能力。在这个测试 Vault 的根目录运行下面的命令。

```sh
huhu capabilities list --json
huhu call extensions.meeting-inbox.capture --input-json '{"text":"发出会议纪要"}' --intent-key meeting-minutes-001 --json
huhu operation --capability extensions.meeting-inbox.capture --intent-key meeting-minutes-001 --json
```

第一个命令能查到扩展命令和子能力的名称及输入输出。第二个命令应得到 `ok: true`、`opId` 和包含收件项 `id`、`title` 的 `data`。第三个命令应返回 `data.state` 为 `completed`。原样重复第二个命令，应该拿到同一个收件项 ID，收件箱里只有一条「发出会议纪要」。收集另一条行动项时使用新的意图键。在其他目录执行时，给每条命令加 `--vault <测试 Vault 的路径>`。

通过 MCP 使用时，先在插件中心启用 MCP 插件。然后在能力网关的「服务端」给客户端签发令牌，到「MCP」启用服务并复制连接配置。连接当前 Vault 后，用 `tools/list` 查找 `extensions_meeting-inbox_capture`。工具名把能力名中的点替换成下划线，保留原有连字符。用 `tools/call` 传 `arguments: {"text":"发出会议纪要"}`。需要重试写入时，在同一会话沿用 `params._meta["huhu.dev/intent-key"]` 和原输入。若客户端选用转发能力 `plugins.commands.run`，还要开放该能力。转发时 Huhu 仍会检查具体命令及其每个依赖。

## 打包和更新

可以直接分发插件目录，也可以把运行所需文件打成 zip。在自己的 `meeting-inbox` 目录运行下面的命令即可打包示例。

```sh
zip ../meeting-inbox.zip huhu-plugin.json main.mjs
```

在新测试 Vault 的「发现插件 → 从 zip 安装…」选择这个文件。按前述步骤启用收件箱和「会后跟进」，核对授权和运行结果。清单可以位于 zip 根，也可以位于唯一的顶层目录。包内最多 300 个文件，zip 条目数也以 300 为限，zip 本身和解包后的总大小各不超过 8 MiB。使用包内相对路径和普通文件，有依赖时随包交付运行所需的代码。加载器会拒绝含符号链接的源目录。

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

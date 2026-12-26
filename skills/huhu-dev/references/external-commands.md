# 外部命令的清单和运行接口

## 先写清单

在包根放 `huhu-plugin.json`，包含 `id`、`title`、`description`、`version` 和 `origin: "external"`。版本号可用 `1.0.0`。入口 `main` 默认是 `main.mjs`，也可指定包内的相对 `.mjs` 或 `.js` 文件。用 TypeScript 开发时，把编译后的 JavaScript 和运行时所需文件装进包里。`publisher` 和字符串数组 `tags` 可选。

`defaultEnabled` 可省略或填写 JSON 布尔值。「会后跟进」显式填写 `false`，省略也会默认关闭。希望插件在跟随默认的 Vault 中启用时，填写 `true`。用户可以在当前 Vault 手动覆盖该默认值，外部扩展仍需本机信任和所请求的权限。

`activation` 默认是 `"vault-open"`。插件期望开启且满足启动条件后，`"on-demand"` 会等到收到获准的能力调用才加载入口。在桌面端 **MCP 管理 → 工具目录 → 工具** 设置 CLI 和 MCP 共用的工具开放范围。

可对照[会后跟进的清单](../assets/meeting-notes/huhu-plugin.json)和[命令入口](../assets/meeting-notes/main.mjs)检查三种依赖关系。安装弹窗按权限组展示可调用能力，启用时还会核对插件依赖。

| 清单位置 | 示例 | 作用 |
| --- | --- | --- |
| 插件的 `dependsOn` | `["notes"]` | 填写必须先运行的插件 ID。需要连带开启依赖时由用户确认。没有硬依赖时可省略。 |
| 插件的 `permissions` | `["notes.write"]` | 安装时用户需要授予哪些权限组？纯计算命令可填空数组。 |
| 命令的 `dependencies` | `["notes.create"]` | 这个处理函数会调用哪些具体能力？逐项列全，纯计算命令填空数组。 |

每个可执行命令都在 `contributes.commandDescriptors` 声明一次。沿用包内清单，按下表修改。

| 字段 | 要求 |
| --- | --- |
| `owner`、`commandId` | `owner` 等于清单 `id`。`commandId` 是包内唯一的短名。两个 ID 都以小写字母开头，后续可用小写字母、数字和连字符。 |
| `title`、`description` | 命令面板显示标题。描述写明动作与结果。标题 1–120 个字符，描述 1–1000 个字符。 |
| `scope`、`retry` | 读命令用 `"read"` 和 `"read-only"`，写命令用 `"write"` 和 `"durable-steps"`。读命令只能调用读能力。 |
| `risk` | `"normal"` 或 `"high"`。按实际影响选择，例如随附的全笔记导出命令使用 `"high"`。 |
| `input`、`output` | 填受支持的 JSON Schema。输入的顶层类型必须是对象。输出按处理函数的返回值声明。 |
| `dependencies` | 逐项填写点分能力名，每个命令最多 40 项。一个包最多 40 个命令。 |

Huhu 从这些字段生成 `extensions.<插件ID>.<命令ID>`，全名最多 128 个字符。`registerCommand` 使用短名。让自动生成的能力名只出现于调用处，清单的 `contributes.commands` 和 `contributes.capabilities` 可省略。

### 从清单到调用

| 所在位置 | 「会后跟进」使用的名字 |
| --- | --- |
| 清单及 `api.registerCommand` | 插件 ID 为 `meeting-notes`，命令短名为 `create`。 |
| 插件中心和命令面板 | **会后跟进 → 收集会后行动项** |
| CLI 的 `huhu call` | `extensions.meeting-notes.create` |
| MCP 的 `tools/list` | `extensions_meeting-notes_create`。以当前会话返回的名称为准。 |
| 处理函数中的写入 | `context.call("notes.create", { name, body }, "create-meeting-note")` |

调用者的意图键标识整次操作。第三个参数标识其中一次子调用。这两个值在同一意图的重试中都要保持稳定。详见[安装与回执验证](install-and-test.md)。

## 声明输入和输出

支持 `object`、`array`、`string`、`integer`、`number`、`boolean`、`null`。每层对象都要有 `properties` 和 `additionalProperties: false`，可用 `required` 指定必填字段。数组需要 `items`。对象最多 40 个字段，字段名须匹配 `^[A-Za-z][A-Za-z0-9_-]{0,63}$`，并避开 `constructor`、`prototype`。嵌套深度从根的 0 开始，最多到 12。

例如，要兼顾桌面一键运行和 CLI 传入文本，示例把 `text` 声明成可选字段，在处理函数内给默认值。清单检查会拒绝 `default`、`enum`、`$ref`、`oneOf` 等额外关键字。需要限定取值时，在处理函数发起第一项写入前检查。

## 选择业务能力

以下是常用的权限映射。评论只记录讨论。创建人工待办使用 `tasks.create`。派遣 Agent、回答运行中的请求和停止运行均有独立的授权与回执，不能用普通评论代替。安装弹窗会展开每个权限组覆盖的能力，命令仍只可调用自己 `dependencies` 中的项目。

| 要做的事 | 权限组 | 子能力举例 |
| --- | --- | --- |
| 读取笔记清单、正文或反向链接 | `notes.read` | `notes.list`、`notes.read`、`notes.backlinks` |
| 创建或保存笔记 | `notes.write` | `notes.create`、`notes.save` |
| 查询任务 | `tasks.read` | `tasks.list`、`tasks.read` |
| 创建任务或更改状态 | `tasks.write` | `tasks.create`、`tasks.setStatus` |
| 给有权评论的任务添加普通讨论 | `tasks.comment` | `tasks.comments.add` |
| 查询 Vault | `vault.read` | `vault.info`、`vault.search` |

开发其他命令时，在目标版本核对权限映射和能力签名。有 Huhu 源码可查 `packages/kernel/src/permissions.ts` 的 `PERMISSION_TABLE` 和 `BUILTIN_ONLY_PERMISSIONS`。外部命令可委托的目标须已启用、可对外开放，作用域为 `read` 或 `write`。仅桌面可用、要求资源专属授权的目标，以及其他扩展命令，都不能作为子调用。CLI 或 MCP 调用还会逐项检查原调用者的授权。

## 实现处理函数

Huhu 在独立的 Node 子进程载入入口模块。导出具名函数 `activate(api)`，在它完成之前把声明的命令各注册一次。它收到的 API 提供 `registerCommand` 和当前插件专用的 `dataDir`。插件自有配置可放在 `api.dataDir`。访问 Huhu 业务数据使用每次运行传入的 `context.call(能力名, 输入, 步骤名?)`。它成功时直接返回业务数据，失败时抛出带 `code` 的错误。没有特定恢复动作时，让错误原样抛出。

- **读命令。** 例如「统计笔记」只需申请 `notes.read`，依赖 `notes.list`。在 `read-only` 的处理函数中，用 `const notes = await context.call("notes.list", { filter: "all" })` 取列表并 `return { count: notes.length }`。输出把 `count` 声明为必填 `integer`。读命令省略步骤名。
- **写命令。** 每次写子调用都传稳定的步骤名，如 `"create-meeting-note"`。步骤名须匹配 `^[A-Za-z0-9._-]{8,128}$`。同一操作重试时，相同步骤应指向相同能力、相同输入。循环中用稳定业务 ID 区分不同条目。若后续写入依赖一次读取的结果，在写命令中给那次读调用也命名，使重试复用原读数。例如先用 `notes.read` 取得 `version`，保存时把该值作为 `notes.save` 的 `expectedVersion`。
- **等待结果。** 在返回前等待所有子调用结束。命令上下文随本次运行结束或插件停用而失效。只返回输出声明内的字段。若需要桌面弹出文本保存框，可返回 `{ saveFile: { name, content } }`，把两个字符串和外层对象都写入输出声明。

Huhu 桌面「发现插件」还随附三个可安装的示例。有源码时可在 `examples/plugins/` 找到同一批文件。其中 `quick-clip` 演示一次收集，`daily-review` 演示多步生成笔记，`portable-export` 演示只读命令生成可保存的 Markdown。

要核对目标版本的契约，可在 Huhu 源码中查看 `packages/contracts/src/plugin-manifest.ts` 的清单字段、`packages/kernel/src/plugins/command-descriptors.ts` 的命令校验，以及 `packages/kernel/src/plugins/host-script.ts` 提供给入口模块的实际 API。

# 通过一个 Huhu 条目接入 MCP

1. 在目标资料库的 **插件中心** 确认 **MCP 管理** 已启用。新资料库默认开启此插件，服务和工具另行配置。
2. 在桌面左栏选择 **MCP 管理**，也可以点底栏的 MCP 状态。进入 **工具目录 → 工具**，搜索能力名称并核对开放范围。内置工具的开放设置需在可写资料库的桌面端修改。
3. 在 **服务与策略** 启动 MCP 服务。根据客户端位置选择已生效的本机地址或公开地址。需要接入上游时，先[配置外部来源](#管理外部来源)并发布指定条目。
4. 用客户端的外部工具访问密钥建立连接。新增上游、停用插件或改变授权后，重新读取 `tools/list`、资源和提示词目录。

下图取自 Windows 桌面开发版 `f02392ae8` 的示例资料库「山海笔记」。在 **工具目录** 搜索 `tasks.list`，行尾的 **已关闭** 表示这项工具未开放。即使服务关闭，也能查阅目录。要让外部客户端调用工具，还需在 **服务与策略** 启动服务，并核对客户端授权。

![MCP 工具目录仅匹配 tasks.list，行尾的开放开关已关闭](screenshots/gateway.png)

## 配置客户端

在 **设置 → 网页与远程访问** 为每个客户端创建独立命名的外部工具访问密钥，再从 **MCP 管理 → 服务与策略** 复制客户端配置。网页访问密钥只用于登录 Web。在客户端自己的凭据存储中填入令牌。下方端口为示例，请替换为实际生效的端口。

```json
{
  "mcpServers": {
    "huhu": {
      "url": "http://127.0.0.1:6770/mcp",
      "headers": { "Authorization": "Bearer <该客户端的 Huhu 令牌>" }
    }
  }
}
```

### Codex 交互会话

在计划用于交互式 Codex 的原生配置中加入一项。命令使用当前 Codex 配置目录。可先用 `codex mcp get huhu --json` 检查该名字是否已被使用。

```sh
codex mcp add huhu --url http://127.0.0.1:6770/mcp --bearer-token-env-var HUHU_MCP_TOKEN
codex mcp get huhu --json
```

在启动 Codex 的终端中，通过客户端自己的凭据管理方式为当前进程设置 `HUHU_MCP_TOKEN`。Codex 配置文件只保存变量名。Huhu 的共享终端支持普通配置，例如自定义 `CODEX_HOME`。在「智能体设置」保存普通变量后，可在工作区的「新建会话 → 启动选项 → 启动环境」中选择。

在 Codex 的 `/mcp` 查看 `huhu` 下实际发现的工具。验证时可以开放 `vault.info` 和一个测试用外部 echo 工具，然后分别调用，核对 Vault ID 和上游收到的参数。停止接入时，先到「设置 → 网页与远程访问」撤销对应的外部工具访问密钥，再执行 `codex mcp remove huhu`。移除操作只针对该名称。

通过工具调用 `homecli.sessions.output` 时，未开放该能力会返回 `CAPABILITY_NOT_EXPOSED`。开放后仍须使用当前主体获准的会话绑定。Engine 重启后请按原会话身份重新连接并回读，不要重复启动。只有本机桌面可以选择启动环境。外部调用 `homecli.sessions.launch` 或 `homecli.sessions.launchInWorkspace` 时传入 `environment` 会被拒绝，返回 `PERMISSION_DENIED`。无人值守的固定命令须由桌面核对目标与修订后批准。

交互输入直接交给前台程序，程序回显的内容会出现在 Herdr Core 的屏幕和历史中。Engine 重启后可以回读原会话。开放 `homecli.sessions.output` 时，已获授权的工具可按绑定的会话读取这些输出。

无人值守的固定命令使用自动化计划。在桌面核对当前修订的工作区和命令并批准后，可从计划发生记录查看执行结果。

## 为受控 Codex 会话配置任务授权

1. 在 **MCP 管理 → 服务与策略** 启动服务，在 **工具目录** 开放所需的内置能力或外部条目。启用外部来源后，到 **外部来源** 选中对应服务，点 **刷新目录**，让任务授权对话框读取当前修订的工具。
2. 在桌面工作台打开 Agent 任务，选择新的受控 Codex 会话。在「Agent 派遣」下打开「任务 MCP 授权」，按工具及来源选择并保存。外部条目绑定来源 ID、来源配置修订和上游工具标识。
3. 正常派遣。受控 Codex 只接收本机 Engine 的一条 `huhu` 配置。选中的工具须同时通过能力网关当前的公开策略。工作区写入仍由 Space 的独立批准控制。
4. 修改授权或点击「撤销任务授权」会使当前运行的旧会话立即失效。结束执行、关闭 MCP、关闭 Engine 或达到 30 分钟有效期也会清除令牌。下一次派遣重新核对任务授权并签发独立令牌。

默认任务没有工具授权。派遣目标显示 `no_task_tool_scope`，受控 Codex 不加载 MCP。受控 provider 的配置目录须保持无现存 MCP 条目，交互式 Codex 使用独立配置。旧 MCP 会话无法恢复，现有和恢复的 Codex 会话也不会获得新任务的 MCP 授权。

### CI 或另一台机器

保持 Engine 监听回环地址。在 Engine 宿主用已安装的 Huhu CLI 管理同一 Vault 的常驻进程。将端口设为固定值时，以 **MCP 管理 → 服务与策略** 显示的生效端口为准。若显示待重启，先重启 Engine，核对端口后再分发客户端配置。

```sh
huhu engine start --vault "$HUHU_VAULT_PATH" --mode resident
huhu engine status --vault "$HUHU_VAULT_PATH" --json
```

使用已授权的 SSH 隧道或受信任的认证转发。以下示例从 CI 机器建立回环隧道。在 CI 的秘密存储中配置专用 `HUHU_MCP_TOKEN`。

```sh
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:16770:127.0.0.1:6770 "$HUHU_ENGINE_HOST"
```

隧道保持运行时，把 CI 的 Streamable HTTP 客户端 URL 配为 `http://127.0.0.1:16770/mcp`，携带该客户端的 Bearer 凭据。来源的 stdio 命令在 Engine 宿主执行。重启同一 Vault 的常驻 Engine 后，用原 URL、新 MCP 会话重列目录并各调用一项工具。随后撤销 CI 令牌，核对旧会话和新会话均被拒而另一令牌继续可用。

标准 SDK 使用实际的 Streamable HTTP transport。以下片段用已安装的 `@modelcontextprotocol/sdk`，并由环境提供 URL、令牌与已开放的测试 echo 工具公开名。

```js
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const { HUHU_MCP_URL, HUHU_MCP_TOKEN, HUHU_ECHO_TOOL } = process.env;
if (!HUHU_MCP_URL || !HUHU_MCP_TOKEN || !HUHU_ECHO_TOOL) {
  throw new Error("需要提供 MCP 地址、令牌和测试工具公开名");
}
const client = new Client({ name: "huhu-ci", version: "1" });
const transport = new StreamableHTTPClientTransport(new URL(HUHU_MCP_URL), {
  requestInit: { headers: { Authorization: `Bearer ${HUHU_MCP_TOKEN}` } },
});
try {
  await client.connect(transport);
  const names = (await client.listTools()).tools.map(({ name }) => name);
  if (!names.includes("vault_info") || !names.includes(HUHU_ECHO_TOOL)) throw new Error("目录缺少测试工具");
  const builtin = await client.callTool({ name: "vault_info", arguments: {} });
  const external = await client.callTool({ name: HUHU_ECHO_TOOL, arguments: { value: "huhu-ci-proof" } });
  if (builtin.isError || external.isError || external.structuredContent?.value !== "huhu-ci-proof") {
    throw new Error("工具调用未通过");
  }
} finally {
  await client.close();
}
```

本机回环测试覆盖两种来源、Engine 重启、令牌撤销和上游计数。异机 CI 仍需用实际部署的通道独立取证。 [SDK 接入测试](../apps/cli/test/mcp-aggregate.test.ts)

## SSH 文件分块

用当前 MCP 会话打开 `ssh_fileSessions_open` 返回的文件会话。客户端文件由具备本机许可的客户端读取。配置 SSH 主机或隧道时，先在「MCP 管理」给同一主体授予所需工具和配置管理权，并按原尝试和跳点核对指纹。

每次调用 `ssh_fileSessions_search` 递归搜索文件名时，生成新的 UUID 作为 `searchId`。取消时由同一 MCP 会话调用 `ssh_fileSessions_cancelSearch`，传入原 `fileSessionId`、原 `searchId` 和本次取消的稳定意图键 `intentKey`。

未保存的目标可通过 `ssh_quickConnections_start` 建立临时密码连接。留空密码时，从 `ssh_quickConnections_status` 读取指纹和认证提示，使用原连接 ID、跳点及提示 ID 分别调用 `ssh_quickConnections_trust` 和 `ssh_quickConnections_answer`。临时终端由同一会话读取、输入和关闭，最长保留五分钟。

1. 用 `ssh_transfers_upload_start` 提交文件会话、远端目的地、大小及稳定意图键。已知本地整文件摘要时传 `sourceSha256`，续传将使用原摘要。
2. 用 `ssh_transfers_upload_chunk` 按返回的 `chunkBytes`、`offset` 提交 base64 和本块 SHA-256。重放同一块会返回当前偏移。完成时以 `ssh_transfers_upload_complete` 核对完整文件和发布回执。要清理未发布内容，调用 `ssh_transfers_upload_cancel`。
3. 用 `ssh_sftp_download` 分块下载。第一页返回远端修订，后一页原样带回 `expectedRevision`，按 `sha256` 校验各块并跟随 `nextOffset`，到 `eof` 后发布到客户端文件系统。

每块至多 256 KiB。同一操作沿用原主体、文件会话、位置和意图键。重新建立一个独立 MCP 会话会得到新的主体。工具输入使用远端路径，Engine 本机文件路径需经桌面宿主。

## 管理外部来源

来源的静态凭据和 OAuth 令牌随当前资料库保存，无需系统钥匙串。完整复制资料库或在桌面端创建本机备份会带走这些凭据。持有完整副本的人也能使用其中仍有效的凭据。请限制备份的读取权限。若已泄露，请到上游服务撤销或轮换凭据。

普通 Git 同步不包含 MCP 来源凭据、Git 远端认证或本机执行许可。同步历史可能含有可用的邮箱、模型、DeepSeek 工具和 SSH 凭据，请限制远端仓库的读取权限。导出 MCP 来源配置时只保留声明，环境变量引用只保存变量名。对外分享资料库和网页导出的数据包不含 MCP 来源凭据，但可能含有 SSH 主机配置、加密的登录凭据和受口令保护的密钥封装。包内没有 SSH 解锁密钥，持有原加密口令的人仍可解锁。详见[换机和凭据同步](workbench.md#换机和凭据同步)。换设备后仍需核对本机执行许可，外部客户端还须取得独立的工具访问密钥和相应授权。

1. 进入 **MCP 管理 → 外部来源**，点 **添加服务**，或导入 `mcpServers` JSON。导入先预览，确认后新增来源仍为停用状态。保存 URL、命令、参数与非秘密引用，使用认证管理绑定秘密。
2. 对 stdio 来源先核对命令、参数和本机执行许可。远端来源可配置无认证、环境变量或受保护 header。Streamable HTTP 还可配置 OAuth。用「检查连接」读取来源诊断。
3. 在 **工具目录** 选择 **工具**、**资源**、**资源模板** 或 **提示词**，按来源筛选，预览并确认要发布的条目。确认来源已启用、MCP 服务已启动后，在客户端重新列举条目。撤销条目后，旧工具名称或资源 URI 也会被拒绝。

来源管理能力包括 `mcp.sources.*`、`mcp.executionApproval.*`、`mcp.credentials.*`、`mcp.oauth.*`、`mcp.catalog.list`、`mcp.policy.*` 和 `mcp.diagnostics.get`。可在 **MCP 管理 → 工具目录** 核对外部来源的条目和内置能力。普通 `huhu call` 与 `/api/v1/capabilities` 使用内置静态能力，聚合来源的动态条目从 `/mcp` 调用。[描述符](../plugins/mcp/src/engine/index.ts) · [外部来源面板](../plugins/mcp/src/ui/McpSourcesPanel.tsx)

## 协议兼容范围

Huhu 使用锁定的 TypeScript SDK 1.32.2。下表的主验收握手为 `2025-11-25`。

| 通道 | 已有支持及证据 |
| --- | --- |
| 客户端 → Huhu | 唯一 Streamable HTTP `/mcp`，使用当前 Vault 的入站令牌。旧 `/api/v1/mcp` 返回 404，旧 CLI 服务子命令已移除。 [端点测试](../apps/engine/test/endpoint-contract.test.ts) · [CLI 回归](../apps/cli/test/cli.test.ts) |
| Huhu → stdio | Engine 宿主上明确批准后启动和发现；连接和派生进程随作用域回收。 [来源测试](../plugins/mcp/test/mcp-sources.test.ts) |
| Huhu → Streamable HTTP | 支持无认证、静态认证、环境引用和 OAuth。 [传输及认证实现](../plugins/mcp/src/engine/transport.ts) · [OAuth 夹具](../plugins/mcp/test/fixtures/mcp-oauth.ts) |
| Huhu → HTTP+SSE | 遗留上游传输，支持静态认证或环境引用。 [三类上游联测](../plugins/mcp/test/mcp-sources.test.ts) |
| 工具、资源、模板、提示 | `tools/list`、`tools/call`、`resources/list`、`resources/templates/list`、`resources/read`、`prompts/list`、`prompts/get`。 [协议实现](../packages/kernel/src/mcp.ts) · [Gateway 联测](../tests/e2e/workflows/mcp-aggregation.spec.ts) |
| 超出本期范围 | 只支持 2026 代际的对端、资源订阅、roots、sampling、elicitation、Tasks、MCP Apps、Code Mode 与工具搜索。上游握手版本不兼容，或其 SDK 明确要求客户端 sampling、elicitation 或 roots 时，来源面板显示不兼容原因。 [协议常量](../packages/contracts/src/mcp-routing.ts) · [检查回归](../plugins/mcp/test/mcp-sources.test.ts) |

## 故障排查

| 现象 | 检查 |
| --- | --- |
| 初始化返回 401 | 核对指定客户端的外部工具访问密钥是否已签发或撤销。遇到 403，检查调用方是否误用了 Desktop 或普通 CLI 的凭据。 |
| URL 变为 404 或连接失败 | 核对 Engine 是否在运行、MCP 总开关和模块是否启用、当前端口是否生效。异机客户端还需确认隧道的本地端口和远端目标。 |
| 上游拒绝认证或缺少执行许可 | 在服务详情核对上游认证绑定。stdio 源的配置变化后重新检查本机执行许可。 |
| 目录为空或缓存标识被拒 | 确认来源已启用、当前目录发现成功且相应条目已选择开放。工具结果中的资源链接仍服从资源或模板的独立授权。 |
| 不支持的协议版本或反向能力 | 在服务详情查看「检查连接」的诊断，选择支持当前协议且可独立提供目录的上游版本。 |
| 发送后断线、结果未知 | 使用原来源的任务或结果记录核实副作用。重新连接只恢复目录和连接，需避免重复执行已经送达的外部操作。 |

生产源码、上游映射、测试来源与许可证见 [MCP 来源台账](upstream/ledger.md#mcp-聚合来源与合同12-p0) 与 [第三方声明](../THIRD_PARTY_NOTICES.md)。

## 知识读取与增强上下文

先用能力目录确认工具已开放，再确认知识范围与用途授权。调用 `knowledge.describe` 核实 `contractVersion=2`、视图和覆盖。缺工具、版本不符或无权访问时报告缺口，停止读取。普通 CLI 与 MCP 逐次核验当前权限，关闭 MCP 后 CLI 仍可调用。

- “找项目 A 的原笔记”属于明确的文件请求，可用已授权的 `vault.search` 或 `knowledge.search` 的 `view=raw`，按返回的引用读取。
- “项目 A 采用什么方案”先用 `knowledge.context.get` 取短导航，再用 `knowledge.search` 的 `view=auto, limit=5` 联查 Wiki 和有效记忆。按命中 `ref` 用 `knowledge.read` 补读所需小节。每个问题自动补读 0–5 页，跳过已注入的相同修订，按剩余预算缩减，不能翻页凑数。显式浏览可继续翻页。
- 回答注明修订引用、日期、冲突和过期或覆盖缺口。仅当用户明确要求核对原句，才对获准的证据引用另调 `knowledge.read`。只读流程不调用 `knowledge.cite`。登记使用须单独获写权且实际使用命中。

从已有依赖的仓库检出运行 [Node 示例](../apps/cli/examples/knowledge-context.mjs)。示例的 CLI 模式调用已安装的 `huhu`，也可用 `HUHU_CLI` 指定可执行文件。MCP 模式使用真实 SDK 的 Streamable HTTP 传输。调用需要开放 `knowledge.describe`、`knowledge.context.get`、`knowledge.context.check`，提供可选查询时还需要 `knowledge.search`、`knowledge.read` 。请求原句还须证据权限。

```sh
HUHU_VAULT_PATH="$vault" node apps/cli/examples/knowledge-context.mjs cli
node apps/cli/examples/knowledge-context.mjs mcp "项目 A 当前采用什么方案？" --section=决策
node apps/cli/examples/knowledge-context.mjs cli "核对项目 A 方案的原句" --evidence
```

MCP 模式从环境读取 `HUHU_MCP_URL` 与 `HUHU_MCP_TOKEN`。接入增强模式时，把模型请求放在示例的 `forModel` 回调中。回调前和交付结果前校验 `snapshotId`、`policyEpoch` 和 `deletionEpoch`。快照失效或过期会先清理派生的工具消息与摘要，再重取和校验；断线或切换主体时调用 `disconnect()`，重连后用新连接调用 `bind()`。自动重连也应重新绑定。已发送的模型请求可能继续运行。示例丢弃在本地失效后才完成的旧响应。外部模型日志、工具历史与导出的离线文件由持有者管理。

普通 MCP 客户端通过工具目录使用能力。`huhu://knowledge/core` 与 `knowledge-bootstrap` 只在对应工具可见时提供有限上下文；受控 Task 只使用已委派的工具。Huhu 的接入使用 MCP 或 CLI。

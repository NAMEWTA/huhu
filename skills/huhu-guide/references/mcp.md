# HUHU MCP 手册

HUHU 可以通过同一个 Streamable HTTP 入口提供内置能力和已发布的外部 MCP 条目。服务管理在 **MCP 管理**。客户端按当前会话发现的目录调用，普通 CLI 可独立使用。

## 接入顺序

1. 在 **插件中心 → 已安装** 确认 **MCP 管理** 已启用。新库默认启用管理插件。在桌面端 **MCP 管理 → 工具目录 → 工具** 核对开放范围。到 **服务与策略** 确认 MCP 服务已启动。按客户端所在位置选择界面显示的本机或公开端点。使用公开端点时到 **设置 → 网页与远程访问** 核对监听地址。
2. 在「设置 → 网页与远程访问」为每个客户端创建独立的外部工具访问密钥，从 **MCP 管理 → 服务与策略** 复制客户端配置。将密钥保存在客户端凭据存储中，通过 Authorization 请求头发送。停用时在原页面撤销对应密钥，再移除客户端配置。更换密钥后更新客户端凭据并重新连接。
3. 初始化后读取 `tools/list`、`resources/list`、`resources/templates/list` 与 `prompts/list`。若开放了 `vault_info`，用它确认目标资料库。`counts` 按当前身份可见的索引记录统计。`indexScopeAllowed` 只说明知识访问范围，还要核对具体工具和操作授权。见[索引统计和版本](cli.md#发现与诊断)。
4. 对照实际开放的能力调用；模块停用后其工具不可调用，即使客户端缓存了旧列表。

## 换设备后检查外部来源

已保存的外部来源凭据随完整资料库或桌面 **本机备份** 一起迁移。**对外分享** 和网页导出的数据包都不包含MCP 外部来源凭据。显式同步的 MCP 声明只带命名空间和传输类型。先确认当前资料库、来源状态和授权，再检查工具目录。缺少绑定时，请用户在来源管理中重新配置。客户端访问密钥与外部来源登录分开管理。

## 条目类型

- Tools：开放的能力（`.` 换成 `_`，如 `vault_info`），用 tools/call。
- Resources：`huhu://vault/summary`、`huhu://notes/recent`，用 resources/read。
- Templates：`huhu://notes/{id}`，按笔记 ID 或相对路径读取正文。
- Prompts：`daily-review`、`knowledge-synthesis`，用 prompts/get。

知识工具遵循 [CLI 手册的知识读取流程](cli.md#知识读取)。先查 `tools/list` 和 `knowledge_describe` 的 `contractVersion=2`。缺工具时说明限制。开放 `knowledge_context_get` 后可用短导航资源 `huhu://knowledge/core` 和提示词 `knowledge-bootstrap`。开放 `knowledge_read` 后可用 source、wiki、memory、evidence 四类知识模板。按返回的完整修订引用追证。

“查发布决定”可用 `knowledge-synthesis`，按 `knowledge_search` 的 `view=auto, limit=5` 和 `knowledge_read` 自动补读至多五页，复用前调用 `knowledge_context_check`。过期和缺页要说明，不自动调用文件工具或 `knowledge_cite`。“找发布原笔记”才按明确授权调用 `vault_search` 或 raw。

## 工具来源与权限

- 内置工具需同时满足插件可用、服务开启、能力已开放、主体获授权。**工具目录** 列出可配置的条目。实际可调用项以当前会话为准。
- 在 **MCP 管理 → 外部来源** 配置上游。核对来源、许可和发布范围，刷新目录后重新列举。使用返回的完整公开名称或 URI，不能按内置命名规则拼接。上游命令在 Engine 所在机器执行。
- 网页访问密钥用于登录 Web。外部 MCP 客户端使用外部工具访问密钥。受控任务只用本次任务获准的工具和身份，不借用个人客户端密钥。

### HomeCLI 的会话输出

通过工具调用 `homecli.sessions.output` 时，未开放该能力会返回 `CAPABILITY_NOT_EXPOSED`。开放后仍须使用当前主体获准的会话绑定。Engine 重启后请按原会话身份重新连接并回读，不要重复启动。只有本机桌面可以选择启动环境。外部调用 `homecli.sessions.launch` 或 `homecli.sessions.launchInWorkspace` 时传入 `environment` 会被拒绝，返回 `PERMISSION_DENIED`。无人值守的固定命令须由桌面核对目标与修订后批准。

在工具目录确认已开放 `homecli_sessions_output` 后，按当前主体获准的会话身份读取 Core 保留的屏幕和历史。输出遵循原程序的回显行为。普通启动环境的选择和固定命令计划的审批在桌面完成。MCP 无法查看本机审批详情，也不能批准、拒绝或撤销批准。

### SSH 客户端文件

配置主机时，先核对 [SSH 主机配置与授权](cli.md#ssh-与客户端文件)。`ssh_hosts_configure` 的 `intentKey` 位于工具输入中。首次设置或解锁资料库的 SSH 凭据需由用户在工作台完成。

在同一 MCP 会话打开 SSH 文件会话后，用 `ssh_transfers_upload_start`、`ssh_transfers_upload_chunk`、`ssh_transfers_upload_complete` 提交客户端字节。每块至多 256 KiB，以原偏移和 SHA-256 重放。用 `ssh_sftp_download` 下载时，每页沿用第一页的远端修订并核对内容摘要。`ssh_transfers_upload_cancel` 只取消本主体的未发布上传。

## 错误恢复

连接失败先检查服务状态与传输配置；能力缺失先重新获取目录。超时后核对操作回执，不重复执行结果未知的写操作。

### 查询同一任务和原操作

用 `tasks_list` 的 `category` 查询 `all`、`next`、`today` 或 `completed`。省略 `folderId` 查全树，传 `null` 选择根目录，可加 `includeDescendants` 纳入子分类。用 `tasks_create` 新建人工待办，可提供 `folderId` 和 `prerequisiteIds`。依赖增删先通过 `tasks_dependencies_graph` 读取 `graphVersion`，再把它作为 `expectedGraphVersion` 交给 `tasks_dependencies_add` 或 `tasks_dependencies_remove`。

例如在 `tools/list` 确认开放后，用 `tasks_read` 读取任务，按原 `taskId` 和 `dispatchId` 用 `tasks_dispatch_read` 核对派遣，再用 `tasks_questions_list` 查看原请求。参见 [CLI 手册的任务章节](cli.md#任务派遣与投递)，沿用同一 Vault 的任务、运行、请求和结果身份。

对支持持久意图的工具，提交时在 `tools/call` 的 `params._meta["huhu.dev/intent-key"]` 保留原意图键。收到操作标识后，可从同一入口和主体用 `resources/read` 读取 `huhu://operations/{operationId}`。任务特有的回答或派遣回执，按各自能力读取原请求标识。

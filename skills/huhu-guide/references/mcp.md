# HUHU MCP 手册

HUHU MCP 只把本应用的能力提供给外部客户端。服务管理在「能力网关 → MCP」。

## 接入顺序

1. 在「能力网关 → MCP」启用 Streamable HTTP，核对生效的本机 `/mcp` 地址。修改端口后重启 Engine。
2. 从服务页复制 HTTP 客户端配置。在「服务端」创建入站令牌，填入配置的 Authorization 请求头。回环地址只能从同一台机器访问。
3. 初始化后读取 tools/list、resources/list、resources/templates/list 与 prompts/list。
4. 对照实际开放的能力调用；模块停用后其工具不可调用，即使客户端缓存了旧列表。

## 条目类型

- Tools：开放的能力（`.` 换成 `_`，如 `vault_info`），用 tools/call。
- Resources：`huhu://vault/summary`、`huhu://notes/recent`，用 resources/read。
- Templates：`huhu://notes/{id}`，按笔记 ID 或相对路径读取正文。
- Prompts：`daily-review`、`knowledge-synthesis`，用 prompts/get。

知识读取与快照校验见 [CLI 手册的知识读取流程](cli.md#知识读取)。MCP 对应工具名用下划线，例如 `knowledge_context_check`。

## 权限

写能力要同时满足：模块可用、MCP 已启用、该能力已开放、调用者已授权。本指南不是授权凭据，不会替客户端放行任何工具。

### HomeCLI 的会话输出

在工具目录确认已开放 `homecli_sessions_output` 后，按当前主体获准的会话身份读取 Core 保留的屏幕和历史。输出遵循原程序的回显行为。普通启动环境的选择和固定命令计划的批准在桌面完成。

### SSH 客户端文件

在同一 MCP 会话打开 SSH 文件会话后，用 `ssh_transfers_upload_start`、`ssh_transfers_upload_chunk`、`ssh_transfers_upload_complete` 提交客户端字节。每块至多 256 KiB，以原偏移和 SHA-256 重放。用 `ssh_sftp_download` 下载时，每页沿用第一页的远端修订并核对内容摘要。`ssh_transfers_upload_cancel` 只取消本主体的未发布上传。

## 错误恢复

连接失败先检查服务状态与传输配置；能力缺失先重新获取目录。超时后核对操作回执，不重复执行结果未知的写操作。

### 查询同一任务和原操作

用 `tasks_list` 的 `category` 查询 `all`、`next`、`today` 或 `completed`。省略 `folderId` 查全树，传 `null` 选择根目录，可加 `includeDescendants` 纳入子分类。用 `tasks_create` 新建人工待办，可提供 `folderId`、`prerequisiteIds` 和 `startAt`。依赖增删先通过 `tasks_dependencies_graph` 读取 `graphVersion`，再把它作为 `expectedGraphVersion` 交给 `tasks_dependencies_add` 或 `tasks_dependencies_remove`。

例如在 `tools/list` 确认开放后，用 `tasks_read` 读取任务，再用 `tasks_questions_list` 查看原请求。参见 [CLI 手册的任务章节](cli.md#任务派遣与投递)，沿用同一 Vault 的任务、运行、请求和结果身份。

对支持持久意图的工具，提交时在 `tools/call` 的 `params._meta["huhu.dev/intent-key"]` 保留原意图键。收到操作标识后，可从同一入口和主体用 `resources/read` 读取 `huhu://operations/{operationId}`。任务特有的回答或派遣回执，按各自能力读取原请求标识。

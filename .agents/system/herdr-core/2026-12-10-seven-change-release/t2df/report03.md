# #28 01 普通终端与会话归属交付

Lead t2dd，执行者 t2df。task03 的普通本机终端切片已交付，#28 01 整票仍为部分完成。工作树为 /home/wta/projects/huhu/.agents/dev/worktree/four-issue-linux，分支 batch/seven-terminal-core。

已将观察接口提交 `27e5a63b875ef27126668fb839334c08f07a901e` 合入本分支，合并提交为 `9b314a4c5305a76b18f5b703c0d7ed0fde16048d`。本票实现提交为 `cbd81862955498c09a2eb4fd10ab464d7d0e4910`。提交后工作树干净。

## 可交接契约与实际调用方

- 受信 Engine 模块可按名获取 homecliTerminal，类型 HomecliTerminalService 从 @huhu/plugin-homecli/engine 导出。调用 launch({ provider: "shell", spaceId, spaceRevision, requestId, cwd?, shell?, command? }, signal?) 返回 Promise<{ id: string }>。调用前由内部消费者完成业务授权。普通服务检查 Vault 可写、严格校验参数；env、environment、approvedShell 均会被拒绝。
- 桌面和已有权限的 plugin:automations 调用 homecli.sessions.launch 启动普通 shell 时实际使用该服务，继续返回原有会话视图。自动化的无变量分支继续经过 Dispatcher 的权限检查。工作区分栏和 Web 会话沿用同一 SessionsService，并保有布局意图与 Web 创建者归属回调。CLI 与 MCP 仍经过原有能力开放、Space 修订和进程代次检查。
- 普通命令将平台 shell 和命令参数直接给 HC。交互式启动未选 shell 时采用 HC 默认值，显式选择的 shell 以独立程序启动。沿用已有启动回执、并发归并、Core 身份、Vault / Space 与进程绑定，普通服务未增加第二套进程管理。

## 验证

两份测试均用 /tmp/huhu-seven-run 12 单文件串行运行。最终结果 81 项通过，零跳过。

| 单文件 | 通过 | 直接证据 |
| --- | ---: | --- |
| plugins/homecli/test/sessions.test.ts | 67 | 指定 HUHU_HOMECLI_HC_BIN=/home/wta/.local/bin/hc，真实私有 HC 在独立套接字启动 shell。按标签核对地址，断开客户端并重建 SessionsService，重读普通输出、重放取得原 ID，再结束进程并确认私有实例停止。其他用例覆盖直接 argv/cwd、并发只启动一次、异意图、越界目录、错误工作区版本、拒绝环境参数和 PID 变化后拒读。 |
| plugins/homecli/test/tool-exposure.test.ts | 14 | Engine 分别经桌面和获授权的自动化调用启动及重放，用 HC RPC 夹具核对两个独立进程。CLI 和 HTTP MCP 已开放输出能力时仍须提交 Space 和 generation；缺少绑定、错误 Space 或旧代次均拒绝，只有有效读取抵达 terminal.read。 |

git diff --cached --check 通过。测试进程已退出，本执行者没有运行或排队的验证。

## 尚未验证或交付

真实 HC 回归在 Linux 运行。Windows 默认命令映射经单测核对；Windows、macOS 实机、全量类型检查、构建、打包、形式化检查与 E2E 未运行。实际 Engine 进程重启和已安装应用验收留给 Lead。

受保护启动仍有实际消费者，沿用现有授权、helper 与输出保护。新服务仅交付无凭据的普通路径。带受保护凭据的统一启动、原生 PTY / helper 移除与跨插件迁移仍未完成，不能据此放行整票或依赖完整迁移的打包清理。

Lead 已按双方合并提交核对局部公开接口与测试，普通本机终端进入集成历史。#28 01 受保护路径继续保留未完成。

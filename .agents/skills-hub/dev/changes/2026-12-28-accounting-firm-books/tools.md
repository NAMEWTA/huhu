# 工具插件与 DeepSeek

2026-12-29 · [使用说明](../../../../../docs/workbench.md#用-deepseek-识别文字和搜索网页) · [原型演练](fixtures/tools-walkthrough.md) · [任务 09](tasks/09-tools-plugin.md)

## 本次范围

插件 ID 为 `tools`，界面标题为 **工具**。新资料库默认关闭。在插件中心启用后，工作台才有入口。页面按需加载。输入 API Key 供本页的 OCR 和 WebSearch 共用，关闭标签、断开工作台会话或主动清除后需要重新输入。当前没有连接历史、配额管理或持久密钥配置。密钥不作为查询参数，也不进入插件偏好。

用户只在工具页提交内容。账务、知识库、自动化均不引用服务。没有通用转发、可配置主机、MCP 工具或外部命令。工作台请求仍经 HUHU 的已认证引擎通道传递。Web 页面只在可信上下文中允许输入。使用远端工作台时，文件、查询和密钥均经过当前引擎所在主机。

## 接入和复用

| 位置 | 行为 |
| --- | --- |
| [清单](../../../../../plugins/tools/huhu-plugin.json)、[内置元数据](../../../../../packages/contracts/src/builtin-plugin-meta.ts) | 管理插件启停、名称及生命周期。复用既有 [Engine 注册表](../../../../../apps/engine/src/builtin-engine-registry.ts) 与 [工作台注册表](../../../../../packages/workbench-app/src/builtin-ui-registry.ts)。 |
| [工作台组件](../../../../../plugins/tools/src/ui/index.tsx) | 复用 PageHead、Segmented、Select、ChoiceSwitch 与按钮反馈。用 [EngineClient](../../../../../packages/workbench/src/engine-client/client.ts) 发请求。复制、桌面保存和打开链接经宿主操作。 |
| [请求定义](../../../../../plugins/tools/src/engine/descriptors.ts)、[引擎绑定](../../../../../plugins/tools/src/engine/index.ts) | 四个内部处理函数支持两项工具。只接受直接工作台身份，拒绝转调。均禁用外部开放，处理函数负责临时操作防重，避免在通用回执中保存结果。 |
| [暂存](../../../../../plugins/tools/src/engine/uploads.ts)、[协议](../../../../../plugins/tools/src/engine/deepseek.ts) | 引擎内存暂存，固定 HTTPS 地址，拒绝跟随重定向。校验响应后返回必要字段。向用户显示本地错误提示，避免回显供应商原始错误。 |

HUHU 原有 [账本附件](../../../../../plugins/ledger/src/ui/primitives.tsx) 有 FileReader 读取示例，[MCP 页面](../../../../../plugins/mcp/src/ui/McpSection.tsx) 有插件面板、分段和复制控件。现有浏览器数据包和邮件附件有各自的文件用途与落盘行为，本次不借用其许可。现有实现与本地参考项目没有找到两个 DeepSeek 工具的直接适配器。复用已有 Zod、原生 Fetch、FormData 与 AbortSignal，没有增加第三方 SDK。

## OCR

参阅 [DeepSeek OCR](https://api-docs.deepseek.com/guides/ocr/)。用户可选 PDF、DOC、DOCX、PPT、PPTX、PNG、JPEG、WebP、GIF、BMP、TIFF。选择时校验扩展名及大小，文件内容可否识别由服务端判断。超过 100 MiB 在本地拒绝，超过 1,000 页由服务端拒绝。

1. 选择文件仅更新本地界面。按 **上传并识别** 后，工作台以 3 MiB 原始分块调用 `tools.ocr.stage`，编码后仍在 [8 MiB 请求体限制](../../../../../packages/kernel/src/server/ingress.ts)内。句柄按调用者、主体、随机 ID 隔离。核对偏移、总大小与尾块。单个插件实例待处理文件最多四份，合计 100 MiB。
2. `tools.ocr.recognize` 消费完整句柄一次。引擎以 Bearer 鉴权向 `POST https://api.deepseek.com/v1/tools/ocr` 提交文件名、文件数据及 `purpose`。正文为 multipart。文字识别对应 `text_recognition`，版面识别对应 `rich_layout_recognition`。
3. 跳过前导空白，先检查响应中的错误对象，再核对模式、页数和连续的页索引。页面保留原始文字与位置标记。`length` 单独提示截断。可查看上一页、下一页，按页选择，复制本页或全文，导出 TXT。
4. 中断时调用 `tools.ocr.discard` 清除未消费片段，失联后两分钟到期。关闭插件时清空暂存并结束本地等待。上传后中断仍可能计费。引擎等待上限 185 秒，为服务端 180 秒处理窗口预留响应时间。

## WebSearch

参阅 [DeepSeek 搜索](https://api-docs.deepseek.com/zh-cn/guides/search/)。本次限网页文本搜索。`tools.webSearch.query` 调用 `POST https://api.deepseek.com/v1/tools/search`。除鉴权外，JSON 仅包含 `type: "text"`、原样查询词、条数和 `need_content`。不主动发送 IP、地域、原始问题或账务上下文。

查询限 1 到 10,000 个 Unicode 字符。条数 1 到 50，默认 10。默认只看摘要，用户可勾选获取正文。空数组表示无匹配。按原顺序显示站名、域名、日期、摘要及可用正文。不会加载站点图标或解释返回的 HTML。用户主动打开来源时只接受不含凭据的 HTTP(S) 链接。

## 失败与重试

同一插件实例同时只执行一项远端请求，30 分钟内拒绝相同操作标识的重复提交。操作标识限当前进程，不构成持久回执。工具不自动重试，也没有伪造的供应商查询或退款功能。断开、超时或收到不完整响应时，应先人工核对用量。只有用户决定再次发起时才产生新请求。密钥无效、余额不足、限流、带密码文档等分别提示。

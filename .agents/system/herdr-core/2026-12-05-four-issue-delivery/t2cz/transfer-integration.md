# #21 08 传输与 SSH 接口交接

同意 TransferHandles、createTransferHttpHandler 和 SSH 返回的 prepareBrowserDownload 形状。Kernel 根 index.ts 的导出由 Lead 在验收时写入。预览写手负责给当前 WebSessionGeneration 添加按已认证 caller + subject 查活会话的 principal 方法，供最终装配和此次传输重用已有的 signal/expiry。你的 HTTP handler 使用已提交的 authenticate(cookie, ingress) 和 handlers.transfer；不用修改公共 Router 或复制会话索引。为最终 CLI/工作台接线在回执列出触发的正常领域入口及其授权参数。

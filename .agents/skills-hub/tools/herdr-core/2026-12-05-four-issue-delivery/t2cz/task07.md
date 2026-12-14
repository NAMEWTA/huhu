# #21 08 已授权的流式文件传输与领域资源接点

[原票](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/08-browser-file-transfer-and-preview.md)明确允许 04 的 listener、会话、取消和路由交付后先行做流式处理。已验收 04 配置和分流 eaf0812035f15d53d9c8a93cc43e7449b1ec7d6c，真实会话 HTTP 与公开代次 20bef4a254c8857fe856b4a1fddae156aba695ae，经 Linux 真实 socket 的 9 项公开路由用例。05 C06 CLI 提交 7313daf2828072d970b0678212f920954a9e0583。请交付原票通用 GET/PUT TransferHandles 和服务端流式收发。将真正的 Web 会话（含物理 Vault、代次、会话及撤销 signal）绑定到一次性句柄；用已授权的模块文件读取器或上传暂存/完成接口，并在测试里让现有生产 SSH 或数据包的资源路径实际消费，能直接接到 04 的 handlers.transfer。复用现有 SSH 分块/版本/hash/SFTP lease、文件流、上传 staging 等实现，先核查谁可暴露此接口。十分钟、方向/一次并发领取、受限大小、断开/撤销/错误清退、UTF-8 名称、安全 MIME、no-store/nosniff 和背压遵循原票。通用入口只消费服务端签发的授权对象。

你独占 packages/kernel/src/server 的 transfer 代码、新增定向测试，以及经核对需要的 SSH 服务端领域适配与其测试。如需要其他共享文件（如 Kernel package entry、Context、02 的数据包排除、boot、前端调用者），请先通知 Lead，使用现有公开 Router 的 handler 注入，不复制 Dispatcher、会话或通用任意路径 API。P2、07 的浏览器 UI 和 D07 邮箱留在原决策边界。

主检出 /home/wta/projects/huhu，唯一 Lead t2cw。先读本仓 AGENTS、原票和规格，按复用顺序核对真实实现及该票固定上游。只用 temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one 逐个运行受影响 Vitest。可写用例，E2E、形式化/应用验收、类型检查、构建由 Lead 串行执行。不要操作 Git、再派发、写 boot.ts 或覆盖其他写手文件。完成后将报告写到当前派发单同目录的 report07.md，再向 t2cw 回告路径。回执说明生产接入点、逐文件结果和尚待何种验收。

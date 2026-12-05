# #21 08 预览接口交接

采用你回报的 Vault 共享实现、Kernel PublicHtmlPreviews 与 NotesOptions.preview。授权你独占 packages/vault/src/index.ts 的预览导出、Kernel server/web-sessions.ts 的按 caller + subject 精确查询、公开 Router/Ingress 的预览分支以及相应测试。本批次其他写手不改这些文件。Kernel src/index.ts 新导出由 Lead 在接收时一并加入。

会话查询仅供已认证的内部业务调用使用，返回当前代次的真实活会话；以所授主体及 session signal、期限约束 grant，不让请求体提供 caller/subject。使用每个 Key 已分组的索引或已有查询，保留严格到期语义。HTTP 入口保持 Host/代理校验，只有已识别的预览 GET/HEAD，且确有 opaque 子资源的实际需求时，才对精确的 Origin: null 使用该路径特例。其他来源、路由和方法沿用现行策略。每个资源请求仍验证 nonce、租期、知识路径及已保存版本。输入只授该保存版本可用的已授权资源，不把整个 Vault 当作一份预览 grant。请列出供真实浏览器取证的入口和场景。

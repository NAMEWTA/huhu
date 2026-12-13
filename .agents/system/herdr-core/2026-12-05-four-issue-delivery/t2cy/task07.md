# #21 08 已保存 HTML 预览的共享守卫与公开预览服务

[原票](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/08-browser-file-transfer-and-preview.md)明确预览协议及其他后端可先行。真实公开端点/来源 eaf0812035f15d53d9c8a93cc43e7449b1ec7d6c 与匹配会话/取消 20bef4a254c8857fe856b4a1fddae156aba695ae 已验收、9 项实际公开路由通过。请交付 08 服务器端「保存版本 HTML 预览」及 notes.preview.grant 的真实领域接口，沿用 apps/desktop/src/main/preview-protocol.ts 的纯路径、MIME、CSP 逻辑，同步切换 Electron 真实调用方，保持 Electron 原协议既有语义。Vault/KnowledgeAccess 所授路径逐资源核对版本、会话期限与撤销，128 位 nonce、GET/HEAD、限制知识目录、受控相对资源、direct open 也用 opaque sandbox CSP。按设计区分业务登录和无父页凭据传递的预览子资源。用真实临时 Vault 的代码/图片和当前 public Router.handlers.preview 验证正常入口、权限变化与过期。复用项目内已承载预览的低层包；不得依赖 Desktop 的 Electron 实现或复制第二份路径守卫。一并指出 Lead 可在 Linux 浏览器实走的入口。

独占预览相关共享实现、Desktop 主进程既有预览协议调用方、Notes engine 对应能力/测试、公开预览 handler 及测试。其他人同时处理 transfer、PluginManager；共享 Kernel index.ts、boot.ts、全局 Context、共享 router 由 Lead 协调。先回告需要的接线形状与实际模块位置。不要触碰待 P2 的界面或 Mail D07。

主检出 /home/wta/projects/huhu，唯一 Lead t2cw。先读本仓 AGENTS、原票和规格，按复用顺序核对真实实现及该票固定上游。只用 temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one 逐个运行受影响 Vitest。可写用例，E2E、形式化/应用验收、类型检查、构建由 Lead 串行执行。不要操作 Git、再派发、写 boot.ts 或覆盖其他写手文件。完成后将报告写到当前派发单同目录的 report07.md，再向 t2cw 回告路径。回执说明生产接入点、逐文件结果和尚待何种验收。

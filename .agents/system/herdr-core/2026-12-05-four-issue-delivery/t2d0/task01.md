# #21 07 普通 HTTP 上的业务 UUID

Lead t2cw，执行终端 t2d0，共享检出 /home/wta/projects/huhu。依据 [07 实施票](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/07-http-lan-browser-capabilities.md) 第一项。已交付的 LAN 监听与协议为 dc37cbee、eaf08120、20bef4a2；当前基线 d1d69497。固定收支与 SSH 的业务 UUID 回调与 Host 设置和手机新布局可独立处理。

请沿用已有 createRequestId、createPlanIntentId 的能力，按规格提供 @huhu/workbench 的 randomUuidV4。保全普通 createRequestId 已有返回语义，迁清所有使用旧领域专用 UUID 生成函数的生产调用和测试，不留旧兼容导出。普通 HTTP 用 getRandomValues，按 RFC 9562 保留 122 个随机位与标准变体，安全上下文沿用原生方法。把 Recurring 三处、QuickConnectionDialog、SshModule、TerminalHighlightSettings、SshTerminalWindow、WorkspaceRunView 五处实际回调统一切换。核对引用及测试，使原工作台、账本和 SSH 的正常调用入口直接消费共享函数。保留 UI、已有宿主限制、草稿、普通请求 id 及手工复制行为。不要改有其他票主人的 boot、设置布局或安装配置。

按项目要求读取并执行 zh-modern-web-guidance 的 search/retrieve；Lead 本轮的结果在 temp/dev/2026-12-05-program-issues-21-24-25/runs/lan-uuid-web-guidance.log，可复用。用现有作用域合适的测试核对原生/非安全分支和不同变体字节；先通过受影响的测试记录失败或已有真实证据。测试只通过同目录 unit-one 一次一个 Vitest 文件。本机每次结果（命令、数量、覆盖、未运行）写入同目录 report01.md。Lead 负责真实浏览器、类型检查与构建。仅改本项产品和定向回归文件，不自行提交、另开 worktree 或分派。完成后 hc 仅向 t2cw 交回回执路径。

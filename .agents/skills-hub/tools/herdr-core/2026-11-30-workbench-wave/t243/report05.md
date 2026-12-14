# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t243
- task — task05.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t243/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t243/report05.md
- 业务验收报告 — [#20 09](/home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/evidences/09-client-journey.md)、[#20 04](/home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/evidences/04-password-route.md)、[#20 02](/home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/evidences/02-independent-runtime.md)
- 执行结果 — done

## 成果与运行指针

- `61a1439e8731543b79499a358470d2e31db323d5` 修复快连认证状态刷新竞态，更新主机编辑和 SSH 设置 Playwright 回归用例。
- `92bc2fd9fefd7c67232e2da52793a56a3445ffb0` 追加 02 和 04 的实施记录。
- `16552abf2969e3378ae64bc333387f2c08a2b26f` 实现 #20 09 的 CLI、MCP 和获邀 Web 旅程，补获邀 Web 下载进度、取消与整笔 SFTP 通道复用。
- `bcac76c04f70f3285f3004074c4fb9214fe0ff11` 追加 09 的实施记录。
- 实施基线 `1e7583f1d0823d57d91c567b7c7699a62fd33977` 含 08 管理授权。首次合并因共享检出有在途改动中止，t244 合并 main 后接续。

### 改动与结果

- CLI 通过当前 Vault 或受信任的显式回环隧道调用同一 Engine。文件由客户端进程以不超过 256 KiB 的分块读取或写入，上传意图绑定全文件 SHA-256 及原 FileSession。CLI 核对远端分块修订，先暂存再发布客户端文件。
- 真实 MCP SDK 的工具输入 Schema 现在保留原联合条件和协议所需的根对象类型。TypeScript 客户端通过 Streamable HTTP 发现能力，使用原主体和文件会话完成有界上传、下载及回执核对。
- 外部临时快连使用原 SSH 管理器。状态、指纹、认证回答、终端读写和清理绑定到原主体及临时 ID。密码和输入意图仅在内存持有，临时终端最长五分钟，结束后拒绝短期内迟到的同 ID 启动。
- 08 的管理范围可让 CLI/MCP 创建四跳主机和规则、修改端点及使用授权固定监听。原连接、路由修订及隧道规则版本分别核对。当前授权撤销可收回授权固定监听，保护同一策略中的 SSH 主机与知识组。
- 获邀 Web 复用主机编辑器、远端终端和 SFTP 会话，可以创建密码主机并选直接跳板，在转发界面看到 Engine 绑定。桌面宿主负责本机路径和身份文件，Web 写入时使用客户端 File。
- 复核第二轮审查的 Web 下载项。整笔下载使用一个固定 FileSession、transferId 和 SFTP 通道。浏览器按已写入或已缓冲的字节显示进度，切回文件面板能继续取消。取消会中止请求、关通道、释放原下载租约并丢弃客户端暂存。
- CLI 与 MCP 各跑通 A → B → C → D、终端、Exec、双向文件、四类隧道与撤权回收固定监听。两个客户端共用 Engine 能力与授权。
- 获邀 Web 的 Engine 夹具证实 300 KiB 文件跨两页只打开并关闭一个 SFTP 通道。第二笔取消后关闭通道，原传输续读被拒绝。

### 已验证

在 Linux 使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1`，逐文件和逐包串行执行。定向单测共 8 个通过。

- `pnpm exec vitest run plugins/ssh/test/host-auth.engine.test.ts -t 'protected credential failure|blank password'`，2 通过。[regression-quick-final.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/regression-quick-final.log)
- `pnpm exec vitest run apps/cli/test/ssh-client-journey.test.ts`，2 通过。[external-journey-final.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/external-journey-final.log)
- `pnpm exec vitest run apps/cli/test/ssh-client-files.test.ts`，1 通过。[file-client-current.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/file-client-current.log)
- `pnpm exec vitest run plugins/ssh/test/web-journey.engine.test.ts`，1 通过。[web-download-review.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/web-download-review.log)
- `pnpm exec vitest run plugins/ssh/test/public-resources.engine.test.ts -t 'owns fixed, dynamic and acknowledged remote forwards'`，2 通过。[owned-forwarding-regression.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/owned-forwarding-regression.log)
- `pnpm --filter @huhu/plugin-ssh run typecheck`，0 错误。[ssh-review-typecheck.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/ssh-review-typecheck.log)
- `pnpm --filter @huhu/cli run typecheck`，0 错误。[cli-post-review-typecheck.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/cli-post-review-typecheck.log)
- `pnpm --filter @huhu/kernel run typecheck`，0 错误。[kernel-typecheck.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/kernel-typecheck.log)
- `pnpm --filter @huhu/plugin-agent-guide run typecheck`，0 错误。[guide-typecheck.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/guide-typecheck.log)

### 由 Lead 运行的 Playwright 用例

- `tests/e2e/ssh/host-records.spec.ts`
  - SSH 保存版本、保持编辑失败草稿、复制与显式修改认证补丁
- `tests/e2e/ssh/trust.spec.ts`
  - A03 快连空密码在核对指纹后询问，结束时回收临时终端及连接
- `tests/e2e/ssh/settings.spec.ts`
  - H10.2 文件表列宽可拖动、键盘调整、重载并恢复，SSH 设置应用到运行视图
- `tests/e2e/ssh/invited-journey.spec.ts`
  - B02 F06 F08 获邀 Web 从空配置连接四跳，核对冲突和客户端文件边界
- `tests/e2e/ssh/client-files.spec.ts`
  - D01 D04 D05 Web 从客户端分块上传和下载，保留同名远端原件
- `tests/e2e/ssh/entry-parity.spec.ts`
  - CLI manages SSH authentication, transfers and versioned route edits
  - HTTP MCP manages SSH authentication, transfers and versioned route edits
- `tests/e2e/ssh/owned.spec.ts`
  - CLI isolates SSH terminals, files, imports and forwarded listeners
  - HTTP MCP isolates SSH terminals, files, imports and forwarded listeners

### 未验证

- 实际浏览器交互、系统保存选择器和视觉验收。Playwright 用例已更新并交 Lead 运行。
- 未验证（用户自测）Windows、macOS、真实 SSH 主机和密钥、真实远程机器、分离的物理文件系统及发布打包。Linux 客户端与 Engine 使用同一宿主上的独立目录，并通过真实 HTTP 连接。

## 阻碍与接续

无。

## Lead 验收

清单：t243 task05.md → done（派发层面）。E2E 由 Lead 运行。后续：task06.md（#20 10 准备）。

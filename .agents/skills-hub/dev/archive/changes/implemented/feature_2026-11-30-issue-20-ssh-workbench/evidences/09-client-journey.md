# 09 从 CLI、MCP 与获邀 Web 完成一条 SSH 主流程验收

**未验证。** 本轮交付为文档。后续按票中列出的动作记录候选版本、输入、实测结果和未覆盖环境。[实施票](../tasks/09-client-journey.md)

## 实施记录

**实施完成，待 Lead 验收。**

- 实施提交 `16552abf2969e3378ae64bc333387f2c08a2b26f`，基于已合入 #20 08 的 `1e7583f1`。
- CLI 通过当前 Vault 或受信任的显式回环隧道调用同一 Engine。文件由客户端进程以不超过 256 KiB 的分块读取或写入，上传意图绑定全文件 SHA-256 及原 FileSession。CLI 核对远端分块修订，先暂存再发布客户端文件。
- 真实 MCP SDK 的工具输入 Schema 现在保留原联合条件和协议所需的根对象类型。TypeScript 客户端通过 Streamable HTTP 发现能力，使用原主体和文件会话完成有界上传、下载及回执核对。
- 外部临时快连使用原 SSH 管理器。状态、指纹、认证回答、终端读写和清理绑定到原主体及临时 ID。密码和输入意图仅在内存持有，临时终端最长五分钟，结束后拒绝短期内迟到的同 ID 启动。
- 08 的管理范围可让 CLI/MCP 创建四跳主机和规则、修改端点及使用授权固定监听。原连接、路由修订及隧道规则版本分别核对。当前授权撤销可收回授权固定监听，保护同一策略中的 SSH 主机与知识组。
- 获邀 Web 复用主机编辑器、远端终端和 SFTP 会话，可以创建密码主机并选直接跳板，在转发界面看到 Engine 绑定。桌面宿主负责本机路径和身份文件，Web 写入时使用客户端 File。
- 复核第二轮审查的 Web 下载项。整笔下载使用一个固定 FileSession、transferId 和 SFTP 通道。浏览器按已写入或已缓冲的字节显示进度，切回文件面板能继续取消。取消会中止请求、关通道、释放原下载租约并丢弃客户端暂存。

### 复用与来源

- 沿用 `SshManager`、已授权主体的 SSH 执行端口、FileSessions 及 06 的分块发布。浏览器续读复用同一 SFTP 通道和逐页修订校验。[R09 WebSSH2](https://github.com/billchurch/webssh2/blob/8dfb4fa5cd78d8cfaa989baaf9d13de8ba2d1393/app/services/sftp/sftp-session.ts)
- 真实 MCP SDK 发现工具时核对根对象类型，联合字段和 Dispatch 校验继续生效。[MCP 工具输入规范](https://blog.modelcontextprotocol.io/posts/2026-07-28-release-candidate/#full-json-schema-2020-12-for-tools)
- Web 下载修订对应第二轮审查 P2。审查所见代码为整笔下载复制一个 FileSession，各页生成不同的传输 ID，并各自打开 SFTP 通道。[第二轮审查](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/review/t245-review02.md)

### Linux 验证

统一使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1` 前缀，逐文件和逐包串行执行。

- `pnpm exec vitest run plugins/ssh/test/host-auth.engine.test.ts -t 'protected credential failure|blank password'`，2 通过。[regression-quick-final.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/regression-quick-final.log)
- `pnpm exec vitest run apps/cli/test/ssh-client-journey.test.ts`，2 通过。[external-journey-final.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/external-journey-final.log)
- `pnpm exec vitest run apps/cli/test/ssh-client-files.test.ts`，1 通过。[file-client-current.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/file-client-current.log)
- `pnpm exec vitest run plugins/ssh/test/web-journey.engine.test.ts`，1 通过。[web-download-review.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/web-download-review.log)
- `pnpm exec vitest run plugins/ssh/test/public-resources.engine.test.ts -t 'owns fixed, dynamic and acknowledged remote forwards'`，2 通过。[owned-forwarding-regression.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/owned-forwarding-regression.log)
- `pnpm --filter @huhu/plugin-ssh run typecheck`，0 错误。[ssh-review-typecheck.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/ssh-review-typecheck.log)
- `pnpm --filter @huhu/cli run typecheck`，0 错误。[cli-post-review-typecheck.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/cli-post-review-typecheck.log)
- `pnpm --filter @huhu/kernel run typecheck`，0 错误。[kernel-typecheck.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/kernel-typecheck.log)
- `pnpm --filter @huhu/plugin-agent-guide run typecheck`，0 错误。[guide-typecheck.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/guide-typecheck.log)

- CLI 和 MCP 各从空配置建立 A → B → C → D，使用对应账号和密码，临时连接验证原主体、旧 ID 拒绝、一次性指纹信任和终端回显。公开 Shell、Exec、文件与四类转发实际交换数据。撤销配置管理授权后固定监听回收，SSH 使用组与已保存知识组继续存在。
- 独立 CLI 子进程从客户端目录双向传输 2 MiB 加 11 字节，真实 MCP SDK 逐块核对同一内容。试验包含重复块、源尾部变更、撤销上传和其他主体的对象访问。Engine 本机路径请求使用测试 Vault 中的合成文件名，Engine 拒绝该请求，未创建文件。
- 获邀 Web 的 HTTP 与 WebSocket 验证四跳、版本冲突、终端、SFTP 与监听。300 KiB 下载跨两页只打开并关闭一个 SFTP 通道，取消另一次下载后收回通道并拒绝原续读。
- MCP SDK 的 JSON Schema 校验器在日志提示未知的 `base64` 格式。Engine 校验编码，测试逐页核对 SHA-256。

### Lead 运行的 Playwright 用例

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

### 未验证项

- Linux 测试将 CLI 客户端工作目录与 Engine Vault 分开，调用走实际 HTTP。两者在同一宿主与文件系统卷，物理跨机文件系统与真实拷贝由用户自测。
- 未验证（用户自测）Windows、macOS、真实 SSH、真实密钥、真实远程机器和发布打包。Windows/macOS 的客户端文件选择器及浏览器的原生保存选择器未实测。
- Playwright 与同状态的交互或截图由 Lead 验收。文件取消的浏览器用例包含切回原文件面板、取消和无下载发布。

### Modern Web Guidance

- 我为整笔浏览器下载使用具名原生进度条，按已收到并写入或缓存的字节更新。依据 progress 指南的 “Use a native <progress> element”。

### 第三轮审查复核（task07）

实施提交 `acb06e3b6082a592c798a3d13bc5af8d9c6c8c60`。Engine 在 EOF 页独立顺序重读远端文件，返回 `fileSha256`，同时保留各页修订、偏移与块摘要。获邀 Web 的 Engine 和浏览器分别以增量 SHA-256 核对交付的整笔字节。CLI 在本机暂存并核对后才发布，MCP 客户端也可用 EOF 页的独立摘要核对组装结果。文件大小、权限和秒级时间戳相同的在途改写会产生摘要冲突，CLI 原目标保留。

CLI 下载命令在本次操作内接收 SIGINT。取消会中止 HTTP 读取，关闭本机文件描述符并在退出前同步移除专用暂存目录。Linux 真子进程在第二页挂起时收到 SIGINT，返回 130，原目标及目录列表通过核对。

Linux 验证逐项持共享锁，使用 Node 24.22.1。

- `pnpm exec vitest run apps/cli/test/ssh-client-files.test.ts`，2 通过。[review03-cli-final.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/review03-cli-final.log)
- `pnpm exec vitest run plugins/ssh/test/web-journey.engine.test.ts`，1 通过。[review03-web-verified.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/review03-web-verified.log)
- `pnpm exec vitest run plugins/ssh/test/public-resources.engine.test.ts -t 'binds byte transfers to owned SFTP sessions'`，2 通过。[review03-owned-downloads.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/review03-owned-downloads.log)
- `pnpm --filter @huhu/plugin-ssh run typecheck`，0 错误。[review03-ssh-typecheck.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/review03-ssh-typecheck.log)
- `pnpm --filter @huhu/cli run typecheck`，0 错误。[review03-cli-typecheck.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/review03-cli-typecheck.log)

修复前的真实 CLI 发布了同大小换版本后的拼接字节，并在 SIGINT 后留下暂存目录。Web 原 EOF 页缺少独立摘要。[review03-cli-regression-before.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/review03-cli-regression-before.log) · [review03-web-red.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/09-client-journey/review03-web-red.log)

Lead 运行 `tests/e2e/ssh/client-files.spec.ts` 的「D01 D04 D05 Web 从客户端分块上传和下载，保留同名远端原件」。用例追加同大小、同修改时间的切页改写，检查摘要冲突和浏览器无文件发布。`tests/e2e/ssh/entry-parity.spec.ts` 与 `tests/e2e/ssh/owned.spec.ts` 的 CLI/HTTP MCP 用例继续用于同一候选复验。

真实 SSH、真实密钥、异机文件系统、Windows/macOS 和发布包为未验证（用户自测）。Linux 浏览器和系统保存选择器待 Lead 复验。

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：`apps/cli/test/ssh-client-journey.test.ts`、`web-journey.engine.test.ts` 在全量 Vitest（`c12-vitest.log`）通过；`tests/e2e/ssh/entry-parity.spec.ts`、`tests/e2e/ssh/invited-journey.spec.ts`、`tests/e2e/ssh/owned.spec.ts`、`tests/e2e/ssh/import.spec.ts`（`c2-e2e-ssh-1.log`、`c3-e2e-rest.log`）均通过。真实 SSH 主机、真实密钥与异机文件系统为未验证（用户自测）。

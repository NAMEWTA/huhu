# 06 把客户端文件可靠传到绑定的 SFTP 目标验收

**未验证。** 本轮交付为文档。后续按票中列出的动作记录候选版本、输入、实测结果和未覆盖环境。[实施票](../tasks/06-file-transfers.md)

## 实施记录

**实施完成，待 Lead 验收。**

- 实施提交 `37c08fc40e972c0bcb9279695647dffdf83f16d3`。
- 新增客户端上传 start、chunk、complete、cancel，绑定主体、FileSession、原连接和目标版本。单文件上限 4 GiB、块上限 256 KiB，检查块偏移、块摘要和整文件摘要。相同块可重放，乱序与内容变化被拒绝。核对远端暂存摘要后提交，发布回执丢失时保留结果待核实。
- 获邀 Web 从浏览器选文件，下载核对块 SHA-256 和远端修订。支持保存选择器时流式写入客户端文件，其他浏览器用最多 32 MiB 的下载回退。Engine 本机路径只由桌面入口使用，外部客户端走有界块。
- 浏览器同名操作可只应用当前文件，或应用本批次的后续同名项。每个覆盖目标仍单独检查版本。
- 文件传输和浏览器上传可以保留两者，原目标和同名兄弟保持原内容。远端文本冲突继续保留草稿，并说明 SFTP 预检到改名之间的竞争窗口。普通文件、递归批次和符号链接限制沿用已有 FileSessions 与 Transfers。

### 复用与来源

[R06 Termix 同名冲突](https://github.com/Termix-SSH/Plugin-File-Manager/blob/5ce2d165cf0b80b85b1b7cbf26c8e26d01447acf/src/frontend/components/NameConflictDialog.tsx) · [R08 Electerm 双栏 SFTP](https://github.com/electerm/electerm/blob/d08c116248b744b77310d874240edb18505a9bd6/src/client/components/sftp/sftp-entry.jsx) · [R09 WebSSH2 SFTP 会话](https://github.com/billchurch/webssh2/blob/8dfb4fa5cd78d8cfaa989baaf9d13de8ba2d1393/app/services/sftp/sftp-session.ts) · [R10 Netcatty 文件侧栏](https://github.com/netcatty/Netcatty/blob/4b05b03776f6506a86ca766062dc04f702e752f3/components/SftpSidePanel.tsx) · [Chrome 文件保存与用户手势](https://developer.chrome.com/docs/capabilities/web-apis/file-system-access)

### Linux 定向验证

下列命令使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1` 前缀，按文件或包串行执行。

- `pnpm exec vitest run plugins/ssh/test/sftp.test.ts`，14 通过。[06-sftp.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/06-sftp.log)
- `pnpm exec vitest run plugins/ssh/test/transfer-publication.test.ts`，13 通过。[06-publication-final.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/06-publication-final.log)
- `pnpm exec vitest run plugins/ssh/test/public-resources.engine.test.ts -t 'client SSH upload|binds byte transfers'`，3 通过。[06-client-download.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/06-client-download.log)
- `pnpm --filter @huhu/plugin-ssh run typecheck`，0 错误。[07-typecheck.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/07-typecheck.log)

### Lead 运行的 Playwright 用例

- `tests/e2e/ssh/client-files.spec.ts`
  - D01 D04 D05 Web 从客户端分块上传和下载，保留同名远端原件
- `tests/e2e/workflows/ssh-workspaces.spec.ts`
  - H6.3 远端编辑保持权限和文本格式，版本冲突保留两份内容
  - H7.2 两个回环端点按前缀续传、暂停和继续，前缀失配保留原目标
  - H7.1–2 批量目录逐项确认，拖放保留内容并阻止链接逃逸

### 未验证项

- Lead 的桌面及获邀 Web E2E、实际不支持 SFTP 的服务器行为与跨客户端设备文件系统，待验收。CLI/MCP 真实大文件组合归 09。4 GiB 是协议上限，本轮没有发送 4 GiB 的文件。
- 未验证（用户自测）Windows、macOS、真实 SSH 主机、真实密钥、真实远程机器和 release 打包。

### Modern Web Guidance

- 我为浏览器文件选择器关联可见标签和控件 ID。依据 forms 指南的 “Connect Labels Programmatically”。
- 我用带可访问名称的原生进度控件呈现逐块上传。依据 progress 指南的 “Use a native <progress> element”。

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：`sftp.test.ts`、`transfer-publication.test.ts`、`file-properties.engine.test.ts`、`scp-download.test.ts`、`apps/cli/test/ssh-client-files.test.ts` 在全量 Vitest（`c12-vitest.log`）通过；`tests/e2e/ssh/client-files.spec.ts`、`tests/e2e/ssh/file-properties.spec.ts`（`c2-e2e-ssh-1.log`）与 `tests/e2e/workflows/ssh-workspaces.spec.ts`（`c2-e2e-workflows-2.log`）通过。真实远端 SFTP/SCP/sudo 与 GiB 大文件实测为未验证（用户自测）。

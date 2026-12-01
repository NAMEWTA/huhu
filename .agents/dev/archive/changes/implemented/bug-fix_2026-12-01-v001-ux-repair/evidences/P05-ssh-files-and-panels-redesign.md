# P05 SSH 文件面板与相邻五个面板 — 验收证据

- **结论**：Linux 整合候选 `main@10e28897` 验证通过；真实 SSH 主机与密钥留给用户实机自测。
- **实施提交**：`e7e8c972`（合并 `e4cde926`）、`1646a500`、`da0ac341`（合并 `e1da6fd4`）、`fce20969`（合并 `5eaadefc`）、`f4a3b0fc`、`10e28897`。

## 实测结果（`main@10e28897`）

| 验证项 | 命令与范围 | 结果 |
| --- | --- | --- |
| SSH 引擎与面板单测 | 全量 Vitest `NODE_OPTIONS="--no-webstorage" pnpm test`（覆盖 `plugins/ssh/test/{attached-files,connection-drawer,file-batch-pointer,files-panel,floating-menu,file-history,workspace-device-layout,archives,manager,workbench-baseline}.test.*` 等） | 全部通过；验证附着文件会话跨分栏切换绑定与防竞态 `shellId` 核验、Popover 及非 Popover 回退菜单键盘/焦点关闭、列表选择与全选半选态 |
| SSH 桌面与独立 Web E2E | `tests/e2e/ssh/` + `tests/e2e/workflows/ssh-workspaces.spec.ts`（92/92 全部通过，含 Part 1 84 通过 + `10e28897` 修复后 8/8 全通过）、`tests/e2e/workflows/acceptance.spec.ts`（ACC-SH-04 跳板链防循环、三类认证方式） | 全部通过；验证抽屉 4 页签（文件/隧道/监控/传输）、1280×800 下文件列表高度占比 ≥75%、单行地址栏编辑与 `role="toolbar"`、`⋮ 更多` 三组菜单与归档/后端对话框、MonitorSidebar/TransferCenter/ForwardingPanel 开关/WorkspaceRunView/SshSharedTools 五个相邻面板、H4.3 单终端与整工作区原生换窗回放、H6.4 Bash & Linux Zsh 目录跟随、Web 客户端分块上传下载与四跳受限边界、拒绝主机指纹保持 `role="alert"` |
| 视觉对照（pi） | `v001-ssh-{files-drawer,address,batch,standalone}`、`s20-{drawer-closed,connect-cancel,tunnels,changed-key,settings-keys}`（`pi-reviews-final/final-b4.md`） | 5 PASS、3 P1（均不阻塞）；`s20-settings-keys` 仅单张抓拍时机处于读取态，密钥生成与列表展示已由 `tests/e2e/ssh/remaining.spec.ts:185` 实机 E2E 验证通过 |

## 未验证（用户自测）

- 真实远程 SSH 主机、真实用户私钥 / ssh-agent、真实多跳 OpenSSH 环境下的上传、SFTP/SCP、ZIP 归档与断线恢复。

[对应实施票](../tasks/P05-ssh-files-and-panels-redesign.md)

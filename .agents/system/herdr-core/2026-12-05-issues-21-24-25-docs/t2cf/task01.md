# task01.md Issue #21 漂移对账、全链路源码审计、上游复用核对与需求简报

Lead 发布前填完整，确认各绝对路径在相应执行环境中可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs`
- topic — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md`
- manifest — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/manifest.tsv`
- terminal_address — `t2cf`
- 身份核对 — 主机 `wta-ubuntu`，本机默认 Herdr Core（`hc 0.1.22`），worker 进程 `HC_TERMINAL_ID=t2cf`
- 当前任务 — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cf/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cf/report01.md`
- 业务票据和验收 — 无（当前为文档准备与调查阶段，不预建 `evidences/` 报告）
- Lead 回告方式 — `hc send t2c8 "<回执路径与简短结果>"`
- 工作目录 — `/home/wta/projects/huhu`
- 接续依据 — 无（首次派发）

## 目标与输入

为新建 Change `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/` 完成全面、可核验的源码现状调查（**重点包含 Issue #21 调研基线 `ab05a941` 至当前 `HEAD b391f0a6` 的完整代码漂移对账**）、上游复用台账与需求简报。**本任务仅写文档，严禁修改任何代码、测试、配置或依赖，严禁派发子 Agent，严禁运行构建或测试。**

必读输入：
1. `/home/wta/projects/huhu/AGENTS.md`（重点关注「未发布阶段：不做任何兼容」「Electron 与 Web 前端」「强制执行复用优先原则」）
2. `/home/wta/projects/huhu/.agents/skills/dev-intake/SKILL.md` 及 `assets/brief.md`
3. `/home/wta/projects/huhu/.agents/skills/dev-huhu-mode/SKILL.md`
4. `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/source/issue-21.md`
5. `/home/wta/projects/huhu/.agents/dev/notes/index.md` 及 `context/workbench.md`、`context/design-system.md`、`context/mcp-gateway.md`、`context/agent-launch.md`、`context/ssh.md`

必须实际读取并核实的源码与上游（当前 `main` HEAD 为 `b391f0a6993dc616db1ba985c9532411cac8a6f2`）：
1. **基线漂移专项对账（`ab05a941..b391f0a6`）**：核实自 2026-12-03 以来合入的重大变更对 Issue #21 的具体影响，特别是：
   - Issue #22 T3 设计系统（统一 `<820px` 左侧 `SlideDrawer`、`data-control-toolbar`、`appearance.density` 三档密度、`DataTable`、共享样式层）——哪些 H5 基础能力已落地、哪些仍缺？
   - `homecli` 持久 Space 与工作区视图变更、`tasks` NextTodo 变更、`workbench` 动效与效率变更、`apps/desktop/src/renderer/workbench.tsx` 当前装配清单与构建配置变化。
2. **Engine / Host / MCP / 凭据链路**：`apps/engine/src/main.ts`、`boot.ts`、`local-control.ts`、`mcp-listener.ts`、`module-credential-host.ts`；`apps/desktop/src/main/engine-supervisor.ts`；`packages/kernel/src/server/`（`http-app.ts`、`web-share.ts`、`web-listener.ts`、`web-session-http.ts`、`web-invitations.ts`、`mcp-http.ts`、`capability-http.ts`、`ws-workbench.ts`、`tokens.ts`、ingress/Origin 校验）；`packages/kernel/src/gateway-tokens.ts`、`dispatcher.ts`、`knowledge-access.ts`、`package.json`（确认实际 `@modelcontextprotocol/sdk` 版本与锁文件版本）。
3. **CLI 入口**：`apps/cli/src/main.ts`、`connect.ts` 及现有 `engine` 子命令。
4. **独立 Web 装配与构建闭包**：`apps/desktop/src/renderer/workbench.tsx`、`apps/desktop/src/web/`、`apps/desktop/vite.config.ts`、`apps/desktop/scripts/workbench-vite-options.ts`、`packages/workbench/package.json` 及各插件 `package.json`（核实无环依赖图与静态资源如 PDF CMap/WASM/emoji 打包路径）。
5. **非安全上下文 HTTP LAN 与浏览器能力全仓扫描**：
   - 全仓搜索客户端代码中的 `randomUUID`、`navigator.clipboard`、`showOpenFilePicker`/`showSaveFilePicker`、`!!endpoint.token`（或类似桌面宿主推断）、`window.huhuHost` 直接访问点，核实 Issue #21 §8.4 列出的清单外是否存在新增遗漏！
   - 核实 `packages/workbench/src/state/browser-drafts.ts`、`automation-navigation.ts`、`packages/workbench/src/settings/host.ts`、`StoragePage.tsx`、`VaultPage.tsx`、`plugins/notes/src/ui/viewers/HtmlPreview.tsx`、`plugins/notes/src/ui/attach.ts`、`plugins/mail/src/ui/MailComposer.tsx`、`plugins/ssh/src/ui/ClientFileUpload.tsx`、`client-file-download.ts`、`SshTerminal.tsx`、`QuickConnectionDialog.tsx`、`apps/desktop/src/web/index.html`（CSP）。
   - 核实全部已装配模块的路由/深链现状与 SPA fallback 匹配情况。
6. **跨 Change 耦合点**：核查与 #25（插件默认启停在 Web/H5 `PluginCenterModule`、`contributions.ts` 及公开 `/mcp`、`/api/v1/capabilities` 的一致生效）和 #24（`task-scan-occurrences.ts` / `task-scan-tools.ts` 稳定 web 主体标识、Automations 界面 H5 适配与常驻 Engine 调度）的交叉文件与接口。
7. **上游参考仓库核对**：核查 `temp/sources/deepseek-harness` 与 `temp/sources/magpie`（bare repo 可用 `git -C temp/sources/magpie ...` 只读查看对象/提交）与 Issue #21 引用提交（`841f76d3`、`a8371c0b`）的对应关系与可复用符号。

## 读写范围与产物

- 可读范围 — `/home/wta/projects/huhu` 全仓只读、`/home/wta/projects/huhu/temp/sources/`、`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/`
- 可写业务范围 — 仅允许写入以下三个文件：
  1. `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/research.md`
  2. `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/reuse.md`
  3. `/home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/brief.md`
- 禁止改动 — 任何源代码、测试、配置文件、其他 Change 目录、`source/` 原始快照、`topic.md`、`manifest.tsv`、`task01.md`
- 预期产物 —
  1. `research.md`：`ab05a941..b391f0a6` 漂移清单、逐子系统现状审计、HTTP 非安全上下文全仓扫描表、文件传输/预览/OAuth 审计、模块深链与 H5 差距清单、跨 #25/#24 耦合清单、现有测试基线。
  2. `reuse.md`：复用优先台账（Huhu 现有核心 → `deepseek-harness` → `magpie`，记录实际核验提交、符号、目标落点与明确不照搬的部分）。
  3. `brief.md`：按 `dev-intake/assets/brief.md` 撰写的需求简报。

## 验收与验证

1. 三个文件均已落盘且使用简洁准确的中文，所有仓库路径、符号、依赖版本与扫描结果均来自 `b391f0a6` 实查。
2. `ab05a941..b391f0a6` 的关键漂移（尤其是 T3 设计系统 #22）有明确条目，不把已落地能力误写为缺失，也不遗漏新增文件里的 `randomUUID`/`clipboard` 等问题。
3. 文档内全部相对链接指向真实存在的文件（不对尚未创建的 `spec.md`/`plan.md` 写死链）。
4. `git status` 仅显示允许写入的文件变化，无任何源码改动。

- 运行附件 — 无

## worker 执行约定

1. 读 topic 和 manifest，核对实际 Core、Lead 侧共享根、完整地址与任务文件名。以目标机器及连接上下文核对自身 `HC_TERMINAL_ID`。
2. 先查准确的报告路径。已有身份匹配的终稿则仅回告路径；无终稿时，只有 manifest 当前行匹配且为 `active` 才开始。
3. 一个终端同时执行一项任务。
4. 在给定范围内写产物并核对链接与 `git status`。不改 topic、manifest、task 或其他目录。
5. 先写完整临时稿（如 `report01.md.tmp`）并核对身份，再用不覆盖目标的方式（`ln` + `rm`）发布终稿 `report01.md`。
6. 终稿发布后执行 `hc send t2c8 "已完成 t2cf/task01.md，回执路径：/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cf/report01.md"`，然后等待 Lead 下一步指令。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs
- terminal_address — t2cf
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cf/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cf/report01.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<列出交付文件绝对路径、观察基线 SHA、关键发现摘要（不超过 15 行）。>

## 阻碍与接续

<无阻碍写无；否则给出阻碍与恢复条件。>

## Lead 验收

<worker 留空。>
```

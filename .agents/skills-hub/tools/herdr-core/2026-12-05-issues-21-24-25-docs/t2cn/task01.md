# task01.md Issue #21 接续完成架构方案、正式规格与垂直切片实施计划（全 GPT 额度兜底接任）

Lead 发布前填完整，确认各绝对路径在相应执行环境中可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs`
- topic — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md`
- manifest — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/manifest.tsv`
- terminal_address — `t2cn`
- 身份核对 — 主机 `wta-ubuntu`，本机默认 Herdr Core（`hc 0.1.22`），worker 进程 `HC_TERMINAL_ID=t2cn`
- 当前任务 — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cn/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cn/report01.md`
- 业务票据和验收 — 无（当前为文档准备阶段，不预建 `evidences/` 报告）
- Lead 回告方式 — `hc send t2c8 "<回执路径与简短结果>"`
- 工作目录 — `/home/wta/projects/huhu`
- 接续依据 — 接替因 Claude Pro 周额度耗尽而阻塞回收的 `t2cj`（参见 `t2cj/task01.md` 与 `topic.md` 交接记录）。`t2cj` 已完整落盘 `decisions.md`（36.6 KB，含 D01–D12），**严禁丢弃或推翻重做，请完整通读并严格沿用其中的 D01–D12 决定与任务文件名**。

## 目标与输入

作为全 GPT 团队兜底架构角色（`gpt-6.2-astra` max，按 `.agents/dev/context/team/huhu-development-gpt.md`），无缝接续完成 Change `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/` 的剩余文档：`design.md`、`spec.md`、`tasks/01-*.md` … `tasks/10-*.md`、`plan.md`，并更新 `brief.md` 链接。**本任务仅写文档，严禁修改任何源码、测试、配置或依赖，严禁创建 `evidences/` 占位报告或 `evidence.md`，严禁派发子 Agent，严禁运行构建或测试。**

必读输入：
1. `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md`（含八项跨 Change 契约与交接说明）
2. `/home/wta/projects/huhu/AGENTS.md`
3. `/home/wta/projects/huhu/.agents/skills/dev-huhu-mode/SKILL.md`
4. `/home/wta/projects/huhu/.agents/skills/dev-architecture/SKILL.md` 及 `references/rationale-template.md`
5. `/home/wta/projects/huhu/.agents/skills/dev-spec/SKILL.md` 及 `references/spec-template.md`
6. `/home/wta/projects/huhu/.agents/skills/dev-plan/SKILL.md`、`references/plan-template.md`、`references/plan-review.md`
7. 本 Change 已有材料（必须全部通读）：
   - `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/source/issue-21.md`
   - `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/brief.md`
   - `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/research.md`
   - `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/reuse.md`
   - `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/decisions.md`（**Opus 已定案 D01–D12**）

必须严格沿用的既有票据文件名（其中 7 个已被 `decisions.md` 链接，其余 3 个补全 05/07/10 形成完整 10 票）：
1. `tasks/01-shared-principal-and-contracts.md`（已被 `decisions.md` 链接；可先于 #24 合入以提供 `stablePrincipal`）
2. `tasks/02-standalone-web-assembly.md`（已被 `decisions.md` 链接）
3. `tasks/03-access-keys-and-browser-sessions.md`（已被 `decisions.md` 链接；登录/注销 UI 须标明 P1 原型确认前置）
4. `tasks/04-public-host-routing.md`（已被 `decisions.md` 链接；设置页 UI 须标明 P1 原型确认前置）
5. `tasks/05-headless-cli-and-control.md`（`huhu serve`、`host`/`access` 本机 control CLI、远程 `--engine` 与 Tool Key）
6. `tasks/06-server-credentials-and-linux-release.md`（已被 `decisions.md` 链接；`server` 凭据宿主、Linux 发行包、Docker/Compose/systemd/反代与备份文档）
7. `tasks/07-http-lan-browser-capabilities.md`（全仓非安全上下文 HTTP 修复：UUID v4 helper、全部 22 处剪贴板、全部 `!!endpoint.token` 宿主判断替换）
8. `tasks/08-browser-file-transfer-and-preview.md`（已被 `decisions.md` 链接；流式下载消除 32 MiB 瓶颈、数据包导入导出、Web HTML 隔离预览与 Mail OAuth 回调；界面部分标明 P2 原型确认前置）
9. `tasks/09-deep-links-and-h5.md`（已被 `decisions.md` 链接；全模块 URL 映射、SPA fallback 同步、H5 交互与 SSH/Homecli 移动终端控制条；标明 P2 原型确认前置 + `zh-modern-web-guidance`）
10. `tasks/10-integration-cleanup-and-acceptance.md`（旧入口/临时邀请清理、全矩阵 A01–F07 整合验收规格、三平台发布与真机/实测边界）

交付要求：
1. **`design.md`**（按 `dev-architecture/references/rationale-template.md`）：
   - 问题与约束 → 调用者视角真实用法（① 桌面 LAN 与 Linux `huhu serve` 共用同一 `boot` 与 `PublicHostConfigService`；② 浏览器 `#key=` 登录、`/api/v1/call`、稳定回执查询、草稿冻结恢复；③ 外部 MCP 客户端与 `huhu --engine` 通过 Tool Key 调用同端口 `/mcp` 与 Capability HTTP）→ 推荐形态（包依赖无环图、同端口 HTTP/WS/MCP 路由与认证中间件顺序、Key/Session/Principal 生命周期状态机、流式文件下载句柄协议、Web HTML 隔离预览边界、`server` CredentialProtection 架构、local-control CLI 协议）→ 候选方案比较（至少 2 组核心取舍 + 深模块评价）→ 接受的权衡 → 开放问题与风险 → 下一步实现（指向 `tasks/01-shared-principal-and-contracts.md`）。
2. **`spec.md`**（按 `dev-spec/references/spec-template.md`）：
   - 完整对齐 `decisions.md`（D01–D12）与 `source/issue-21.md`，完整收录并核对原 Issue §12 全部 **43 条验收矩阵（A01–A07、B01–B09、C01–C07、D01–D06、E01–E07、F01–F07）**，结合 `b391f0a6` 漂移事实准确写明现状证据（复用 T3 设计系统、纳入新增遗漏项、诚实注明 `magpie@a8371c0b` 待拉取核对）。
3. **`tasks/01-*.md` … `tasks/10-*.md`** 与 **`plan.md`**：
   - 先逐张写齐 10 张票（明确 P1/P2 `dev-prototype` 原型门禁边界、`zh-modern-web-guidance`、与 #25/#24 的跨 Change 衔接、严守 `AGENTS.md` 测试分工），再通读组装 `plan.md`（含 DAG、写者边界、**A01–F07 全部 43 条 100% 规格覆盖反查表**、整合与验证边界）。
4. **`brief.md`**：仅补入指向 `spec.md`、`decisions.md`、`design.md`、`plan.md` 的相对链接。
5. **检查 `decisions.md` 语法与链接**：如发现转义反引号等语法瑕疵顺手修复，确保全部链接与锚点有效。

## 读写范围与产物

- 可读范围 — `/home/wta/projects/huhu` 全仓只读、本协作目录
- 可写业务范围 — 仅允许写入 `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/` 下的：
  - `design.md`
  - `spec.md`
  - `plan.md`
  - `tasks/01-shared-principal-and-contracts.md` … `tasks/10-integration-cleanup-and-acceptance.md`
  - `brief.md`（补链接）
  - `decisions.md`（仅修语法或锚点链接错误，不改实质决定）
- 禁止改动 — 任何源码、测试、配置、依赖、其他 Change 目录、`source/`、`research.md`、`reuse.md`、`topic.md`、`manifest.tsv`、`task01.md`；禁止创建 `evidences/` 或 `evidence.md`
- 预期产物 — 完整齐备的 Change #21 全部文档集。

## 验收与验证

1. 交付前自行核对：全部 Markdown 相对链接与标题锚点可解析；10 张票在 `plan.md` 恰各出现一次且 DAG 拓扑无环；A01–F07 全部 43 条 100% 映射；未创建 `evidences/` 或 `evidence.md`；`git diff` 为空（零源码改动）。
2. 发布回执并回告 Lead。

- 运行附件 — 无

## worker 执行约定

1. 读 topic 和 manifest，核对共享根、自身 `HC_TERMINAL_ID=t2cn` 与 manifest 当前行 `active`。
2. 在给定范围内写产物并完成链接与 DAG 自检。
3. 先写完整临时稿（`report01.md.tmp`），核对身份后用不覆盖目标的方式（`ln` + `rm`）发布终稿 `report01.md`。
4. 发布后执行 `hc send t2c8 "已完成 t2cn/task01.md，回执路径：/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cn/report01.md"`，然后等待 Lead 下一步指令。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs
- terminal_address — t2cn
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cn/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cn/report01.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<列出全部交付文件绝对路径、票据数、沿用的 Opus 决定、链接与 DAG 自检结论。>

## 阻碍与接续

<无阻碍写无；否则列出阻塞项与需用户确认项。>

## Lead 验收

<worker 留空。>
```

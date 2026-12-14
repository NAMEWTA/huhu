# task01.md Issue #21 架构方案、决策记录、正式规格与垂直切片实施计划

Lead 发布前填完整，确认各绝对路径在相应执行环境中可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs`
- topic — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md`
- manifest — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/manifest.tsv`
- terminal_address — `t2cj`
- 身份核对 — 主机 `wta-ubuntu`，本机默认 Herdr Core（`hc 0.1.22`），worker 进程 `HC_TERMINAL_ID=t2cj`
- 当前任务 — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cj/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cj/report01.md`
- 业务票据和验收 — 无（当前为文档准备阶段，不预建 `evidences/` 报告）
- Lead 回告方式 — `hc send t2c8 "<回执路径与简短结果>"`
- 工作目录 — `/home/wta/projects/huhu`
- 接续依据 — 承接 Wave 1（`t2cf`）已验收的 `research.md`、`reuse.md`、`brief.md` 与 `topic.md` 中 Lead 锁定的八项跨 Change 契约

## 目标与输入

作为团队「架构方案」角色（`claude-opus-5-5` high），为 Change `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/` 撰写完整的决策记录、架构方案、正式行为规格、垂直切片票据与实施计划。**本任务仅写文档，严禁修改任何代码、测试、配置或依赖，严禁创建 `evidences/` 占位报告或 `evidence.md`，严禁派发子 Agent，严禁运行构建或测试。**

必读输入：
1. `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md`（**必须严格遵守其中 Lead 锁定的八项跨 Change 契约！**）
2. `/home/wta/projects/huhu/AGENTS.md`（未发布阶段不做兼容、资源与测试分工、Electron 与 Web 前端、复用优先）
3. `/home/wta/projects/huhu/.agents/skills/dev-huhu-mode/SKILL.md`
4. `/home/wta/projects/huhu/.agents/skills/dev-architecture/SKILL.md` 及 `references/rationale-template.md`
5. `/home/wta/projects/huhu/.agents/skills/dev-spec/SKILL.md` 及 `references/spec-template.md`
6. `/home/wta/projects/huhu/.agents/skills/dev-plan/SKILL.md`、`references/plan-template.md`、`references/plan-review.md`
7. 本 Change 已有材料：
   - `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/source/issue-21.md`
   - `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/brief.md`
   - `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/research.md`
   - `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/reuse.md`
8. 按需读取源码核验细节（`apps/engine/src/boot.ts`、`main.ts`、`local-control.ts`、`module-credential-host.ts`、`packages/kernel/src/server/*`、`gateway-tokens.ts`、`dispatcher.ts`、`apps/desktop/src/renderer/workbench.tsx`、`apps/desktop/src/web/main.tsx`、`index.html`、`apps/cli/src/main.ts`、`connect.ts`）。

必须覆盖的关键架构与规格要点：
1. **`decisions.md`（编号 `D01`…`DNN`）**：逐一正面回应 `brief.md` 的待决问题与 `topic.md` 契约：
   - `D01` 无环独立 Web 装配：新增薄装配包 `packages/workbench-app` 与独立 `apps/web`、共用根 `scripts/` Vite 构建 helper；同批删除 `apps/desktop/src/web` 旧入口，保留 `PluginFilter`（配合 #25 首屏隐藏）与 `appearance.bindVault`。
   - `D02` 简单访问密钥与会话替换：扩展 `GatewayTokens` 增加必填 `purpose: "web" | "tool"`（无旧默认用途兼容读取），以 `#key=` 一次性替代 `#invite=` 并删除旧临时邀请 CRUD/UI/测试；内存 session（默认 24h TTL + 到期主动触发 `AbortController` + `DELETE /api/v1/session` 注销 + 限流），cookie 名带稳定 Host 标识且 HTTPS/publicOrigin 时置 `Secure`。
   - `D03` 稳定操作主体与草稿归属：持久操作归属规范化为 `[vaultInstance, "web", webKeyId]`（临时资源保持 `web:<sessionId>`）；`GET /api/v1/bootstrap` 返回非秘密 `draftScopeId`，草稿在 session 失效时冻结而非立即清空，同一 Key 重登后核对版本由用户显式恢复。同步定义给 #24 `TaskScanOccurrences` 复用的共享归属函数与 `boot.ts` 多 MCP registry 聚合查询。
   - `D04` 公开 Host 路由、Origin/反代策略与 `/mcp` 同端口分流：根路径部署；直连 LAN 与显式 `publicOrigin` 白名单分离，拒绝未信任转发头与双身份歧义（同时带 cookie 与 Bearer 直接拒）；`/mcp` 在 SPA fallback 之前处理，错误不被 `index.html` 吞掉；保留私有回环入口与本机 control 隔离。
   - `D05` Headless Linux `server` 凭据宿主：实现 `LocalCredentialProtection` 的 server provider（独立于 Vault 业务目录的受保护根密钥文件 `0600`、支持环境变量/文件路径配置、缺失或解密失败严格 fail-closed，绝不回退明文或覆盖旧密钥）。
   - `D06` 浏览器能力与文件传输边界：全仓补齐 `research.md §3.4` 扫出的全部 `randomUUID`（抽 v4 helper，不用 32-hex `createRequestId` 替换 `z.uuid()`）、22 处 `navigator.clipboard`（含遗漏的 `WebSharePanel`、`ReviewDiff`、`CliSection`、`WorkspaceDirectory` 等）、全部 `!!endpoint.token` 宿主判断替换为能力特征；以会话授权流式 HTTP 句柄消除 SSH 32 MiB Blob 内存上限；明确数据包导出导入区分“保存到服务器 / 下载到本机”。
   - `D07` Web HTML 预览隔离与 Mail OAuth 回调：HTML 预览采用零工作台凭据的隔离沙箱策略（明确可选方案对比与推荐：如独立 opaque-origin/受控 blob 或 `sandbox="allow-scripts"` 不带 `allow-same-origin` + 严格 CSP + 授权资源代取/内联，绝不与工作台同源执行不可信脚本），Mail OAuth 采用显式 `publicOrigin` 服务器回调路径（并在 `decisions.md` 标明需部署方在 OAuth provider 注册回调 URL，供用户确认）。
   - `D08` 全模块深链映射与 SPA fallback 统一注册表 + 复用 T3 设计系统（#22 已落地 `SlideDrawer`、`<820px` 断点、`data-control-toolbar`、`appearance.density`、`DataTable`，不重复造轮子）+ 桌面关闭停止 LAN 服务语义。
   - `D09` UI/H5 原型前置门禁：Web Key 登录/注销页、Host 与 Access Key 设置页、手机 H5 主从切换与 SSH/Homecli 终端控制条等新可见交互须在对应 UI 实施票前完成 `dev-prototype` 交互原型并获用户确认（后端/独立 Web 装配/Headless/CLI 票不受阻塞）。
   - `D10` 上游诚实边界与 `research.md §4` 路径澄清：`deepseek-harness@841f76d3` 已本地核验；`magpie@a8371c0b` 尚未本地拉取（仅 `700f4127` 作旁证），复制源码前须先拉取核对；明确 #25/#24 中出现的 `apps/web/...`、`packages/boot/plugin-manager/...`、`ThreadAutomationsPanel.tsx` 为上游仓库路径而非 Huhu 路径。
2. **`design.md`**（按 `dev-architecture/references/rationale-template.md`）：
   - 问题与约束 → 调用者视角真实用法（① 桌面 LAN 开启与 Linux `huhu serve` 共用同一 `boot` 与 `PublicHostService`；② 浏览器 `#key=` 登录、调用 `/api/v1/call`、稳定回执查询、草稿冻结恢复；③ 外部 MCP 客户端与 `huhu --engine` 通过 Tool Key 访问同端口 `/mcp` 与 Capability HTTP）→ 推荐形态（包依赖 DAG、统一路由与认证中间件顺序、Key/Session/Principal 类型与生命周期状态机、流式文件句柄协议、HTML 隔离预览边界、`server` CredentialProtection 架构、CLI `serve`/`host`/`access` 本机 control 协议）→ 候选方案比较（至少 2 组核心架构取舍：如「同进程直接挂载 MCP/HTTP handler vs 复刻 Magpie 本机反向代理」「独立 `packages/workbench-app` 薄装配包 vs 重构全部插件去依赖 `workbench`」）→ 接受的权衡 → 开放问题与风险 → 下一步实现。
3. **`spec.md`**（按 `dev-spec/references/spec-template.md`）：
   - 完整覆盖 Issue #21 §0–§13 的全部目标、约束、用户主流程与边界，完整保留并细化原 Issue §12 的 **A01–A07、B01–B09、C01–C07、D01–D06、E01–E07、F01–F07 全部 43 条验收矩阵**，结合 `b391f0a6` 漂移事实修正现状证据（明确标注 T3 已落地项与新增遗漏项）。
4. **`tasks/01-<slug>.md` … `tasks/NN-<slug>.md`** 与 **`plan.md`**（按 `dev-plan` 模板）：
   - 按原 Issue §11 阶段进一步切分为自包含、可并行且粒度适中的垂直切片票（建议 9–10 张票，覆盖：`01` 契约与共享主体/Host 配置冻结、`02` 独立 Web 装配（`workbench-app`、`apps/web`、共用 Vite helper 与静态资源）、`03` `GatewayTokens` 用途区分、浏览器 Key 登录/注销/TTL 会话与稳定回执/草稿归属、`04` 同端口公开 Host 路由（`/mcp` 挂载、Origin/反代策略、`/healthz`/`/readyz`、多 MCP registry 聚合）、`05` Linux Headless `serve`、本机 control CLI（`host`/`access`）与远程 `--engine`、`06` Headless `server` 凭据宿主、Linux 发行运行包与 Docker/systemd/反代部署文档、`07` HTTP 非安全上下文全仓修复（UUID v4、全部 22 处剪贴板、`!!endpoint.token` 宿主特征替换）、`08` 浏览器流式文件传输（消除 32 MiB 瓶颈）、数据包导入导出、Web HTML 隔离预览与 Mail OAuth 回调适配、`09` 全模块深链映射、H5 交互与 SSH/Homecli 移动端终端适配（标明 `dev-prototype` 前置 + `zh-modern-web-guidance`）、`10` 整合验收、旧入口清理与全矩阵回归规格）。
   - 先逐张写完 `tasks/*.md`，再通读组装 `plan.md`（含 DAG、写者边界、**A01–F07 全部 43 条验收反查覆盖表**、跨 #25/#24 接口衔接、严守 `AGENTS.md` 测试与资源分工）。
   - 同时补齐 `brief.md` 对 `spec.md`、`decisions.md` 的相对链接。

## 读写范围与产物

- 可读范围 — `/home/wta/projects/huhu` 全仓只读、本协作目录
- 可写业务范围 — 仅允许写入 `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/` 下的：
  - `decisions.md`
  - `design.md`
  - `spec.md`
  - `plan.md`
  - `tasks/01-*.md` … `tasks/NN-*.md`
  - `brief.md`（仅补入 `spec.md`、`decisions.md` 链接）
- 禁止改动 — 任何源码、测试、配置、依赖、其他 Change 目录、`source/`、`research.md`、`reuse.md`、`topic.md`、`manifest.tsv`、`task01.md`；禁止创建 `evidences/` 或 `evidence.md`
- 预期产物 — 上述完整文档集，无死链、DAG 无环、完全符合 `topic.md` 跨 Change 契约与 `AGENTS.md`。

## 验收与验证

1. 交付前自行核对所有 Markdown 相对链接与锚点、`tasks/*.md` 与 `plan.md` 一一对应且 DAG 无环、A01–F07 全部 43 条 100% 映射、未创建 `evidences/` 或 `evidence.md`、`git diff` 为空。
2. 发布回执并回告 Lead。

- 运行附件 — 无

## worker 执行约定

1. 读 topic 和 manifest，核对实际 Core、Lead 侧共享根、完整地址与任务文件名。以目标机器及连接上下文核对自身 `HC_TERMINAL_ID`。
2. 先查准确的报告路径。已有身份匹配的终稿则仅回告路径；无终稿时，只有 manifest 当前行匹配且为 `active` 才开始。
3. 一个终端同时执行一项任务。
4. 在给定范围内写产物并核对链接与 `git status`。
5. 先写完整临时稿（如 `report01.md.tmp`）并核对身份，再用不覆盖目标的方式（`ln` + `rm`）发布终稿 `report01.md`。
6. 终稿发布后执行 `hc send t2c8 "已完成 t2cj/task01.md，回执路径：/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cj/report01.md"`，然后等待 Lead 下一步指令。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs
- terminal_address — t2cj
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cj/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cj/report01.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked>

## 成果与运行指针

<列出全部交付文件绝对路径、票据数、关键架构决定编号、链接/DAG 自检结论。>

## 阻碍与接续

<无阻碍写无；否则列出阻塞项与需用户确认的决策编号。>

## Lead 验收

<worker 留空。>
```

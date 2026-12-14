# 21 / 01 共享主体与入口契约回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cx`
- task — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report01.md`
- 业务验收报告 — `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/evidences/01-shared-principal-and-contracts.md`，由 Lead 写入
- 执行结果 — `done`，待 Lead 验收

## 成果与运行指针

工作目录为 `/home/wta/projects/huhu`。验证基于 `main@1a02b18e6fd98f59c9db23369a3e3cb8bea6487c` 及下列未提交文件。原票见 [01 共享主体与入口契约](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/01-shared-principal-and-contracts.md)。

- `stablePrincipal(caller, subject)` 将认证生成的 `web:<sessionId>` 与 Web Key ID 归一化为 `["web", webKeyId]`。其余 caller 原样保留，调用方以物理 `vaultInstance` 为外层域。会话 A/B 原 caller 各自独立。 [capability.ts](../../../../../../packages/contracts/src/capability.ts)
- 访问 Key 创建输入、创建结果和列表元数据均要求 `purpose` 为 `web` 或 `tool`。创建结果为 `{ id, purpose, token }`，列表元数据为 `{ id, name, purpose, createdAt }`。Host 配置使用 IPv4 或不带方括号的 IPv6。端口 0 由系统分配，其余端口复用浏览器禁用端口表。可选 `publicOrigin` 接受 HTTP(S) 根 URL 和可选尾斜线，来源比较使用 `URL.origin`。公开反代的 HTTPS 部署及 OAuth 条件由消费票实现。 [public-host.ts](../../../../../../packages/contracts/src/public-host.ts)
- `WebBootstrapSchema` 校验 `vaultId`、`vaultInstance`、`sessionId`、`generation`、`hostVersion`、`webVersion`、`capabilities` 和 `draftScopeId`。能力条目沿用现有 `?view=names` 的 `{ name }` 投影。草稿标识校验为 43 字符的无填充 base64url，服务端在 03 实现 D03 的 SHA-256 派生。严格对象拒绝额外凭据字段。
- `WEB_MODULE_ROUTES` 注册 15 个模块，使用对应模块 ID 作为 URL 首段。用例核对首段唯一，以及公开协议、健康探针、控制和静态资源段无重叠。离线 emoji 位于 `/api/local-emoji`。04/08 接线时应优先分发 `/mail/oauth/callback`，该精确协议路径位于已登记的 `/mail/*` 下。
- 从 `@huhu/contracts` 主入口引入上述新契约。新增模块及其项目内依赖只用浏览器可用的 API 与 Zod。主入口已有的 `ids.ts` 仍含 Node 依赖，Web 构建的实际导入闭包交由 Lead 验证。根地址由 Zod 交给平台 URL 解析器，参考 Modern Web Guidance。 [index.ts](../../../../../../packages/contracts/src/index.ts)
- 单测通过包名加载导出，覆盖同 Key 跨会话、换 Key、换物理实例、其他主体、用途缺失、无效 bind/端口/URL、bootstrap 严格投影与模块登记。#24 可以直接引用 `STABLE_PRINCIPAL_EXAMPLES` 中的八组输入输出。 [public-host.test.ts](../../../../../../packages/contracts/test/public-host.test.ts) · [stable-principal.ts](../../../../../../packages/contracts/test/fixtures/stable-principal.ts)

执行 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one packages/contracts/test/public-host.test.ts`。串行入口资源检查通过，Vitest 退出码 0，1 个文件共 67 个用例通过。 [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_contracts_test_public-host.test.ts.1796473448257802490.log)

## 阻碍与接续

无阻碍。03 消费用途和 bootstrap schema，在 `Dispatcher.operationOwner/readOperation`、普通幂等与知识过滤接入认证主体。04 消费 Host 配置、路由登记，在 `boot.ts` 接入公开 listener 和 registry 活性查询。07 消费 bootstrap 字段并一次切换 endpoint 判别联合。09 从同一登记读取深链。#24 的 `TaskScanOccurrences/PlanService/Occurrence` 从主入口消费同一 `stablePrincipal` 构建意图摘要。

### 未运行的验证

当前票的范围为共享契约和单测。B04–B07、D05 的真实双浏览器、重登、任务扫描、生产授权及路由由后续消费票联验。本票无独立 E2E spec。未运行全量单测、类型检查、Lint、构建、打包、截图和 E2E。

## Lead 验收


Lead 已核对提交 82cea674dcd6610289c0244a36ea12d57cb128f9、五个文件与 67 个通过用例。单票已验收。[业务证据](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/evidences/01-shared-principal-and-contracts.md)

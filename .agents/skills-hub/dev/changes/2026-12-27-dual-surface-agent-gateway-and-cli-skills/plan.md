# C2 · AI 网关实施计划

[简报](brief.md) · [规格](spec.md) · [设计](design.md) · [总编排](../2026-12-27-huhu-next-architecture-program/program.md) · [分支核对](../2026-12-27-huhu-next-architecture-program/baseline.md) · [交互原型](prototype/index.html) · [走查记录](prototype-review.md)

当前只交规划，计划内的测试与产品改动尚未执行。以下依赖按交付产物列出。界面确认只约束对应界面，独立的引擎、数据和测试准备不受其阻塞。

| 票据 | 直接依赖 | 体验范围 | 主要验收入口 |
| --- | --- | --- | --- |
| [01 工作台与 Agent 注册表](tasks/01-dual-registry-separation-and-agent-access-policy.md) | 无 | 行为回归 | `packages/kernel/test/kernel-exposure.test.ts` |
| [02 门面、预算与预设](tasks/02-agent-surface-package-and-core-tools.md) | [C2.01](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/01-dual-registry-separation-and-agent-access-policy.md) | 行为回归 | `packages/agent-surface/test/schema-budget.test.ts`（拟增） |
| [03 渐进发现与外部 MCP](tasks/03-progressive-discovery-mcp-and-external-mcp-rename.md) | [C2.02](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/02-agent-surface-package-and-core-tools.md) | 行为回归 | `packages/kernel/test/task-mcp.test.ts` |
| [04 按主题读取技能](tasks/04-orca-style-cli-skills-and-remove-vault-skill-sync.md) | 无 | 行为回归 | `apps/engine/test/bundled-skills.test.ts` |
| [05 CLI、AI 网关与服务管理](tasks/05-agent-first-cli-verbs-and-gateway-ui-refactor.md) | [C2.03](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/03-progressive-discovery-mcp-and-external-mcp-rename.md)、[C2.04](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/04-orca-style-cli-skills-and-remove-vault-skill-sync.md)、[C0.03](../2026-12-25-issue-2026-12-23-fixes/tasks/03-mcp-management-ui.md)、[C1.05](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/05-multi-machine-mesh-worktrees-and-delta-sync.md)、[C1.06](../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/06-shared-topic-and-progress.md) | 待确认 | `apps/cli/test/cli.test.ts` |

## 交接与整合

01 与 04 不互等。01–03 的描述符、内核和路由统一切换，不能交付半套目录。02 交注册规范，03 完成目录更名，交 C0.03 后由 05 装配。05 只拥有 CLI 路由与内置动词，领域包就绪时各自登记。README、docs/mcp.md、skills/README.md、离线目录及 smoke-cli 脚本同批校准。

T04 交离线 `collaboration` 参考与主机过滤，T05 取 C1.05 会话和 C1.06 授权进度，接 [CLI 和 MCP 查询](spec.md#协作进度查询)。工具集合不增长，真实对照入 G7。

## 规格覆盖
| 规格要求或明确产物 | 实现归属 | 验证归属与入口 |
| --- | --- | --- |
| 场景 1 · 双注册表物理隔离与 3 个预设和高级自定义 | T01 + T02 | T01/T02 单测 + Schema Token 上限门禁 |
| 场景 2 · 2-Tool 渐进发现 MCP（< 600 tokens / 4 条安全铁律） | T03 | T03 渐进发现与越权负例单测 |
| 场景 3 · `plugins/external-mcp` 正名与默认关闭 | T03 + T05 | T03 桥接与停用单测 + `check-plugin-manifests` |
| 场景 4 · Orca 式 `huhu skills list/get` 与零 `.agents/skills` 写入 | T04 | T04 CLI 技能单测 + 新 Vault 无写入验证 |
| 场景 5 · Agent-first CLI 动词、一屏 `--help` 与诚实连接诊断 | T05 | `cli-help-contract.test.ts` + `smoke-cli.sh` |

## 验收边界

改了哪里就测哪里。实施者按票逐个文件运行 `pnpm exec vitest run <文件>`。仅在需要验证跨入口行为时，由 Lead 在当时的本机环境串行执行对应 spec 和用例。其他环境默认放行并标为未实测。无需全量测试、推送、Actions 或发版。每票在本票记录接续点，实测后才创建同名报告。共享文件顺序与直接消费者见[总计划](../2026-12-27-huhu-next-architecture-program/plan.md)。

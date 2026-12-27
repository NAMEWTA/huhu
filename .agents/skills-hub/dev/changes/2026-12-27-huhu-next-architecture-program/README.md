# HUHU 下一阶段 · 六个 Change

**只交规划和可操作原型。** 共 40 张实施票，产品尚未实施。后续改了哪里就测哪里，按当时所在环境验证，Android 只要求代码与本地定向单测。不推送、不触发 CI/CD。

[打开离线走查入口](prototype/index.html) · [总编排与接续点](program.md) · [跨模块规格](spec.md) · [逐票依赖](plan.md) · [分支核对与复用来源](baseline.md) · [原型版本](prototype-review.md)

| 点击模块进入原型 | 票数 | 交付范围 | 成员材料 |
| --- | ---: | --- | --- |
| C0 · [实机反馈](../2026-12-25-issue-2026-12-23-fixes/prototype/index.html) | 11 | 补齐 11 个问题，沿用当前随库凭据和已有入口 | [来源](../2026-12-25-issue-2026-12-23-fixes/brief.md) · [设计](../2026-12-25-issue-2026-12-23-fixes/design.md) · [规格](../2026-12-25-issue-2026-12-23-fixes/spec.md) · [计划](../2026-12-25-issue-2026-12-23-fixes/plan.md) · [确认范围](../2026-12-25-issue-2026-12-23-fixes/prototype-review.md) |
| C1 · [HomeCLI](../2026-12-27-homecli-unified-ai-herdr-substrate/prototype/index.html) | 5 | 统一单轮 AI、历史读取、会话执行与资源治理 | [来源](../2026-12-27-homecli-unified-ai-herdr-substrate/brief.md) · [设计](../2026-12-27-homecli-unified-ai-herdr-substrate/design.md) · [规格](../2026-12-27-homecli-unified-ai-herdr-substrate/spec.md) · [计划](../2026-12-27-homecli-unified-ai-herdr-substrate/plan.md) · [确认范围](../2026-12-27-homecli-unified-ai-herdr-substrate/prototype-review.md) |
| C2 · [AI 网关](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/prototype/index.html) | 5 | 拆分工作台与 Agent 接口，技能按需读取 | [来源](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/brief.md) · [设计](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/design.md) · [规格](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/spec.md) · [计划](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/plan.md) · [确认范围](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/prototype-review.md) |
| C3 · [长期记忆](../2026-12-27-standalone-long-term-memory-plugin/prototype/index.html) | 5 | 提取、检索、巩固、恢复和独立模块 | [来源](../2026-12-27-standalone-long-term-memory-plugin/brief.md) · [设计](../2026-12-27-standalone-long-term-memory-plugin/design.md) · [规格](../2026-12-27-standalone-long-term-memory-plugin/spec.md) · [计划](../2026-12-27-standalone-long-term-memory-plugin/plan.md) · [确认范围](../2026-12-27-standalone-long-term-memory-plugin/prototype-review.md) |
| C4 · [任务](../2026-12-27-tasks-omni-inbox-issue-console-refactor/prototype/index.html) | 5 | 从收件、答复、动作回执到人工结案 | [来源](../2026-12-27-tasks-omni-inbox-issue-console-refactor/brief.md) · [设计](../2026-12-27-tasks-omni-inbox-issue-console-refactor/design.md) · [规格](../2026-12-27-tasks-omni-inbox-issue-console-refactor/spec.md) · [计划](../2026-12-27-tasks-omni-inbox-issue-console-refactor/plan.md) · [确认范围](../2026-12-27-tasks-omni-inbox-issue-console-refactor/prototype-review.md) |
| C5 · [远程访问](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/prototype/index.html) | 9 | 宿主、中继和本批唯一新增的 Android 客户端 | [来源](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/brief.md) · [设计](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/design.md) · [规格](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/spec.md) · [计划](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/plan.md) · [确认范围](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/prototype-review.md) |

保留原 C1–C5 编号，实机反馈作为 C0。所有成员在同级目录，原型共用本目录中的样式和工作台脚本。在本机浏览器直接打开 HTML，无需服务、安装或登录。仅单独下载一个页面会缺少共用资源。

## 建议走查顺序

1. 先看 [电脑和 Android](../2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/prototype/index.html)。电脑生成邀请 → 手机模拟扫码或手输 → 电脑批准 → 只读切为可控制 → 手机提交答复后模拟断线 → 重连查回执 → 电脑撤销。
2. 再到 [任务](../2026-12-27-tasks-omni-inbox-issue-console-refactor/prototype/index.html) 回答、确认交付和撤销，切到看板移动卡片。核对 [HomeCLI](../2026-12-27-homecli-unified-ai-herdr-substrate/prototype/index.html) 的投递和恢复。
3. 在 [AI 网关](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/prototype/index.html) 检查资源授权与外部服务，验证 [长期记忆](../2026-12-27-standalone-long-term-memory-plugin/prototype/index.html) 的失败恢复和归档。最后逐项核对 [实机反馈](../2026-12-25-issue-2026-12-23-fixes/prototype/index.html) 的剩余场景。

原型为候选，未代用户确认。跨页演示使用各自独立的固定数据，组合行为的真实验收见[规格](spec.md)。

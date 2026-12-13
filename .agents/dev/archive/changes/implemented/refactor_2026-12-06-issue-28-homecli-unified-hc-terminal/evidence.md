# 开发交付与归档

普通交互及已批准的固定命令由 HC 托管。按用户决定移除共享终端的专用凭据启动入口，只使用普通变量，保留原凭据库。

- [复核前候选 6b67391ec](https://github.com/NAMEWTA/huhu/commit/6b67391ec0b2f0e5eae0bcd9c9f880b23fbcb10d)。目标分支 `batch/seven-validated-patch`。2026-12-13 用户明确由本人后续决定合入 main 与正式发布。本轮按开发范围归档，版本文件中的 0.0.4 为候选号。
- [开发认证与六项修复](../process_2026-12-05-program-issues-21-24-25/review-closure.md)。
- [独立 GPT 6.3 Astra xhigh 开发复核](../../../../../system/herdr-core/2026-12-12-seven-independent-review/t2rj/report01.md)。分票记录保留当时的过程状态，复核发现及后续结论以本页和批次结果为准。
- [复杂验证](../../../../changes/2026-12-13-seven-integrated-verification/plan.md)独立安排。Web 1280 动效预算未通过。未做人工手操。A01 第二台实体电脑与 G05 Android Chrome、iPhone Safari 真机证据当版豁免，同机独立网络与 Chromium 仿真均单列。
- 归档到 `refactor_2026-12-06-issue-28-homecli-unified-hc-terminal`。

[批次实测、失败、复验与未运行项](../process_2026-12-05-program-issues-21-24-25/evidence.md)。

## 分票记录

| 验收票 | 开发记录 |
| --- | --- |
| [01 合约、内核与 HomeCLI 统一 HC 引擎](tasks/01-contracts-kernel-and-homecli-unified-hc-engine.md) | [实施证据](evidences/01-contracts-kernel-and-homecli-unified-hc-engine.md) |
| [02 Automations 直连 HC 环境变量交付与审批简化](tasks/02-automations-direct-hc-env-and-approval-simplification.md) | [实施证据](evidences/02-automations-direct-hc-env-and-approval-simplification.md) |
| [03 HomeCLI 工作台 UI 收拢（去保护启动弹窗、复用启动选项）](tasks/03-homecli-workbench-ui-convergence.md) | [实施证据](evidences/03-homecli-workbench-ui-convergence.md) |
| [04 交付链清理：桌面与 Server 打包、启动器、CI 与三方许可](tasks/04-delivery-chain-packaging-ci-and-notices-cleanup.md) | [实施证据](evidences/04-delivery-chain-packaging-ci-and-notices-cleanup.md) |
| [05 文档、`huhu-guide` 与 MCP 接入指南对齐](tasks/05-docs-huhu-guide-and-mcp-alignment.md) | [实施证据](evidences/05-docs-huhu-guide-and-mcp-alignment.md) |
| [06 HomeCLI 终端架构回归护栏（oxlint + 交付链检查 + 反证测试）](tasks/06-homecli-terminal-architecture-guardrails.md) | [实施证据](evidences/06-homecli-terminal-architecture-guardrails.md) |
| [07 E2E 规格与候选验收脚本全面改写（零 Go 探针 + 负向包检查）](tasks/07-e2e-and-acceptance-suite-rewrite.md) | [实施证据](evidences/07-e2e-and-acceptance-suite-rewrite.md) |
| [08 整合全量验证、实包启动取证、三平台 CI 核验与归档收尾](tasks/08-integrated-verification-packaged-evidence-and-closeout.md) | [实施证据](evidences/08-integrated-verification-packaged-evidence-and-closeout.md) |


## A7 实包与进程证据

1. 本轮仅核对 Linux 本地包。跨平台正式附件与 ASAR 的公开版本复查未执行。
2. AppImage native 的普通 Agent 通过 HC 直接启动临时 agent.mjs，参数为 `--fixture-check` 和单个字符串 `ordinary theme`，PID 1821919。原始 argv 和实际进程见 cross-proof/appimage/hc-ordinary-agent.json。
3. 默认交互 Shell 为 /bin/sh，PID 1821906，返回 fixture:no-profile=unset 并以 0 退出。普通 Agent 接收键盘与粘贴，Engine 从 1821702 切换到 1821935，HC 会话 sess-mxl4z3ask760 和进程不变，经 MCP 回读环境和两次输入。夹具按设计退出 17。见 hc-default-shell.json、hc-shell-exit.json 和 hc-session-output.json。
4. 自动化固定命令经批准后无人值守执行，实包 rule 记录 `sh -c`、实际 /usr/bin/dash、PID 1822469，输出 fixed-plan-ready。计划 7d2f7aaf-4d7d-4dc4-ba34-63983e43e74f、发生 d0370ba7-30c8-4d53-90e8-5dd26e00d7dc 与会话 sess-mxl4zhmkuoca 的绑定见 hc-scheduled-shell.json。此处用立即运行触发，执行期间无需终端输入。

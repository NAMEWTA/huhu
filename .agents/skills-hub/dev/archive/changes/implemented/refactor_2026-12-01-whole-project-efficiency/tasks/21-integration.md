# 21 同一候选端到端、四种安装包及目标结算

整合所有保留的优化，按同一候选、同一工具链和原始语料结算首轮及 100 倍目标。

| 交付约定 | 本票范围 |
| --- | --- |
| 来源与覆盖 | R1–R8。[行为规格](../spec.md) · [插件归属](../boundaries.md) · [证明登记](../invariants.md) |
| 直接前置 | [01](01-inventory.md)、[02](02-baselines.md)、[03](03-knowledge-snapshot.md)、[04](04-automations.md)、[05](05-inbox-conversion.md)、[06](06-vault-index.md)、[07](07-knowledge-search.md)、[08](08-plugin-lifecycle.md)、[09](09-distribution.md)、[10](10-workbench-editor.md)、[11](11-tasks.md)、[12](12-homecli.md)、[13](13-ssh.md)、[14](14-mail.md)、[15](15-ledger.md)、[16](16-versioning.md)、[17](17-safe.md)、[18](18-guide-external.md)、[19](19-kernel-vault.md)、[20](20-proof-closure.md) |
| 实施与取证 | 以阶段一提交为基线结算（[D10](../decisions.md)），并在最终候选上重放 tasks-nexttodo 10 与动效 08 的视觉、交互和动效验收，作为界面不变的证据（[D12](../decisions.md)）。[批次计划](../../process_2026-12-02-tasks-motion-efficiency-program/program.md)串行运行项目要求的完整套件、各旅程 A/B、包内行为和跨平台资源审查。每次保留实际失败、跳过、波动与恢复证据。 |
| 验收判据 | 分别列全矩阵比值、最差行、上界依据、回退与可观察副作用。全部约定范围满足才签整体收益；跨平台/真实外部环境或未证性质仍缺时明确标注。 |

现有代码与验证入口包括 [ci.yml](../../../../../../../../.github/workflows/ci.yml)、[release.yml](../../../../../../../../.github/workflows/release.yml)、[packaged.spec.ts](../../../../../../../../tests/e2e/packaged/packaged.spec.ts)、[coverage.spec.ts](../../../../../../../../tests/visual/coverage.spec.ts)。

执行结果和未验证项写入[同名验收报告](../evidences/21-integration.md)，按[测量协议](../measurement.md)记录提交、范围和副作用。

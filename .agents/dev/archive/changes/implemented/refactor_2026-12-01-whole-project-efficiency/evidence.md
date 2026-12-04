# 全项目效率 · 整体验收

**已交付并验收（Linux），三项目标整体未达到。** 21 票的结论都已在阶段二候选 `7ce75818f883baf378eecdcbbdc42912f6dfd1e8` 上由 Lead 复测。保留的优化有：

- 周期计划目录复用预编译语句；
- 路径树物化跳过已登记祖先；
- 授权全文查询一次提交临时语料；
- homecli 会话点查不再全量解析 JSON；
- Tasks 正文单次解析；
- 账簿报表日期索引；
- 受管版本顺序选首；
- 保险箱复用 Vault 散列。

这些优化在各自场景有 1.0×–22× 的局部收益，但整机冷启动、索引就绪、进程树内存与 Linux 安装包和阶段一持平。速度、内存、安装包的首轮与 100 倍目标都没有达到，不签整体收益。阶段一的视觉、交互与动效重放一致（D12）。Windows 与 macOS 未运行。

| 票 | 报告 |
| --- | --- |
| 01 清点 · 02 基线 · 20 证明闭合 | [01](evidences/01-inventory.md) · [02](evidences/02-baselines.md) · [20](evidences/20-proof-closure.md) |
| 03 知识快照 · 04 自动化 · 05 收件转换 · 06 Vault 索引 · 07 知识检索 | [03](evidences/03-knowledge-snapshot.md) · [04](evidences/04-automations.md) · [05](evidences/05-inbox-conversion.md) · [06](evidences/06-vault-index.md) · [07](evidences/07-knowledge-search.md) |
| 08 插件装配 · 09 分发 · 10 首页与编辑器 · 11 Tasks · 12 homecli | [08](evidences/08-plugin-lifecycle.md) · [09](evidences/09-distribution.md) · [10](evidences/10-workbench-editor.md) · [11](evidences/11-tasks.md) · [12](evidences/12-homecli.md) |
| 13 SSH · 14 邮件 · 15 账簿 · 16 版本 · 17 保险箱 · 18 指南与外部插件 · 19 内核写入 | [13](evidences/13-ssh.md) · [14](evidences/14-mail.md) · [15](evidences/15-ledger.md) · [16](evidences/16-versioning.md) · [17](evidences/17-safe.md) · [18](evidences/18-guide-external.md) · [19](evidences/19-kernel-vault.md) |
| 21 同一候选结算 | [21](evidences/21-integration.md) |

上界与未测项写在 21 号报告：仅 Electron 空窗口的 Linux 包就是 1% 预算的 37–39 倍，Windows/macOS 安装包与冷缓存、长期稳态未测。

## 归档

2026-12-04 归档为 implemented，主类型 refactor。理由：只做效率优化，不新增能力，界面与交互不变（D12）；三项目标整体未达到，已按约定如实结算。原路径为 `.agents/dev/changes/2026-12-01-whole-project-efficiency/`。三个阶段均已合入 `main`（阶段三为 `6178646a`）。

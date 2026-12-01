# #18 统一知识库与长期记忆验收汇总

> 2026-12-02 归档：本 Change 约定的 Linux 整合候选交付已完成并随 `0.0.2`（`main@ff0d8ec3`）合入推送，后续 v0.0.1 整合复验通过（`main@10e28897`）。原路径 `.agents/dev/changes/2026-11-29-issue-18-knowledge-memory`；归档路径 `.agents/dev/archive/changes/implemented/feature_2026-11-29-issue-18-knowledge-memory`；主类型 feature。提炼到长期知识：[知识库与长期记忆](../../../../notes/context/knowledge-memory.md) · [工作台结构](../../../../notes/context/workbench.md)。

- **最终冻结候选**：`main@544b6629`（2026-12-01，Linux x64 `wta-ubuntu`）；v0.0.1 整合候选复验 `main@10e28897`（`0.0.2`：`ff0d8ec3`）
- **状态**：已归档（`implemented`）。Linux 开发与整合候选验证全部通过；Windows/macOS、release 安装包、真实远程 HC machine 及真实外部模型对照仍单列为 **未验证（用户自测）**。
- **已确认界面基线**：[prototype-review.md](prototype-review.md)（`a6d49fdd`）

## 同一候选全局验证（Linux）

| 检查项 | 命令 / 范围 | 结果 | 日志 |
| --- | --- | --- | --- |
| 静态检查 | `pnpm lint`、`pnpm knip`、`pnpm format:check`、`check-development-evidence`、`ok-patches --replay`（OK 7621 / ORCA 39025）、`sync-version --check`、`pnpm notices` | 全 0 错误 | `temp/dev/2026-11-30-program-workbench-wave/lead/c12-static.log` |
| 逐包串行类型检查 | `pnpm typecheck`（`--workspace-concurrency=1`，25 包） | 0 错误 | `temp/dev/2026-11-30-program-workbench-wave/lead/c12-typecheck.log` |
| 全仓构建与 CSS 门禁 | `pnpm build`（含 `check:ok-css`） | 0 错误 | `temp/dev/2026-11-30-program-workbench-wave/lead/c12-build.log` |
| 全量单测 | `pnpm test`（`c12-vitest.log` + `safe.engine.test.ts` 回归修复 `544b6629`） | 270 文件 / 2783 通过（43 跳过） | `temp/dev/2026-11-30-program-workbench-wave/lead/c12-vitest.log` |
| Vendor 单测 | `pnpm test:vendor` | 526 文件 / 9148 通过（4 跳过） | `temp/dev/2026-11-30-program-workbench-wave/lead/c12-testvendor.log` |
| 知识库与跨模块 E2E | `knowledge-combined.spec.ts`（组合 2/3）、`governance.spec.ts`、`ux-matrix` 知识库 18/18、`leak.spec.ts`（F10 200 轮）、`journey.spec.ts`（A02/A03/OP-D11）、`editor-s3-toolbar.spec.ts`（F07 15/15）及全部 `tests/e2e/knowledge/*.spec.ts` | 全部通过 | `c12-e2e-combined.log`、`c12-e2e-grants.log`、`c12-e2e-u09-1.log`、`c8-e2e-leak200.log`、`c7-e2e-journey.log`、`c4-e2e-f07.log`、`c2-e2e-knowledge-{1..4}.log` |

## 逐票报告索引

- [M0 基线、合同与复刻冻结](evidences/M00-baseline.md)
- [M1 来源与共同治理](evidences/M01-sources-governance.md)
- [M2 提交与恢复](evidences/M02-publication.md)
- [M3 授权与撤回底线](evidences/M03-authorization.md)
- [M4 统一读与手动记忆](evidences/M04-unified-read-memory.md)
- [M5 历史与异步准入](evidences/M05-evidence-ingestion.md)
- [M6 混合检索](evidences/M06-hybrid-search.md)
- [M7a 知识计划与有界模型调用](evidences/M07a-knowledge-plans.md)
- [M7b 持续整理](evidences/M07b-consolidation.md)
- [M8 时序、遗忘与恢复完善](evidences/M08-time-forget-restore.md)
- [M9a 首条 Wiki 闭环](evidences/M09a-first-wiki.md)
- [M9b Wiki 规模与维护](evidences/M09b-wiki-maintenance.md)
- [M10 程序经验与接入完善](evidences/M10-skills-clients.md)
- [M11 全部交互、质量与交付](evidences/M11-workbench-release.md)

## 未验证项（用户自测）

- Windows x64、macOS arm64、Linux x64 release 安装包（含包内原生向量扩展、离线降级与安装体验）。
- 规格 §22.2 使用真实外部模型的 raw / Wiki / auto 正式准确率、过期率与更新成本对照。
- 真实远程 HC machine 与真实外部 Harness 接入实测。

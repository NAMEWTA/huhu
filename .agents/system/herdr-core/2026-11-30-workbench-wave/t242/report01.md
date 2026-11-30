# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t242
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t242/report01.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/evidences/M00-baseline.md
- 执行结果 — done

## 成果与运行指针

- 分支 `wave/knowledge`。工作树干净。
- `bb6b5831dd6734011a7539b650fb15868ecfd27b` — 冻结 Anthropic 三份 prompt、cell 12 常量与许可。
- `9d00b06bca2e9e555bd2b1498467a0546a2ff746` — Source/Revision/Evidence/Claim/Scope/Publication、引用往返、统一读 DTO 和 33 个能力的输入输出合同。
- `7ccc2c7a4f7b5524438c622732a34581d9e570ea` — R16-a–i 台账、冻结语料与 BM25 对照、Linux 向量探针、影子历史两方案的中断恢复探针。
- `953043c4e58ca86969c51b0ded417a5592789eab` — 业务验收报告的实施记录。

单测和逐包类型检查均持 `/home/wta/projects/huhu/temp/dev/verify.lock` 串行运行。

| 命令 | 结果 |
| --- | --- |
| `volta run --node 24.22.1 pnpm exec vitest run packages/contracts/test/knowledge.test.ts` | 14 通过 |
| `volta run --node 24.22.1 pnpm exec vitest run packages/vault/test/knowledge-benchmark.test.ts` | 1 通过，20 问的两种索引规模均匹配原始 BM25 固定排序 |
| `volta run --node 24.22.1 pnpm exec vitest run plugins/versioning/test/knowledge-history-probe.test.ts` | 2 通过，两种方案各验证五个中断位置 |
| `volta run --node 24.22.1 pnpm --filter <包名> run typecheck` | `@huhu/contracts`、`@huhu/vault`、`@huhu/plugin-versioning`、`@huhu/plugin-notes`、`@huhu/desktop` 均 0 错误 |
| `apps/desktop/test/probes/run-knowledge-vector-linux.sh /home/wta/projects/huhu/temp/sources/sqlite-vec <本地 Electron 44.9.1 Linux x64 zip>` | 在 xvfb 下实际 utilityProcess 查回许可 `rowid=2`，退出码 0 |

原始日志目录为 `/home/wta/projects/huhu/temp/dev/2026-11-29-issue-18-knowledge-memory/M00-baseline/`。向量结果见 `vector-probe-final.log`，历史对照见 `final-history-plumbing.log`，BM25 逐题排名、原始分数和测量见 `final-knowledge-benchmark.log`，提示词对照见 `prompt-parity.log`。

本票没有需 Lead 单独运行的 E2E spec。A58 包内验证、真实 CLI/MCP 与跨入口验证归后续票。Windows/macOS、release 打包、实际 SSH/密钥及远程 HC machine 未验证（用户自测）。模型问答和 Wiki/auto 评测留待对应实现。

## 阻碍与接续

无阻碍。M1–M3 可直接使用 `@huhu/contracts` 的知识领域导出。M8 采用按稳定实体 ID 保存受管版本对象，普通文件继续走影子 Git。M6 的 Linux 首选后端为 sqlite-vec，探针验证了 ASAR 外 `process.resourcesPath/knowledge-vector/linux-x64/vec0.so` 的加载布局。

## Lead 验收

清单：t242 task01.md → done。业务验收见 /home/wta/projects/huhu/.agents/dev/worktree/wave-knowledge/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/evidences/M00-baseline.md「Lead 验收」。后续：派发 M1–M3

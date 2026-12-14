# 06 Vault 建索引、增量刷新与内存峰值的验收记录

已验证局部优化。路径树首次物化时，已登记父目录的后续文件跳过祖先展开。10k 文件首轮 A/B 纯树物化中位 10.876 → 6.930 ms，7 对均下降。Lead 已在阶段二候选复测，见文末。

[实施票](../tasks/06-vault-index.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

改动 [`vault-index.ts`](../../../../../../../../packages/vault/src/index/vault-index.ts) 与 [`vault-index.test.ts`](../../../../../../../../packages/vault/test/vault-index.test.ts)。`flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/vault/test/vault-index.test.ts`，23/23 通过。A/A、A/B 各 7 对，核对树顺序和元数据、全文得分、反链、标签、取消保留旧库及构建中的改名、删除和编辑。10k 的 50 个直系父目录把祖先展开从 30,000 次减到 150 次，保留每个文件的直系父目录检查。两版首建都打开 10,000 个文件、发出 20,000 次正文读取并得到 14,913,890 B。[样本与探针](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t295)

空库首树差异落在 A/A 波动内。10k 的首树中位 95.160 → 98.803 ms，完整索引 2,777.050 → 3,013.180 ms，均未确认整段加速。重建首轮保留候选 17,437.619 ms 的单次慢样本。另 7 对复测的纯树物化中位 9.992 → 4.812 ms，重建中位 2,959.112 → 2,725.540 ms，候选最长 3,638.605 ms，未重现首轮慢样本。首轮重建采样 RSS 中位 448.816 → 449.547 MiB，SQLite 逻辑页相同。整机 PSS、冷文件系统和混合库 UI 对照待 Lead。候选 5 的阶段一混合库已记录首树 4,436 ms、索引就绪 13,858 ms 与 Engine 常驻 438 MiB。[重建复测](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t295/vault-ab-repeat.out) · [阶段一记录](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t295/stage1-candidate5-perf.txt)

### 前期证据

已消除每个被索引文本的第二次 splitDocument。余下扫描与重建峰值为待验证机会。

定向命令 `pnpm exec vitest run packages/vault/test/vault-index.test.ts`，22/22 通过。覆盖同批文件增长、10 MiB 上限、改名、增量树、正文/反链/标签、监听启动缺口、取消及重建中发生修改。P6 说明所有正常文本输入的正文等价。每个到达正文分支的文件少一次拆分；整库冷启动和内存收益待成对实测。

## Lead 阶段二候选复测（2026-12-04）

同一探针在候选检出复测：10k 文件路径树物化中位 8.888 → 3.170 ms（2.80×），整树快照 76.4 → 70.0 ms，Vault 就绪 2,293 → 2,260 ms（1.01×）。整机 10k 索引可查的 A/B 为 1.026×。[21 结算](21-integration.md)

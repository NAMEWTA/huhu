# M0 基线、合同与复刻冻结验收

未验证。2026-11-30 按 Issue 新正文重排后的票据，尚未实施。实施后在此记录候选版本、输入、实际结果与未运行项。[实施票](../tasks/M00-baseline.md)

## 实施记录

状态 — 实施完成，待 Lead 验收。

- `bb6b5831dd6734011a7539b650fb15868ecfd27b` 冻结 Anthropic 上游提示词及 cell 12 赋值。
- `9d00b06bca2e9e555bd2b1498467a0546a2ff746` 冻结模型、统一读 DTO 和 33 个能力的 Zod 输入与输出。
- `7ccc2c7a4f7b5524438c622732a34581d9e570ea` 冻结 BM25 排名对照、加入 Linux 两项探针并登记 R16-a–i。

### 合同和复刻

[模型合同](../../../../../../../../packages/contracts/src/knowledge.ts)包含 Source、Revision、Evidence、Claim、Scope、Publication 和 manifest。权威字节 hash 是 64 个小写十六进制字符，修订号是独立的不透明标记。原始字节与标准化正文分别保存 hash。来源定位支持 Vault 相对路径、HC 会话、运行尝试和外部身份。[读 DTO](../../../../../../../../packages/contracts/src/knowledge-read.ts)包含 freshness、coverage、evidenceStatus、indexLag、路由、预算及策略代次。初期正文覆盖格式为 Markdown 和 UTF-8 text，附带六种来源解析状态。[能力表](../../../../../../../../packages/contracts/src/knowledge-capabilities.ts)的 33 个点号名称可生成发现用的 JSON Schema。各实现票把这些 schema 绑定到 Notes 描述符。

固定引用示例 `huhu://knowledge/source/note-example01?revision=r12#fragment=frag-example01` 往返对应 `{ kind: "source", id: "note-example01", revision: "r12", fragmentId: "frag-example01" }`。完整引用直接传给 `knowledge.read`。片段标记是稳定 ID，展示行号由端口从锚点解析。领域诊断通过现有错误信封的 `details.reason` 返回。

预算窗口初值取 30 分钟和 40,000 字符。MCP 工具、资源和提示词以 Vault、认证主体及逻辑会话共享计数，CLI 使用 Vault、认证主体和相同期限。运行态计数路径为 `.huhu/runtime/knowledge`。A–E 阶段初值含空闲 30 分钟、独立成功 2 次可提经验、独立根证据 2 个、30 天内两个不同会话复用、90 天未复用降级、Resolver 10 问及默认关闭网络。命中阈值时仍按规格复核准入和预算。

三份 Markdown 提示词与上游固定提交逐字节对应。cell 12 保留默认参数、store 指令、Wiki schema 及 Extractor/Resolver 系统提示词的字符串值，其中 Resolver 按原 notebook 默认值求值。R16-g–i 的待移植接口与验证映射已登记。 [上游冻结提交](https://github.com/anthropics/claude-quickstarts/tree/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki) · [复刻台账](../../../../../../../../docs/upstream/ledger.md#18-knowledge-wikim0)

### A57 与 K24 基线

夹具固定 17 条合成来源修订、20 道题、两类主体和三份语料状态，覆盖中文短词与繁简、英语和标识符、长会话/fork、跨文档、口径和同名实体、时态、无答案、权限干扰、注入、反证、遗忘和格式缺口。问题、版本、许可和期待引用在各路对照共用。统一回答协议固定 `claude-haiku-4-5-20251001`、temperature 0、输入最多 2,000 tokens / 16,000 bytes、输出最多 512 tokens。此次仅运行原词法，生成模型使用量和成本均为 0。 [夹具](../../../../../../../../packages/vault/test/fixtures/knowledge-benchmark.ts) · [固定排名](../../../../../../../../packages/vault/test/fixtures/knowledge-bm25-baseline.json) · [模型固定 ID](https://platform.claude.com/docs/en/models/haiku-4-5/overview)

Linux x64、i7-12700、8 逻辑 CPU、30.3 GiB、Node 24.22.1。每题按相同许可范围新建内存 FTS5，第一次查为冷查询，同一索引后续 30 次为热查询。索引体积取最高 `page_count × page_size`，RSS 为测试进程截至该组的峰值。输入过滤来自夹具，真实 Vault 权限留待 M3/M11 验证。

| 最大输入规模 | 建索引 p50/p95 | 冷查询 p50/p95 | 热查询 p50/p95 | SQLite 页体积 | 进程峰值 RSS |
| --- | --- | --- | --- | --- | --- |
| 15 文档，39,573 bytes 正文 | 2.050 / 4.640 ms | 0.165 / 0.332 ms | 0.077 / 0.167 ms | 45,056 bytes | 93,528 KiB |
| 10,015 文档，698,463 bytes 正文 | 320.063 / 376.334 ms | 0.243 / 0.737 ms | 0.084 / 0.561 ms | 2,916,352 bytes | 139,128 KiB |

两组 Recall@5、MRR@5、nDCG@5 分别为 0.9444、0.9444、0.9160。繁简两问各漏一份相关修订，fork 摘录排在原句之前，新增反证后旧批准仍排在首位。两道空答案题另验返回空。词法、向量/RRF、Wiki-only、auto 继续使用同一夹具评测，回答阶段另记引用正确、过期结论、缺口识别、更新成本、时延及资源占用。

### A58 Linux 向量探针

Electron 44.9.1 utilityProcess 中的 Node 24.22.0 / SQLite 3.53.4 成功加载固定 sqlite-vec `04d28bd21773981e2d266bbf6aa4efbd011eb4f6`（`v0.1.10-alpha.4`）。余弦 KNN 在同一查询内应用分区和准入行 ID，返回已知 `rowid=2`，距离 `0.19999998807907104`。分区外与分区内未准入的两条距离更近记录均排除。FTS5 编译选项已核对。子进程退出码 0。

M6 首选 sqlite-vec，在许可子集内取 Top-K，并测过滤和规模上限。候选安装位置是 ASAR 外的 `process.resourcesPath/knowledge-vector/<platform>-<arch>/vec0.<扩展名>`。探针以真实 Electron 解压目录的 `resources/knowledge-vector/linux-x64/vec0.so` 验证该布局。Linux 启动沿用仓库无头测试的 `xvfb-run` 与 `--no-sandbox`。扩展不可用时按规格评估受限精确余弦与词法降级。 [探针脚本](../../../../../../../../apps/desktop/test/probes/run-knowledge-vector-linux.sh) · [sqlite-vec 源码](https://github.com/asg017/sqlite-vec/tree/04d28bd21773981e2d266bbf6aa4efbd011eb4f6) · [Electron utilityProcess](https://www.electronjs.org/docs/latest/api/utility-process)

### §12.2.11 影子历史决定

两种方案各在临时库跑五次恢复。夹具有同一路径多个修订、改名、保留同一句合法正文的无关受管文件，以及旧路径、新路径和无关文件的真实 PendingHistory journal。中断点覆盖落墓碑、摘除版本、清理对象、清理 pending，并额外模拟摘除已执行但进度尚未落盘。恢复后检查 Git 所有 blob、目标版本桶和 pending，拒绝旧路径或实体的迟到写入，并恢复无关文件的待写版本。Git 方案使用隔离 index 重写线性 HEAD、对账影子 index、过期 reflog 并 GC，耗时 262.2–475.7 ms，会改掉重写链上无关版本的提交 ID。条目对象方案耗时 13.8–20.1 ms，保留无关版本 ID。耗时涵盖中断和恢复，不含夹具建库。

定案采用按条目保存受管版本对象。用稳定实体 ID 归档修订，路径改名保留别名，普通文件继续现有影子 Git。M8 在墓碑和可恢复清理意图落盘后，先阻断旧 ID、各路径和迟到写入，再清除版本桶、pending journal 与临时副本，最后复核清理结果。纳管已有路径时，M1/M8 联验该路径在原影子库中的旧对象与 pending 的处置。遗忘后的旧备份恢复和系统回收站再写回归 M8。 [隔离探针](../../../../../../../../plugins/versioning/test/knowledge-history-probe.test.ts)

### 已运行

固定提交的三份提示词及 LICENSE 已逐字节比对，cell 12 默认值及四段文本与上游求值一致。见 `prompt-parity.log`。

每条命令均持 `/home/wta/projects/huhu/temp/dev/verify.lock`，单文件或逐包串行。原始日志及试跑失败输出在 [M00-baseline 运行附件](../../../../../../../../temp/skills-hub/dev/2026-11-29-issue-18-knowledge-memory/M00-baseline/)。

| 命令 | 结果 |
| --- | --- |
| `volta run --node 24.22.1 pnpm exec vitest run packages/contracts/test/knowledge.test.ts` | 14 通过 |
| `volta run --node 24.22.1 pnpm exec vitest run packages/vault/test/knowledge-benchmark.test.ts` | 1 通过，两个规模的 Top-5 排名与冻结对照一致 |
| `volta run --node 24.22.1 pnpm exec vitest run plugins/versioning/test/knowledge-history-probe.test.ts` | 2 通过，见 `final-history-plumbing.log` |
| `apps/desktop/test/probes/run-knowledge-vector-linux.sh /home/wta/projects/huhu/temp/sources/sqlite-vec <本地 Electron 44.9.1 Linux x64 zip>` | 通过，见 `vector-probe-final.log` |
| `volta run --node 24.22.1 pnpm --filter <包名> run typecheck` | `@huhu/contracts`、`@huhu/vault`、`@huhu/plugin-versioning`、`@huhu/plugin-notes`、`@huhu/desktop` 均 0 错误 |

### 未运行

- 本票聚焦合同与隔离探针。真实入口及 A58 三平台离线词法和向量包内验收归 M11。没有需单独交 Lead 运行的 M0 E2E spec。
- Windows/macOS、release 打包、真实 SSH/密钥及真实远程 HC machine 未验证（用户自测）。
- Wiki、auto 和混合召回的真实模型/构建/回答质量待相应实施票运行。历史清理探针模拟持久化边界中断，生产写入争用、系统回收站和跨备份恢复留待 M8。

## Lead 验收

**通过**（2026-11-30，Lead t23z）核对了合同导出（33 个能力、ref@revision 往返）、R16-a–i 台账与原文 prompt、BM25 冻结对照、utilityProcess 载入 sqlite-vec 的 Linux 实测与影子历史两方案中断恢复（bb6b5831、9d00b06b、7ccc2c7a、953043c4）。A58 包内路径与 Windows/macOS 由后续票与用户自测补齐。

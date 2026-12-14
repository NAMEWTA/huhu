# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2rp
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rp/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rp/report02.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-08-whole-system-performance/evidences/01-baseline-and-invariants.md
- 执行结果 — done

## 成果与运行指针

工作目录 `/home/wta/projects/huhu`，本轮接手与交回前 main 均为 `c7c9813e7f0bef78c4ffaa98d560f607449a9ef9`。已核对 wta-ubuntu 默认 Core 0.1.22、ID `bf341a064d4a7cf3ad684180ce76bddb`、终端和清单。本次只新增两个文件，留在主检出供 Lead 集成，未提交。产品、启动分支、万篇驱动、P7 及业务验收报告均未改动。

- `packages/vault/test/watch-receipts-perf.test.ts` 使用临时 Vault、真实 VaultFiles 写入及独立读取实例、ReceiptLog、VaultWatcher 和 VaultIndex。默认九个小型用例，不加载度量助手。逐批核对事件及顺序，额外轮询并关闭排空后再核对，拒绝多发和漏发。覆盖空表、9,999 ms 命中、10,000 ms 过期、同尺寸末字节不符、同路径同版与异版多张回执、错版后重新匹配、两次自写间的外部覆盖、删除立即恢复和分批重建、暂存路径与跨批改名。回执时钟可控，跨批用例沿用 watcher.test.ts 的 Parcel 订阅回调及虚拟定时器，无真实等待。
- `packages/vault/test/watch-receipts-fixture.ts` 仅在显式采样时加载。通过原始文件操作和散列实现计数，包围真实快照和轮询调用，没有复制或替换回声判定。每个尺寸先预热一次空回执，再分别测空回执、有效、过期和错版。使用固定字节、全量 SHA-256、独立计算的版本及逐字节检查。1 MiB 快照和独立回读是计数正对照，防止探针失效被判为节省。A 的首次分类仍应整读一次，B 的空回执目标为 0 B 且不求散列，有效和错版仍必须核验完整版本。

### Lead 串行验收

按项目规则逐次核对名额、系统及祖先 cgroup、磁盘和 inode，重采样按重任务门槛执行并持续监测。默认与原回归各自单文件运行。

```sh
pnpm exec vitest run packages/vault/test/watch-receipts-perf.test.ts
pnpm exec vitest run packages/vault/test/watcher.test.ts
```

一次显式执行代表一对中的一个位置。下例为同版第 1 对，两个进程依次退出。仅切换标签不会切换实现，执行目录决定实际加载的代码。

```sh
HUHU_WATCH_RECEIPTS_PERF=1 HUHU_WATCH_PAIR=AA-01-1 pnpm exec vitest run packages/vault/test/watch-receipts-perf.test.ts
HUHU_WATCH_RECEIPTS_PERF=1 HUHU_WATCH_PAIR=AA-01-2 pnpm exec vitest run packages/vault/test/watch-receipts-perf.test.ts
```

同版从 01 到 05 各跑两侧，独立 A′ 对照可用 AA-06 至 AA-10 的第二位置切换到同版独立副本。B 就绪后，在 Lead 已核准的对应版本目录分别使用相同的两个测试文件。按第 01、03、05、07、09 对 AB，第 02、04、06、08、10 对 BA，逐对先 1 后 2。例子中的 A_ROOT 和 B_ROOT 指向各自已就绪的检出，单条执行，出现失败保留原件和缺口。

```sh
HUHU_WATCH_RECEIPTS_PERF=1 HUHU_WATCH_PAIR=AB-01-1 pnpm --dir "$A_ROOT" exec vitest run packages/vault/test/watch-receipts-perf.test.ts
HUHU_WATCH_RECEIPTS_PERF=1 HUHU_WATCH_PAIR=AB-01-2 pnpm --dir "$B_ROOT" exec vitest run packages/vault/test/watch-receipts-perf.test.ts
HUHU_WATCH_RECEIPTS_PERF=1 HUHU_WATCH_PAIR=BA-02-1 pnpm --dir "$B_ROOT" exec vitest run packages/vault/test/watch-receipts-perf.test.ts
HUHU_WATCH_RECEIPTS_PERF=1 HUHU_WATCH_PAIR=BA-02-2 pnpm --dir "$A_ROOT" exec vitest run packages/vault/test/watch-receipts-perf.test.ts
```

### 取数与边界

每次运行在对应检出下生成 `temp/dev/2026-12-08-whole-system-performance/watch-receipts/<配对标识>-<随机后缀>/`，终端打印 `[P03]` 和绝对路径。按 `manifest.json` 的版本、源码和测试散列、顺序及输入配对。保全 Vitest 退出状态和 `samples.jsonl`，每轮应有 12 条 `sample/` 正式记录，分开保留 `warmup/`、小文件控制和失败记录。核对同一尺寸、状态及 SHA-256，不能把轮内事件当成独立运行。每侧不足 100 次可比观测时保留逐次值，暂不报 P95。

- 取 `polls[0].classification` 的 bytes、reads、hashes 和 wallMs。该时间含快照之后的差异判断、回声分类和配对。首轮整体耗时见 `polls[0].wallMs`，快照单列为 snapshot。1 MiB 的快照仍需整读，不应计入空回执收益。Linux 的 storageReadBytes 为该进程轮询期间的存储读取增量，缺测为 null。
- `events` 保存每批到达时间、路径和变更、索引应用时段。`readbacks` 保存另一个 VaultFiles 实例的版本、完整散列和读取量。`latencyMs` 给出相对输入的首轮事件、索引完成及读回时间。自写先准备回执，未派发时事件时间为 null。原生批次的 250/500 ms 是可控时钟边界。
- 计量范围为本机轮询到同步索引和独立读回。未覆盖原生后端真实调度、跨进程或远端客户端、全树资源和混合负载，不从本实验单独推断整机收益。

### 未运行的验证

Lead 独占验证名额。本 worker 只核对身份与版本、读取项目及参考、用 `git diff --no-index` 人工审阅两份新增文件。未运行上述单测、性能采样、E2E、项目检查、安装、构建或服务器。没有本轮运行原件或已验证的性能数值，观察由本终端和本回执交回。

## 阻碍与接续

无实施阻碍。待 Lead 执行原实现对照，后续 B 使用实际候选代码和相同输入。任一正确性断言失败均应先保留对应配对标识、原始样本和日志。

## Lead 验收


已核对真实轮询入口、虚拟时钟和分阶段计数，接收测试。Lead 将原件目录统一为该 Change 下 tasks/03-vault-watch-receipts/，见 [P01](../../../../dev/changes/2026-12-08-whole-system-performance/evidences/01-baseline-and-invariants.md)。未验表示仍待实测。

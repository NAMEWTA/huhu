# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2rp
- task — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rp/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rp/report03.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-08-whole-system-performance/evidences/01-baseline-and-invariants.md
- 执行结果 — done

## 成果与运行指针

工作目录 `/home/wta/projects/huhu`。已核对 wta-ubuntu 默认 Core 0.1.22、ID `bf341a064d4a7cf3ad684180ce76bddb`、本终端和清单。接手时 main 为 `c7c9813e7f0bef78c4ffaa98d560f607449a9ef9`，交回前为 `213f6ede74abbae601d07d1e68139dd91820b175`。期间 Vault 回执与监听器有并入，检索和本次所用 Kernel 源文件未随这两次提交变化。本次只新增下面五个文件，留在共享主检出，未暂存、提交或推送。未改产品、P7、其他用例和业务证据。

- `packages/vault/test/search-restricted.test.ts` 用 100 篇等长文档按可见集合独立算单词与多词 BM25，预置逆序路径和同分截断。覆盖 0/1/10/50/100%、中英文、前缀交集、无命中、kind、limit、可选实体 ID 和全字段。另让全库前五均隐藏，改变隐藏词频和长度，逐步改名、删除、重插、等长更新与撤权，每个检查点另建仅含可见文档的无过滤索引。
- `packages/kernel/test/search-restricted-fixture.ts` 与 `packages/kernel/test/search-restricted.test.ts` 沿用 knowledge-access.test.ts 的主体和分派装配，按固定顺序用 VaultIndex.refreshPaths 摄入隔离文件。通过注册的 vault.search 和真实 KnowledgeAccessGate 区分未开放、合法空集、未装守卫、active 但不禁批量与受限全允许。验证两主体并发、同大小替换、硬链接、跨域符号链接、恢复和扫描中撤权。故意错序、错分、添字段、少行或把拒绝当空集均要求对照报错。种入 498 条变长记录，再核对桌面与外部成功、拒绝、499/500/501 及后续窗口的内存、原始行、重开顺序和元数据边界。
- `packages/kernel/test/search-restricted-perf.test.ts` 与 `packages/kernel/test/search-restricted-stages.ts` 分离普通用例与显式采样。万篇等长语料采用 index.bench.ts 的定长唯一标记。plain 和 stages 使用同一场景顺序，每种查询预热 1 次再取 5 次。记录主体、开放、授权快照、请求 ID、预期、实际响应、分派耗时、进程 CPU、文件尺寸、Linux 进程 write_bytes 增量和逐次持久读回。P07 与 P02 共用同一次请求，审计自报 ms 在 add 前取值。
- stages 额外记录守卫、真实路径和 lstat、同键与异键和硬链接提前拒绝、规则 filter 谓词实际调用数、内容校验、SQL prepare、八列遍历与 UTF-8 文本字节、临时表创建、事务、插入、关闭、BM25 含排序与取回、知识投影、审计追加和窗口重写。4 条目录规则固定可见率矩阵，半可见另比 104 条规则和等规则数下 100 条带文件摘要验证的规则。别名在索引后替换，计时前按磁盘事实分类。探针检查当前 A 的扫描行、插入行、主体和审计写量，后续若改变算法需按新阶段重核计数。

### Lead 串行运行

在仓库根逐条执行，每项启动前按 AGENTS.md 复核唯一验证名额、系统及父 cgroup、磁盘和 inode。万篇采样和 E2E 按重任务准入与持续监测。

```sh
pnpm exec vitest run packages/vault/test/search-restricted.test.ts
pnpm exec vitest run packages/kernel/test/search-restricted.test.ts
pnpm exec vitest run packages/vault/test/search.test.ts
pnpm exec vitest run packages/vault/test/search-large.test.ts
pnpm exec vitest run packages/kernel/test/knowledge-access.test.ts
pnpm exec vitest run packages/kernel/test/dispatcher.test.ts -t '审计'
HUHU_RESTRICTED_PERF=plain pnpm exec vitest run packages/kernel/test/search-restricted-perf.test.ts
HUHU_RESTRICTED_PERF=stages pnpm exec vitest run packages/kernel/test/search-restricted-perf.test.ts
HUHU_RESTRICTED_PERF=prefix pnpm exec vitest run packages/kernel/test/search-restricted-perf.test.ts
```

实际业务票名为 `02-scoped-search`。每次显式采样新建 `/home/wta/projects/huhu/temp/dev/2026-12-08-whole-system-performance/tasks/02-scoped-search/<模式>-<随机后缀>/`，在终端打印路径。查看 manifest.json 的提交和输入散列、corpus.json 的语料、分派模式的 scenarios.json、samples.ndjson 的逐次记录与 completed 终态。未启用时跳过计量。prefix 为按 12 月 12 日研究参数重建的单线程诊断，半可见、唯一标记、limit 5、8 和 24 次每秒各 4 秒，保留预定到达、实际开始、返回、含断言完成和排空。当前检出未找到旧容量探针及原始语料，不可直接接续旧吞吐数值。

真实 MCP 和 Web 混合入口可由 Lead 用现有 spec 单独校准。按该 spec 的构建要求准备后运行，输出目录应尚未创建。本派发未修改 E2E。

```sh
HUHU_MIXED=calibrate HUHU_MIXED_OUT="$PWD/temp/dev/2026-12-08-whole-system-performance/tasks/02-scoped-search/mixed-$(date +%s%N)" pnpm e2e tests/e2e/perf-mixed.spec.ts -g 'mixed calibration'
```

### 最有辨识度的下一实验

先在相同半可见、满审计窗口下配对重复 plain 的 visible-50、more-rules、current-bytes，先看宽词再比唯一标记。用 stages 核实扫描与插入行数一致，区分规则数和内容核验带来的增量。按无插桩平均服务时间 S 毫秒估算 24 次每秒的单服务者必要节省量 max(0, S − 1000/24)。若八列搬运即使归零也不足以跨过缺口，优先试同守卫内缩小规则集合，并复核异键、撤权与 100% 可见退化。若审计占主导，将同一请求的追加与重写差额交 P07，只计一次。阶段计时含嵌套和探针成本，不直接相加或当成产品收益。

## 阻碍与接续

源码交付无阻碍。已逐份用 git diff --no-index 阅读新增差异并复查主干变动。观察随本回执交回。

### 未运行的验证与限制

Lead 独占验证名额，未运行单测、采样、类型检查、其他项目检查、安装、构建、服务器或 E2E，尚无运行原件、通过结论或性能数据。分派测量止于进程内 Dispatcher.call，使用合成授权状态和真实规则守卫，未加载 Notes 发布链。前缀点没有独立客户端，尚未测真实 huhu call、MCP 网络、工作台交互、服务端排队、全树资源或混合负载。Windows 略过符号链接，硬链接仍需临时卷支持。审计覆盖正常写入与重开，崩溃、拒写、外部审计查询过滤和清空权限留给 P07。完整验收由 Lead 另记业务报告。

## Lead 验收

已回读受限检索、排序和审计对照，Vault 单测 6/6、Kernel 单测 4/4 通过。万篇及阶段诊断待测。交付脚本提交 09c7e1b8d，见 [P01](../../../../dev/changes/2026-12-08-whole-system-performance/evidences/01-baseline-and-invariants.md)。

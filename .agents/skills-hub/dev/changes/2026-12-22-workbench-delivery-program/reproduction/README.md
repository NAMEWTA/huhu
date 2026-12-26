# 云端复现材料

**临时交接目录。** 在整批开发、验收和复盘取证完成后，将必要结论及复现步骤写入正式报告，删除整个 `reproduction/`（含本文件），修正所有失效引用。删除项随复盘和知识更新一起提交并再次推送到 `main`。详见[清理要求](../program.md#5-删除临时交接材料)。

这里保存 2026-12-23 使用的诊断源码和一份统计摘要，供重新取证。运行前先读[交接](../handoff.md)和根指令，检查主机预算并独占验证时段。仅使用隔离测试库。脚本会在自身目录产生数据，应先复制到当前检出忽略的 `temp/` 下。下列命令按仓库根的 POSIX shell 书写，目标目录应当不存在。切到旧提交或独立分支时，先从最新主线取得本目录。

## A01 与 A12

- [E2 校准驱动](e2/run.mjs) 的 10 个模块对应 [a12-old-cal1 统计](metrics-a12-old-cal1.json) 中的 `driver` 哈希。原测量在 Windows、`b2897753d` 上，产品等同 `f5f3dffdc`。统计来自合成数据，含原始文件摘要和测量环境。未上传运行日志或测试资料库。
- 在具备完整 Git 历史且已安装依赖的干净检出中，以相同驱动分别对旧、新两侧运行。`--root` 指向被测检出的绝对路径。按实填写电源和负载，以下为未知时的示例。不要把 Windows 原数值和云端新数值直接算作性能变化。

```sh
src=.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/reproduction
mkdir -p temp
test ! -e temp/a01-e2 && cp -R "$src/e2" temp/a01-e2
node temp/a01-e2/run.mjs --root "$PWD" --phase dispatcher,index,reads,restricted,watch --label cloud-check --power unknown --idle unknown --timeout-sec 1800
```

使用 [readback-stats.py](readback-stats.py) 传入一份或两份新生成的 `report.json` 路径，保留各自同目录的 `events.ndjson`。核对全部成功数、失败数、输入指纹和环境差异。上述五阶段只覆盖 A12 对应子集。长文、导入、SFTP 等其他场景仍以 [A01 原票证据](../../2026-12-22-product-perfection-overhaul/evidences/01-perf-baselines-e1-e3.md) 为准。

## U01 与 A13

从此目录把 [lead-graph-hit](lead-graph-hit/) 和 [lead-four](lead-four/) 分别复制为被测检出的 `temp/lead-graph-hit` 和 `temp/lead-four`。须保持层级，测试通过相对路径复用正式夹具。在对应提交安装依赖、重新构建桌面后，从检出根单独运行以下两项。Windows 必须先隔离整个进程树。

```sh
pnpm exec playwright test --config temp/lead-graph-hit/playwright.config.ts --workers=1
pnpm exec playwright test --config temp/lead-four/playwright.config.ts --workers=1
```

第一项用于观察工作区图的左缘命中与首次打开。第二项用于验证受保护四槽和双终端。`connected.spec.ts` 的 SHA-256 是 `c3824b418e3644478c64b26e244afc4d5dbe664dc1596ef436125c0af7b1b33b`。A13 与 A05 的组合失败另按[试合并记录](../../2026-12-22-product-perfection-overhaul/evidences/13-ws-subscribe-first-and-safe-keepalive.md#试合并与暂停)复现，保留 trace。

## Windows 专用诊断

[独立桌面启动器](run-isolated-desktop.ps1) 接收 `-FilePath`、`-Arguments`、`-WorkingDirectory` 等参数。使用绝对可执行文件路径，在独立桌面运行整个测试进程树，超时后复查残留。云端不能提供该环境时转交具备条件的 Windows 验证机，不占用用户桌面。

[E1/E3 的 D7 诊断驱动](e13-assets-d7/run.mjs) 在 desktop 模式会校验 Windows 独立桌面。Web 模式的 D7 原始记录也在该环境取得。复制 `e13-assets-d7` 到被测检出的 `temp/`，确保桌面构建信息与 Web 产物匹配。由启动器运行 Node，传入 `temp/e13-assets-d7/run.mjs --root "<检出绝对路径>" --mode diagnostic --suite assets --host web --case notes --runs 1 --power unknown --load unknown --hz unknown --tier L1`，按实修改环境参数。这是复现 Web Notes Worker 计量失败的版本，仍需补取证据。


### A01 补采（旧侧和候选同条件，未执行）

旧侧产品为 `81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1`（所留旧报告的 `f5f3dffdc` 与它产品等同）。分别使用干净检出、匹配的真实构建、同一版本的探针。D8 Web Notes 专用 Worker 的网络响应候选，仅在隔离测试库、原同源回环 GET、唯一原页面请求、活的 dedicated worker、已完成且在原时间窗内的记录全部匹配后，于封窗后读取页面会话保留的同一 requestId 响应或缓冲。不暂停、不重发、不记录响应体、路径、URL 或授权信息；仅保留长度、摘要和匹配/失败原因。部分、错体与源码附注不计入已实收，单长度吻合也不能使本轮通过。若仍取不到体，保留原失败，不能推定已经通过。D8 与旧 D7 指纹不同，两侧需要同一版 D8。

长文仅对同一原 10,000 笔记/2,000 任务/50,000 B 目标测试，继续使用 `--phase editor`；离线统计还要核对 `events.ndjson`，保留原 89 秒窗、20 次输入、一笔原保存、对应 Dispatcher 及原应答、真实 UI/磁盘/API 回读。无完整回执时 p95 留空，不换键重发、改窗口、减规模或把迟到回读改判为成功。旧样本及其统计不覆盖。

### 临时资源预算的使用范围

E2 默认资源门槛仍为启动/运行 RAM 20/6 GiB；相关卷 41/40 GiB（含 1 GiB 写入预留）；磁盘/ inode 使用率不超过 85%/90%。如本次实际授权明确允许使用更低资源，可在隔离验证环境显式附加 `--resource-budget 6,2,6,3`（顺序：启动 RAM、运行 RAM、启动卷余量、运行卷余量，单位 GiB；具体值按本次授权，不是长期规则）。原默认不变。报告保存 resourceBudget、真实 MemAvailable、可见 cgroup v2 各级 finite 限制余量、实际缓存/临时/检出卷；cgroup 不可见不代表无上限，须由 Lead 补主机记录。外部仍监视进程树、磁盘及 OOM，红线异常只停本批，保留首败；不同资源预算或驱动指纹不得拼成性能比较。未获得用户放行时不得采用该选项。通过低资源运行并非自动取得原正式宿主性能结论。

资源采样前由 Lead 为本批预先创建独占的真实磁盘缓存/临时目录，并显式设置 XDG_CACHE_HOME、PNPM_HOME、PLAYWRIGHT_BROWSERS_PATH、ELECTRON_CACHE、ELECTRON_BUILDER_CACHE、COREPACK_HOME、npm_config_cache、TMPDIR/TMP/TEMP。记录 pnpm 实际 store、Node/Corepack、浏览器/打包缓存及检出和驱动实际所在卷；未创建或未设置的环境变量不等于已监测默认路径，若实际路径无法确认，不能据此判资源门槛通过。旧侧与候选使用同一监控来源和预算，路径可不同但存储介质及工作口径须可比。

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

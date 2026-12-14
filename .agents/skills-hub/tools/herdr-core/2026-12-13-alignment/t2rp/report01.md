# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2rp
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rp/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rp/report01.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-08-whole-system-performance/evidences/01-baseline-and-invariants.md
- 执行结果 — done

## 成果与运行指针

工作目录 `/home/wta/projects/huhu`。已核对 wta-ubuntu 默认 Core 0.1.22、ID `bf341a064d4a7cf3ad684180ce76bddb`、本终端与清单。开工 main 为 `429675fd3cbb01436078e01055377609d304f8d3`。共享主检出在实施期间推进，交回前 HEAD 和 `apps/desktop/out/build-info.json` 均为 `c7c9813e7f0bef78c4ffaa98d560f607449a9ef9`。原样严格用例的开工版结果已由 Lead 单独保存。采样时请按实际制品分组。

本次只新增以下五个文件，均留在主检出供 Lead 集成。未提交，未改原 spec、产品、原型、权限、业务验收正文或其他派发文件。

- `tests/perf/scale-baseline-run.mjs` 串行调用 Playwright，复用原 perf.spec.ts 的五项前序。核对原顺序、数量和每项通过状态，跳过或中止会保留原因与缺测。每轮独立进程、临时库和默认全新 profile，按独立、固定前序各五轮交错。单次树超限继续采样，最终仍按 6,000 ms 判失败。
- `tests/e2e/perf-scale-baseline.spec.ts` 用 `createScaleVault` 一次生成，按清单和 SHA-256 逐轮核对副本。保留原六段外层时钟和 Engine RSS 门槛，另验目录 200 条路径、已渲染子集、指定正文可编辑、首次索引完成响应里的真实命中、1,000 条任务路径、首改保存回执版本及磁盘完整字节。
- `tests/e2e/helpers/scale-baseline-diagnostics.ts` 诊断单独跑一对。记录根及子目录、能力请求 ID、字节和响应时点，分开行出现、可点击探测、可信输入、长任务和长帧，Linux 另采系统压力和磁盘队列。Modern Web Guidance 已在 /tmp 完成搜索和取回，观察器按支持情况启用。Node 与渲染器各用自己的单调时钟。
- `tests/perf/scale-baseline.ts` 提供清单、配对、汇总与独立预期。`tests/perf/scale-baseline.test.ts` 覆盖负对照、目录与索引差异、构建中改写改名删除、取消重建、故障及从盘重开后的标签和反链。

### Lead 串行验收入口

按项目准入、隔离和运行中监测规则，在已构建且冻结的主检出执行。原严格检测如需在新制品上重取，先使用下列原命令。定向单测单文件运行。驱动自行指定单 worker、零重试，额外诊断不并入 A/A。

```sh
isolate="$PWD/temp/dev/2026-12-13-program-system-alignment/integration/start-429675fd3/isolate"
export HUHU_HOMECLI_HC_BIN="$(command -v hc)"
"$isolate" env HUHU_PERF_STRICT=1 pnpm e2e tests/e2e/perf.spec.ts -g scale-vault --workers=1 --retries=0
pnpm exec vitest run tests/perf/scale-baseline.test.ts
"$isolate" node tests/perf/scale-baseline-run.mjs aa copied
```

首轮输出 `[P01]` 后的路径在 `temp/dev/2026-12-08-whole-system-performance/scale-baseline/` 下。用其中实际含 `inventory.json` 和 `vault/` 的目录名替换下面的 `run-XXXXXX`。所有后续命令沿用同一份输入。复用 profile 的交叉对照仅在分歧时追加，按组各持有一个 profile。

```sh
export HUHU_SCALE_SEED=run-XXXXXX
"$isolate" node tests/perf/scale-baseline-run.mjs aa settled
"$isolate" node tests/perf/scale-baseline-run.mjs diagnostic copied
"$isolate" node tests/perf/scale-baseline-run.mjs diagnostic settled
"$isolate" node tests/perf/scale-baseline-run.mjs aa copied reuse
```

每次独立目录的 `summary.json` 保存版本、制品及锁文件散列、计划、逐次树时长、超限、最大值和中止情况。各轮 `sample.json` 保存分段、搜索、读回及可用诊断，另存 Playwright JSON。复制后全读校验预热文件，settled 再对副本逐项 fsync 并固定等待 2 秒。生成、复制、校验、落盘和等待均排除在启动时钟外。未清系统缓存，不能据此推断冷页缓存表现或设备已完全空闲。

### 已做与未运行

仅执行身份、版本和文件核对、资料阅读、指南查询及 `git diff --no-index` 等人工差异自检，观察由本终端和本回执交回。Lead 独占验证名额，本 worker 未运行单测、E2E、驱动、类型检查、lint、构建、安装或服务器，没有新增运行样本或性能结论。

## 阻碍与接续

无实施阻碍。待 Lead 实测。诊断探针由引擎就绪后装入，浏览器观察不到的引擎三次快照、内部索引批次、脏路径、服务排队和实际合成显示时点均未推算。故障恢复使用小型真实 VaultIndex 单测，未覆盖万篇 Electron 异常退出重开。若触发中止，请保留该目录和失败阶段，缺测不计为通过。

## Lead 验收


Lead 已复核五份文件，调整 Vitest 收集与本票输出根，[P01](../../../../dev/changes/2026-12-08-whole-system-performance/evidences/01-baseline-and-invariants.md) 记实际运行结果。源码派发 done。

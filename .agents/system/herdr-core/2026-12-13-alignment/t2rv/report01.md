# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2rv
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rv/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rv/report01.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-08-whole-system-performance/evidences/01-baseline-and-invariants.md
- 执行结果 — done

## 成果与运行指针

工作目录 `/home/wta/projects/huhu`。开工 main 为 `429675fd3cbb01436078e01055377609d304f8d3`，交回前共享检出的 HEAD 为 `c7c9813e7f0bef78c4ffaa98d560f607449a9ef9`。本终端未切换检出、提交或推送。已用 `hc server status`、`hc get t2rv`、环境和清单核对 wta-ubuntu 默认 Core 0.1.22，ID 为 `bf341a064d4a7cf3ad684180ce76bddb`。已回读新增源码及产品契约，观察经本终端和回执交回，无运行附件。

仅新增下列五个文件，待 Lead 集成。

- `tests/e2e/perf-mixed.spec.ts` 提供独立的校准和正式采样入口，按单调时钟预排，停发后追踪在途项，保存失败和核对结果。
- `tests/e2e/helpers/mixed-vault.ts` 用语义仓储生成固定任务，按真实知识策略和两把隔离工具密钥建立 MCP 会话，核对发现、预期命中、目录权限及运行前后可见文件。10,000 篇中每主体可见 4,999 篇共享和 1 篇专属，另有 1,000 个不同 ID 的任务。普通文档以相对路径为标识。
- `tests/e2e/helpers/mixed-actions.ts` 在登录的 Web 页调用 tasks.update，等待桌面真实事件、tasks.read 和磁盘版本。外写用临时库内暂存后原子发布，桌面分段读回、核对散列与索引。附件位于 MCP 不可见目录，任务正文替换保持词数。一次性任务提醒预登记，核对事件、历史、操作引用、唯一副作用和持久通知。另存审计前后快照并与磁盘逆序核对。
- `tests/perf/mixed-protocol.ts` 固定到达顺序、四类期限及独立 BM25 预期，按原组归属统计 G、各旅程分子和分母、分钟积压、排空。连续两次分钟积压净增作为本入口的增长标记。少于 100 条正确样本时 P95 留空。未知终态不报已排空，最终核对失败时 G 留空。
- `tests/perf/mixed-protocol.test.ts` 覆盖权限串读、错分、并列顺序、持续档排程、预热错误、缺项、超期、排空和伪造或重复回执。Modern Web Guidance 已在 /tmp 完成 search 和 retrieve，跨端业务读回与视觉呈现分开。

### Lead 串行验收命令

每次在项目根核对资源和验证名额。E2E 先确认已构建的桌面与 Web 制品对应所取样版本。以下输出目录需尚不存在，每轮换名，保留此前样本。

```sh
pnpm exec vitest run tests/perf/mixed-protocol.test.ts
base="$PWD/temp/dev/2026-12-08-whole-system-performance/tasks/01-baseline-and-invariants"
HUHU_MIXED=calibrate HUHU_MIXED_OUT="$base/mixed-cal-01" pnpm e2e tests/e2e/perf-mixed.spec.ts -g 'mixed calibration' --workers=1 --retries=0
HUHU_MIXED=measure HUHU_MIXED_G=1 HUHU_MIXED_WARMUP_SECONDS=60 HUHU_MIXED_MEASURE_SECONDS=300 HUHU_MIXED_OUT="$base/mixed-A-g1-01" pnpm e2e tests/e2e/perf-mixed.spec.ts -g 'mixed workload' --workers=1 --retries=0
```

校准仅一组、六次查询及三次写入或到期动作，8 秒排程，独立建库，G 为空。正式采样一次一个档位，按协议 1、4、8、12、16、20、24 和中间整数补档，由 Lead 按相邻失败和积压决定下一次运行。分段须是整数个完整组，总组数至多 1,000。持续复验用 `HUHU_MIXED_MEASURE_SECONDS=1800`。默认 1 MiB，另测突发用 `HUHU_MIXED_MIB=32`。预登记提前量默认正式为组数加 10 秒、校准为 8 秒，可用 `HUHU_MIXED_LEAD_SECONDS` 指定。若登记超出起点直接失败，修改提前量后重取可比对照。

输出中的 `inputs.json`、`seed.json`、`access.json`、`before-*.json`、`after-*.json`、`clock.json` 和 `registration.ndjson` 保存预期、散列、可见集与时钟。`setup.ndjson`、`stages.ndjson`、`events.ndjson`、`samples.ndjson` 保留发起、响应、桌面事件、终态和各阶段时间。按 id 对齐 inputs 与 samples，使用 `summarize(inputs.protocol, rows)` 可复算计时分项，另核对 `receipts.json`、`audit-*.json`、`summary.json` 和 `verdict.json`。校准或缺少完整核对结果的轮次不能签收容量。

### 未运行的验证

按派发单，Lead 独占验证名额。本终端未运行单测、E2E、类型检查、lint、构建、安装、服务器或性能实验。尚无校准、A/A、A′、分档、30 分钟持续、故障或资源实测结果。

## 阻碍与接续

源码交回无阻碍。当前内置 MCP 分派会重新生成内部请求 ID，网关审计表不含客户端关联 ID。仅按真实 JSON-RPC ID 关联客户端各阶段，服务端逐项到达、开始时间保留未知，不能依赖并发返回顺序反推。权限分支通过实际授权、路径差异、隐蔽词和可见集分数核对，未在产品内加探针。Web 为已登录工作台的真实能力调用，未计入鼠标、键盘和画面呈现。主档固定 50% 语料可见率，其他权限矩阵、服务端细分归因、审计重开和全树资源由对应票及 Lead 另验。交回不代表业务验收。

## Lead 验收


已回读五份交付、预排、真实请求路径与校准入口。接收源码，服务端计时缺口保留。单测、校准与全树采样仍待验，见 [P01](../../../../dev/changes/2026-12-08-whole-system-performance/evidences/01-baseline-and-invariants.md)。

# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2rv
- task — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rv/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rv/report03.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-08-whole-system-performance/evidences/01-baseline-and-invariants.md
- 执行结果 — done

## 成果与运行指针

工作目录 `/home/wta/projects/huhu`，分支 main。开工主干 `429675fd3cbb01436078e01055377609d304f8d3`，本轮开始时 HEAD 为 `f31bb59254b0aca4a347e27ec5a4c65b272507a6`，源码复读时共享 HEAD 为 `213f6ede74abbae601d07d1e68139dd91820b175`。已用 hostname、HC_TERMINAL_ID、hc server status、hc get t2rv、topic 与 manifest 核实 wta-ubuntu 默认 Core 和本轮地址。改前以 sha256sum 对照 t2s9/report01.md，五项均匹配。按改前内容逐份阅读 diff，改动留在共享工作区，未提交、推送或动其他源码。观察经本终端和本回执交回，无实测附件。

| 文件 | 改前 SHA-256 前 12 位 | 交回 SHA-256 前 12 位 |
|---|---|---|
| `tests/perf/mixed-protocol.ts` | d5733ee5eed0 | bc4e7347101f |
| `tests/perf/mixed-protocol.test.ts` | d191d922087a | 0f366ae29c14 |
| `tests/e2e/perf-mixed.spec.ts` | da6bd20990f4 | 2dca8a9a566a |
| `tests/e2e/helpers/mixed-actions.ts` | b2cee099f21e | b232bd6a3ea9 |
| `tests/e2e/helpers/mixed-vault.ts` | 1720ede52291 | a44a163a06d5 |

1. 正式入口和离线复算均核对 60 秒预热、300 秒正式测量或 1800 秒持续复验、组数和停发时间。其他正式窗口直接拒绝。8 秒校准仍无 G。保留各档、预排、四项期限、95% 比例、排空、积压和资源约束。
2. 依 `packages/kernel/src/mcp.ts` 的内置只读工具返回格式，查询分别用独立预期检查结构化数据与唯一文本块解析值，再核对二者严格一致。拒绝额外块、不可解析文本、重复键遮盖、受限路径、错分和两侧不一致。目录读取也核对两种表示，再对照各主体的可见文件清单。查询原件在 probe 和 stages 的 result 中保留双表示。
3. 依 `gateway-audit.ts`、`dispatcher.ts` 和 `capabilities/system.ts` 核对最近 500 条、磁盘与列表逆序、可见查询元数据和余下旧记录。summary 与 verdict 的 audit 分列保留上限、计划数、核实数、超窗数和可见窗口结果。全轮 `wholeRunVerified` 留空值 null，`separateVerification` 标 P07。g=4 常规轮含预热共 1440 次查询，最多核实末 500 条，前 940 条超窗。即使未超窗也缺逐请求关联、写入告警和重开证据。取消笼统 verified，observationsValid 只表示本轮可观测核对，G 和 timingEligible 为计时结果，sustained 仍为 null。可见核对或制品核对失败会令 G 为空且该轮失败。
4. 启动前拒绝已设置的 ELECTRON_RENDERER_URL，含空值。核对 Electron 实际应用目录、内置工作台文档、重载后文档和已登录 Web 工作台来源。按启动目录用 `tests/perf/scale-baseline.ts` 的 inventory 计算 desktop/out 和相邻 web/dist 的路径及字节摘要，在 setup.ndjson 的 start、builds-after 留存并比对，summary.builds 留起始值。目录快照不能检出两次读取之间发生后又复原的改动。Modern Web Guidance 已在 /tmp 完成来源核对的 search 和 retrieve，Web 按解析后的完整来源比较，桌面自定义协议按精确文档地址核对。
5. 保留原 5 个单测并补 4 组用例。覆盖 g=4 零预热 15 秒反例、复算伪造、MCP 单侧泄漏和双侧错误、499/500/501 边界及漏写首条仍有相同尾部、错误来源、缺失入口和两套制品分别变动。

### Lead 串行复验

先核对 AGENTS.md 资源门槛、独占名额及同一冻结制品，沿用隔离 HOME、会话总线、凭据和显示环境。下列命令逐项运行，校准确认后再测正式档。输出目录须全新。沿用 task02 的全树包装入口，先确认其单测和试运行结果。

```bash
cd /home/wta/projects/huhu
pnpm exec vitest run tests/perf/mixed-protocol.test.ts
base="$PWD/temp/dev/2026-12-08-whole-system-performance/tasks/01-baseline-and-invariants"
env -u ELECTRON_RENDERER_URL HUHU_MIXED=calibrate HUHU_MIXED_OUT="$base/mixed-cal-03" node tests/perf/process-tree.ts --out "$base/tree-cal-03" -- pnpm e2e tests/e2e/perf-mixed.spec.ts -g 'mixed calibration' --workers=1 --retries=0
env -u ELECTRON_RENDERER_URL HUHU_MIXED=measure HUHU_MIXED_G=1 HUHU_MIXED_WARMUP_SECONDS=60 HUHU_MIXED_MEASURE_SECONDS=300 HUHU_MIXED_OUT="$base/mixed-A-g1-03" node tests/perf/process-tree.ts --out "$base/tree-A-g1-03" -- pnpm e2e tests/e2e/perf-mixed.spec.ts -g 'mixed workload' --workers=1 --retries=0
```

按既定升档与停止规则接续。g=4 用新目录核对超窗标记，持续复验改用 HUHU_MIXED_MEASURE_SECONDS=1800。计量工具改动后按 validation.md 重新取可比 A。联读 setup、inputs、clock、probe、stages、samples、audit-before、audit-after、summary、verdict 及同轮全树原件。

### 未运行的验证

Lead 独占验证名额。未运行本轮单测、E2E、类型检查、lint、构建、安装、服务器、校准、分档或持续实验。前次 5/5 仅属改前版本。新断言、真实制品、计时开销及跨端结果待验。

## 阻碍与接续

源码交回无阻碍。审计按请求逐项写入、告警、清空与重开恢复由 P07 另验。混合采样未给出整轮审计或容量签收结论，未改 P7、产品权限或业务验收报告。

## Lead 验收


已核对双表示、窗口、审计上限、制品核验与新增反例，提交 d81201932。修正后单测 9/9，校准和实测仍待执行，见 [P01](../../../../dev/changes/2026-12-08-whole-system-performance/evidences/01-baseline-and-invariants.md)。

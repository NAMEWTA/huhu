# P00 离线原型走查与用户确认 — 验收证据

- **结论**：Linux 离线原型复核与用户实施确认已完成。
- **确认版本与指纹**：`782f19089f257d2bd828a138f876c1fb3726eb8c41e4f06eae8e38d0c3934f62`（21 个离线文件，`.agents/dev/changes/2026-12-01-v001-ux-repair/prototype/`）
- **用户确认记录**：2026-12-01 用户 `/goal` 指令授权按确认原型实施，登记于 [prototype-review.md](../prototype-review.md)（提交 `e6d3017e`）与 [program.md](../../feature_2026-11-30-program-workbench-wave/program.md)（提交 `c2bcaa50`）。

## 逐页复核摘要

| 入口 Hash | 对应反馈图 | 离线原型覆盖与核对结果 |
| --- | --- | --- |
| `#chrome` | 图 1、2、8、9 | 透明窗控与模态遮罩联动、标准/紧凑/窄宽 Select 垂直居中及原生回退 |
| `#timezone` | 图 3、9 | 设置页单一全局时区、UTC↔台北切区跨午夜/跨月、DST gap/fold、第三方账单与 HomiBook 来源区例外 |
| `#tasks` | 图 4 | 列表行首单一三态状态菜单、键盘导航、只读禁开与未开始 Agent 限制 |
| `#homecli` | 图 5、6 | 本机/远端同机归组与派生 Space、点击直达活终端、保存为常用 Space、最后退出与断线反馈 |
| `#ssh` | 图 7 | 抽屉与独立文件页签单行地址栏/工具栏/更多菜单/归档，以及监控、传输、转发、工作区运行、共享工具五个相邻面板 |

## 原型截图基线与实机对照

- 离线浏览器基线采集脚本：`temp/dev/2026-12-01-v001-workbench-completion/capture/proto-capture.mjs`（覆盖全部 5 份确认原型 176 个状态，其中 v001 含 26 项实机对照状态）。
- 完整 Linux 整合候选验证与用户实机自测边界见 [P06-linux-candidate-acceptance.md](P06-linux-candidate-acceptance.md)。

[对应实施票](../tasks/P00-prototype-confirmation.md)

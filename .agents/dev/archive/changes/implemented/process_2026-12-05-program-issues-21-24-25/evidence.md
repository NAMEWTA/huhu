# 开发交付与归档

七项开发按 61 张实施票归档。本次只认证代码、配套文档与已完成的实测，未通过的性能项仍保留原始失败结论。

- [复核前候选 6b67391ec](https://github.com/NAMEWTA/huhu/commit/6b67391ec0b2f0e5eae0bcd9c9f880b23fbcb10d)。目标分支 `batch/seven-validated-patch`。2026-12-13 用户明确由本人后续决定合入 main 与正式发布。本轮按开发范围归档，版本文件中的 0.0.4 为候选号。
- [开发认证与六项修复](review-closure.md)。
- [独立 GPT 6.3 Astra xhigh 开发复核](../../../../../system/herdr-core/2026-12-12-seven-independent-review/t2rj/report01.md)。分票记录保留当时的过程状态，复核发现及后续结论以本页和批次结果为准。
- [复杂验证](../../../../changes/2026-12-13-seven-integrated-verification/plan.md)独立安排。Web 1280 动效预算未通过。未做人工手操。A01 第二台实体电脑与 G05 Android Chrome、iPhone Safari 真机证据当版豁免，同机独立网络与 Chromium 仿真均单列。
- 归档到 `process_2026-12-05-program-issues-21-24-25`。

- [2026-12-05-issue-25-plugin-default-enabled](../feature_2026-12-05-issue-25-plugin-default-enabled/evidence.md)
- [2026-12-05-issue-24-automations-refactor](../feature_2026-12-05-issue-24-automations-refactor/evidence.md)
- [2026-12-05-issue-21-web-h5-unified-host](../feature_2026-12-05-issue-21-web-h5-unified-host/evidence.md)
- [2026-12-05-issue-27-task-tree-and-detail](../feature_2026-12-05-issue-27-task-tree-and-detail/evidence.md)
- [2026-12-06-issue-28-homecli-unified-hc-terminal](../refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/evidence.md)
- [2026-12-06-whole-project-ux-and-apple-motion](../feature_2026-12-06-whole-project-ux-and-apple-motion/evidence.md)
- [2026-12-07-core-ui-plugin-contract](../architecture_2026-12-07-core-ui-plugin-contract/evidence.md)

## 验收分层

[复盘](retrospective.md) · [宿主与插件知识](../../../../notes/context/workbench.md) · [统一计划](../../../../notes/context/tasks-and-automations.md) · [终端](../../../../notes/context/agent-launch.md) · [网关](../../../../notes/context/mcp-gateway.md) · [设计系统](../../../../notes/context/design-system.md) · [验收经验](../../../../notes/errors/release-and-acceptance-pitfalls.md)

Linux 原件在 `temp/dev/2026-12-10-seven-release/frozen-6b67391ec0b2f0e5eae0bcd9c9f880b23fbcb10d/`。按 review-index.md、impact.txt、commands、artifact-commands、status.tsv 和 artifact-status.tsv 核对构建、环境、首次失败与复验。程序中的十一条组合旅程以 program-journey-coverage.tsv 与附加原件区分，发行环节尚未执行。

| 项目 | 证据与边界 |
| --- | --- |
| 静态与定向 | lint、格式、类型、Knip、开发证据、领域形式核验、供应商目录与回放通过。两组定向单测各为 364 和 195 项，包含重叠文件。 |
| 关联复验 | 74/74，包括 MO11。另有专项 15/15、已签原型 24/24、自动输入 45/45。千条任务三种密度、320 像素日历连续五轮、Linux IBus 中文输入通过。 |
| 视觉 | 三端各 288 个设置组合和 48 个放大文字样本，Web 与 H5 各另 8 个登录样本。四端十模块自动输入共 40 个关键流程、88 张步骤图，另有首页 4 张和 120 个入口状态。Lead 已逐项读图，见 signed-pair-review。 |
| 服务 | Linux amd64 Server 的 Compose、systemd、反代和独立 LAN 客户端通过。同机独立网络命名空间未覆盖不同实体机器。SQLite 规模为 1,000 个计划和 100,000 个发生。 |
| 桌面实包 | AppImage 17 个模式共 31 项。package 模式首次 SSH 工作区条目超时，第一次补跑漏传固定提供程序参数。纠正后相同包连续两轮各 6/6，计数仅纳入一次。未确定首轮超时原因。 |
| UX12 | 本轮 60Hz 11 组场景通过 10 组，Web 1280 未通过。首轮 1,840 个入口样本的最差慢帧占比 30%，非 GC 长任务 6 个。补跑 quiet5、stable5、steady5、normal5 仍有超限或收件箱标题不符。虚拟 120Hz 的 240 个样本单列。没有以诊断样本替换正式样本。 |
| 历史基准 | 758a21e44 的全量 E2E 首次 1,185 通过、63 条件跳过、4 失败，失败例纳入后续复验。全量 Vitest 首次 4,122 通过、9 跳过、2 项 Wiki 失败，同提交整文件再跑两轮通过。当前候选按变动重验，未重新运行全部套件。 |
| 未执行 | Windows、macOS 发行构建、跨平台安装包矩阵、正式标签、公开附件校验与发布。保留用户决定权。 |

本地制品的 SHA-256 仅用于识别本次运行输入。

```text
7cec2890fd0b9457c2dc49ad4a00460292bc476d2a70401af807cbdcf2016e73  HUHU-0.0.4-linux-x64.AppImage
6e4f2e0061c9509d6facc2e8095474606a372333f20434fbfe0d186e5b22273f  HUHU-0.0.4-linux-x64.deb
b19b64c9608331f80fd6659aa99e761f157546d880ef4489ef85909eebe7a35a  HUHU-0.0.4-server-linux-amd64.tar.gz
```

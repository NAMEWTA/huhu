# 01 冻结目标身份、功能对照和测量基线

让后续实现者可以用同一组对象和动作比较当前 Agent CLI、固定版 herdr-app 与目标 homecli。

从[批次调度](../../feature_2026-11-30-program-workbench-wave/program.md)领票。[复刻源码与绝对路径](../../feature_2026-11-30-program-workbench-wave/sources.md#homecli)已提供冻结源码和上游版本。基线票负责核对采用部分、Huhu 落点及真实测量条件。

- **规格范围**　P0，规格 §1–6，来源 §2、§7、§12–14。[本地规格](../spec.md) · [原 Issue](../source/issue-19.md)
- **直接依赖**　无。可从当前 main 开始。
- **实施范围**　负责行为/权限契约、源码映射、当前差距及测量口径。列清仓库内 HC 分发与调用者，记录外部协议、第三方术语和历史归档的保留理由。

当前实现可从以下位置查阅。[插件清单](../../../../../../../../plugins/agent-cli/huhu-plugin.json) · [运行时](../../../../../../../../packages/herdr-client/src/herdr-core.ts) · [当前布局](../../../../../../../../plugins/agent-cli/src/shared/workspace-layout.ts) · [上游复用台账](../../../../../../../../docs/upstream/ledger.md)。

## 验收

- [x] 在同一场景记录当前 workspace、tab、pane、terminal、host、Core 和 Task 的各自身份。交出两台主机同名目录和终端的样例、owned/borrowed 处置表及重连时的结果语义。
- [x] 逐行清点来源 §7 的动作。方法矩阵逐项标出 HC CLI 命令、对应的 JSON-RPC 方法及所需可见交互，登记加到哪个 Huhu 入口、上游固定 SHA/文件、现状/拟新增及对应票。对目录、CLI/MCP 调用、Task、Automations、SSH 自带本机 Shell 的退出顺序和 #18 历史提供方逐个落实归属。确认 homecli 中没有任何对 `plugins/ssh` 或 `ssh.*` 能力的调用。
- [x] 在相同版本、平台、网络、缩放下定义 1/4/8 pane、冷热进入和持续输出的测量窗口、指标及预算形成方法。对报告的适配问题保留复现条件和观察。

## 验证入口

静态清点结合实际 Huhu/上游基线操作，记录候选 SHA、动作、结果和未观察的平台。冻结协议矩阵与 fixture 后即可交接，功能通过情况由后续票验证。

[本票验收报告](../evidences/01-baseline.md)

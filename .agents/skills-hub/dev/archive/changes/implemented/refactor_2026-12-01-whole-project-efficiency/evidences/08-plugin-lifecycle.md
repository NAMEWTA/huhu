# 08 冷启动插件装配和作用域释放的验收记录

**有证据保留**。空 Vault 的 Engine 源码入口中，12 个内置作用域全部活动，注册累计中位数 0.60 ms，实际 apply 中位数 151.2 ms，占 boot 中位比例 65.8%。其中 Guide 与 Automations 分别为 74.1 ms 和 55.3 ms，有首开维护及无人打开时仍需恢复的工作。继续先装配再开放首调。Lead 已在阶段二候选复测，见文末。

[实施票](../tasks/08-plugin-lifecycle.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

- 正式基线 `d9b3eb9a`。探针原件记录前一候选 `dd60c31b`，两个提交在 Engine 及本夹具调用链相同。Node 24.22.1 的单进程新 Vault 7 次，boot 中位数 234.1 ms（219.8–263.6），首个插件列表 HTTP 调用 13.2 ms（6.6–44.4），关闭 11.8 ms（9.6–17.4），端点文件消失且旧端口请求失败。实际目录有 744 项，含 Kernel 与 MCP。探针的一次源码加载含 TS loader，整机冷启动、后台恢复完成及常驻进程 PSS 待 Lead。[装配](../../../../../../../../apps/engine/src/boot.ts#L158) · [启停](../../../../../../../../packages/kernel/src/plugin-manager.ts#L83)
- `packages/kernel/test/capability-catalog.test.ts` 4 项通过，覆盖声明冲突、同源绑定和 handler 卸载后重新绑定。启动与应用探针见 `/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t297/engine-startup.log`，夹具 SHA-256 `a33520af500819497136ff84927a679d19ad6472b8c5a3d2602f82c52b915ebf`。本票生产代码与 UI 无改动，Guide 复用摘要归 ef18。
- 延后整个 apply 会改变未点开时已可用的工具和恢复时序。待完整产品冷启动轨迹定位可独立提迟的源码解析后，再对照启动、首次 CLI/MCP 调用、恢复与首次点击。Lead 重放 `engine-lifecycle.spec.ts`、启动性能与模块图标连续帧，核实 B5 的 ≤100 ms P95。

## Lead 阶段二候选复测（2026-12-04）

本票没有保留产品改动。整机空库冷启动 A/B 为 1.007×，与插件装配占比的结论一致。[21 结算](21-integration.md)

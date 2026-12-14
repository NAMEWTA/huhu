# 11 按同一候选完成跨入口、平台和性能验收

给出可核对的版本与平台矩阵，使用户能区分哪些能力已在安装包和真实远端成立，哪些环境仍缺证据。

- **规格范围**　P6，规格 §6，来源 §13 全部。[本地规格](../spec.md) · [原 Issue](../source/issue-19.md)
- **直接依赖**　[10 一次切换 homecli 名称、权限和所有调用方](10-cutover.md) 提供单一新命名、运行时、所有调用方和整合版本。
- **实施范围**　Lead 负责同一候选、串行实机/安装包验收、来源台账与结果汇总。

当前实现可从以下位置查阅。[包内入口](../../../../../../../../tests/e2e/packaged/packaged.spec.ts) · [桌面 Agent 流程](../../../../../../../../tests/e2e/workflows/external-agent-desktop.spec.ts) · [Web 终端](../../../../../../../../tests/e2e/workflows/web-terminal-widgets.spec.ts) · [来源台账](../../../../../../../../docs/upstream/ledger.md)。

## 验收

- [x] 在本机加两台远端贯穿初装、切目标、真实 Shell/Agent、失联重挂、操作历史及 Task 回执。借用 Core、停用与跨 Vault 共存正确。分别停用 SSH 插件和 homecli，核验对方的远程流程完整可用。
- [ ] 以 P0 条件比较 1/4/8 pane 的输入 p50/p95、帧时间、CPU/RSS、attach/监听/进程回收。给出上游→产品的逐项截图和动作结果，复核窄屏、缩放、IME 与平台剪贴板。
- [ ] Linux x64、Windows x64、macOS arm64 分列官方 HC 准备、machine 添加（含 `--via` 参数拆分）、真实 provider/回执及缺口。回读 notices、帮助和旧名清点结果。

## 验证入口

串行记录候选 SHA、环境、输入、预期/实际、限制与日志位置。需要多平台时不借用其他平台成绩。整体现行 Issue §13 各行都必须能找到证据。

[本票验收报告](../evidences/11-candidate.md)

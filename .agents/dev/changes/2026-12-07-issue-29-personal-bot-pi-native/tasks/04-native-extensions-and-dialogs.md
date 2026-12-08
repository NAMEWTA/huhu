# 04 · Pi 扩展、真实工具与原生交互

**依赖**　02、03；Pi 适配器内部按 extensions.md 生成受控资源清单。

## 实施

1. 区分机器安装、逐 Bot 启用、本代次实际加载、业务工具执行。首轮冻结包与资源修订、规范化入口并控制默认发现；支持普通资源、模板、Skill 和工具，说明仅 TUI 的限制。
2. 映射 select/confirm/input/editor 的原请求和一次回答，单向通知无需回包。处理 ACK 前提问、handled 且无模型轮次、过期、拒绝、双端抢答。外部连接器仅按授权所在的 Bot 注入。

## 签收

真实 CLI 用受控扩展 marker 判定仅 A 初始化；实际命令得到 handled，可从 H5 回答。带获授权模型和随机 challenge 验 toolCallId、isError、结果/产物；另跑包失败、故意抛错、升级/回滚、配置只对下一修订生效。

P04、P05、P06、P09；T04、T05、T06。分别登记免模型和真实模型结果，不以菜单或模型自述证明工具执行。

[工程计划](../plan.md) · [产品场景](../spec.md) · [验证步骤](../validation.md) · [上游逐项对照](../orca-parity.md) · [模块所有权](../coordination.md)

实施后将实际结果写入 `evidences/04-native-extensions-and-dialogs.md`（相对本 Change 根目录），标明候选版本、环境、复现步骤、证据位置及剩余缺口。

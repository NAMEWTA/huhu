# 独立实施目标与启动条件

本插件使用 [Issue #29](https://github.com/NAMEWTA/huhu/issues/29) 作为唯一实施票。本轮只提交开发规格、原型与审查修正。其他全局工作全部实施并归档后，才在届时的 `main` 上启动本插件的 A–F。各项在自己的 Change 内验收、留证和归档。

## 交付目标

用户启用插件后，能从桌面或 H5 找到一位 Bot 的工作区、人格、实际运行机器、会话与启用的扩展。Engine 通过原生 Pi RPC 办理可恢复的工作。两位 Bot 共用机器上的安装仍各自保存选择和会话。重启或断线后，用户能区分已确认产物、仍可回答的问题和结果未知的工作。

| 接手时要核实 | 当时 main 上的核对方法 | 记入本 Change |
| --- | --- | --- |
| 前序工作与仓库边界 | 核实其他全局 Change 已完成并归档。按归档记录查当前插件作者指南、活跃包、目录和 root AGENTS；重取默认分支 SHA。 | 在 plan 补实施基线、归档定位与实际代码入口。前序批次的候选、发布与票数独立。 |
| 插件启停与多端 | 从一个已启用内置插件跟到 manifest、Vault 偏好、Engine、贡献注册和 HTTP/WS 调用。验证读写身份、停用撤下、网页重连的实际 API。 | 替换 plan 中过时路径，保留现行注册链，记录生命周期及停用后直调的检查点。 |
| UI 与普通控件 | 从归档交付找到共享主从布局、设置行、按钮、菜单、对话框、状态与反馈；检查公开参数、主题、触摸和减少动效。核对本插件原型对应的真实核心角色。 | 在 prototype-review 记适用界面及差异。控件由核心提供，插件组织内容与布局；圆形用于身份和可读状态。 |
| 本机 Pi 与能力 | 对 Windows 桌面及 Linux 服务账号区分声明版本、真实可执行入口与协议探测。核对握手、目标会话、资源开关和扩展提问。 | 原生 `pi --mode rpc` 为唯一运行路线，记录与固定参考的差异；任何必要的调整仅进入 #29。 |

## 签收入口

- **产品**按 [P01–P11](spec.md)核对身份、真实扩展、单会话单写者、多端回答、恢复与插件启停。
- **工程**按 [A–F](plan.md#工程任务)交付，[T01–T09](plan.md)分别记录模拟、真实 Pi、真实模型及发行环境证据。
- **界面**按[候选原型及确认记录](prototype-review.md)核对交互。此前批次的原型签收仅在各自已确认范围生效。

历史对照采用 2026-12-07 的 [Huhu 18aa6be](https://github.com/NAMEWTA/huhu/tree/18aa6bea6be8d15c80997ef41e80649ad5c7f8d8)、[七成员计划](https://github.com/NAMEWTA/huhu/blob/18aa6bea6be8d15c80997ef41e80649ad5c7f8d8/.agents/dev/changes/2026-12-05-program-issues-21-24-25/program.md)、[核心 UI 归属规格](https://github.com/NAMEWTA/huhu/blob/18aa6bea6be8d15c80997ef41e80649ad5c7f8d8/.agents/dev/changes/2026-12-07-core-ui-plugin-contract/spec.md)及[插件启停规格](https://github.com/NAMEWTA/huhu/blob/18aa6bea6be8d15c80997ef41e80649ad5c7f8d8/.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/spec.md)。以上固定引用在前序目录归档后仍可还原当时的依据。

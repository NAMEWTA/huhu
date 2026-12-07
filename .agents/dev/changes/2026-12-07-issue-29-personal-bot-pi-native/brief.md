# Personal Bot 原生 Pi 接入

**状态：独立新插件，等待其他全局工作完成并归档。** [#29](https://github.com/NAMEWTA/huhu/issues/29) 是本项工作的唯一实施 Issue。本轮按用户 2026-12-07 的最终决定编制。#23、#26 保留历史来源，原票中的替代路线和交付清单不参与本轮验收。

[启动条件与目标](goal.md) · [独立原型](prototype/index.html) · [原型版本及走查范围](prototype-review.md) · [任务单](plan.md#工程任务)

本 Change 单独维护目标、规格、任务、原型和将来的证据。既有七成员批次继续按自己的票数、候选、发布与归档范围交付。其成员归档后，由 #29 在当时的 main 上重新核对装配点与宿主能力，再实施本插件。

## 用户得到的产品

用户在 Personal 创建一位 Bot 后，应当能回答“它在哪里”。详情显示运行主机、工作目录、人格文件、当前会话和这位 Bot 实际能用的扩展。下次在电脑或手机打开同一位 Bot，可以找到原来的文件和对话。关闭浏览器后，正在运行的 Pi 由宿主继续管理。

Bot 有三个不同寿命的对象。**Home** 跟随 Bot，一直保存；**会话**可以跨多次工作、随时恢复；**Pi 进程**按需要启动，空闲或停机时可释放。通过这种分工，用户可以长期拥有自己的 Bot，无须让每位 Bot 永久占用一个进程。

## 已定架构

- 运行时固定采用原生 **Pi Coding Agent CLI**。拥有可写 Vault 的 Huhu Engine 启动 `pi --mode rpc`，通过 stdin/stdout 双向交换 JSONL；stderr 作为诊断。CLI 使用的模型、账号是 Pi 的配置，Bot 不提供其他 Agent 的选择器。
- 在 Huhu 新增 `bots` 插件。Bot 的工作区和会话归 Bot，进程归 Engine；桌面工作台、浏览器和手机 H5 共用一套服务与权限。实现直接使用具体 Pi 协议适配器。生产路径只有一条，不设引擎选择、SDK 回退或终端套壳。
- 扩展使用 Pi 的包声明、扩展入口、Skills 和原生工具。**这次交付的是可验证的扩展接入机制**：选中一份已安装的扩展，运行时确实加载它，能产生可核对的工具结果或明确的失败；另一位 Bot 没有启用它时，其代码不会被初始化。以后增加一个相同协议能力的扩展，只增加安装和 Bot 配置。
- 任务来源、项目终端与定时计划沿用 Huhu 已有模块。将来若有功能需要联动，可通过模块已有权责接入；本次研发和验收围绕 Pi Bot 本身，不以交付另一种 Agent、调度中心或跨项目协作产品为条件。

## 开发时从哪里读

| 文档 | 要解决的问题 |
| --- | --- |
| [产品规格与验收](spec.md) | 用户能看到什么、允许做什么、失败时如何恢复，哪些结果算通过。 |
| [架构、设计模式与技术栈](design.md) | Engine、Pi 子进程、Vault、浏览器之间如何分工。为什么需要这些模式，代码放在哪里。 |
| [Pi 扩展开发与接入](extensions.md) | 下一位开发者如何接一个真实扩展，区分工具、命令、Skill 和交互能力，如何验证各 Bot 隔离。 |
| [开发顺序与验证](plan.md) | 每一步改哪部分、验什么、提供什么证据。 |
| [Issue 正文快照](source/github-com-NAMEWTA-huhu-29.md) | 当前实施票的定版范围，供开发过程中追溯。 |

## 固定参考

| 来源 | 采用的内容 |
| --- | --- |
| Orca | 学习 Bot Home 的生成与保留规则、按需打开原生会话、实际启动参数和会话归属核对。[Home](https://github.com/stablyai/orca/blob/74d6cce9d3a4f4d9c6e7033f5fca26ef125fe500/src/main/bots/bot-home.ts#L155-L230) · [会话创建](https://github.com/stablyai/orca/blob/74d6cce9d3a4f4d9c6e7033f5fca26ef125fe500/src/main/bots/bot-chat-session.ts#L224-L281) · [Pi 启动参数](https://github.com/stablyai/orca/blob/74d6cce9d3a4f4d9c6e7033f5fca26ef125fe500/src/main/pi/rpc/launch/rpc-launch.ts#L176-L201) |
| Pi | 以所查提交的 coding-agent 1.8.0 为协议基线。发布前登记真实使用的可执行入口、版本和能力结果。[包版本](https://github.com/earendil-works/pi/blob/00ba0b04dd87c8b7b7db5b7c0434d327ff8f9c88/packages/coding-agent/package.json) · [RPC](https://github.com/earendil-works/pi/blob/00ba0b04dd87c8b7b7db5b7c0434d327ff8f9c88/packages/coding-agent/docs/rpc.md) |
| Huhu | 与现有 Engine 启停、Vault 可写性、插件加载、工作台宿主和测试规范对齐。初稿固定取样为 `2d3425a`；本次走查另以 [main 的 18aa6be](https://github.com/NAMEWTA/huhu/tree/18aa6bea6be8d15c80997ef41e80649ad5c7f8d8) 核对，实施起点按[启动条件](goal.md)重取。[基线提交](https://github.com/NAMEWTA/huhu/commit/2d3425aa11e24e2bcfdbbe7761e40b552dbae806) · [Change 规范](https://github.com/NAMEWTA/huhu/blob/2d3425aa11e24e2bcfdbbe7761e40b552dbae806/.agents/dev/changes/AGENTS.md) |

# 虎虎 BOT

**已拒绝 · 2026-12-12 · feature · [#29](https://github.com/NAMEWTA/huhu/issues/29)**

用户[决定](source/request.md)当前不实施这套 Personal Bot 方案。19 张实施票均未开工，原定在前序工作归档后启动的安排取消。保留需求、设计、分票及交互原型供查阅，未交付插件，也未进行产品验收。

归档时核对了 `275d17084`。原目录 `.agents/dev/changes/2026-12-07-issue-29-personal-bot-pi-native/` 已移至 `.agents/dev/archive/changes/rejected/feature_2026-12-07-issue-29-personal-bot-pi-native/`。

## 原方案

在虎虎 BOT 里选一位长期助理，直接说「每个工作日早上九点检查项目进展，整理 Wiki，缺的工作写成任务，开发交给项目组」。助理先让你核对范围、写入权限、计划和回报位置。以后从同一个对话就能看谁接了任务、项目在哪台机器、哪一步等你、结果写到了哪里。

## 打开开发包

| 要决定的事 | 直接阅读 |
|---|---|
| 做什么，怎样算交付 | [目标与三个例子](goal.md) · [产品规格 P01–P30](spec.md) · [交互说明](experience.md) |
| 沿用什么，改掉什么 | [用户来源](source/request.md) · [设计决定](decisions.md) · [研究和复用台账](research.md) · [Orca 行为对照](orca-parity.md) · [234 项入口](source/orca-bot-rpc.md) |
| 模块、接口、数据归谁 | [架构设计](design.md) · [跨模块接线](coordination.md) · [会话与可换执行器](harness.md) |
| 配置一位 Bot | [Home、共享技能与私人记忆](home.md) · [插件工具与 MCP 授权清单](tools.md) · [Pi 加载和交互](extensions.md) |
| 如何委托和收回结果 | [团队、Task、HC 与定时工作](dispatch.md) · [外部入口和共享](channels.md) |
| 开发从哪里开始 | [分票与依赖](plan.md) · [验收矩阵](validation.md) · [旧原型的可用范围](prototype-review.md) |

**最容易做错的三个地方**

- 虎虎 BOT 管人、会话和协作。Pi 只承担本轮推理与工具调用。项目出工沿 Tasks → HomeCLI → 官方 HC 走，项目端同样先打通 Pi。
- Skill 安装一次，每个 Bot 用自己的软链接。勾选 Skill、启用 MCP、允许写某个项目是三件独立的事。
- 「只让你记住」进这位 Bot 的 Home。「整理进 Wiki」调用知识库插件并返回页面或提案引用。两者可以分别停用、撤回和验收。

文档以本地 [59031d4](https://github.com/NAMEWTA/huhu/tree/59031d4df40f1ee1ca1a5328740be53750e3c1c3) 为现状基线。远端 Issue 与 12 月 9 日 HTML 为历史材料，涉及本轮差异以本包为准。

# Personal Bot · Orca 架构复刻与可插拔 Harness

**状态**　[Issue #29](https://github.com/NAMEWTA/huhu/issues/29) 为独立实施票。2026-12-09 重订规格；产品开发与真实运行验收待开展。

Personal 是一组长期存在的 Bot。用户能创建同事、安排团队、交付工作、接到问题、审阅证据，并从原来发起工作的地方得到回复。每位 Bot 有身份、Home、人格、记忆、工具、可恢复的会话和所在主机。工作可以交给另一位 Bot，也可以交给项目 HC。手机能看见谁正等待自己，桌面能进入实际项目继续办理。

[Orca 的 Bot 产品路径](https://github.com/stablyai/orca/blob/945b86fc0a4c5cf9af4bb0e945baf30fd7249850/docs/site/content/docs/bots/index.mdx)决定业务行为和架构分工。生产环境第一版仅注册 Pi Coding Agent。Huhu 负责 Bot 业务和会话宿主，已安装的 Pi 负责模型、工具及原生 Agent 循环。未来自研 SDK 或接 Coco 时实现相同的 Harness 契约；普通 Pi 包继续按 Pi 的资源机制启用。

| 阅读顺序 | 文档及用途 |
|---|---|
| 1 | [决策](decisions.md)、[启动与交付目标](goal.md)、[需求来源](source/request.md) |
| 2 | [Orca 源码与业务逐项对照](orca-parity.md)、[用户路径、行为与验收编号](spec.md) |
| 3 | [Huhu 架构与数据流](design.md)、[Harness 开发接口](harness.md)、[Pi 原生资源](extensions.md) |
| 4 | [跨模块所有权](coordination.md)、[工程任务](plan.md)、[验证协议](validation.md) |
| 5 | [可交互原型](prototype/index.html)、[版本与走查](prototype-review.md)、[本次 Issue 正文快照](source/github-com-NAMEWTA-huhu-29.md) |

仓库取样为 [Huhu a1c0c2a](https://github.com/NAMEWTA/huhu/commit/a1c0c2a82165aeb465ae0be57f70eac5ed48164f)。[Orca 945b86f](https://github.com/stablyai/orca/tree/945b86fc0a4c5cf9af4bb0e945baf30fd7249850) 与 [Pi 3a29887](https://github.com/earendil-works/pi/tree/3a298874ead360c085477277b7d694bff0ecc1e4) 固定本版参照。实现开始时重新记录宿主、可执行程序与实际能力。#23、#26 的署名历史保留在 GitHub；当前范围、方案和验收统一归 #29。

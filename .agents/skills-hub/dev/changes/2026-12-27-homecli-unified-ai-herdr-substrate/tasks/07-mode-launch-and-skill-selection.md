# 07 用协作模式启动一次主会话

直接依赖为 [C1.05](05-multi-machine-mesh-worktrees-and-delta-sync.md) 的启动、会话能力与对账，以及 [C1.06](06-shared-topic-and-progress.md) 的主题身份与发布契约。对应[场景 7](../spec.md#场景-7-模式启动与共享派发)及[W2 和模式矩阵](../walkthrough.md)。新增体验尚待确认。

## 边界

- 由 `plugins/homecli` 在现有 `LaunchMenu / LaunchConfiguration` 和宿主启动预览中增加可选模式。C1 维护内置模式正文与用户选定目录。沿用现有路径校验、修订检查、CLI 目录、模板探测和启动回执，不更改外部程序全局设置。浏览器不得任意读写本机目录。
- 只给本轮选中的根 Agent 提供模式、任务边界、共享信息和读取 `hc --skill` 的指引。下派按同版本角色说明。自定义 Markdown 不改变命令、机器、授权与环境。模板同名、首信未发和发送结果未知分别处理。
- 用同一意图记录根会话与主题的绑定。主题创建失败不发任务，部分启动按原意图对账。注册在途保护，结束或交接核实后解除。给 C4.05 返回支持受控新会话的模式选择与可核对关联，不能以支持普通交互推定支持受控模式。

## 验收

- [ ] 单人沿用原流程。四个预置和一个自定义模式各只启动一次根会话。用样本验证 Team 角色与范围、Swarm 递归受限和允许两例、Plan 前置失败、独立 Reviewer 打回及达限。禁止按模式名在宿主拉起固定数量的进程。
- [ ] 创建、编辑、保存、关闭重开、取消、冲突、失效、移除及重载均有回读。已运行版本不漂移，旧模板、环境修订和用户参数不被覆盖。开库和查询不产生主题或技能副本。
- [ ] 禁止嵌套、名额不足、挂载不通、远端 CLI 能力不符、重复点击与丢回执不多派。直接调用外部 hc 的行为不声称可强制拦截。单轮 AI 和定时提示词不进入模式。

扩展 `plugins/homecli/test/launch-reconcile.test.ts`，拟增 `plugins/homecli/test/mode-launch.test.ts` 与 `plugins/homecli/test/mode-picker.test.tsx`。Lead 按需在 `tests/e2e/agents/homecli-workbench-tools.spec.ts` 增补“启动指定版本协作模式并重开校验”。同步更新工作台手册和 C2 指南所用样本。

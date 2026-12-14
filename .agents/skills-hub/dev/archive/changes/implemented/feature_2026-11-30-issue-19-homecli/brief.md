# #19 为什么要把 Agent CLI 改成 homecli

用户在工作区选了远端项目，希望“新建终端”使用那台机器上的目录、CLI 和历史。今天 Huhu 能管理本机 Agent、分栏、原生会话和 Task 回执，但工作区文件与历史扫描按本机路径解释，安装包还携带一份固定版本的 HC。这次重构同时改变执行位置、运行时来源和工作台交互。[Issue 原文](source/issue-19.md) · [对象、时间与讨论](source/issue-19.json)

## 调查基线

2026-11-30（台北）读取 `NAMEWTA/huhu#19`，作者 NAMEWTA，状态 OPEN，0 条评论。创建与最后更新时间均为 2026-11-29 23:38:49（台北）。已读取完整正文，文内引用按对应固定提交保留。初次调查时，本地与远端 main 同为 `06684d78`，版本为 `0.0.3-rc.1`。旧 #4 已归档，其工作区和分栏可作为回归基线。[调查提交](https://github.com/NAMEWTA/huhu/commit/06684d786d9ea84bffbb6814eb4a1f385dc46d5a) · [#4 归档计划](../feature_2026-11-19-issue-4-agent-cli/plan.md)

| 从哪里进入 | 当前代码能证实的行为 | 要补足的结果 |
| --- | --- | --- |
| 打开 Vault 或首次进入插件 | 插件按 `vault-open` 激活。发布流程下载锁定的 0.1.19，打包到 resources，桌面监督器向 Engine 提供程序路径。[清单](../../../../../../../plugins/agent-cli/huhu-plugin.json) · [锁文件](../../../../../../../scripts/herdr.lock.json) · [包配置](../../../../../../../apps/desktop/electron-builder.yml) · [监督器](../../../../../../../apps/desktop/src/main/engine-supervisor.ts) | 把只读发现与首次实际准备分开。已有兼容安装直接复用，缺失时由官方用户级安装器接续启动意图。 |
| 创建工作区、浏览文件、恢复历史 | 文件和 worktree 使用本机 I/O。历史扫描可复核选中文件的身份，预览截取尾部。布局已有可重排的递归树。[工作区文件](../../../../../../../plugins/agent-cli/src/engine/workspace-files.ts) · [历史扫描](../../../../../../../plugins/agent-cli/src/engine/history/scanner.ts) · [布局](../../../../../../../plugins/agent-cli/src/shared/workspace-layout.ts) | 路径、CLI 检测、历史、Git 操作均落在所选 host。布局引用运行中的终端，切换页签后可重新附着。 |
| 关闭分栏、退出模块或断线 | 当前私有 Core 释放路径包含 `server.stop`。工作台和 SSH 本机终端在 Engine 中分别装配。Task 已有原生执行回执。[运行时](../../../../../../../packages/herdr-client/src/herdr-core.ts) · [装配](../../../../../../../apps/engine/src/boot.ts) · [执行回执](../../../../../../../plugins/agent-cli/src/engine/execution-receipts.ts) | 明确受管、借用、控制、观察的作用范围。失联按原身份对账，避免重派任务。 |
| 对照 herdr-app | 在固定提交可以定位 HC 路径发现、协议和工作台命令。Orca 提供拖动/取消处理参考。现有 Canvas 测试替换了终端组件。[HC 发现](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/core_bin.rs) · [命令语义](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/docs/commands.md) · [Canvas 测试](../../../../../../../plugins/agent-cli/test/workspace-canvas.test.tsx) | 用相同操作和真实终端核对目标主机、焦点、布局恢复与进程后果。卡顿原因与性能预算留给基线测量。 |

## 2026-11-30 用户补充

1. **远程机器与 SSH 插件分开。** homecli 的远程机器按 herdr-app 的做法使用 HC machine（OpenSSH 目标或 `--via` 命令）。SSH 插件是独立的运维服务，两条线并行推进。Issue §6.2–6.3 中借用 SSH 插件主机与 relay 的设计作废。[决定与理由](decisions.md#2026-11-30-用户决定homecli-远程机器与-ssh-插件分开)
2. **工作台照搬 herdr-app。** 用户附了当前工作区与 herdr-app 的对照截图，要求组件、交互和布局按上游复刻，不加自创设计。逐区差异见[规格 §4](spec.md#4-herdr-app-交互对照与验收)。[原始批注](../bug-fix_2026-11-30-workbench-ux-repair/source/feedback-2026-11-30.md)

产品范围与验收见[规格](spec.md)，实施顺序见[计划](plan.md)。与 #20 唯一的接触点（SSH 自带的本机 Shell）、#18 可消费的历史来源以及仍待实测的选择，见[决策记录](decisions.md)。

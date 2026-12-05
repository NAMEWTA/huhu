# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs
- terminal_address — t2cc
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cc/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/t2cc/report01.md
- 业务验收报告 — 无
- 执行结果 — done

## 成果与运行指针

交付文件（均为新建，仅写入允许范围）：
- /home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/research.md
- /home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/reuse.md
- /home/wta/projects/huhu/.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/brief.md

观察基线：`b391f0a6993dc616db1ba985c9532411cac8a6f2`（本地 main HEAD）。Issue 引用的基线 5eee0e9e 也存在。

关键发现：
1. 清单无 `defaultEnabled`；`PluginManifestSchema` 为非 strict，未知字段会被静默剔除（contracts/src/plugin-manifest.ts:27）。
2. 内置偏好 `.huhu/plugins.json` 为 `enabled !== false`，缺失即开（kernel/src/exposure.ts:124-127）；启动不写偏好。
3. 外部安装固定写 `enabled: true` 与信任，失败回滚（kernel/src/plugins/external.ts:370-375）。
4. 硬依赖递归绕过开关（plugin-manager.ts:102-105），但 10 个内置清单 dependsOn 均为空。
5. 工作台开关只看 active（PluginCenterModule.tsx:367）；桌面端列表返回前全部贡献可见（contributions.ts:167-169）。
6. 自动化 plugin-disabled 机制已存在（plugins/automations/src/engine/periodic-plans.ts:94-99）。
7. 实际有 11 个内置插件：plugins/* 的 10 个，另有内核注册的 mcp（boot.ts:351）。research.md §3 有全量表与拟议默认值（拟议，未决定）。
8. 测试隐含默认开启；已核对的 plugins.json 写入均为 false，无 true（research.md §5）。
9. 与 AGENTS 冲突两处：仓库有 v0.0.3 发布提交与标签，而 AGENTS 写“尚未正式发布”；Issue 的旧 Vault 迁移要求与“不做兼容”相反（research.md §7）。
10. #24、#21 耦合点见 research.md §6。
11. 复用：DSH 固定提交 841f76d3 的 persist-then-apply、可选组合包与“拒绝自标记”等做法可借鉴；DSH 移除与默认相同覆盖的做法与 Issue 相反（reuse.md）。

验证：三个链接全部可解析；git status 仅显示既有的未跟踪 Change 目录，tracked 文件无改动（git diff 为空）；未运行构建、测试、类型检查，未派发子 Agent。

## 阻碍与接续

无阻碍，任务已完成。以下事项需要 Lead 或用户决定，未在本任务内决定：
- 待决 1：Issue 的旧 Vault 迁移与 AGENTS 的“不做兼容”冲突，并且仓库存在 v0.0.3 发布记录，需用户确认发布状态。
- 待决 2–12：各插件默认值、覆盖语义、失败时意图保存、安装信任、依赖启用确认、只读偏好来源、mcp 默认值、on-demand 语义、测试夹具改造范围、Web 入口核对（brief.md）。
- 未核对项见 research.md §8（如 Web 入口 PluginFilter、versioning 同步合并策略、Dispatcher 只读拦截）。

## Lead 验收

- 清单决定：`done`（2026-12-05 12:21 +08:00，Lead `t2c8` 验收通过）
- 核验产物：`.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/{research.md,reuse.md,brief.md}` 全部落盘、链接有效、`git diff` 为空、第 11 个内置插件 `mcp` 与冲突事实均完整记录。
- 后续安排：回收临时 worker `t2cc`，待 Wave 1 全部完成后汇总跨 Change 契约并进入 Wave 2 架构与规格规划。


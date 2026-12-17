# 工作台改造复盘

设计基线 `93ad02760`，实现 `0ab3f4b05`。2026-12-16 按用户要求归档。19 张票已有实现记录，标签已推送，[发行工作流失败](evidence.md#ci)。本次补录保留这三个阶段各自的结果。

## 已落实

1. **按业务票回收结果。** [机器删除回执](../../../../../tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g2/report01.md)交回了行级操作，活动 Space 和任务候选还需其他文件配合。[任务编辑回执](../../../../../tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g2/report03.md)又一次覆盖了两张票。原目录只有总表。此次按票补录[机器删除](evidences/13-machines.md)、[编辑](evidences/04-task-edit.md)、[提醒](evidences/05-reminders.md)等 19 份报告，并在[团队验收约定](../../../../context/team/huhu-development-gpt.md)接入已有的同名报告检查。
2. **按执行时间读测试。** 主会话步骤 606 的任务组件 90 项通过，807 的等待用例全部跳过。步骤 902 是全仓类型检查，1023 只覆盖审查后 7 个包。最终 CI 又在任务组件的无 CLI 场景失败。已修正[总表](evidence.md)，把复查范围和跳过项单列。后续要对照测试文件名、场景、执行时间和候选版本，不能仅按最后一个退出码汇总。
3. **用相同输入核对下游结果。** [上轮资料库改造](../feature_2026-12-15-vault-workbench-feedback/retrospective.md)中，Windows 文件操作通过后，Linux 仍拒绝了同一类提交。本轮 Windows 夹具通过，Linux 的 Pi 用例却在协议探测前返回程序身份错误。另有两端打包测试同时在派遣原因码上失败。已将复查步骤写入[验收与发布经验](../../../../notes/errors/release-and-acceptance-pitfalls.md#dispatch-checks)。

## 未采纳

- 不把 `blocked` 当成包内用例的完整通过条件。现有[派遣实现](../../../../../../../plugins/tasks/src/engine/dispatch.ts)区分不可用和不支持，两个结果对后续重试和提示有不同含义。应先核对自定义参数夹具实际进入哪条分支。
- 不因 Knip 报未使用就删除三个助手。桌面[打包配置](../../../../../../../apps/desktop/electron-builder.yml)和[服务端打包脚本](../../../../../../../apps/server/scripts/package.mjs)都按路径分发助手。[Knip 配置](../../../../../../../knip.json)在 Home CLI 下只列了 Codex 入口。
- 不把独立审查的首项异议记作已修复。首次发现程序时计算摘要，可以用来识别之后的替换。哪些发行组合曾经验证过，需要另外的证据。

## 待办

- Home CLI 与任务模块先核对[受控准入异议](../../../../../tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g6/report01.md)和[规格 D](spec.md#d)，再按具体平台补齐真实受理、问答、取消与恢复证据。AGY 生产安装继续按 Q6 仅手动启动。
- 后续修复应从[远端失败作业](evidence.md#ci)对应的首个断言开始。分别核对三个助手的静态入口、Linux 驱动前置条件、任务字段、自动化时间、SSH 焦点与凭据、笔记移动和包内派遣。失败数不能直接换算成产品缺陷数。此次未处理代码或重新发行。

<a id="sources"></a>
## 复核范围

按 Huhu 工作区核对 AGY 主会话 `e7edee48-9baa-4254-acd9-8052f6f1498f` 的两份记录。步骤 0 为设计请求，223 确认原型、授权开发并限制本机测试，1051 记录分支和标签推送，1054 为当时的交付答复。两份记录各有 1,051 条，序号缺 652、654、656、658，未推断缺失内容。

按派发路径和回执核对同日 Codex 会话。下表列出本机会话标识前缀与交回结果的原始行号。原始会话留在本机。

| 角色 | 会话前缀 | 交回行号 |
| --- | --- | --- |
| 原型 t1g0 | `01a27d53-31c1` | 1049 |
| 实施 t1g1 | `01a27d9a-578c` | 413、1406、2333、3416 |
| 实施 t1g2 | `01a27d9a-64f7` | 412、863、1674、1945 |
| 实施 t1g3 | `01a27dac-b91a` | 446、912、1808、2202 |
| 实施 t1g4 | `01a27dac-b5bd` | 460、1067、1414 |
| 实施 t1g5 | `01a27dba-1580` | 467、1020、1537 |
| 独立审查 t1g6 | `01a27e55-4463` | 211 |


## 2026-12-17 修复、正式发布与二次复盘追记

在 `f4b01a2c9` 与 `92e21af32` 两轮收敛后，[发行工作流 49954464776](https://github.com/NAMEWTA/huhu/actions/runs/49954464776) 5/5 作业通过并正式公开 [HUHU v0.0.8](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.8)（[发版记录](../../../../../ops/runs/2026-12-17-huhu-v0.0.8/summary.md)）。本轮额外沉淀以下长期经验：

### 已落实（Accepted）
1. **外置程序与私有目录权限检查解耦**：Ubuntu `umask 0002` 与 GitHub Actions `hostedtoolcache` 的 `0777` Node 二进制暴露出对外部二进制检查 `0o022n`/`0o002n` 会在 Windows/macOS 静默通过却在 Linux CI 集体失败。已写入[发布与验收陷阱](../../../../notes/errors/release-and-acceptance-pitfalls.md#dispatch-checks)及[Agent 与 homecli 背景](../../../../notes/context/agent-launch.md)。
2. **受控拒绝码与临时 I/O 兜底解耦**：`t1gc` 独立审查（[report01.md](../../../../../tools/herdr-core/2026-12-16-v008-ci-fixes/t1gc/report01.md)）指出将通用 `controlled_configuration_unavailable` 列入 `Unsupported` 会把 `ENOENT`/`EMFILE` 误报为永久不支持；拆出 `controlled_arguments_unsupported` / `dispatch_environment_unavailable` 后已记入[发布与验收陷阱](../../../../notes/errors/release-and-acceptance-pitfalls.md#dispatch-checks)。
3. **推前快速静态门禁与重型 `boot()` 用例超时预算**：将 `pnpm format:check` + `pnpm knip`（<3 秒）、`[skip ci]` 跨插件消费者复测与 `boot()` 集成用例 30 秒超时经验记入[发布与验收陷阱](../../../../notes/errors/release-and-acceptance-pitfalls.md)。
4. **Windows `hc send` 投递 Codex TUI 吞回车**：将 `hc send` 返回 `started: false` 时用 `hc get`/`hc read` 核对并补发 `hc keys <id> enter` 确认 `working` 的做法记入[Agent 编排陷阱](../../../../notes/errors/agent-orchestration-pitfalls.md)。
5. **补齐 `v0.0.8` 正式发版记录**：按 `ops-run-v1` / `ops-summary-v1` 建立 [2026-12-17-huhu-v0.0.8](../../../../../ops/runs/2026-12-17-huhu-v0.0.8/summary.md) 并更新 [ops/runs/INDEX.md](../../../../../ops/runs/INDEX.md)。

### 未采纳（Rejected）
- **不在 `runbook.md` 重复追加“监听发行草稿与校验摘要”规则**：[runbook.md](../../../../../ops/projects/huhu/github/runbook.md) 第 3–5 步已写清；首轮推标签即停属于执行缺口而非文档缺失。
- **不将本机 pnpm 哈希路径写进仓内规则**：`D:\.pnpm-store\...\552f2f89...` 随 pnpm 版本漂移，不具半年耐久性。
- **不因单次发布绕路修改通用 `.agents/skills/` 技能正文**：本轮教训均属 Huhu 项目特定事实与陷阱，按 `dev-reflect` 归属 `.agents/skills-hub/dev/notes/` 与 `ops/runs/`。

### 后续待办（Backlog）
1. **清理普通 CI 开发态全量 E2E 回归（`49954444218`，102 失败 / 768 通过）**：集中修复此前静态同步 62 份 E2E 规格遗留的选择器与新交互断言（`u03-home`、`tasks-layout`、`task-journey`、`ledger`、`automations-ux09`、`p7-sessions`、`ssh-workspaces`、`t3-ui-*` 等）。
2. **定位 macOS `persistence-http.test.ts:998` 与 Windows `workbench-tools.test.ts`**：macOS 在 `49809513661` 与 `49954444218` 两次稳定复现 `inputRevision` 预期 1 实际 2（需专项 `dev-debug`）；Windows `workbench-tools.test.ts` 撞默认 5 秒超时（可评估显式超时与慢点）。
3. **机械防护候选（`dev-guardrails`）**：增加静态校验测试确保 `plugins/homecli/src/engine/*-dispatch-helper.cjs` 与 `knip.json`、`electron-builder.yml`、`apps/server/scripts/package.mjs`、`engine-supervisor.ts` 四处同步，且每个受控拒绝原因码在 `agent-dispatch-executor.ts` 与 `catalog.ts` 有明确归类与文案。
4. **保留原待办**：实机 12 格受控派发矩阵、`t1g6` Blocking #1 规格对齐及真机视觉/输入法/读屏核验。

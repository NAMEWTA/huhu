# Goal：完成 Huhu 七项 Change，正式发布并统一归档

> 2026-12-13 用户调整收尾范围。以下保留当时的执行计划。开发成果只归拢至 `batch/seven-validated-patch`，按开发完成关单。未完成的复杂验证转入[后续 Change](../../../../changes/2026-12-13-seven-integrated-verification/plan.md)。用户自行决定合入 main 与发布。以[开发结果](evidence.md)为准。

**12 月 10 日 #28 用户定案。** 共享终端只接收普通变量，移除专用凭据启动入口。交互终端和自动化固定命令都不能从凭据库提取变量。已有凭据不复制、不迁移、不删除。普通环境可直接启动、按原程序回显，并在 Engine 重启后按原会话回读。 [决定记录](../refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/decisions.md)

担任 Huhu 本批次的唯一 Lead。完整交付[编排成员清单](./program.md)中的七项 Change、61 张票：#21、#24、#25、#27、#28、全仓 UX 与 Apple 动效、核心 UI 与插件前端契约。只做清单内的工作，不纳入 #29、#30 或其他独立 Change。终点是**下一正式补丁公开发布、七个成员与父批次归档、五个对应 Issue 关单、本批资源清退**，不是仅合并代码。

## 从实际接续点开始

1. 启用 `$dev-huhu-mode`、`$dev-workflow`、`$dev-program`、`$system-herdr-core`。先读[项目指令](../../../../../../../AGENTS.md)、[批次编排](./program.md)和[接续记录](./handoff.md)。按[配置的 Issue 来源](../../../../project/issue-automation/README.md)重读五个 Issue 的正文与讨论。更新远端引用，核对实际 `origin/main`、工作区、分票提交和证据。按成员的规格、票据、已确认原型和当前代码逐项重算状态，不把历史摘要、代码已入或 worker 回执当成验收通过。
2. 按编排的 C01–C14、波次和唯一写者顺序接续。先核对 `#28 01`、`#24 05` 补尾、`#25 06/07` 证据交接和 `UI01` 是否仍可启动。用实际提交、接口和消费方验证结果解除下游依赖，并更新接续记录。通过 Herdr Core 的 task/report 派发，由 Lead 验收；按[现行全 GPT 团队配置](../../../../context/team/huhu-development-gpt.md)选实施模型与档位。用户已取消三个顾问节点，仅在冻结候选上安排一次独立 GPT 终审。开工前核对[资源门槛](../../../../context/environment.md)、worktree、HC、进程、系统及 cgroup 内存和磁盘。最多 4 个 worktree、7 个存活 CLI，同机同时只运行 1 项验证或重负载；worker 不得再派发。
3. 按需启用 `$dev-build`、`$dev-grill`、`$dev-verify`、`$dev-benchmark`、`$dev-review`、`$dev-formal-verify-huhu-domains`。任何前端实施先执行 `$zh-modern-web-guidance` 的 `search` 和 `retrieve`。沿用[已签原型](./prototypes.html)、Q01/Q02、G04 和 UX D17/D18，不复问、不重做。保留现有业务能力、独立入口和页面骨架；UX 原型只校准动效、共享原语、壳层减噪和局部交互，不以演示合并为产品合并。按零兼容直接替换，在同一提交清除被替换的实现和测试，不删除用户文件。实施者仅跑单文件定向单测，E2E 只写不跑；Lead 负责 E2E、视觉、性能、实包和终验。

## 执行已确认的 UX 与发布口径

- **G01–G03 已确认。** 按[签收记录](../feature_2026-12-06-whole-project-ux-and-apple-motion/prototype-review.md#用户反馈与确认)和[UX 决策台账 D03、D07、D10](../feature_2026-12-06-whole-project-ux-and-apple-motion/decisions.md)实施。沿用 `59901219851b…` 的 `Snappy / Smooth / Settle`，共享入场 `180ms`、退场 `140ms`、减动淡变 `80ms` 并保留加载提示。保留 `HomeCLI` 名称，统一中文术语。桌面最小宽设为 `820px`，Web/H5 和 Versioning 统一用 `< 820px`。实际验证 819/820px 两侧、连点打断与减动。UX01 沿用已签原型。UX02 直接按 D03 实施。
- **G05 当版豁免。** [#21 F01](../feature_2026-12-05-issue-21-web-h5-unified-host/spec.md#f01) 的 Android Chrome、iPhone Safari 真机证据不要求补齐，不作为本批正式补丁的放行门槛。报告列出实际未测设备、场景和对应验收项，仿真不记作真机通过。保留 Linux Electron、Web/H5 仿真与其余验收、审查和发布矩阵。
- **A01 跨电脑取证当版豁免。** 2026-12-12 用户确认保留同机独立 LAN 客户端的真实双向读写验证，免除第二台实体电脑取证。不同网络命名空间共用物理机器，未验证跨实体电脑访问。

## 在同一候选上验收、发布与收尾

1. 先回收实施 worker，核对最新正式 Release 和标签，选定下一个可用的正式补丁号。把版本变更纳入冻结候选。在一个干净检出上，由 Lead 按[批次编排](./program.md)的 Wave 7 串行跑全套门禁与 11 条组合旅程。覆盖真实 Linux Electron、独立 Web/H5、十插件与 AC1–AC6、已签原型并排视觉对照、专业渲染、性能、形式化核验、桌面 AppImage 和 Linux amd64 Server 实包；按 C10 完成独立 `gpt-6.3-astra xhigh` 两轴复核。证据绑定候选 SHA、实际命令、环境与制品哈希。候选内容有变，按影响重验并复核最终 SHA，不沿用失效证据。
2. 验收门禁通过后，按[发布手册](../../../../deploy/github/runbook.md)复核远端 `main`、最新正式 Release 与标签，若远端前进或版本号被占用，先整合并重验候选。将包含本批全部实施提交且已通过验收的候选合入本地 `main`，保留各分支的提交历史。确认合入后的 `main` 对应已验收候选，再推送至 `origin/main` 并打正式补丁标签。核对标签与 CI 实际构建 SHA，确认 Windows x64、macOS arm64、Linux x64 桌面安装包、Linux amd64 Server/Web 资产和 `SHA256SUMS.txt` 全部齐备且校验一致，再公开并回读正式 Release。本机验收聚焦 Linux 不缩减发布矩阵。
3. 公开发布后，在七成员及父批次的根 `evidence.md` 记录同一发布 SHA、真实结果及未验证项。用 `$dev-archive` 按编排清单逐目录归档这八个目录，修复跨成员、原型和 Goal 的相对引用，另推归档提交。只关闭 #21、#24、#25、#27、#28 并逐个回读确认 `CLOSED`。核对 HC、残留进程和磁盘，只回收本批资源。
4. **Git 收尾是完成门槛。** 无论中途有多少次提交或用了多少个 worktree，最终都要把本批全部提交合入 `main` 并推送到 `origin/main`。中途按波次回收 worktree 时，先提交改动并保留尚未合入 `main` 的分支。最终逐一确认本批分支的末端提交都在本地 `main` 和 `origin/main` 的历史中，再移除本批剩余的额外 worktree，删除本批创建的本地和远端非 `main` 分支。本批最终只保留 `main` 和主检出。不强删含未保存改动、仍在使用或归属不明的检出与分支；有无法清理的项，记录路径或分支名及原因，不报收尾完成。

最终报告给出发布和归档 SHA、Release 与各制品校验、七项结论及证据、独立 GPT 终审结果、关单和回收结果，单列未运行或豁免项。遇到硬门禁时保存现场，写明实际阻塞并继续无依赖工作，不把部分交付报为完成。

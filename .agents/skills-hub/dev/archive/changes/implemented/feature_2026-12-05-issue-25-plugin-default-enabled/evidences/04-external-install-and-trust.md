# 04 外部扩展的发现与安装预览

修复前，Engine 能读到外部包清单声明的默认启停及激活时机，`plugins.inspect` 与 `plugins.examples` 返回给发现页时却都省略这两个字段。新增的真实 Engine HTTP 回归因实际响应缺少字段而失败，同文件原有 19 项通过。[原票](../tasks/04-external-install-and-trust.md) · [修复前日志](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_external-plugins.test.ts.1796483523194130532.log)

在 `ed71590151db39407099682affb511ebaf8ec426`，发现和检查共用清单预览。显式的 true、false 均原样返回，缺省为 false。激活时机返回作者声明的值，缺省为 `vault-open`。临时目录包与 ZIP 的清单和权限说明一致。四份无效声明在检查时给出对应字段错误。枚举与检查后，Vault 中的安装、信任和偏好文件均未创建，样例入口的执行计数为零。[实现及目录、ZIP 用例](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2d2/report01.md)

Lead 在 Linux 上逐包检查 Kernel 和 Engine 类型，两个受影响文件的格式与 lint 通过。`pnpm exec vitest run apps/engine/test/external-plugins.test.ts` 在该实现提交复跑 20/20 通过。[定向复跑](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/external-preview-unit-formatted.log) · [Kernel 类型](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/external-preview-types-kernel.log) · [Engine 类型](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/external-preview-types-engine.log)

本项交付 P22 的预览数据。K2、02 和 03 的实际启动、管理投影交接之后，04 仍须验证安装与信任事务、重启行为和失败回滚。发现页的正式交互归 06，其原型待用户确认。本票的完整验收与发布验证仍待执行。[安装验收条件](../tasks/04-external-install-and-trust.md#验收) · [界面范围与走查](../prototype-review.md)

## 只读 Vault 的已安装扩展

在基线 `ed715901`，先安装随仓 quick-clip，再使临时 Vault 的 `.huhu` 对打开者不可写。重新以只读方式打开后，Vault 的运行状态转到临时目录，实际安装的插件从管理列表消失。另一条只读路径中，管理界面对本已停用插件发出停用请求时意外返回成功。[真实基线](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/external-readonly-discovery-before.log) · [两个失败用例](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_external-plugins.test.ts.1796484820503164334.log)

在 `2ae885964ca471c9bfd26f85874f27277209a4d7`，原 Vault 是已安装扩展、权限与本机信任的唯一来源。工作台的插件启停调用在改变运行状态前执行实际 Vault 写检查，外部 Host 也在创建目录或进程前执行该检查。Lead 核对所有构造点后移除未使用的目录覆盖，并要求传入写检查。对真实 Engine 再跑相同操作，quick-clip 在管理列表可见，已激活命令数为 0，原安装数据字节未变，临时目录无安装与信任记录。两条只读路径分别验证显式拒绝与业务数据、偏好、权限保全。[真实重开](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/readonly-extension-actual.log) · [worker 回执](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2d2/report03.md)

本提交的三个定向文件分别通过 22、101、10 项。Kernel、Engine 类型检查及变更文件 lint 通过。此处的状态来自现行 `state`。完整的 `runtimeState`、`read-only` 原因和损坏清单诊断须接 02 的启动准入和 03 的正式管理投影。#25 保持 `boot.ts` 所有权，该提交仍属第一写者。[外部包](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/readonly-extension-external-plugins.log) · [管理调用](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/readonly-extension-kernel-exposure.log) · [自动化扩展检查](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/readonly-extension-automation-action-manifest.log) · [Kernel 类型](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/readonly-extension-types-kernel.log) · [Engine 类型](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/readonly-extension-types-engine.log)

## 安装提交、Host 退出及名称归属

`24125ae96c81a45d99eaf040e0cd3afa81136f6f` 把真实目录和 ZIP、授权、信任与选择的安装提交接到统一启动。提交前失败恢复已有内容，提交后激活失败保留安装及诊断。卸载等待实际进程退出，撤回登记并尊重数据保留选择。五份定向文件共 194 项通过。启动组合另有四项通过，一项 Tasks 提醒因 #24 正在替换旧入口待复验。04 的启动、Dispatcher 和外部扩展文件对象已核对后移交 #24。06 将安装确认界面与实际源包摘要联验。 [事务用例、日志及文件对象](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2d6/report03.md)

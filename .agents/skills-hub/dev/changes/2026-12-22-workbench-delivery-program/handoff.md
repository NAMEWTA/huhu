# 工作台云端交接

## 2026-12-24 14:39 UTC+8 · Dot 云端继续（用户授权本批临时资源预算）

暂停后原本地工作区因 Dot 挂载切换不可见。确认新检出为完整历史、最新远端主线 `3e0fc410d63664f1816c470ad691428bcbeb3a23`，两条未合原分支 `7004475a1`、`c698df8ca`；全程不重置、不覆盖原用户文件。旧本地对象不可达，已从原分支及保留差异重建。原产品、验收、两次主线推送及不发布/部署/归档的契约不变。本轮未推任何远端。

用户本轮明确允许临时调整 HUHU 构建资源限制。**仅适用本批 Dot Linux 主机开发，不改根默认规则，也不放宽产品测试、性能口径、平台或正式验收。** 本机实测物理 9.73 GiB、可用约 9 GiB；共享 ext4 19.52 GiB、检出前约 18 GiB 可用；home/tmp 单独 tmpfs 各约4.9 GiB，不用于重缓存。完全单 worktree、Lead 独占单负载槽，验证串行，worker 只在隔离松散副本写候选。实际工作盘统一 repo、pnpm store、Electron、Playwright、工具 cache、TMPDIR、构建输出；hardlink，frozen lock、供应链策略及 normal install scripts 均保留。Node 24.24.0 / pnpm 12.10.1，NODE_OPTIONS=--max-old-space-size=4096，child-concurrency=1，network-concurrency=4；定向单测单 worker，Playwright 单 worker。每次启动内存≥6 GiB、盘≥6 GiB（首次锁定安装≥8 GiB），运行每3s监测，连续两次可用内存<2 GiB或实际盘<3 GiB/利用率>85%/inode>90%即停本任务进程组；单命令30分钟保护，保留首败。实际 cgroup v2 路径未挂载可读，不冒称无限，OOM/进程异常退出记录为失败。不可验证平台交由实际合格非发布 CI；需要额外资源时重新核预算而不是降验收。迁出本 Dot 或本批结束即恢复根默认20/12 GiB、40 GiB保护值。

原 `pnpm install --frozen-lockfile` 全 27 workspace、政策核对 1695 entries、1477 packages，exit 0（150.08s；最低可用内存8.585 GiB、盘16.458 GiB）。短暂 npm tunnel 错误由官方下载重试恢复，无禁用供给链校验。实际完整资源记录留于本批专属运行原件，临时材料完结后清理。安装/验证适用当前主线及两个未合分支（lockfile、package manifests 完全一致）；旧 A01 性能基线的锁文件不同，须按原基线重装并使用同一驱动口径。

首败修正 `5a8ae831066968d70c06845b26f47ea731f22d57`，基线 `3e0fc410d`，独立静态审查无阻断。完整 `pnpm lint` exit 0（15.02s），22 改动文件 format 检查 exit 0；正式单测 mail/draft-attachments 8、mail/accounts 22、desktop/workbench-lingui-filter 2、contracts/knowledge 17、ledger/backup-engine 3，合计52/52。双亲合入整合线 `81c5c1bfef5be5ee6581e85ce1654afe722f0ad8`，第一父原main，第二父首败修正；不代表 main 或 origin/main 已纳入。

A12 继续原分支：ORCA 主线原修正 `cfcd785d1` 的精确 cherry-pick `4fad65b01`。S6/S7 tests-only `fceac77618f4aa43625c187bf94e929791773bca` 17 fail / 5 pass / 119未选；`51aa45b97` 修复后整份 task service.test 141/141 通过。S1/S5 tests-only `ab22a4bf4`：S5 6 fail / 19 pass；实现 `edda71ceb` 后 task-status-changes 25/25 pass。S1 remote-task-dispatch 原/新两版同默认5秒均超时，未证实行为，继续定位。CLI `便捷命令：tasks` 1通过 /17未选（测试体816ms），HTTP `依赖能力并发防环` 1通过 /70未选（615ms），仍用默认5秒，不用30秒诊断替代。独立复审要求明确 Dispatcher 中普通 Error cancellation reason，不从 I/O 文案判断。A12 总票仍未验收、未合入。W1/A01、A13 及后续门禁均未完成。各正式同名报告后续补齐。

2026-12-24 09:54 UTC+8，Windows。**当前仅做云端交接，待用户恢复开发。** 收到 [README 中的提示词](README.md) 后，从 `NAMEWTA/huhu` 最新主线核对 [program.md](program.md)、[spec.md](spec.md) 和原票。两份计划、39 票及 A `32a9bf4d`、B2 `60eba7ee` 已确认，冲突按 A。历史回执里的工具、角色、盘符和槽位仅用于追溯。无需访问原电脑或私人会话。

**最新范围**。先把全部开发分支合回 `main`，验收后推送并核对 CI。再按[收尾步骤](program.md#4-复盘与长期改进)复盘、提升知识、补齐正式证据并清理临时材料。把收尾改动和删除项提交，第二次推送 `main` 并核对远端和 CI。三份 Change 留在原目录待用户审核。不升版、不打标签、不发布 Release、不归档。

## 从云端恢复

在有仓库读取权限的检出根执行。先保留已有改动。浅克隆需先用 `git fetch --unshallow origin` 补全历史。下面的显式 refspec 也适用于只检出默认分支的环境。若远端已推进，按新记录核对，不强推、不重置。

```sh
git status --short --branch
git worktree list --porcelain
git remote
git rev-parse --is-shallow-repository
git ls-remote --heads origin
git fetch --no-tags origin refs/heads/main:refs/remotes/origin/main refs/heads/feat/a12-restricted-search-and-read-models:refs/remotes/origin/feat/a12-restricted-search-and-read-models refs/heads/feat/a13-ws-subscribe-first-and-keepalive:refs/remotes/origin/feat/a13-ws-subscribe-first-and-keepalive
git merge-base --is-ancestor ae7394dfe origin/main
git merge-base --is-ancestor 7004475a1 origin/feat/a12-restricted-search-and-read-models
git merge-base --is-ancestor c698df8ca origin/feat/a13-ws-subscribe-first-and-keepalive
git rev-list --parents -n 1 ae7394dfe
```

1. 三次祖先检查应各返回 0。若远端分支消失或不符，先查是否已合回主线或有新交接。需要创建本地分支时，在新检出中按需逐条执行下面命令。已有同名分支就先比较历史，避免覆盖。整合线旧头是 `ae7394dfe^2`，已在主线历史中，无需单独的远端引用。已有新整合线时使用新头。
2. A12、A13 起点早于主线交接。始终保留最新主线作为文档入口。用原分支和原检查点先复现，按需引入主线已有修正。尤其注意合入主线前后的 ORCA PDF 来源字节校验。每次记录新的父子 SHA，独立复审并通过组合验收后双亲合入整合线，再将新增提交双亲合回 `main`。保留旧合并证据。
3. 在目标主机重新核对根 AGENTS.md、进程、内存、磁盘和并发额度。Node 按 `.node-version`，pnpm 按 `package.json` 的 `packageManager`。在实际验证的检出内按 [CI](../../../../../.github/workflows/ci.yml) 安装依赖，执行 `pnpm install --frozen-lockfile`。构建、验证串行。需要桌面环境时按宿主隔离要求运行。推送和读取 CI 前核对权限。

```sh
git branch --track feat/a12-restricted-search-and-read-models origin/feat/a12-restricted-search-and-read-models
git branch --track feat/a13-ws-subscribe-first-and-keepalive origin/feat/a13-ws-subscribe-first-and-keepalive
git branch feat/workbench-delivery-integration ae7394dfe7c4cb29b522cbe0c2bb17a5258c9c42^2
```

## 远端检查点与 CI

2026-12-24 回读。下列三次检查针对 12 月 23 日的提交。恢复时再查最新运行。先读各失败步骤日志，分别复现，不把未运行的后续步骤计为通过。

| 提交 | GitHub Actions | 失败步骤 |
| --- | --- | --- |
| 主线 `2a7cf2a86` | [51268729731](https://github.com/NAMEWTA/huhu/actions/runs/51268729731) | Ubuntu、macOS、Windows 的 `pnpm lint` 均失败。`test-vendor` 通过 |
| A12 `7004475a1` | [51268721648](https://github.com/NAMEWTA/huhu/actions/runs/51268721648) | 三平台 lint 失败，另有 `node scripts/ok-patches.mjs --check-vendor-directories` 失败 |
| A13 `c698df8ca` | [51268720217](https://github.com/NAMEWTA/huhu/actions/runs/51268720217) | 同样四个步骤失败，具体根因待比对 |
## 本次保存了什么

- `main` 合并提交 `ae7394dfe7c4cb29b522cbe0c2bb17a5258c9c42`。第一父 `c2de4bee75eafd69dde3a56063a4e873c59c74a1` 含原有协作和暂停回执，第二父 `6d068a5d125496d9f825d94c701a92403e228724` 是 `feat/workbench-delivery-integration` 的本阶段提交。无冲突，树 `ac5d7d037530dc33cc85a2cf456666bb17bc6358`。用 `git diff --exit-code 48f850cd4 ae7394dfe -- . ':(exclude).agents'` 确认产品与最近整合验证相同。本交接只改开发记录。
- [分支台账](program.md#本批分支与工作树台账)保留 10 条子分支和整合线逐级双亲合并的完整 SHA。已合分支随主线保存，未合的两条另推同名远端分支。推送前远端主线 `a00bde66f9691d69227522265ed4734abd863f3b`。恢复时核对下方提交是否仍可从远端到达，不能把已合的整合线旧提交当成后续新提交的合入证据。
- 本次无产品版本变更、发行标签、草稿或归档。预检时最新正式版 `v0.0.23` 指向 `81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1`。原发布计划已取消。历史预检见[发布记录](../../../ops/runs/2026-12-23-huhu-workbench-release/run.md)及[暂停步骤](../../../ops/runs/2026-12-23-huhu-workbench-release/steps/002-pause.md)。检查点的常规 CI 不算候选终验。

## 39 票与下一步

| 原票 | 暂停时的进度 | 恢复条件 |
| --- | --- | --- |
| [A01](../2026-12-22-product-perfection-overhaul/evidences/01-perf-baselines-e1-e3.md) | 2/4。校准旧侧 `a12-old-cal1` 后任务单读 30/30，旧探针 0/30 不可比 | 补齐 E1/E2，包括 Web Notes worker 响应字节和长文打开超时。主检出已变更，旧侧必须用原提交、原构建与同一探针。未得出提速结论 |
| A02–A11 共 10 票 | 各票勾选项已完成，均已入主线。含来源文件恢复、档案引用、MCP 停用与 A05 修正 | [逐票证据](../2026-12-22-product-perfection-overhaul/evidences/)。W1 以下缺口仍开，尚未全量验收 |
| [A12](../2026-12-22-product-perfection-overhaul/evidences/12-restricted-search-bm25-and-read-models.md) | 0/4。`feat/a12-restricted-search-and-read-models`，`7004475a1321d7a0e2d7995918c49f365c9dc916` | 先处理下述 S6/S7，复核 S1、S4、S5 及原票全部门禁 |
| [A13](../2026-12-22-product-perfection-overhaul/evidences/13-ws-subscribe-first-and-safe-keepalive.md#试合并与暂停) | 分支 3/3，组合失败后重开第二项。`feat/a13-ws-subscribe-first-and-keepalive`，`c698df8ca646542d6def1300505802f6c1b8316b` | 修复并复验 A05 快返，重新做独立复审和组合验收 |
| A14–A22 共 9 票、B01–B15 共 15 票、A23–A24 共 2 票 | 26 票均未启动 | 按原分波顺序推进。全量套件、真实界面、同口径性能、跨 Change 和主线交付均待做 |

### 先查 A12

1. 读 [t1hp/report07](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1hp/report07.md) 和升级诊断 [t1ht/report01](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1ht/report01.md)。四条静态反例未实跑。优先用测试库复现删除后同 ID 文件回到原路径被误改，逐字节核实新文件和原回执。再查证明消费后恢复依赖、字段无效但同 ID 带边的文件、分类内重现同 ID 成员。
2. [S4 原目录恢复](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gw/report07.md) 92 过，平台跳过 4，筛除 32，需独立复审。[S1 远端确认](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1hp/report05.md) 和 [S5 提前完成](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1hp/report06.md) 必须用原意图核实，不能换键重发。t1gw/task08、09 仅为未派发草案。CLI、HTTP 两项 5 秒超时，放宽至 30 秒只用于诊断，须回到默认门禁。

### A13 与 W1

- [A05](../2026-12-22-product-perfection-overhaul/evidences/05-safe-master-pw-gc-and-legacy-removal.md) 在 `48f850cd4` 上单测 92/92、构建 CSS A/B/C 均 0、独立桌面 E2E 13/13。A13 分支定向单测 48/48。两者试合后，真实四槽与双终端仍过，`safe-tags.spec.ts:1010` 快返锁事件连续两次未恢复锁页。试合并已撤回。云端按 [A13 证据](../2026-12-22-product-perfection-overhaul/evidences/13-ws-subscribe-first-and-safe-keepalive.md#试合并与暂停) 重跑并重新采集 trace，核对重挂与锁状态的关系。重建后复跑两组，不降低断言。
- [U01](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1hk/report05.md) 工作区图 4/5。324px 宽度下行左侧 3/9 点命中分隔条，首次打开返回工作区的原因待查。[邮件](../2026-12-22-product-perfection-overhaul/evidences/04-mail-richtext-oversized-and-outbox-recovery.md) Windows 0/10，隔离标记新建失败 code 8，需干净 Windows 环境复验，勿动用户凭据。Linux 主机 ubuntu26 不可达，待恢复或由 CI 取证。

## 资料与本机清理

- **仅供开发和验收期间接续。** 整批开发、验收和复盘取证完成后，删除整个 `reproduction/` 目录及同类临时材料，更新本段和所有相关引用，纳入第二次主线推送。当前[复现材料](reproduction/README.md)包括 A01 校准探针、A12 旧侧统计、U01 和 A13 的诊断源码。测试日志、运行原件、真实资料、凭据、依赖、构建与个人会话索引未上传。原始日志路径只用于本机追溯。换机后须用同一环境和探针重采两侧，不能跨主机直接比较耗时。
- 历史试合并和分支顺序见[分支台账](program.md#本批分支与工作树台账)。按每行合并 SHA 执行 `git rev-list --parents -n 1 <合并SHA>`，检查第二父与登记终提交相同，再分别核对终提交是否为 `main` 及刷新后的 `origin/main` 的祖先。已合分支无需在新机器逐一建分支。
- 本机原 `temp/skills-hub/worktree/` 下三个槽位为历史检出，没有新改动，分支提交均可从远端恢复。回收临时检出后从上面的远端引用接续，不复用旧构建。本批本机工作会话已退出，未向云端预留资源。此前审批未准删除的合成测试目录 `baselines/calibrated/e13/scratch/case-9GCjOA` 约 271 KB，保留在原机。旧邮件任务的 stash 另行保留，不属于本批。

## 建议使用的技能

按 `dev-workflow`、`dev-program` 核对原票及依赖。处理现有失败时先用 `dev-debug`，再按 `dev-build` 实施。用 `dev-review` 做独立审查，`dev-worktree` 核对合并关系，`dev-verify` 验收。仓库入口在 `.agents/skills/<名称>/SKILL.md`。

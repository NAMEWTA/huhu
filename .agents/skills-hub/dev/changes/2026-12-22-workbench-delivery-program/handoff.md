# 工作台交付暂停交接

2026-12-23 14:42 UTC+8，Windows。**用户因额度要求先合回已完成分支、保存全部应交付改动并推送，暂停开发。** 未收到继续指令前不派发或发布。恢复时先读主检出的 [program.md](program.md)、[验收规格](spec.md) 和原票。原 [Goal](README.md) 的两份计划及 39 票已放行，采用 A `32a9bf4d` 与 B2 `60eba7ee`，冲突按 A。保留用户文件和已有能力，遵守零兼容、复用优先及根 AGENTS.md。

## 本次保存了什么

- `main` 合并提交 `ae7394dfe7c4cb29b522cbe0c2bb17a5258c9c42`。第一父 `c2de4bee75eafd69dde3a56063a4e873c59c74a1` 含原有协作和暂停回执，第二父 `6d068a5d125496d9f825d94c701a92403e228724` 是 `feat/workbench-delivery-integration` 的本阶段提交。无冲突，树 `ac5d7d037530dc33cc85a2cf456666bb17bc6358`。用 `git diff --exit-code 48f850cd4 ae7394dfe -- . ':(exclude).agents'` 确认产品与最近整合验证相同。本交接只改开发记录。
- [分支台账](program.md#本批分支与工作树台账)保留 10 条子分支和整合线逐级双亲合并的完整 SHA。已合分支随主线保存，未合的两条另推同名远端分支。推送前远端主线 `a00bde66f9691d69227522265ed4734abd863f3b`。恢复时核对下方提交是否仍可从远端到达，不能把已合的整合线旧提交当成后续新提交的合入证据。
- 本次无产品版本变更、发行标签、草稿或归档。预检时最新正式版 `v0.0.23` 指向 `81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1`。A24 再读远端正式版、标签和草稿，只升一次补丁。见[发布记录](../../../ops/runs/2026-12-23-huhu-workbench-release/run.md)及[暂停步骤](../../../ops/runs/2026-12-23-huhu-workbench-release/steps/002-pause.md)。检查点的常规 CI 不算候选终验。

## 39 票与下一步

| 原票 | 暂停时的进度 | 恢复条件 |
| --- | --- | --- |
| [A01](../2026-12-22-product-perfection-overhaul/evidences/01-perf-baselines-e1-e3.md) | 2/4。校准旧侧 `a12-old-cal1` 后任务单读 30/30，旧探针 0/30 不可比 | 补齐 E1/E2，包括 Web Notes worker 响应字节和长文打开超时。主检出已变更，旧侧必须用原提交、原构建与同一探针。未得出提速结论 |
| A02–A11 共 10 票 | 各票勾选项已完成，均已入主线。含来源文件恢复、档案引用、MCP 停用与 A05 修正 | [逐票证据](../2026-12-22-product-perfection-overhaul/evidences/)。W1 以下缺口仍开，尚未全量验收 |
| [A12](../2026-12-22-product-perfection-overhaul/evidences/12-restricted-search-bm25-and-read-models.md) | 0/4。`feat/a12-restricted-search-and-read-models` 位于 `wt-slot-1`，`7004475a1321d7a0e2d7995918c49f365c9dc916` | 先处理下述 S6/S7，复核 S1、S4、S5 及原票全部门禁 |
| [A13](../2026-12-22-product-perfection-overhaul/evidences/13-ws-subscribe-first-and-safe-keepalive.md#试合并与暂停) | 分支 3/3，组合失败后重开第二项。`feat/a13-ws-subscribe-first-and-keepalive` 位于 `wt-slot-2`，`c698df8ca646542d6def1300505802f6c1b8316b` | 修复并复验 A05 快返，重新做独立复审和组合验收 |
| A14–A22 共 9 票、B01–B15 共 15 票、A23–A24 共 2 票 | 26 票均未启动 | 按原分波顺序推进。全量套件、真实界面、同口径性能、跨 Change、发行及归档均待做 |

### 先查 A12

1. 读 [t1hp/report07](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1hp/report07.md) 和升级诊断 [t1ht/report01](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1ht/report01.md)。四条静态反例未实跑。优先用测试库复现删除后同 ID 文件回到原路径被误改，逐字节核实新文件和原回执。再查证明消费后恢复依赖、字段无效但同 ID 带边的文件、分类内重现同 ID 成员。
2. [S4 原目录恢复](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gw/report07.md) 92 过，平台跳过 4，筛除 32，需独立复审。[S1 远端确认](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1hp/report05.md) 和 [S5 提前完成](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1hp/report06.md) 必须用原意图核实，不能换键重发。t1gw/task08、09 仅为未派发草案。CLI、HTTP 两项 5 秒超时，放宽至 30 秒只用于诊断，须回到默认门禁。

### A13 与 W1

- [A05](../2026-12-22-product-perfection-overhaul/evidences/05-safe-master-pw-gc-and-legacy-removal.md) 在 `48f850cd4` 上单测 92/92、构建 CSS A/B/C 均 0、独立桌面 E2E 13/13。A13 分支定向单测 48/48。两者试合后，真实四槽与双终端仍过，`safe-tags.spec.ts:1010` 快返锁事件连续两次未恢复锁页。试合并已撤回。先读 `merge-a13-check` 和 `merge-a13-recheck` 的 trace，再查重挂与锁状态的关系。重建后复跑两组，不降低断言。
- [U01](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1hk/report05.md) 工作区图 4/5。324px 宽度下行左侧 3/9 点命中分隔条，首次打开返回工作区的原因待查。[邮件](../2026-12-22-product-perfection-overhaul/evidences/04-mail-richtext-oversized-and-outbox-recovery.md) Windows 0/10，隔离标记新建失败 code 8，需干净 Windows 环境复验，勿动用户凭据。Linux 主机 ubuntu26 不可达，待恢复或由 CI 取证。

## 恢复检查

在主检出先执行下列只读核对和远端刷新。若有人继续推进过分支，以当前提交和回执为准。

```powershell
git status --short --branch
git worktree list --porcelain
hc ls --all
git fetch --no-tags origin
git ls-remote --heads origin
git merge-base --is-ancestor ae7394dfe origin/main
git merge-base --is-ancestor 7004475a1 origin/feat/a12-restricted-search-and-read-models
git merge-base --is-ancestor c698df8ca origin/feat/a13-ws-subscribe-first-and-keepalive
```

- 主检出本批临时目录 `temp/skills-hub/dev/2026-12-22-workbench-delivery-program/` 中有 `branch-proof.py`，在仓库根以 Python 运行并传入本目录 `program.md` 路径，逐项核对直接父首亲链、第二父及两端祖先。此时预期 11 已合、2 pending。最终全合后再用 `--final`。本机原始会话路径索引留在 `lead-history.local.md`，未推送私人路径或对话。原始验证日志位于同级 `2026-12-22-product-perfection-overhaul/`，含 `a13-four-live-01/source`。自动审批拒绝递归删除合成测试目录 `baselines/calibrated/e13/scratch/case-9GCjOA`，保留约 271 KB。
- 本批本机 worker 与 Core 终端已回收。[团队表](../../context/team/huhu-development-gpt.md)和[主题](../../../tools/herdr-core/2026-12-22-workbench-delivery-program/topic.md)仍有效。恢复前重新核对进程、卷、内存和验证锁。主检出加 `temp/skills-hub/worktree/` 下 `wt-integration`、`wt-slot-1`、`wt-slot-2` 已占满 4 个槽。后者依次约 1.49、1.04、1.14 GiB 逻辑文件量，跳过重解析点。保留 A12、A13 和直接父，不能再开第 5 个检出。主检出原构建是旧版，槽 2 的产物来自撤回的组合，先核对依赖并重建再测。
- 继续用 Herdr Core 全 GPT 团队，唯一 Lead，worker 不派发，验证全机串行。独立复审通过后分别双亲合入 `feat/workbench-delivery-integration`，再将新增提交双亲合回 `main`。保留本次记录，避免用旧检出的文档覆盖新证据。按新分支头重新生成合并证明。

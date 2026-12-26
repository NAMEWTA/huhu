# 工作台整批交付证据

## 当前审核入口

[A 的 24 张原票与报告](../2026-12-22-product-perfection-overhaul/evidence.md) · [B 的 15 张原票与报告](../2026-12-22-git-graph-and-vault-files/evidence.md) · [39 票进度](source/delivery-tickets-20261226.md) · [最近一轮验证](handoff.md)

| 核查项 | 记录 | 如何判断 |
| --- | --- | --- |
| 接手前清理 | [原始分支表](source/branches-20261226.tsv) | 只描述上次同步，按当时的提交回查 |
| 本次整合 | [双亲和主线包含证明](source/delivery-branches-20261226.tsv) | 每个未回收的原始头及本次分支各一行。两端主线列都为 1 才能通过包含检查 |
| Windows 开发验证 | [提交、首败与复验](source/delivery-20261226.md) | 先核对产品与测试版本，再看命令、实跑项及原始数据摘要 |
| 交付条件 | [组合场景和终点](spec.md) | 最终主线、版本提交、标签和正式制品须分别核验。开发实测不能抵扣终验 |

## 2026-12-26 本机接手核对

[A 的原票报告](../2026-12-22-product-perfection-overhaul/evidences/)和 [B 的原票报告](../2026-12-22-git-graph-and-vault-files/evidences/)仍须按[组合条件](spec.md)补齐终验。本次只整理开发起点。此前的 `main` 为 `2c0bcd3f8`。Windows 主检出从 [0238d3195](https://github.com/NAMEWTA/huhu/commit/0238d31951f223b21c91fb80fa4d60989ca54ef1) 接续。这个提交已推到 `origin/main` 并回读。[主线 CI #589](https://github.com/NAMEWTA/huhu/actions/runs/51877452907) 在三平台暴露问题，见[首败和下一步](handoff.md)。没有升版、打标签、发布、部署或归档。后续文档提交会继续推进主线。

## 如何核对分支

[逐分支记录](source/branches-20261226.tsv) 包含 484 个原远端头、17 个本地头和本次临时 QA 整合分支。`scope` 区分远端和本机。`tip` 是清理前的完整提交，`baseline` 是原主线。分支名只描述当时的来源，删除后按 SHA 核对。

- `merged-parent` 给出以该提交为第二父的真实合并。`merged-history` 给出将其作为祖先带入的合并或已包含它的主线基线。后者不表示每条历史分支都曾单独合并。`main_entry` 是本次首次包含该提交的主线节点，原已包含的记原基线。
- 用 `git rev-list --parents -n 1 <merge_evidence>` 查双亲。先刷新远端，再分别用 `git merge-base --is-ancestor <tip> main` 和 `git merge-base --is-ancestor <tip> origin/main` 复查。仅基于文件相同、分支名相近或票面打勾均不计入。
- 删除前保留了本地 Git bundle，并核对提交图、远端头、未关闭 PR、执行中的工作流及工作树。对 384 条已合远端分支按各自原 SHA 加删除保护，分 12 组原子提交并逐组回读。17 条本地非主分支已安全删除。在已清理的远端分支中，354 条可直接查到第二父，另 30 条已随上层合并进入主线。原有 stash、标签及用户文件保留。主检出之外无本批工作树。
- `kept-conflict` 的 89 条远端分支中有 63 条修复线、26 条带产品依赖的 QA 线。`pending_reason` 逐项列出 `git merge-tree` 相对于 `0238d3195` 的冲突文件。`kept-review` 的 10 条虽可文本合并，仍有下述失败或方案取舍。清理后远端共 100 条，含 `main`。后续先重新抓取最新头，旧清单不能授权删除新提交。

## 合入内容与复查边界

- `f8ffd6945` 合入跨设备整合 `02542aa48`，包含 Mac 开发头 `07ebd87e3`、原整合头 `a5722115e` 和交接头 `dafa86c4b`。接手时的 A12、A13 已在历史中。
- `2213a57db` 合入 113 条仅涉及临时 CI 脚本及工作流的 QA 分支。每个头都保留实际双亲合并，`a8f0b87e0` 恢复常规 CI。合入前后整棵文件树均为 `d89d60ee1e85b4670a0507baafdb4fb6ab52cd13`。`0238d3195` 与 Mac 开发头的 `.github` 无差异。临时工作流的历史不代表相应验收已通过。
- 以下为 Windows 在逐次试合并中串行取得的结果。Node 用 `node --test`，Vitest 用 `pnpm exec vitest run <文件>`，每次一个文件。合入部分共 145 项通过、2 项跳过。未运行整仓类型检查、完整套件、真实桌面、性能或发行构建。各行的结论仅覆盖对应合并时点。

| 合并提交 | 对象和验证 | 结果 |
| --- | --- | --- |
| `0ac895772` | A23 源码体积规则，`check-source-size.test.mjs` | 5 通过 |
| `478c4e890` | A12 内置 Notes 通知边界，`prepared-file-publication.test.ts` | 1 通过 |
| `4c4383d3a` | A20 连接前输入及未提交提示，`terminal-bridge-pre-attach`、`terminal-view` | 13 + 9 通过 |
| `9bbb4a8d6` | HomeCLI 机器协议，`hc-machines` | 12 通过，1 跳过 |
| `d89bc7d08` | SSH 文件与归档能力，`file-capability-ownership` | 3 通过 |
| `fc530e0a5` | MCP 来源工作区，`mcp-sources-owner-size`、`mcp-sources-panel` | 1 + 14 通过 |
| `4af526e87` | SSH 审计、取消、密钥与传输，`audit-tail-file-lifetime`、`audit-tail`、`draft-and-keys`、`manager`、`sftp` | 4 + 5 + 13 + 36 + 14 通过，`manager` 1 跳过 |
| `45f54af50` | SSH 传输进度，`69f59c2ad` | 合并前后树相同，补齐实际合并关系 |
| `e21b31777` | HomeCLI 注册与停用，`homecli-engine-ownership` | 首测 1 过 1 败。仓内临时目录被识别为 Git 仓库，改用仓外临时目录后 2 通过 |
| `4b8235d3f` | 资料库索引发布与恢复，`vault-index-owner-boundary` | 1 通过 |
| `d2201dbab` | B05–B07 知识库 4 份 spec | 定向 oxlint 通过，Playwright `--list` 发现 19 例，未运行旅程 |
| `0238d3195` | A23 项目范围及串行编译入口，`check-type-project-coverage`、`typecheck-supplemental` | 7 + 5 通过，脚本核对 32 个配置无缺项。尚未证明整仓编译通过 |

## 接手先查哪些分支

先按[编排](program.md)核对 `fix/a23-common-product-source-candidate-20261226` 的最新头。`f6c734c72` 试合并冲突集中在任务编辑器和 SSH 主机编辑器共 6 个文件。部分更早的分支还与资料库索引拆分冲突。先保留双方有效行为、按 A 原票裁决，复验后再逐级合入。相同祖先的修复与 QA 线按图处理，不能把各自的历史文件覆盖回当前主线。

| 未合入的其余候选 | 证据与恢复条件 |
| --- | --- |
| `6888d749d`、`d5cd5ddf0` | A14 组合头登记检查通过，但 `node scripts/ok-patches.mjs --check-vendor-directories` 报目录与来源清单不符。撤销试合并后基线通过。子分支改动相同供应商目录，需配对后续来源登记一起验证。独立 `--check-catalog` 因缺少固定上游 `OK_SRC` 在两侧均未完成。 |
| `e6b6a07e5` | A16 `task-style-ownership.test.ts` 2 过 2 败。`TaskEditor.tsx` 中缺少预期的 `tasks-body-editor`，重复选择器检测超时。核实当前组件归属和真实级联后重验。 |
| `fc6f42329` | A19 `new-plan-task-picker.test.tsx` 0/1，行 207 刷新后缺 `fresh-task`。先核实延迟回包与搜索状态，再补跑其余关联用例。 |
| `7c781f0de` | HomeCLI `workbench-motion.test.tsx` 80 过 4 败。3 项报 `sessionsBySpace` 未定义，一项出现预期外的 `homecli.runtime.prepare` 调用。 |
| `b0d8ee744`、`9f790e66e` | 两套普通 CI 候选对手动触发和分片自检处理不同。需确定统一矩阵并验证完整分片与失败汇总。 |
| `5e4321bee`、`80d7eb37d` | 两套发行工作流候选均改 `release.yml`。需按 A23 核对真实宿主、包与回执后再整合。本轮不触发发行。 |
| `8fcdf796d` | B10 故障观测分支，仅供诊断。与正式旅程分离，在保全结论后处理其历史与临时探针。 |

下次继续从[目标提示词](README.md)和[交接](handoff.md)进入。整批验收、复盘、临时材料清理和一次补丁发行仍待执行。

# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t25g
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25g/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t25g/report01.md
- 业务验收报告 — 无（evidences 由 Lead 写入）
- 执行结果 — done（第 7 项 k18-automation 因文件在禁止范围内未改，见「阻碍与接续」；k18-core/wiki-empty/properties 部分项见说明）

## 成果与运行指针

分支 `v001/final-knowledge`，两个提交，工作区干净：

- **b663c64a** `fix(homecli)`：`plugins/homecli/src/engine/workbench-agents.ts`、`plugins/homecli/test/target-workspaces.test.ts`、`plugins/homecli/src/ui/{HcRuntimeStatus,WorkbenchChanges,WorkbenchPalette}.tsx`、`workbench-tools.css`、`tests/e2e/shell.spec.ts`
- **db8d8e8c** `fix(notes)`：`plugins/notes/src/ui/{KnowledgeMemory,KnowledgeLifecycle,KnowledgeSearch,KnowledgeWiki,KnowledgeJobs,KnowledgeSkills,KnowledgeVaultPurposes}.tsx`、`notes.css`

### 逐条完成情况

**A. #19 homecli**
1. t251 #1 残留 — 已修。`missing` 复核路径对 `terminal.get` 结果同样用 `ownsTerminal(raw, vaultId)`，同代次内改归属立即移除；只有读取失败才保留旧事实（原逻辑不变）。单测「同一代次内改为其他 Vault 的远端进程在缺失复核后立即移除」已加；**临时去掉校验后该测试失败，恢复后通过**，确认能抓到该缺陷。
2. t251 新阻塞 #2 — 已修。保存入口先查有界回执（`agentId+派生 id → 持久 Space id`，上限 32，随 SpaceStore 实际存在性校验），命中则幂等返回同一持久 Space，再走原有 openedSpaces 流程。单测：既有「live discovery…」用例里，进程已结束、派生记录已清理后用原参数重试 `saveDiscovered`，返回与首次相同的 Space 且目录不新增。说明：回执只在保存成功后写入，Space 被删除则作废并回到原「需要重新确认」错误。
3. shell.spec — 已改。实际行号已偏移；除任务点名的 `workspace-split-up`、`workspace-pane-move` 外，同一用例里的 `workspace-split-left` 也在「分栏更多操作」菜单内，一并改为先点开该分栏的更多菜单（菜单经 Portal，用页面级 testid 取项），业务断言全部保留。
4. pi 视觉：
   - `h19-changes-confirm`：提交确认框新增「提交说明」字段，显示即将提交的说明（对照原型 actions.js `A["commit"]`）。未做：原型的逐文件 +add/−del 统计（后端 status 无该数据）。
   - `h19-gate`：宿主未找到 hc（`executable` 为空）时主按钮为「安装 HC」（primary，仍调用 `homecli.runtime.prepare`，即官方用户级安装器），并有「官方安装说明」链接（`host().openExternal`，Web 回退 `window.open`）和不修改系统目录的说明；已安装时仍是「重新检测 HC」。未做：原型的阶段列表与安装完成后动作说明（gate-installing 的 P1，不在本任务点名）。
   - `h19-goto` / `h19-commands`：占位「搜索 Space、终端或会话历史…」「输入命令或快捷键…」。

**B. #18 notes**
5. k18-forget — 已修。根因：共享 `.hu-modal` 只有 `FormDialog` 的表单分支会变成「头尾固定 + 正文滚动」的 flex 列，普通 `Dialog` 整个 dialog 滚动，底栏跟着滚出视口。`packages/ui` 不在我的写入范围，所以给 notes 内全部普通 `Dialog` 加 `notes-kn-dialog`，在 `notes.css` 里让 `dialog.hu-modal.notes-kn-dialog[open]` 成为 flex 列、`.hu-modal-body` 独立滚动；`fieldset.notes-kn-stack` 清掉默认边框（多余方框）。
6. k18-evidence/memory-detail/timeline — 已修。把类型/状态/范围/层级/时点等筛选控件包成 `.notes-kn-filters` 整组换行；抽屉打开时（`.notes-kn-split[data-detail]`）顺序为 搜索 → 开关/新建记忆 → 筛选组，筛选组整体占第二行，不会把单个「时点」孤立出去。
7. k18-automation — **未改**。截图里的「每 60 分钟」竖排表是 `plugins/automations/src/ui/PlanDirectory.tsx` + `automations.css`（`automations-plan-*`）的计划目录，不在 `plugins/notes`，而任务明令禁止改 `plugins/automations/**`。见下。
8. k18-correct — 已修。左列：更正草稿、更正原因；右列：更正生效时点、范围（2×2）、并存开关、当前修订卡。候选「修改后接纳」模式同样把范围/争议开关放右列。未做：原型右列的「旧版本/新版本/获知时间/历史查询」说明文字（需要后端字段与文案确认）。
9. 视觉对齐：
   - k18-core：预算条 `accent-color: var(--accent)`，预算改为「左名右值 + 细条」；常驻条目与候选改成紧凑行（标题｜证据说明｜移出核心）。未做：原型的候选「加入核心」按钮——当前没有对应能力（只有 `memory.core.remove` 与「评估晋升」作业），不自创。
   - k18-wiki-empty：无页面且不在加载时，首页换成居中空态（`data-testid="wiki-empty"`）：未配置模型→「配置知识模型」（打开既有 `ModelSettings`，已从 KnowledgeJobs 导出）；否则→「立即生成」（调用既有 `enqueue("incremental")`）。目录里 0 页的空分类不再显示。保留的锚点：顶栏「立即更新」按钮、「首页 _index」「构建状态」导航、标题「尚未发布 Wiki」/「等待首次构建」/「尚未配置知识模型」（visual-audit 的 `/尚未发布 Wiki|等待首次构建/` 仍能命中）。原型空态标题是「Wiki 还没有生成」，我没改标题以免破坏该断言。
   - k18-wiki-build：构建阶段改为每阶段「左名右状态」对齐行（完成/进行中徽标），去掉数字缩进。
   - ux-knowledge-properties：**部分**。横向满宽滚动条：在 `notes.css` 的 `vendor.ok-host` 层对编辑滚动容器（`[data-editor-mode] [data-testid="editor-scroll-container"]`）压住 `overflow-x`（该容器 overflow 是编辑器内联样式，故用带 stylelint 说明的 `!important`），代码块/表格仍在自身容器内滚动。**根因我无法在无运行的情况下确认**，需 Lead 在实机看是否消失。属性控件铺满整栏、状态是带缩放角的文本区、日期显示英文 `Nov 29, 2026`：这些来自 `packages/editor/src/vendor/open-knowledge/.../PropertyPanel.tsx`，在禁止范围内，没动。

### 运行的定向验证
- `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/homecli/test/target-workspaces.test.ts` → 1 文件 10 例全过（含新增 1 例；去掉归属复核后该例失败，已恢复）。
- `oxfmt --check`：两个提交涉及的全部文件通过；`oxlint -c oxlint.json plugins/homecli tests/e2e/shell.spec.ts` 无告警。
- `stylelint`（`workbench-tools.css`、`notes.css`）无告警；`check-ui-colors`、`check-css-layers`、`check-css-classes`、`check-css-ownership`、`check-css-duplicates` 全部通过。
- 单包类型检查 `plugins/homecli`、`plugins/notes`：`tsc --noEmit -p .` 在 `src/**`、`test/**` 下无错误（输出里只有仓库既有的 `vendor/cosmokit` 噪声，与本任务无关）。

## 需 Lead 执行的 E2E 与视觉检查点

- `tests/e2e/shell.spec.ts`：`-g 'homecli 递归分栏在两个 Space 隔离'`、`-g 'homecli 跨标签移动分栏与重排标签保留实际终端'`（需 `HUHU_HOMECLI_HC_BIN`）。
- `tests/e2e/knowledge/wiki-first-build.spec.ts`（整个文件）：确认首次「立即更新」、导航与「Wiki 首页」仍可用。
- `tests/e2e/visual-audit.spec.ts`：`-g 'k18-forget|k18-memory-detail|k18-evidence|k18-timeline|k18-correct|k18-core|k18-wiki-empty|k18-wiki-build|ux-knowledge-properties|h19-changes-confirm|h19-gate|h19-goto|h19-commands'`。检查点：
  - forget：1280×800 与 800×600，取消/确认与「外部副本」段始终在视口内；选项卡外无多余方框。
  - memory-detail / evidence / timeline：抽屉打开时第一行搜索 + 开关/新建，第二行完整筛选组，不出现单个「时点」。
  - correct：右列有生效时点、范围、并存开关和当前修订，两列高度大致均衡。
  - core：预算条为暖色，条目为单行紧凑。
  - wiki-empty：居中图标、说明和主按钮；点击「立即生成」后跳到构建状态。
  - wiki-build：阶段名称左对齐、状态右对齐。
  - properties：笔记视图底部无满宽横向滚动条。
  - h19-changes-confirm：确认框内可见提交说明；h19-gate（缺 hc）：主按钮「安装 HC」+「官方安装说明」；goto/commands：输入框有占位。

## 遵循的 modern-web-guidance 规则

本轮只改既有 JSX 结构和样式，未引入新的 Web API。依指南的 `dialog`/模态对话框思路沿用原生 `<dialog>`（头尾固定、正文单一滚动区、`min-block-size: 0` 让 flex 子项可收缩）；筛选栏用 flex-wrap 整组换行；颜色走 `accent-color` 与设计 token。**没有单独执行 search/retrieve 查询**，不把这条记为已核对。

## 未运行项

全量单测、E2E（含上面所有 spec）、构建/打包、全仓类型检查与 lint、`knip`、截图取证、`check-ok-class-collisions`（需要桌面构建产物）均未运行。所有视觉结论都是代码层推断，需实机核对。

## 阻碍与接续

1. **k18-automation 需另派发（越界）**：`plugins/automations/src/ui/PlanDirectory.tsx` 的计划行「何时」列在抽屉打开后过窄，被挤成每 60 分钟四行并产生横向滚动条；样式在 `plugins/automations/src/ui/automations.css`（`.automations-plan-*`）。需给「何时」列 `white-space: nowrap` 与合适列宽，并让目录区 `min-inline-size: 0`，或抽屉打开时列表只显示名称+状态。原型的两张「运行记录」表是否在计划页出现是另一个范围决定。
2. **ux-knowledge-properties 的控件宽度与英文日期在 `packages/editor`**，需另派发（PropertyPanel 字段宽度、日期本地化）。
3. 我没有改 `tests/e2e/visual-audit.spec.ts`（超出本任务可写范围）；k18-wiki-empty 的现有断言仍可命中。

## Lead 验收

- 清单决定：done（2026-12-02，Lead 核对提交 b663c64a 与 db8d8e8c，待与 final-core/final-ssh 统一合并回 main 后复核）。

# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2rq
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rq/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rq/report01.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-12-workbench-ui-ux/evidences/01-controls.md（Lead 写）
- 执行结果 — done（仅交回 U01 图谱专项，待 Lead 验收）

## 成果与运行指针

- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/alignment-ui
- 基线 — alignment/ui，HEAD 429675fd3cbb01436078e01055377609d304f8d3。未切换检出、提交或推送。以下为本任务的工作区改动，含 5 个新文件，需一并收取。
- 组件 — `packages/ui/src/components/CommitGraph.tsx`、`CommitGraphTable.tsx`（新）、`commit-graph-model.ts`、`GitFileComparison.tsx`（新），导出在 `packages/ui/src/index.ts`。保留范围、刷新、分页、列宽、路径树及统一／并排差异。按父引用连线，检索只标记和定位，显式选择展开详情，按容器 560px 切换，返回保留节点、检索、滚动及焦点。专用样式在 `packages/ui/src/styles/components/commit-graph.css`，已有入口，无新增 @import。
- 读取 — `packages/ui/src/git-history/read.ts` 复用原只读能力和 canRead。根提交相对空树，合并相对第一父提交，单次 diff-tree 读取状态和增删行。改名两端均需授权，隐藏路径不进入清单或统计。切换来源、刷新、换提交或文件时取消旧读取，按请求和加载函数身份隔离结果。
- 样例及断言 — `packages/ui/test/commit-graph-fixture.ts`（新）导出 `seedCommitGraph(root)`，仅用于临时空白测试目录。U09、U14 可共用返回的 base、main、side、head，含增删、改名、二进制、受限路径样本及未提交文件。配套 `packages/ui/test/commit-graph.test.ts`、`packages/ui/test/commit-graph-selection.test.tsx`（新）、`tests/e2e/agents/u01-commit-graph.spec.ts`（新）。E2E 在现有工作区和同步入口分别模拟浅暗色，限定组件内容宽 560、559、324px，检查九点命中、键盘、返回和源仓库不变性。
- 观察 — 本终端交回，无运行附件。用 hostname、HC_TERMINAL_ID、`hc server status`、`hc get t2rq` 核对 wta-ubuntu 默认 Core 0.1.22，ID bf341a064d4a7cf3ad684180ce76bddb。用 `git worktree list --porcelain`、`git rev-parse HEAD`、`git status --short`、`git diff` 及逐文件读取核对基线和差异。对照 J15、设计 06.3、P7 git.js/git.css、reuse.md 所列 Orca 本地参考、HomeCLI reviewDiff 和现有 hc10、UI09、插件断言。未改 P7、公共入口样式、其他控件、插件或业务验收记录。
- 在 /tmp 执行 Modern Web Guidance 的 search 和 retrieve，据此处理原生操作、键盘焦点、容器布局及长路径。桌面参考项目记录 Electron 44.9.1 / Chromium 152，Web 按 Baseline Widely available 设计。

### U09、U14 消费契约与同批切换

1. 从 `@huhu/ui` 使用 `CommitGraph`、`CommitGraphSelection`、`LoadGitHistory`、`GitFileComparison`。保持稳定的 `load(request, signal)`，只转交原已授权的 Git 历史能力。历史请求仍为 history、commit、file，文件带完整 id、path、oldPath。独立比较传 path、可选 oldPath、before、after 和双侧 labels，按已有授权结果展示。
2. `scopeKey` 用稳定的机器／Core、Space ID 和修订、实际检出根及仓库身份组合，Vault 使用对应的资料库和连接身份。现有入口保留自身的隔离键和加载函数。跨机器接入时显式传 scopeKey，禁止只依赖显示名或路径。按相同范围保存并原样回传 onSelectionChange 产生的 selection，起始传 undefined。scope、query 由组件维护，ref、limit、commit、file、width、expanded 一起回存。默认宽栏预览 HEAD，窄栏从列表开始。expanded 为 true 时 U09 可扩展检查器，为 false 时恢复原宽。onClose 由调用方恢复业务触发器和原操作状态。
3. `@huhu/ui/git-history` 的 commit 响应新增必填 restricted 和 changes[].additions、deletions，二进制两项为 null。真实能力的描述符和读取器共用该定义。Lead 同批更新 `plugins/homecli/test/workbench-motion.test.tsx` 中 local.gitHistory 的 commit 测试桩（约 230 行），补 restricted 为 false、该新增文件 additions 为 1、deletions 为 0。插件调用位置归 U09／U14，工作区审阅、资料库 Git 及同步的实际接入和权限、宽度、业务返回联验留给对应票。

### 未运行的验证

按派发单由 Lead 独占验证名额。仅作差异阅读，未执行任何单测、E2E、项目检查、构建、安装、服务器或截图。建议 Lead 按资源规则逐项串行执行以下命令。

```sh
pnpm exec vitest run packages/ui/test/commit-graph.test.ts
pnpm exec vitest run packages/ui/test/commit-graph-selection.test.tsx
pnpm exec vitest run packages/ui/test/commit-graph-resize.test.tsx
pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx -t '在同一标签切换窗格'
pnpm exec vitest run plugins/versioning/test/workbench-motion.test.tsx -t '同步对比按方向|离开版本管理后恢复同步子页'
pnpm e2e tests/e2e/agents/u01-commit-graph.spec.ts -g 'U01 (工作区|同步)提交图谱'
pnpm e2e tests/e2e/agents/hc10-change-graph.spec.ts -g 'hc10 工作区图谱|hc10 Vault 同步|hc10 Vault 文本冲突'
pnpm e2e tests/e2e/workflows/ui09-professional-tracks.spec.ts -g 'UI09 Electron 提交图谱'
```

仍待 Lead 核实真实 Git 输出、异步竞态、类型和样式约束、各主题明暗及字号密度、减少动效、Web 与 Electron 实际焦点和几何、同路径跨机与撤权隔离。新 E2E 对组件宽度施加测试约束，实际检查器伸缩和完整业务返回还需 U09／U14 联验。

## 阻碍与接续

无实施阻碍。上述同批测试桩、调用方接入和验收由 Lead 及后续票接续。清单与业务验收报告未改。

## Lead 验收


已核对交付范围、提交读取与状态隔离，接收本轮源码。Lead 更新 HomeCLI 桩并暂存本批，U09、U14 依同一接口接入。单测、运行与授权复验尚待串行调度，见 [U01](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/01-controls.md)。

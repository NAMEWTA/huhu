# task01.md #18 知识库顶栏、Wiki 与记忆全部界面按确认原型彻底重构（含 K1–K4 复核）

Lead 发布前已核对全部绝对路径可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity`
- topic — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/topic.md`
- manifest — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/manifest.tsv`
- terminal_address — `t24g`
- 身份核对 — 本机 `wta-ubuntu`、默认 `herdr-core` (`bf341a064d4a7cf3ad684180ce76bddb`)、worker 进程中 `$HC_TERMINAL_ID` 应为 `t24g`
- 当前任务 — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24g/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24g/report01.md`
- 业务票据和验收 — `.agents/dev/archive/changes/implemented/feature_2026-11-29-issue-18-knowledge-memory/tasks/{M04,M09a,M09b,M10,M11}*.md` 与 `.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/tasks/U03-knowledge.md`（worker 不改 `evidences/`，由 Lead 统一签收）
- Lead 回告方式 — Lead 为外部 Antigravity 主会话（无 `$HC_TERMINAL_ID`）；完成终稿发布后在终端打印回执绝对路径并停止等待即可
- 工作目录 — `/home/wta/projects/huhu/.agents/dev/worktree/wave2-knowledge`（分支 `wave2/knowledge`，已合入最新的 `wave2/ux` 日期/表单/共享原语修复）
- 接续依据 — 无（本主题首轮派发）

## 目标与输入

用户在 Windows 实测 `v0.0.4-rc.2` 对知识库 Wiki 与记忆页面给出截图 2 批注：
- 批注 1：「这里的 UI 设计存在问题，没有优化到位，导致这个情况发生」（指向记忆页裸 `<details>` 的 `▶ 细分范围`、`▶ 历史时点`、拥挤杂乱的 `搜索记忆 / 类型 / 项目` 与悬空表头 `内容`、上方巨大空白区）
- 批注 2：「记忆和 WIKI 都是一样的情况」（指向 `全部资料 | Wiki | 记忆` 顶栏和整个 Wiki 与记忆视图）

请在本 worktree 内，**完整阅读 `#18` 已确认原型的全部源码与参考截图**：
- `.agents/dev/archive/changes/implemented/feature_2026-11-29-issue-18-knowledge-memory/prototype/{app.css,knowledge.js,memory.js,wiki.js,review.js,sources.js,msearch.js,extras.js,agent.js,dialogs.js,ui.js}`
- `.agents/dev/archive/changes/implemented/feature_2026-11-29-issue-18-knowledge-memory/{spec.md,prototype-review.md}`
- `.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/prototype/app/mod-knowledge.js`（K1–K4）
- 参考原型截图：`temp/dev/2026-11-30-prototypes/issue-18-knowledge-memory/{j2-1-after-remember.png,j2-2-evidence.png,j3-1-review.png,j4-1-sources.png,j4-3-search.png,j4-5-timeline.png,j5-1-forget-dialog.png,j12-1-wiki-home.png,j12-2-build.png,j12-3-page.png}` 与 `temp/dev/2026-11-30-prototypes/workbench-ux-repair/all-1920-knowledge.png`

**严格按确认原型全面重构 `plugins/notes/src/ui/` 的 Wiki 与记忆界面及样式**，并完整对接现有 `plugins/notes/src/engine/` 后端能力（`knowledge.*`、`notes.*`），不做兼容，彻底清理旧的粗糙/裸 HTML 排版与冗余 CSS：

### 必须落实的核心原型结构与视觉保真

1. **知识库顶栏（`.kn-head`，对照 `j2-1-after-remember.png` & `j12-1-wiki-home.png`）**
   - 替换当前简陋灰胶囊分段，改为与 `#18` 原型一致的**下划线页签栏**：
     - 左侧三个带图标页签：`全部资料`、`Wiki`（待更新/缺口徽标）、`记忆`（待审核计数红/强调色徽标，如 `7`）。
     - 右侧状态与主动作胶囊：根据整理计划状态显示清晰按钮（如 `整理：计划运行中 ↗` / `未配置整理计划` / `立即整理` / `模型设置` 等，紧凑单行不另起巨大空行！）。
   - 左侧文件资源管理器始终保持可见（K1：无 Vault 切换块；K2：删除走系统回收站，无回收站分类页签；K3：正文上方笔记属性面板，`huhu:`/`memory:` 受管字段只读；K4：标签视图只取 YAML `tags`）。

2. **Wiki 视图彻底按 `#18` 原型重建（`KnowledgeWiki.tsx` + `notes.css`，对照 `j12-1-wiki-home.png`、`j12-2-build.png`、`j12-3-page.png`）**
   - 顶部紧凑状态摘要条：左起 `Wiki N 页` + 覆盖/新鲜状态徽标（`全部最新` 或 `部分覆盖 · X 失败 Y 跳过`、`冲突`、`缺口`、最后成功构建与最近尝试时间），右侧 `[更新预览…]` 与主按钮 `[↻ 立即更新]`。
   - 下方左右分栏：
     - **左栏 Wiki 目录侧栏**（`~210px`）：顶部 `首页 _index`、`构建状态` 两项导航，下方按 `实体`、`主题`、`关系`、`指标`、`未解问题` 分组列出所有 Wiki 页面及计数，激活项柔和强调高亮。
     - **右栏内容区**：
       - **首页 `_index`**：受管只读徽标 + 标题说明 + 整齐的 KPI 指标卡片网格（页面 / 待更新 / 冲突 / 知识缺口 / 输入覆盖）+「从哪里开始」卡片 +「最近更新」卡片（最后成功 vs 最近尝试分列清晰）。
       - **构建状态页**：阶段进度条（Plan → Extractor → Resolver → Analyzer → Organizer → Validate/Publish）、manifest 期望/已处理/失败/跳过明细、部分覆盖缺失原因、费用/occurrence 与构建历史表，支持取消与重试。
       - **Wiki 页面**：Current picture + 分块展示（结论 → 来源链接 → 历史），清晰区分生成块与人工 override 块，点击来源可定位准确原文修订或记忆证据；更新预览三方冲突对比对话框（base / 人工 / 新生成）。
   - 无数据/未生成/未配置模型/构建失败均有清晰居中的空态/提示卡，无裸文本堆砌。

3. **记忆视图彻底按 `#18` 原型重建（`KnowledgeMemory.tsx`、`KnowledgeSearch.tsx`、`KnowledgeSources.tsx`、`KnowledgeVaultPurposes.tsx`、`KnowledgeSkills.tsx`、`KnowledgeJobs.tsx`、`KnowledgeLifecycle.tsx` + `notes.css`，对照 `j2-1-after-remember.png`、`j3-1-review.png`、`j4-1-sources.png`、`j4-3-search.png`）**
   - **子页签栏**：干净的下划线图标子页签（`记忆`、`审核队列 [N]`、`检索`、`核心 L0`、`Skills 草案 [N]`、`来源`、`Agent 接入`；遗忘记录可作为「记忆」工具栏的 `已遗忘 N 条` 开关/切换或清晰子页签，保持清爽不拥挤）。
   - **彻底消除截图 2 中丑陋的裸 `<details>` (`▶ 细分范围`、`▶ 历史时点`)、大块堆叠筛选表和孤立悬空表头！**
   - **「记忆」列表 + 右侧详情抽屉**（`j2-1-after-remember.png`）：
     - 紧凑单行/自适应工具栏：左侧筛选下拉/搜索（搜索框 + `类型 ▼`、`状态 ▼`、`范围 ▼`、`层级 ▼`、`时点` 使用已修复的 `@huhu/ui` 日期组件，展开高级筛选用规范 Popover/折叠条而非裸 `<details>`），右侧 `已遗忘 N 条` 开关 + `[+ 新建记忆]` 主按钮。
     - 左侧清晰数据表（`@huhu/ui` 规范表格风格：内容 / 类型彩色徽标 / 状态彩色徽标，行高 36px，点击选中高亮，空列表居中空态 `没有匹配的记忆` 且不留巨大残破表头区域！）。
     - 右侧可关闭详情面板（宽屏并排、窄屏抽屉）：徽标 + 记忆正文 + ID/版本 + 操作行（`更正…`、`遗忘…`、`在编辑器中打开`、`加入/移出核心`）+ 子页签（`概览` / `证据 [N]`（卡片展示原句、来源、时间、在来源笔记中定位）/ `时间线`（横向区间与双时态记录））。
   - **「审核队列」**（`j3-1-review.png`）：队列列表 + 勾选批量栏（批量接纳/拒绝）+ 右侧清晰三步审查面板（`1. 来源原句 → 2. 候选内容 → 3. 与现有记忆差异`）+ 冲突裁决 / 注入隔离提示 + 吸底主操作栏（接纳 / 修改后接纳 / 拒绝）。
   - **「检索」**（`j4-3-search.png`）：紧凑搜索栏 + 视图切换（`auto / 原文 / Wiki / 记忆`）+ 新鲜度/作用域/历史时点（已修复 `DateFields`）+ 顶部路由与覆盖说明条 + 卡片式结果列表（类型/状态/有效时间/命中通道/「为什么命中」/证据原句与定位按钮）。
   - **「来源」**（`j4-1-sources.png`）：分区清晰的规范卡片与数据表——「资料范围与用途」表、「解析覆盖」表、「会话来源」（按 HC machine → provider 分组，开关读取/留存/提取/Wiki/模型，撤销影响预览）。
   - **「核心 L0」**：token/字节预算进度条 + 当前核心列表（含移出按钮与说明）+ 可晋升候选列表。
   - **「Skills 草案」**：草案列表 + 右侧详情（适用场景、步骤、验证、敏感信息检查、diff、固定 hash 批准/撤销）。
   - **「Agent 接入」**：MCP/CLI 入口状态卡 + 开放能力开关表 + 最小用例试运行 + 诊断提示。
   - **「记住…」/「更正…」/「遗忘…」对话框**：按 `#18` 原型采用清晰两栏/分区对话框与固定底栏（使用 `wave2/ux` 已修复的日期组件与表单样式）。

4. **普通笔记「全部资料」与来源侧栏复核（`NotesModule.tsx`、`NoteDocument.tsx`、`NoteExplorer.tsx`、`NoteInspector.tsx`、`SourceMemories.tsx`）**
   - 对照 `all-1920-knowledge.png` 与 K1–K4：确保文件树干净、笔记顶部属性面板紧凑规范、正文与属性间距自然、右侧来源侧栏（当前版本/用途/解析覆盖/Wiki 引用/记忆列表）在短视口下可滚动不截断、选中文字「记住所选」按钮清晰可用。

## 读写范围与产物

- 可读范围 — 全仓（重点读取 `.agents/dev/archive/changes/implemented/feature_2026-11-29-issue-18-knowledge-memory/{spec.md,prototype-review.md,prototype/**}`、`.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/prototype/app/mod-knowledge.js`、`packages/ui/src/`、`AGENTS.md`）
- 可写业务范围 —
  - `plugins/notes/`
  - `tests/e2e/knowledge/`
- 禁止改动 —
  - 严禁修改 `packages/ui/`、`packages/workbench/`、`packages/herdr-client/`、`packages/contracts/`、`plugins/homecli/`、`plugins/ssh/`、`plugins/{inbox,ledger,tasks,automations,mail}/`
  - 保留 `plugins/notes/src/engine/` 后端契约与已验证能力稳定（除非 UI 确实需要补充只读字段且不破坏已有单测）
  - 删除被替换的无用旧 UI 代码与死样式，避免 `pnpm knip` 与 stylelint 报错；严格遵守 `@layer` 与 `notes-` / `knowledge-` 插件前缀规范（参考 `stylelint.config.*` 与已有 `notes.css`！）
- 预期产物 — 全部重构提交到分支 `wave2/knowledge`，更新受影响的 `plugins/notes/test/` 单测与 `tests/e2e/knowledge/` 规格（E2E 只写不跑）。

## 验收与验证

- 修改 HTML/CSS/前端 TS 前遵守 `zh-modern-web-guidance`（`dialog`、`viewport-aware-dropdowns`、`forms`、`responsive-table`、`css-layout`、`tabs`）。
- 实施者**只运行受影响的单个定向单测文件**，每次一个文件，通过 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单测文件>` 执行。
- **禁止**运行 `pnpm build`、全量 `pnpm test`、全仓 `typecheck`、全仓 `lint`、`pnpm knip`、Playwright E2E 或打包。
- 运行附件 — 无。

## worker 执行约定

1. 读 `topic.md` 和 `manifest.tsv`，核对自身 `HC_TERMINAL_ID` 为 `t24g`，确认 `manifest.tsv` 中 `t24g` 指向 `task01.md` 且为 `active`。
2. 逐视图对照 `#18` 原型源码与参考截图完成重构，彻底消除裸 `<details>`、悬空表头和粗糙表单布局。
3. 所有代码改动提交到当前分支 `wave2/knowledge`，确保 `git status` 干净。
4. 按标准回执格式发布终稿至 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24g/report01.md`，列出 commit SHA、改动文件、定向单测命令与结果、建议 Lead 运行的 E2E 用例与视觉验收点、遵循的 `modern-web-guidance` 规则与未运行项。
5. 发布终稿后在终端输出回执绝对路径并停止等待 Lead 验收。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity
- terminal_address — t24g
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24g/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-workbench-prototype-fidelity/t24g/report01.md
- 业务验收报告 — 无（由 Lead 整合验收后统一更新 #18 各票与 U03）
- 执行结果 — done

## 成果与运行指针

...

## 阻碍与接续

无

## Lead 验收

```

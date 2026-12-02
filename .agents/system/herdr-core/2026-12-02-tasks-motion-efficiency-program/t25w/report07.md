# report07 — mo08 知识库、档案与查看器接入

- 分支 `feat/wave-motion`，提交 `7d525c2f`（单提交，末尾 Co-Authored-By: Claude Sonnet 5.5）。
- 只改了 `plugins/notes/*` 与三份指定 E2E；没有改 `packages/ui`、`packages/workbench`、其他插件和 `.agents/dev/changes/`。没有派发子 Agent。
- 只调用已有的 `@huhu/ui` 原语（MasterDetailPane、CrossfadeSwitch、SwipeActionRow、SortableList/SortableControls、Dialog/FormDialog）和 `SystemDeleteDialog`，没有新增过渡、抽屉或手势。

## 一、规格落点 → 代码位置

### 01/15 MasterDetailPane
| 落点 | 位置 | 说明 |
| --- | --- | --- |
| 档案列表 → 记录页 | `archives/ArchiveBrowser.tsx`（新）、`NotesModule.tsx` 档案标签分支 | master = `ArchiveTypeView`，detail = 当前记录标签的页面。宽屏（≥768px，按面板自身宽度）分栏，窄屏推入、返回按钮「返回 <类型名>」、窄屏 Esc 返回。`ArchiveBrowser` 以 `archive-browser:<类型>` 作 key，类型标签与该类型的记录标签共用同一实例，列表不重建，所以搜索词、滚动位置和原行焦点都保留（焦点由 MasterDetailPane 交还给原来按下的那一行）。记录页根节点带 `data-detail-focus`，推入时焦点落到记录页，宽窄切换时焦点留在记录页内。 |
| 记忆详情 | `KnowledgeMemory.tsx`（`MasterDetailPane`，`knowledge-memory-pane`） | 旧的 `<aside class="notes-kn-drawer">`、关闭按钮的 `getComputedStyle(...position === "absolute")` 焦点补丁、自带 Esc 处理、`closeDetail` 的 rAF 聚焦全部删除。窄屏由面板的返回按钮代替关闭按钮；宽屏仍有关闭按钮（`showClose`），无选中时右侧是空状态。 |
| 技能审核详情 | `KnowledgeSkills.tsx`（`knowledge-skills-pane`） | 同上。 |
| 旧抽屉实现删除 | `notes.css` | 删除 `.notes-kn-split`、`.notes-kn-list[data-covered]`、`.notes-kn-drawer`、容器查询里的覆盖式定位与 `[data-detail]` 的工具栏重排；`.notes-kn-drawer-body/footer` 改名为 `.notes-kn-detail-body/footer`。仓库内已无 `notes-kn-drawer`、`notes-kn-split` 引用。 |
| 例外：笔记编辑器、文件树、文档标签 | 未改动 | 只随壳层过渡；没有对它们加快照过渡，保存、输入法组合、选区、脏标签不受影响。 |

### 03 CrossfadeSwitch（200ms，peer）
| 落点 | 位置 | 说明 |
| --- | --- | --- |
| `NoteInspector` 分区 | `NoteInspector.tsx`、`notes.css`（`.notes-inspector-switch/-pane`） | 只把当前分区放进 `panes`；离场分区是惰性、aria-hidden 的图片，结束后卸载。分区切换发生在抽屉头部的分段控件上，与编辑器是兄弟节点，编辑器的选区与焦点不被碰。 |
| `KnowledgeSearch` 视图 | `KnowledgeSearch.tsx`（`.notes-kn-results`） | 文档命中与会话命中两族结果互相淡入淡出（`resultView = documents \| sessions`）。 |
| `HtmlPreview` 模式 | `viewers/HtmlPreview.tsx`（`.notes-viewer-switch`） | 预览/源码互相淡入淡出；文档会话仍由 `HtmlView` 持有，未保存编辑不会因切换丢失；按下的模式按钮随离场面板惰性，所以切换后焦点交给新视图里同一个模式按钮。 |

### 05 居中 Dialog / FormDialog
| 落点 | 状态 |
| --- | --- |
| 新建文件/文件夹（`NoteDialogs.tsx`）、档案类型（`TypeEditorDialog.tsx`）、知识来源（`KnowledgeSources.tsx`）、记忆新建（`KnowledgeMemory.tsx`） | 核对为已使用共享 `Dialog`/`FormDialog`，无自制遮罩，未改。 |
| 知识筛选弹出层 | `KnowledgeControls.tsx` 的 `KnowledgeFilter` 由 Radix Popover 改为居中 `FormDialog`：`value / onApply / children(draft, patch)`，草稿只在「应用」时交给调用方；取消、Esc、关闭按钮保持原筛选；经 `createPortal` 放到 body，避免嵌在「知识检索」表单里，提交时 `stopPropagation` 防止外层检索被触发。四处调用同批改完：记忆页「范围」「时点」，检索页「作用域」「历史时点」。宽屏常驻工具栏筛选（类型/状态/层级等下拉）未动。 |
| 保留的 Popover | `KnowledgeJobs.tsx` 的「整理记录」是只读信息气泡，不是筛选，没有草稿或应用语义，未改。 |

### 07 删除确认
| 对象 | 结论 |
| --- | --- |
| 档案记录（记录页菜单） | 已是 `SystemDeleteDialog capability="archives.delete"`，未改。 |
| 档案记录（列表行，新） | `ArchiveTypeView` 行删除同样走 `SystemDeleteDialog archives.delete`（`archive-row-delete-confirm`）。 |
| 档案类型 | 已是 `SystemDeleteDialog archives.types.delete`。 |
| 笔记/文件夹/知识来源文件 | `NotesModule` 的 `SystemDeleteDialog notes.delete`；知识来源的「删除」入口（`manageKnowledgeSource`）也汇入这里。 |
| 记忆删除（遗忘） | `KnowledgeLifecycle.ForgetMemory`：居中 Dialog，初始焦点在「取消」，写入失败只显示错误、对象保留，只有成功回执才触发 `forgotten`。 |
| 知识检索结果 | 结果是只读检索命中，没有移除操作，所以不新增 07。 |
| 回收站拒收 | `SystemDeleteDialog` 既有逻辑：拒收后进入「永久删除」二次确认、焦点在取消，失败/取消保留对象；单测覆盖档案行这一路径。 |

### 13 SwipeActionRow（档案记录行）
`ArchivesViews.tsx` 的 `ArchiveTypeView`：原 DataTable 改为 `role="list"` 的 `SwipeActionRow` 列表（行内容是一个 `archive-row` 按钮：名称、字段摘要、更新时间；`aria-current` 标出当前记录）。揭示按钮读「删除 <名称>」，「…」读「<名称>的操作」。删除只请求 07 确认；`onRemoved` 回执之后该行才进入 `collapsing`，同时从列表数据与记录标签中排除（`onArchiveRemoved` → `NotesModule` 关闭同一记录的标签）；业务上的「已移除」集合与行收起的 DOM 生命周期分开，列表刷新慢也不回弹；收起结束后焦点交给相邻行或搜索框。失败、取消、拒收时行保持不动。

### 14 SortableList（档案类型字段排序）
`TypeEditorDialog.tsx`：行改用稳定 `id`（原按下标做 key），`SortableList as="div"` + `SortableControls`；鼠标手柄拖动、触屏 280ms 长按（原语内置）、方向键、上/下移按钮共用同一个 `reorder`；拖动途中 Esc 只取消拖动（原语在捕获阶段拦截，对话框不被关闭）；减少动效直接到最终顺序。旧的手写 `move(i, d)`、ArrowUp/ArrowDown 图标按钮和 `a.moveUp/moveDown` 文案已删除。

## 二、验证

仅在 `/home/wta/projects/huhu/temp/dev/verify.lock` 下逐项运行；开始前 MemAvailable ≈ 24.6 GiB。

### 单测（每次一个文件，全部通过）
| 文件 | 结果 |
| --- | --- |
| `plugins/notes/test/archive-browser.test.tsx` | 9 通过：宽屏分栏与当前行标记；窄屏推入/返回时列表节点、搜索词、滚动位置、原行焦点；宽窄切换保持记录页且焦点留在记录页内；减少动效无位移动画；行删除取消保留、失败保留并显示错误、拒收进入永久删除确认且行保持、回执后才收起（先 `data-collapsing`，动画结束后卸载并把焦点交给相邻行）、减少动效直接移除 |
| `plugins/notes/test/archive-type-editor.test.tsx` | 4 通过：上移按钮、手柄方向键、鼠标拖动得到同一顺序；拖动中 Esc 顺序不变且对话框不关；改名后移动与删除行不错位、`renames` 仍以原名声明；减少动效下拖动不播放位移动画 |
| `plugins/notes/test/knowledge-detail-pane.test.tsx` | 6 通过：技能宽屏分栏且无 `aside/.notes-kn-drawer/.notes-kn-split`；技能窄屏推入/返回回到原行；记忆窄屏推入/返回/宽窄来回切换保持选中；宽屏关闭按钮与替换选中；减少动效无位移；记忆「范围」筛选取消不生效、「应用」后查询带 `scope.projectId` 且按钮 `data-active` |
| `plugins/notes/test/crossfade-views.test.tsx` | 7 通过：文档详情分区 200ms 双层（离场层 inert + aria-hidden）、结束后只剩当前分区、编辑器节点/选区/焦点不变；快速连续切换无残留；减少动效直接替换；检索文档↔会话互相淡入淡出；作用域对话框内提交不触发外层检索、「应用」前不改变查询、取消保持原值；HTML 预览/源码淡入淡出并把焦点交给新视图的同名模式按钮、切回预览先 flush；HTML 减少动效直接切换 |
| `plugins/notes/test/file-viewer-routing.test.tsx`（既有，回归） | 7 通过 |

### 静态
- `pnpm exec oxfmt --check`（全部改动的 18 个 ts/tsx）：通过。
- `pnpm exec oxlint -c oxlint.json`（同上 18 个文件）：0 问题（过程中修掉一个未使用的 `flush`）。
- `pnpm exec stylelint plugins/notes/src/ui/notes.css`：通过。
- `scripts/check-ui-colors|check-css-layers|check-css-classes|check-css-ownership|check-css-duplicates.mjs`：全部通过（check-css-classes 曾报两个未定义的类名，已删除多余 className 后通过）。
- `cd plugins/notes && pnpm exec tsc --noEmit -p tsconfig.json`：105 条错误，全部来自 vendor/cordis/cosmokit/dis，与改动前基线相同；本次改动文件 0 条新增。

### 未运行（不得记为通过）
- 三份 E2E 只写未跑，需 Lead 在 Electron 环境执行：
  - `tests/e2e/knowledge/journey.spec.ts`：新增「MO08 档案列表 → 记录页：宽屏分栏、窄屏推入与返回（搜索词与原行焦点保留）；字段排序的按钮、键盘与鼠标拖动结果一致」。既有「用户完整路径…」未改，仍依赖「点行 → 打开 archive-record 标签」。
  - `tests/e2e/knowledge/system-deletion.spec.ts`：新增「MO08 档案记录行删除（13 → 07）…」（仅 Linux，核对 XDG Trash）与「MO08 档案记录行删除：系统拒收后仍在确认框内…」。
  - `tests/e2e/knowledge/unified-recall.spec.ts`：既有「M04 知识库保存记忆并在审核队列拒绝候选」补充分栏与旧抽屉已删除的断言；新增「MO08 记忆详情：窄屏推入与返回原行；范围筛选在居中对话框里编辑，只有「应用」才生效」。
  - 建议命令：`pnpm e2e tests/e2e/knowledge/journey.spec.ts -g 'MO08'`、`pnpm e2e tests/e2e/knowledge/system-deletion.spec.ts -g 'MO08'`、`pnpm e2e tests/e2e/knowledge/unified-recall.spec.ts -g 'MO08'`；另需回归 `tests/e2e/workflows/archives-tabs.spec.ts`（行点击仍是 `archive-row`，记录标签模型未变）与 `tests/e2e/knowledge/session-flush.spec.ts` 的档案行点击。
- 未运行：构建、打包、全仓类型检查/lint、`pnpm knip`、视觉截图。
- 不覆盖：触屏 280ms 长按拾起（由 `packages/ui/test/sortable-list.test.tsx` 覆盖原语本身，本次 E2E 与单测用鼠标/键盘/按钮），触屏左滑揭示（`swipe-action-row.test.tsx` 覆盖原语，本次用「…」按钮路径）。
- 没有做「新测试在旧代码上必败」的反证：这批测试针对的是新增结构（`ArchiveBrowser`、行内删除、字段拖动、详情分栏、居中筛选），旧代码里没有可对照的入口。

## 三、决策与需要知道的变化

1. **档案标签模型不变**：记录仍是真实的 `archive-record` 标签（E2E 与同一 index.md 会话依赖它）。`ArchiveBrowser` 只是让类型标签与记录标签共用一个 MasterDetailPane，窄屏返回 = 切到该类型标签（记录标签保留在标签栏）。没有加 `pushState`/历史同步（modern-web-guidance 的 stack-drill-down 方案），因为导航由标签栏负责。
2. **档案列表由表格改为行列表**：`SwipeActionRow` 是 div 行，无法放进 `<table>`，所以去掉了多列表头；字段改为行内摘要（名称、非空字段的「字段名 值」、更新时间）。`archive-row` 测试 id 与 `archive-category-view` 保持。宽屏下类型标签右侧会有一块「选择一条档案查看」的空状态。
3. **详情栏宽度**：记忆/技能为 `min(61%, 100% - 20rem)` 的列表宽度、断点 688px（原 43rem 容器查询）；档案为 `min(46%, 40rem)`、断点 768px。
4. **焦点约定**：MasterDetailPane 跨到分栏时会把原本在详情里的焦点移到 `[data-detail-focus]`，所以记录页、记忆详情、技能详情的根节点都加了 `tabIndex={-1} data-detail-focus`（并去掉其焦点轮廓），避免焦点落到页面。
5. **未发布阶段**：没有保留任何旧抽屉、旧 Popover 筛选或手写排序的兼容路径，同一提交内删除。

### Modern Web Guidance
- 已执行：`search "modal dialog form submit focus return"`、`search "master detail list detail navigation inert focus"`（skill 2026_11_16-268fb9ea；CLI 提示有较新的 2026_11_26 版本，仅警告），并 `retrieve dialog`、`retrieve stack-drill-down`。
- 结论：
  - dialog：筛选对话框、行删除确认都复用共享 `Dialog`（原生 `<dialog>` + `showModal()`，无 `role="dialog"`/`aria-modal`/自写焦点陷阱，Esc 与焦点交还由浏览器和原语处理），与指南一致；对话框内用 `<form>` 并在提交时 `stopPropagation`，经 portal 避免嵌套表单。
  - stack-drill-down：本次不采用其滚动吸附 + `pushState` 实现，窄屏推入沿用已有的 `MasterDetailPane`（WAAPI + inert/aria-hidden），返回由返回按钮与 Esc 提供，没有新增原生 API。
  - 没有引入新的原生 Web API；`inert`、`<dialog>`、容器查询均为已有原语和样式既有用法。


---
## Lead 阶段核验（2026-12-02 16:24）
- 清单决定：`task07.md`（`mo08`）阶段实施初审通过（`7d525c2f`，5 个单测文件 33 通过、静态检查全绿），已派发独立只读审查 `t261/task03.md`。
- 后续安排：`t25w` 已圆满完成 `mo01`/`02`/`03`/`06`/`08` 及全部首批审查修复，现回收 `t25w` 释放会话与内存；因 Claude 5h 额度已达 91%，按团队额度兜底规则（`huhu-development.md` → `huhu-development-gpt.md`），在 `wave-motion` 启用 Codex `gpt-6.2-sol · xhigh` 实施 `mo10`。

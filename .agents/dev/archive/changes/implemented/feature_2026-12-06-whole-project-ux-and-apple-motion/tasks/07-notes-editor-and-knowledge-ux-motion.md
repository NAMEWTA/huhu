# 07 笔记、档案、知识库/Wiki/记忆与编辑器（Notes & Editor）UX 与动效深修

规格：[spec.md](../spec.md#s06--笔记档案知识库wiki记忆与编辑器notes--editor)、[design.md](../design.md)、[decisions.md](../decisions.md)（D01、D02、D04、D07、D10）
共享上下文：[research.md](../research.md)（Notes / Editor 发现）、[guide.md](../guide.md)、`.agents/dev/notes/context/knowledge-editor.md`
交付：彻底消除笔记区的顶栏堆叠与新建弹窗阻塞，移除编辑器内冲突的独立 `<Toaster>`，全面净化 Wiki/记忆工程黑话，修复多项交互断层，并为 `notes.css`、`viewers.css`、`editor.css` 注入细腻无重排的动效体验。
直接依赖：[02 统一动效令牌](02-motion-tokens-and-reduced-motion-engine.md)、[03 唯一 Toast / 浮层原语](03-overlays-popovers-and-interruptible-primitives.md)。 同时接 UI02 公开接口与现有 OK 编辑器与知识库面板；与 UI05 按目录共用同一写者、提交和证据。
边界：独占写入 `plugins/notes/src/ui/**`、`plugins/notes/test/**`、`packages/editor/src/{rich/**,editor.css}`、`packages/editor/test/**`（不手改上游生成的 `ok-globals.css`，仅通过 `token-map.css` 与主机样式联动并严守 OK 样式隔离）。
当前代码指针（`main@b2b1352b`）：
- `plugins/notes/src/ui/{NotesModule.tsx,NoteDocument.tsx,NoteExplorer.tsx,NoteInspector.tsx,NoteDialogs.tsx,NoteContextMenu.tsx,notes.css}`
- `plugins/notes/src/ui/{KnowledgeWiki.tsx,KnowledgeMemory.tsx,KnowledgeLifecycle.tsx,ArchivesViews.tsx,ArchivesSidebar.tsx}`
- `plugins/notes/src/ui/viewers/{ImageAndUnknown.tsx,viewers.css,pdf.css}`
- `packages/editor/src/{rich/RichMarkdownEditor.tsx,rich/at-reference.ts,rich/token-map.css,editor.css}`

## 实施要点
1. **高频体验与减噪重构（P0/P1）**：
   - **一键新建笔记**：点击「新建笔记」直接在当前目录创建无标题笔记并自动聚焦标题/正文，零弹窗阻断；「从模板新建」移作次入口。
   - **顶栏减负**：移除常驻 34px `.notes-editor-mode-hint` 教学栏与常规 `UTF-8` 标记（仅非 UTF-8 显示）。
   - **统一反馈通道**：删除 `RichMarkdownEditor.tsx:633` 独立 `<Toaster richColors>` 与 `NotesModule` 底部静态不消失的 `<p role="status">{deletionNotice}</p>`，全走全壳层唯一 `WorkbenchToaster`（导入多篇 `.md` 补进度与汇总 Toast）。
   - **Wiki / 记忆减负与术语净化**：按文案词典替换 `首页 _index`、`compile`、`发生 ID`/`occurrenceId`、`核心（L0）`、`Provider`、`生效时点/获知时点`、`读取预算`、`墓碑`、`删除代次`、`tokens/次调用`（排障字段折叠进「技术详情」）；切至 `Wiki` 或 `记忆` 时自动收起/释放左侧 264px `NoteExplorer`；收敛 `记忆` 的 7 层子标签；`KnowledgeMemory` 换用 `<SearchBox>`。
   - **补齐交互断层**：解除 `NoteDocument.tsx:273` 对 `source` 模式 Undo/Redo 的错误禁用；`NoteInspector` 关联任务跳转前调用 `requestOpenTask(x.id)`，移除空壳「历史」Tab 改为头部直达「版本历史」链接；`MoveDialog` 默认定位当前目录并全对话框换用 `<Select>`；`NoteContextMenu` 与 `ArchivesViews` 菜单统一接入自动翻转、支持 Esc 与方向键的 `ContextMenu`；修复 `NoteExplorer` 死 `<button>`（`VAULT 文件`）并隐藏普通列表 `.md` 尾缀；保存冲突精简为清晰主选方案（优先自动合并/可视化对比，不把 `<<<<<<<` 裸注入正文）；移除档案手动刷新按钮。
2. **状态变化动效与 OK 子树减少动效对齐**：
   - 顶视图（`全部资料`/`Wiki`/`记忆`）与记忆子页接入 `CrossfadeSwitch`（保滚动与输入状态）。
   - `NoteInspector` 改用统一 `--motion-enter/exit` 与 `--ease-spring-smooth`/`--ease-exit` 实现进出双向滑变，且宽屏不产生第一帧 330px 闪跳重排（替换硬编码 `knowledge-slide 0.14s`）。
   - 补齐编辑器模式切换与文档切换的柔和过渡与骨架（告别裸 `"…"` / `"加载中…"` 闪白）、`@` 引用菜单弹现与活跃行过渡、保存状态点（`.notes-save-dot`）色值与呼吸脉冲、档案折角单图标旋转展开、图片详情页周围栏位柔淡收起（取代 `:has(...) display: none` 0ms 消失）、以及全部 Notes/Archives/Lightbox Dialog 取消条件卸载以保留退场动效。
   - 在 `token-map.css` 同步 `html[data-motion="reduced"]` 与 OK 子树动画/伪元素规则，确保减少动效无死角；完成后核对 OK 样式碰撞守护。

## 验收
- [ ] 点击「新建笔记」无需弹窗即直接打开并聚焦输入；笔记编辑器顶部无常驻模式提示条，页面内仅存在全壳层唯一 `Toaster`。
- [ ] 在源码模式下工具栏 Undo/Redo 可正常使用；点击检查器「关联任务」直接打开该任务详情；右键底部笔记菜单自动向上翻转且可用键盘操作/Esc 关闭。
- [ ] `NoteInspector` 开关、顶视图切换、`@` 引用菜单、档案展开与全部 Dialog 均平滑进出无 0ms 闪现；Wiki/记忆界面主视线零 `L0`/`compile`/`墓碑`/`deletionEpoch`/`occurrenceId` 黑话。
- [ ] 定向单测逐文件通过；Lead 验收时 `check-ok-class-collisions` 与 `pnpm lint` 零违规。

## 验证入口
- 实施者定向单测：`pnpm exec vitest run plugins/notes/test/<文件>`、`pnpm exec vitest run packages/editor/test/<文件>`。
- Lead 后续整合验：OK 样式碰撞检查 + Notes/Wiki/Memory/Editor E2E 与真实操作走查。

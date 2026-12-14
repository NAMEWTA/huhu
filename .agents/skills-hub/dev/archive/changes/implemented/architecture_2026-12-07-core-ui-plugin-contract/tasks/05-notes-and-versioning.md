# UI05 · 知识文档编辑与版本差异保留内容语义

打开知识文档编辑并切换配色，选区与可编辑内容保留；在版本列表选提交看差异，窄屏返回当前提交。

[规格 AC2、AC4、AC5](../spec.md#实际验收) · 已签版本 `aceeaddf9a42` [P3](../prototype-review.md#p3) · [七项统一编排](../../process_2026-12-05-program-issues-21-24-25/program.md)

## 接手与写入边界

UI01、UI02。Notes 与 Versioning 分别承接 UX07、UX11 对应文件，版本视图接 #21 09 可用的窄屏回退。

Notes 的菜单、工具栏、设置与资料页面消费公共控件。OK 文档内容根内的语法色和排版保留专用映射。Versioning 的提交图/差异语义色明确到具名表面。与 UI06 划分 UX11 写入目录，本票独占 Versioning 贡献。不得凭校准演示删减档案、PDF、Wiki 或版本能力。

关联票据（含合做或交接） [UI01](./01-public-controls-and-author-contract.md) · [UI02](./02-menus-feedback-and-focus.md) · [#21 09](../../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/09-deep-links-and-h5.md) · [UX 07](../../feature_2026-12-06-whole-project-ux-and-apple-motion/tasks/07-notes-editor-and-knowledge-ux-motion.md) · [UX 11](../../feature_2026-12-06-whole-project-ux-and-apple-motion/tasks/11-safe-ssh-homecli-and-versioning-ux-motion.md)。

当前代码入口 [NotesModule.tsx](../../../../../../../../plugins/notes/src/ui/NotesModule.tsx) · [NoteContextMenu.tsx](../../../../../../../../plugins/notes/src/ui/NoteContextMenu.tsx) · [NoteEditorSurface.tsx](../../../../../../../../plugins/notes/src/ui/documents/NoteEditorSurface.tsx) · [token-map.css](../../../../../../../../packages/editor/src/rich/token-map.css) · [VersioningModule.tsx](../../../../../../../../plugins/versioning/src/ui/VersioningModule.tsx)。

## 通过条件

- [ ] 原位切换主题后草稿、编辑选区和打开的文档保留，工具栏键盘可用。检查内容根外样式隔离及卸载订阅。
- [ ] 历史与差异列表保留所选提交，宽窄切换和返回不触发新副作用；两个模块设置页与已注册贡献纳入清单。

实施者完善受影响用例并只运行定向单测。浏览器、全仓检查及共享验收由 Lead 串行执行。已有验证入口 [knowledge-detail-pane.test.tsx](../../../../../../../../plugins/notes/test/knowledge-detail-pane.test.tsx) · [theme-ok-tokens.spec.ts](../../../../../../../../tests/e2e/knowledge/theme-ok-tokens.spec.ts) · [t3-ui-06-modules.spec.ts](../../../../../../../../tests/e2e/workflows/t3-ui-06-modules.spec.ts)。

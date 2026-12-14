# 派发回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release`
- terminal_address — `t2dx`
- task — `task06.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dx/task06.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dx/report06.md`
- 执行结果 — Notes 实现和独立验收用例已提交，交 Lead 在集成候选上运行 Electron 与 Web 旅程。
- 范围 — [UX07 Notes 与编辑器](../../../../dev/archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/tasks/07-notes-editor-and-knowledge-ux-motion.md) · [UI05 Notes 部分](../../../../dev/archive/changes/implemented/architecture_2026-12-07-core-ui-plugin-contract/tasks/05-notes-and-versioning.md)

## 版本与接续

- 检出 `/home/wta/projects/huhu/.agents/dev/worktree/seven-homecli-environment`，分支 `batch/seven-notes`，交付提交 `53fd0d823ee11015b8891fc73df0585d29f9e40c`，工作树干净。由 `c48e977d` 建分支，依次合入 `d3fe95f6`（Tasks 的唯一冲突由 Lead 解决）、`e300012e` 和最终审查补丁 `9b8941e7`。
- 旧 `batch/seven-linux-probe` 保留在 `96337c6750d5a63dd32de7572c0b91a4ac7776ad`。Lead 已回告普通 Linux 探针的真实 Engine 重启及原 HC 会话重连用例 1/1 通过。
- 依据 UX 已签原型 `59901219851b` 的 S06、作者原型 `aceeaddf9a42` 的 P3 和 UX01 D07 词表。Notes 的通知经共享反馈接口，由 UX04 根层接收。

## 实施

- 在当前文件夹一键创建无标题笔记，遇到同名按序号寻找可用名称，直接打开并聚焦正文。模板保留独立入口。批量导入显示进度和结果，每篇正文随创建写入。
- 编辑器移除常驻模式提示、默认 UTF-8 徽标和内部 Sonner 宿主，源码模式启用撤销与重做。同一行保存冲突保留两份原文并显示差异。详情面板用覆盖式出入场避免宽屏打开时重排正文，头部可进入版本历史，点击关联任务先传实际任务 ID 再切换模块。
- 文件及档案操作使用共享菜单的边缘定位、键盘导航和回焦。移动表单默认当前文件夹。删除结果使用共享通知，原生系统回收站和永久删除仍沿用现有确认流程。调节 Notes 保存点、编辑器及引用浮层、档案折角、对话框和图片预览动效，OK 内容语义色和减少动效规则留在作用域内。
- 资料、Wiki、记忆切换采用共享淡入淡出并保留已访问面板。Wiki 和记忆让出笔记树空间，记忆的常用入口与更多菜单都保留原业务。将内部编号和模型用量移进「技术详情」，依 D07 使用「总览」「核心记忆」「已遗忘记录」等名称。
- Notes 的贡献为知识库模块、最近笔记首页卡片和系统外观内的编辑器选项。OK 内容样式仍由编辑器管理，文件、档案、PDF、Wiki 和记忆保留原入口。
- 与 `t2dv` 核对 UX04 后迁移三份 Notes 专用切换用例。干净切换以目标资料库路径、顶栏名称和引擎就绪为准，镜像与 PDF 用例同时断言页面时间原点不变。脏稿仍验证参与者列表、保存或留稿、延迟回执和切回后恢复。涉及切换的规格需在含 UX04 的候选上运行。

## 已验证

- 使用 `/tmp/huhu-seven-run 12` 逐文件运行，`document-session.test.ts` 119 项、`crossfade-views.test.tsx` 9 项、`knowledge-detail-pane.test.tsx` 6 项、`archive-browser.test.tsx` 12 项均通过。交叉淡入淡出测试首次发现旧曲线的硬编码断言，改为对照共享动效令牌后复跑通过。
- 修改的 31 个 TypeScript／TSX 文件通过语法解析，提交差异检查通过。Modern Web Guidance 用于复核菜单键盘回焦、弹层边界和响应式布局。

## 交 Lead 实跑

- `pnpm e2e tests/e2e/knowledge/notes-ux.spec.ts --workers=1`，覆盖「Notes 新建、源码撤销、换色保留选区、菜单回焦与关联任务」及「Notes 手机浏览器切换 Wiki 与记忆后保留文档及检索输入」。
- `pnpm e2e tests/e2e/knowledge/local-reference-blocks.spec.ts tests/e2e/knowledge/session-archives.spec.ts tests/e2e/knowledge/session-flush.spec.ts -g '切换资料库' --workers=1`，覆盖真实资料库重绑定、脏稿和已暂停回执。
- `theme-ok-tokens.spec.ts` 验证配色隔离，`editor-parity-assets-template.spec.ts` 和 `explorer-first-listing.spec.ts` 验证模板及首次列举，`wiki-first-build.spec.ts` 和 `wiki-maintenance.spec.ts` 验证 Wiki。编辑器碰撞检查和全仓检查仍由 Lead 串行运行。
- 本票未运行 Electron 或独立浏览器 E2E、构建、全仓类型检查、lint 或 OK 样式碰撞检查。真实桌面与手机的动效及视觉效果仍待候选验证。

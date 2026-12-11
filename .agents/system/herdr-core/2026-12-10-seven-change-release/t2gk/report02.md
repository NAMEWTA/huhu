# U0 中文笔记保存与 T1–T2 窄窗键盘旅程

分支 `batch/seven-recovery-notes`，上轮提交 `b8a2b8490a523f599c48bfc5f91b005d67a591ba`，本轮提交 `ecf8ed8e6cb83bb355dc5fa37f7a48b7be3688a2`。本轮只改两个 spec 的指定用例，提交后工作树干净。

## U0 中文笔记

`targeted-088*/repaired/results/workflows-workbench-baseline-U0-中文笔记编辑与受控保存失败` 留有 Electron 正常保存、注入失败两张截图。用例在 60 秒总时限退出时，Web 的「笔记列表」抽屉已打开，「文件」分类已选中，「中文现场.md」已列出，文档区仍是空状态。该 spec 关闭了 trace，结果目录没有逐操作记录。4e615 的 repaired/results 没有该 U0 用例。因此无法从原件判定具体耗时的调用或证明 Notes 正文写入有缺陷。

用例现在等待知识库挂载，按真实视口进入抽屉或常驻文件树，用完整路径定位行并按 Enter 打开。确认抽屉关闭、对应文档标签选中后，在该标签面板内操作编辑器和保存按钮。每端分别检查关闭自动保存后的磁盘原文、连续中文手动保存、目标路径的失败请求 ID、可见错误及保留的输入。撤除拦截后，从错误提示的「重试保存」入口恢复，直接读同一 Vault 文件核对正常输入和待重试输入连续落盘，并检查错误提示消失。

## T1–T2 四格

逐一读取 `targeted-4e615*/repaired/results/workflows-ux-matrix-U09-T1-*/trace.zip`。820×600、DPR 1、浅色与深色、文字 100% 与 200% 四格均走过状态切换、日期面板、个人待办提交。四格都在第二次 Tab 寻找「新建任务」时失败，焦点记录包含返回按钮及详情表单控件。TaskEditor 创建成功后会选中新任务，堆叠布局随即把列表设为 inert。这解释了目标按钮仍在 DOM、Tab 却无法到达的现象。

用例现在先核对所创建任务的详情标题；堆叠详情打开时，用实际 Tab 到达「返回」并按 Enter，等列表恢复后再通过 Tab 到达「新建任务」。沿用原有焦点样式、可视范围、中心命中、Space 状态切换、日期与表单键盘断言。Modern Web Guidance 用于核对键盘走查和可见焦点要求。

## 已核对与未运行

已核对历史原件、界面结构、保存/重试入口和任务选中逻辑。此次修正验收旅程，未修改 Notes 或 Tasks 产品代码。

本票未运行任何验证。Lead 待串行复验：

- `tests/e2e/workflows/workbench-baseline.spec.ts` 的「U0 中文笔记编辑与受控保存失败」，覆盖 Linux Electron 与独立 Web。
- `tests/e2e/workflows/ux-matrix.spec.ts` 的「U09 T1–T2 F1 D1–D3 S1 任务与共享日期」，优先复验上述 820×600 四格；其余尺寸依照原矩阵验收。

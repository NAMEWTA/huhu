APPROVE

# A06 返修独立只读复审

Windows，t1gm / task08.md，复审 t1gp 的 `feat/a06-notes-inline-find`。以首审 `t1gm/report07.md`、返修任务及 `t1gp/report08.md` 为核对依据。仅审查 `19c186ac780898761d322068baa7f9eec00c31ad..aaecedcc5496e06d3443f347777de06e5bb4e2ab`。下列行号均指后者。

首审 5 项全部关闭。本轮差异未发现新的 Blocker、Major 或 Minor。结论限于上述提交范围，桌面宿主验收仍由 Lead 执行。

## 逐项复核

### B1（Blocker）已关闭

- `packages/editor/src/rich/inline-find.ts:15-34,57-95` 只有同父且子节点序号直接相邻的文本块才拼接换行。遇非文本块清空前一个父节点。富文本写入前逐项检查整数范围、端点、顺序、重叠及实际切片内的节点，全部通过才读取 tr。`packages/editor/src/rich/InlineFind.tsx:92-103` 遇拒绝立即返回，不推进命中或切分撤销。
- 独立探针用真实 OK mdManager.parse、schema、EditorState 和目标提交的查找替换函数，模拟视图派发。把图片、Mermaid 围栏、空 Card、分隔线、表格分别置于 left 和 right 两段之间，跨行查询均为零命中。前三项实为 jsxComponent。每种输入再传入非法单次、合法项后接越界项、重叠、倒序、负起点及越过文本端点共 6 组范围。30 组全部拒绝，读取 tr、派发事务、切分撤销均为零次，序列化保持原样。另测跨表格单元格也被拒绝。
- 5 份混合文档各追加两处合法相邻段落，均只替换这两处，原保护块保留，每份仅派发一次。相邻段落用 CRLF 查询可正常替换。`packages/editor/src/rich/inline-find.test.tsx:110-124,135-201` 使用真实解析器和事务，检查非法批次零事务、混合替换结果及撤销后全文与原 CRLF 输入相同。

### M1（Major）已关闭

- `plugins/notes/src/ui/archives/ArchivesViews.tsx:762-795` 仅第 770 行变化，向 attachDrainer 传入同一 editor 作为第二参数，沿用原解绑。`plugins/notes/test/archive-browser.test.tsx:387-505` 挂载 ArchiveView、BodyEditor 和 DocumentSession，紧凑编辑器端口与引擎可控。断言同步会话正文、结算前后写入次数、版本条件、YAML 及空行。
- 独立探针在内存中执行目标 BodyEditor 的回调、正文拆合函数与 DocumentSession，使用模拟端口、钩子和存储引擎。预编辑和最终候选各保持 1000 ms，期间零写入。取消回基线后等待 1000 ms 仍零写入，确认后只写一次最终正文，版本为 v1，原 YAML 和空行保留。重复绑定只留一份结算监听，解绑后为零。

### M2（Major）已关闭

- `packages/editor/src/rich/InlineFind.tsx:106-132` 在消费按键前检查 dialog[open] 归属。编辑器在对话框外时给打开的对话框让出按键，在对话框内时只响应同一对话框的元素事件。前景对话框按钮、非输入节点及 window 事件均不能触发背景查找或关闭背景栏。
- 独立提取实际捕获处理函数，在 jsdom 模拟快捷键判定和布局。编辑器在对话框内、外两种布局各检查按钮、段落和 window 的 Ctrl+F 与 Esc，12 次均未被背景处理。关闭前景对话框后两种布局均恢复查找与关闭操作。
- `packages/editor/src/rich/inline-find.test.tsx:203-249` 使用原生 dialog 元素切换 open，验证查询、高亮和回焦。`tests/e2e/knowledge/editor-parity-closeout.spec.ts:137-175` 通过实际新建笔记入口打开宿主 Dialog，检查 dialog:modal、关闭按钮焦点、Esc 关闭顶层及背景保留第 2 个命中。已核对 `plugins/notes/src/ui/NoteExplorer.tsx:225`、`NoteDialogs.tsx:109-126` 与 `packages/ui/src/components/Dialog.tsx:152-156,251-299`，该 E2E 尚未运行。

### m1（Minor）已关闭

`packages/editor/src/editor.css:153-159` 改为 .editor-ref-menu .editor-ref-path 并允许收缩。`packages/editor/src/rich/at-reference.ts:15-17,127-141` 统一使用菜单类，沿用原挂载位置。`packages/editor/test/compact-agent-highlight.test.tsx:103-138` 对 body、工作台、对话框校验实际父节点、完整路径提示、截断规则与菜单外同名节点。测试提取真实 CSS 规则，未测真实像素溢出。

### m2（Minor）已关闭

`packages/editor/test/host-lifetime.test.tsx:7-14,51-87` 从 mermaid.render 的第 3 参数获取容器。成功时检查两个容器，拒绝时等待错误提示再检查，迟到完成时先确认挂起期间已连接，卸载并结算后等待断开。三条路径均直接检查 isConnected 为 false，可检出空 div 泄漏。

## 范围与验证记录

- git status --short --branch、git merge-base、git show、git diff --stat、git diff --check、git rev-parse 均已核对。目标检出 wt-slot-2 干净，基准为唯一直接父提交，10 文件，新增 396 行，删除 52 行。档案一行接线符合 Lead 追加授权。上游目录两端 Git 树均为 `c53f16c2787bfe50c7c77ed3e076bfce5e8b6199`。无越界、兼容别名、新增 any 或 TODO。未改 Y.Text 同步交付、DocumentSession、syncPoll、锁文件或业务 Change。
- 本人经 `with-verify-slot.mjs -- node -` 串行执行上述内存探针。组合与对话框探针首次因脚本顶层 window 绑定干扰 tsx 加载而在断言前退出，隔离脚本作用域后全部通过。无产品断言失败，无跳过或运行中验证。未修改源码、提交或派发。
- 实施者回执记录 5 个文件最终 166/166，定向 Oxlint 和两项 CSS 检查通过。首轮查找 6 项、档案 1 项失败及 CSS 测试读取方式引起的 3 项失败已保留在其回执。本次独立复审未重跑 Vitest、Oxlint、CSS 检查，未运行 Playwright、构建、全仓检查、桌面视觉或系统输入法。建议 Lead 按实施回执在集成版本串行验收 editor-parity-closeout.spec.ts 和 archives-tabs.spec.ts。

## Lead 验收

- 清单决定：`done`（独立复审 `APPROVE`，首审 5 项全闭环、上游源码零改动；A06 已双亲合入整合分支 `feat/workbench-delivery-integration`，合并提交 `c4f3040f76515a12c131f716e2ea93d6b859e9b7`）。

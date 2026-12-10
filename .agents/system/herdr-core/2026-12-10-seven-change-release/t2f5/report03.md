# UX12 活动文档插入高亮候选

t2f5 已完成 task03.md，交回 t2dd。提交 bbc9582e35e51abd6729ab2008fd7785a25337f9，父提交 8a9e7824862972a76543465e87a26cf7aab18262。可独立于 CSS 或日期改动对照。

## 选点证据

重新统计主检出 temp/dev/2026-12-10-seven-release 下 detail-cpu-3047d0ae 与 detail-cpu-aligned 的 whole.cpuprofile。分别沿 samples 的 nodes.children 父链找到 rich bundle 中零基行 121001 的微任务回调进入 registerPlugin 的分支。按 timeDeltas 累加，全程分别为 7.875 和 8.717 ms，其中 updatePluginViews 子栈占 7.747 和 8.382 ms。这是两次记录的累计采样量，单次打开的收益仍待测。

生产源码的 TiptapEditorChrome 在挂载微任务中注册范围高亮插件。原效果的 transaction、activation replay 两条入口都要求 docName === activeDocName。Huhu RichMarkdownEditor 仅把富文本笔记设为活动文档，任务正文与评论均传 null。每个紧凑实例依然付费注册、监听事务与 synced、安排激活帧，离场时注销并重配视图。

## 改动与核验

将同一个活动文档判断移到 effect 建立前，沿用原有 activeDocName 依赖和清理。活动笔记继续安装高亮、重放已有代理活动并处理滚动。未更改编辑器构造、DOM、Y.Doc、Wiki 宿主和撤销生命周期。无需跨任务缓存。按 Modern Web Guidance 的交互诊断方法复核同步栈。

新增 packages/editor/test/compact-agent-highlight.test.tsx，挂载正文、评论和活动笔记三个生产入口，检查原编辑 DOM 文本、实际插件状态，以及修改正文后评论内容独立。OK 来源从固定上游生成；逐条核对 replay JSON 和解压补丁，均仅变化 PATCHES.md 与 TiptapEditor.tsx。基线的斜杠命令漂移独立保留。git diff --cached --check 通过，提交后工作树干净。

## 待 Lead 执行

本票按派发约定未运行单测、构建、E2E 或性能采样。定向命令为 pnpm exec vitest run packages/editor/test/compact-agent-highlight.test.tsx。可在同一生产夹具对照两个紧凑实例均不再触发该注册栈，活动笔记仍有高亮插件；复查现有真实 DOM 点击、IME、引用、撤销路径和正式呈现预算。不将旧 CPU profile 的累计耗时记作候选收益。

# UX12 紧凑富文本挂载候选

t2f5 已完成 task01.md 的实现，待 Lead t2dd 验收。基线为 49704404586fa57ac690f6dcd4eda98ad46c5c7e，提交为 a3ac2ac72c6006611a0520beb59dcd1268f48bb3，分支 batch/seven-compact-cpu。

## 改动与依据

详情描述和评论各挂载一个 TiptapEditor。紧凑实例绕过 editor-cache，每个实例的剪贴板工厂原先都构造 MarkdownManager，重复生成相同扩展的 ProseMirror schema、Markdown 节点处理器和两个处理管线。现在剪贴板初始化复用现有 getSharedMarkdownManager()。每个实例仍各自创建持有 EditorView 的 HTML 序列化器。文档编辑器也经过同一工厂。编辑器、DOM、Y.Doc、撤销管理器和引用宿主的生命周期沿用原实现。

本次重新统计 /home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/{detail-cpu-3047d0ae,detail-cpu-aligned}/whole.cpuprofile。逐个 sample 根据 nodes.children 向上遍历，调用栈同时包含 buildClipboardState 和 MarkdownManager 时累加 timeDeltas。两份全程 profile 分别有 43 和 51 个匹配采样，累计 21.724 和 28.337 ms。此前 detail-component-cost/test.log 中完整与略去两编辑器的打开中位数分别为 68.4 和 48.9 ms。上述数字均为改动前数据。本候选的实际节省量和预算结果待实测。Modern Web Guidance 的交互延迟指南用于定位重复同步工作。

## 验证交接

git diff --cached --check 通过，提交后工作树干净。新增用例覆盖两次剪贴板初始化共享转换器、HTML 序列化器独立，以及交错解析后两份内容的加粗与 Wiki 引用往返。按派发安排未安装依赖、未运行单测、E2E、构建或性能采样。

Lead 定向单测入口为 pnpm --dir packages/editor exec vitest run test/compact-clipboard-state.test.ts。性能复验可在同一千条任务夹具上比较本候选和基线，复查两个编辑器挂载后的构造栈、开关详情延迟、慢帧及长任务。首次正文编辑命中、IME、引用、跨任务正文和撤销隔离的真实交互待 Lead 验收。

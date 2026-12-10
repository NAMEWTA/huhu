# UX12 剪贴板用例与来源记录

t2f5 已完成 task02.md 的修改并交回 t2dd。提交 8a9e7824862972a76543465e87a26cf7aab18262，父提交 a3ac2ac72c6006611a0520beb59dcd1268f48bb3。

Lead 上次实跑在 Vitest 收集阶段进入真实 Lingui macro，缺少 babel-plugin-macros，执行用例数为零。本次沿用 editor 现有用例的 Lingui 宏替身，Markdown 转换器、剪贴板工厂和序列化器使用生产实现。测试交错解析任务加粗正文与含 Wiki 引用的评论，检查实际 strong 标记、wikiLink 节点及目标路径，再分别序列化并比较文本，同时检查共享转换器及各编辑器独立的 HTML 序列化器。

PATCHES.md 已登记此次改动和固定上游。使用项目的 --refresh-replay 和 --refresh-catalog 在临时副本生成来源记录。逐条比较 JSON 清单及解压后的补丁，变化均限于 PATCHES.md、TiptapEditor.tsx、clipboard/index.ts、clipboard/wysiwyg.ts。解压后的逐文件供应源目录仅改变 packages/app/src/editor/clipboard/index.ts 的复制方式及说明。基线已有的 app/src/editor/slash-command/component-items.tsx 内容与登记哈希不同，此项独立漂移未混入生成结果，整体目录一致性仍需由对应改动负责人处理。

已核验差异范围和 git diff --cached --check，提交后检出干净。未运行单测、整仓重放、构建或性能采样。按派发安排由 Lead 在整合检出运行 pnpm exec vitest run packages/editor/test/compact-clipboard-state.test.ts，并核对收集及实际断言结果。

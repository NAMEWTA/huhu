# UX12 日期控件候选交回

t2f4 / task01.md 实施完成，交 t2dd 复验。工作树 seven-detail-controls，基线 49704404586fa57ac690f6dcd4eda98ad46c5c7e，候选 85c0476ee2d4c9a28f76208677c148dae6d25e35。

## 单差与归因

共享 Segments 对 React Aria 标记为 literal 的段直接输出相同样式的 span，保留 segment.text（包括区域格式与双向文本标记）、aria-hidden 和分段标记。其余段继续通过 DateSegment 同步挂载。这也覆盖共享该实现的时刻和区间字段。

已核对锁定的 react-aria 3.53.1 中 useDateSegment 对 literal 在建立解析器、输入事件与标签逻辑后才返回 aria-hidden，react-aria-components 1.22.1 的 DateSegment 还调用焦点和悬停 hooks。这些初始化随每次详情打开重复。候选只去除分隔符的这部分开销。此前省略整个日期控件的中位数差不能估计本补丁收益。

## 已核对

git diff --check 通过，提交仅含 packages/ui/src/components/DateFields.tsx 及 packages/ui/test/date-fields.test.tsx，提交后工作树干净。按 Modern Web Guidance 阅读日期语义指南。定向用例补查中文日期分隔符有文本、对 AX 隐藏且不进入 Tab 顺序。

## 未运行的验证

依派发约定交 Lead 串行执行 pnpm exec vitest run packages/ui/test/date-fields.test.tsx，覆盖分段录入、表单、弹窗、焦点归还、DST。Electron E2E 与 AX 树未实测。千条详情性能尚未采样，请以此 SHA 与上述基线用原夹具、原采样器作单差对照，再判定是否纳入集成。未运行构建及全仓检查。

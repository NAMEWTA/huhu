# 错误排查

按症状找复现条件，再对照当前检出和执行环境核实。

- 窗口、选择器、弹窗或等待时序导致用例不稳定时，查 [Electron 与 UI 联动](electron-e2e-and-ui-pitfalls.md)。
- 样式优先级或重构后外观异常时，查 [CSS 分层与重构](css-layering-and-refactor-pitfalls.md)。
- 派发、交接、截图或原始会话记录不完整时，查 [Agent 编排与取证](agent-orchestration-pitfalls.md)。
- 验收结果不一致或发布缺少平台产物时，查[候选验收与发布](release-and-acceptance-pitfalls.md)。

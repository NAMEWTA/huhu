# UI01 公开按钮与外观设置

集成提交包含 `7337b45348da2b5932c00c78ef9e3bbc1e4a5f97`。插件作者可从 `@huhu/ui/controls` 使用核心 Button 的具名变体、表单事件、ref、disabled 和 loading；外观设置的重置操作已采用该入口。尺寸、颜色与焦点样式由核心提供。三个实际调用及十个 UI 插件、宿主 kernel、可选 mcp 的贡献与承接票登记在[复用清单](../reuse.md)。

单文件命令 `pnpm exec vitest run packages/ui/test/control-feedback.test.tsx` 最终 8/8 通过。首轮错误地要求空闲按钮具有字符串 false 的 aria-busy 属性，最终断言按实际省略属性的语义修正。类型反例已纳入包 tsconfig。键盘焦点宽度、两个宿主上的 Tasks/Mail/Settings 联动与类型检查待 Lead 在整合版本运行。[分票](../tasks/01-public-controls-and-author-contract.md) · [实施回执](../../../../system/herdr-core/2026-12-10-seven-change-release/t2dj/report01.md)

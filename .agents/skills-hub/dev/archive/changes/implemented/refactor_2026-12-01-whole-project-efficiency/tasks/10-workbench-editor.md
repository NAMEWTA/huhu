# 10 首页、Web 与编辑器首次交互

让首页、首次编辑、独立窗口及受邀浏览器都按真实完成点减少等待与留存。

| 交付约定 | 本票范围 |
| --- | --- |
| 来源与覆盖 | R1–R3、R6；W1、W2。[行为规格](../spec.md) · [插件归属](../boundaries.md) · [证明登记](../invariants.md) |
| 直接前置 | 批次阶段一提交（[D10](../decisions.md)）及 [02](02-baselines.md) 在该提交上的正式基线 |
| 实施与取证 | 检查静态 UI 汇总、共享组件、首屏请求、文档会话与编辑器 park/resume。分别为初始加载和首次点击取 profile，核对预取是否转移成本。 |
| 验收判据 | 2k/大型库、深链、切标签、中文 IME、撤销、焦点、滚动位置、批注和 PDF 离线保持。计长任务、网络字节、关闭后的文档和订阅。 |

现有代码与验证入口包括 [workbench.tsx](../../../../../../../../apps/desktop/src/renderer/workbench.tsx)、[src](../../../../../../../../packages/editor/src)、[home](../../../../../../../../packages/workbench/src/home)、[leak.spec.ts](../../../../../../../../tests/e2e/knowledge/leak.spec.ts)、[editor-selection-focus.spec.ts](../../../../../../../../tests/e2e/knowledge/editor-selection-focus.spec.ts)。

文件树隐藏偏好属于 Notes。只读当前 Vault 的 `stateDir/notes/ui-preferences.json`，默认空，内部改名重定位，外部改名保留原规则。用当前格式的真实文件检查隐藏后搜索/双链/原标签仍可访问、重开后可从管理界面恢复。[服务](../../../../../../../../plugins/notes/src/engine/service.ts) · [应用旅程](../../../../../../../../tests/e2e/knowledge/journey.spec.ts)

执行结果和未验证项写入[同名验收报告](../evidences/10-workbench-editor.md)，按[测量协议](../measurement.md)记录提交、范围和副作用。

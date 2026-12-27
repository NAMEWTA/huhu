# C2 · AI 网关原型走查

[打开原型](prototype/index.html) · [行为规格](spec.md) · [实施计划](plan.md) · [全部场景](../2026-12-27-huhu-next-architecture-program/prototype-review.md)

2026-12-27 候选 P1，待用户确认。资源目录 `prototype/` 的 SHA-256 为 `d03817201a1a03b4ed825e97ec103bcab5481afebbaf3f452c943fec03a56133`。[页面行为](prototype/view.js)与总览共用[样式](../2026-12-27-huhu-next-architecture-program/prototype/ui.css)和[外壳](../2026-12-27-huhu-next-architecture-program/prototype/shell.js)。共同版本 SHA-256 为 `781c438d824d50f73a33a3b5e9287aeb0b60d7586f97cea19fa55ce7a0d71742`。两处都要匹配，恢复方式见[合并记录](../2026-12-27-huhu-next-architecture-program/prototype-review.md)。

| 走查位置 | 本地源码 | 关注行为 |
| --- | --- | --- |
| 工具开放 | `gatewayView`、`chosen`、`progressive` | 对照预设、个性化、开放数和阈值。主体不允许时可发现项归零。 |
| 资源授权 · 含 C0.03 | `#grants`、`grant`、`restore`、`saveHost` | 配置管理与逐主机授权分开。撤销后重新确认。取消弹框回到发起控件。 |
| 外部 MCP | `gatewayAction`、`import`、`detail` | 独立启用，新增或导入来源，错误时修正，核对执行许可和发布后的工具变化。 |
| CLI 与审计 | `record`、`copy` | 预览调用与记录，不授予真实凭据或执行命令。 |

## 已走查范围

Windows 无头 Chromium，以本地文件和模拟数据运行。开启网关，授权弹窗 Esc 回焦，授予、撤销和重新授权，非法 JSON 提示、添加来源、许可与发布，发现模式和无权限空态。另在 390 × 844 深色视口逐页检查主要容器横向溢出。 仅验证所列模拟操作。真实宿主、数据、权限和存储以规格及后续定向验证为准。

## 确认记录

当前没有针对本版本的用户确认。后续记录实际反馈的日期、来源、场景及对应指纹。体验变化只重核受影响范围，未表达的行为仍以规格为准。

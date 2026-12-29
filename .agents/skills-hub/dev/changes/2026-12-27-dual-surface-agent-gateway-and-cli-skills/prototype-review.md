# C2 · AI 网关原型走查

[打开原型](prototype/index.html) · [行为规格](spec.md) · [实施计划](plan.md) · [全部场景](../2026-12-27-huhu-next-architecture-program/prototype-review.md)

## 2026-12-29 · P2 候选，待用户评审

本目录 `prototype/` 的 SHA-256 为 `6b7d8329736e41e174ab4f2fec79a62c930ede02ed79f0b19aa12328d7069cf3`。打开任一入口会同时加载总览与 C1–C4 的脚本。五个目录共同确定版本，见[资源、动效与走查证据](../2026-12-27-huhu-next-architecture-program/prototype-review.md#p2-候选)。切换顶部标签保留示例状态，刷新重置。

### 从 CLI 查询反查工具和授权

| 入口 | [页面源码](prototype/view.js) | 走查要点 |
| --- | --- | --- |
| 工具开放 | `gatewayView`、`chosen`、`count`、`progressive` | 对比 4、8、14 与自定义集合。开启 MCP 后看实际结果。12 项外部工具加 4 项时直出，加 8 项超过默认阈值后显示两个发现入口。 |
| 资源授权 | `allow`、`grant`、`restore`、`saveHost` | 个人助手可见范围、CLI 配置管理与逐主机授权分开。取消回焦，撤销后重授。 |
| 外部 MCP | `import`、`detail`、`export` | 错误配置可修改。来源许可和发布均满足才参与计数。示例只接受 .invalid 地址。 |
| CLI 与审计 | `cliPanel`、`readProgress`、`copyPreview` | 默认助理无会话权限，切到开发工作台后查订单主题。即使 MCP 关闭也可核对已获权的本地 CLI。返回看板完成一次答复，旧查询标为旧快照。撤权或离线重查均不能返回成功的空目录。 |

技能读取不依赖在线 Engine。复制按钮只把示例命令放入页内可选文本区。主题读取使用同页投影，不验证真实 CLI、MCP 客户端、网络、OAuth、密钥、审计落盘或分页。

### 本次检查

Windows 本地文件，覆盖默认拒绝、开发工作台查询、撤权与离线拒绝、读取说明、模拟复制、旧快照、授权弹窗 Esc 回焦、外部服务导入与发布、16/20/0 可见项。截图 `review-02.png`、`narrow-g.png`。

## 历史候选 P1

下列链接现指向工作区文件。原内容以总编排 P1 快照为准。

2026-12-27 候选 P1，待用户确认。资源目录 `prototype/` 的 SHA-256 为 `d03817201a1a03b4ed825e97ec103bcab5481afebbaf3f452c943fec03a56133`。[页面行为](prototype/view.js)与总览共用[样式](../2026-12-27-huhu-next-architecture-program/prototype/ui.css)和[外壳](../2026-12-27-huhu-next-architecture-program/prototype/shell.js)。共同版本 SHA-256 为 `781c438d824d50f73a33a3b5e9287aeb0b60d7586f97cea19fa55ce7a0d71742`。两处都要匹配，恢复方式见[合并记录](../2026-12-27-huhu-next-architecture-program/prototype-review.md)。

| 走查位置 | 本地源码 | 关注行为 |
| --- | --- | --- |
| 工具开放 | `gatewayView`、`chosen`、`progressive` | 对照预设、个性化、开放数和阈值。主体不允许时可发现项归零。 |
| 资源授权 · 含 C0.03 | `#grants`、`grant`、`restore`、`saveHost` | 配置管理与逐主机授权分开。撤销后重新确认。取消弹框回到发起控件。 |
| 外部 MCP | `gatewayAction`、`import`、`detail` | 独立启用，新增或导入来源，错误时修正，核对执行许可和发布后的工具变化。 |
| CLI 与审计 | `record`、`copy` | 预览调用与记录，不授予真实凭据或执行命令。 |

### P1 已走查范围

Windows 无头 Chromium，以本地文件和模拟数据运行。开启网关，授权弹窗 Esc 回焦，授予、撤销和重新授权，非法 JSON 提示、添加来源、许可与发布，发现模式和无权限空态。另在 390 × 844 深色视口逐页检查主要容器横向溢出。 仅验证所列模拟操作。真实宿主、数据、权限和存储以规格及后续定向验证为准。

### P1 确认记录

P1 没有用户确认。后续记录实际反馈的日期、来源、场景及对应指纹。体验变化只重核受影响范围，未表达的行为仍以规格为准。

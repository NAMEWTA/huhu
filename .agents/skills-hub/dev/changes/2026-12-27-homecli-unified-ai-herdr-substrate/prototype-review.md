# C1 · HomeCLI原型走查

[打开原型](prototype/index.html) · [行为规格](spec.md) · [实施计划](plan.md) · [全部场景](../2026-12-27-huhu-next-architecture-program/prototype-review.md)

2026-12-27 候选 P1，待用户确认。资源目录 `prototype/` 的 SHA-256 为 `bf37c9462091e5d1855a43b16c18813a3a183c32539d4c1874ed47bbfa53673d`。[页面行为](prototype/view.js)与总览共用[样式](../2026-12-27-huhu-next-architecture-program/prototype/ui.css)和[外壳](../2026-12-27-huhu-next-architecture-program/prototype/shell.js)。共同版本 SHA-256 为 `781c438d824d50f73a33a3b5e9287aeb0b60d7586f97cea19fa55ce7a0d71742`。两处都要匹配，恢复方式见[合并记录](../2026-12-27-huhu-next-architecture-program/prototype-review.md)。

| 走查位置 | 本地源码 | 关注行为 |
| --- | --- | --- |
| 机器与会话 | `homeView`、`.terminal`、`#draft` | 两台机器独立草稿，投递结果待核对时保留文本，确认未提交后才允许再次发送。休眠、离线及移动端借用宽度可切换。 |
| 默认 AI CLI | `#p0` 至 `#p2`、`homeAction` | 修改路由后保存并在页内回看。真实引擎可用性和结构化输出按规格验证。 |
| 工作区 | `create`、`resolve` | 让第二个仓库重名，核对已创建进度，解除冲突后仅继续剩余仓库。 |

## 已走查范围

Windows 无头 Chromium，以本地文件和模拟数据运行。待核对投递、保留草稿和一次提交，42 / 90 列切换，路由保存，第二个仓库冲突后续建。另在 390 × 844 深色视口逐页检查主要容器横向溢出。 仅验证所列模拟操作。真实宿主、数据、权限和存储以规格及后续定向验证为准。

## 确认记录

当前没有针对本版本的用户确认。后续记录实际反馈的日期、来源、场景及对应指纹。体验变化只重核受影响范围，未表达的行为仍以规格为准。

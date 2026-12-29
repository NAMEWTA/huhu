# C5 · 远程访问原型走查

[打开原型](prototype/index.html) · [行为规格](spec.md) · [实施计划](plan.md) · [全部场景](../2026-12-27-huhu-next-architecture-program/prototype-review.md)

2026-12-27 候选 P1，待用户确认。资源目录 `prototype/` 的 SHA-256 为 `175404cb399f14a4da1cc11b2efc4f2c25067b62e92a8e06b8e9d10db068ba80`。[页面行为](prototype/view.js)与总览共用[样式](../2026-12-27-huhu-next-architecture-program/prototype/ui.css)和[外壳](../2026-12-27-huhu-next-architecture-program/prototype/shell.js)。共同版本 SHA-256 为 `781c438d824d50f73a33a3b5e9287aeb0b60d7586f97cea19fa55ce7a0d71742`。两处都要匹配，恢复方式见[合并记录](../2026-12-27-huhu-next-architecture-program/prototype-review.md)。

| 走查位置 | 本地源码 | 关注行为 |
| --- | --- | --- |
| 电脑 · 配对与设备 | `hostPanel`、`invite`、`approve`、`control` | 生成邀请，在手机侧模拟扫码或输入，电脑批准后默认只读。已有两台示例设备用于核对独立撤销。 |
| Android · 主机与状态 | `phonePanel`、`#machine`、`camera`、`forget` | 拒绝相机、过期、换机、移除本机记录和电脑端撤销。切机隔离草稿，电脑撤销不影响备用手机。 |
| Android · 待处理 | `#reply`、`lost`、`receipt`、`done` | 提交后断线，切机再切回，重连查原回执，确认完成并撤销。只有获准控制的设备可以提交。 |
| Android · 会话 | `#cmd`、`send`、`remoteAction` | 查看示例会话，发送指令，观察接受状态。真实终端、设备密钥、网络协议和系统交互另验。 |
| 诊断 | `diagnostics`、`route`、`enable` | 切换直连与中继，检查停用和离线提示。延迟及路由均为固定演示数据。 |

## 已走查范围

Windows 无头 Chromium，以本地文件和模拟数据运行。相机不可用、邀请过期后手输、电脑批准、只读禁写及授权、写后断线、切机隔离、重连查回执、人工结案与撤销、会话发送、本地移除和电脑撤销、备用设备仍在及插件停用。另在 390 × 844 深色视口逐页检查主要容器横向溢出。 仅验证所列模拟操作。真实宿主、数据、权限和存储以规格及后续定向验证为准。

## 新增走查缺口

P1 的手机断线与查账不覆盖 12 月 29 日新增的[主题授权摘要、旁观无尺寸写入、同题跨端答复](spec.md#r4-协作现场和同题答复)。新增表现未确认，真实验证仍按宿主与定向 JVM 分开。

## 确认记录

当前没有针对本版本的用户确认。后续记录实际反馈的日期、来源、场景及对应指纹。体验变化只重核受影响范围，未表达的行为仍以规格为准。

# 07 通过四类隧道传输真实数据并可回收

用户从当前路由保存、启动、查看、修改及停止转发，能够识别监听机器、实际端口和目标是否已连通。

- **规格范围**　S4 隧道，规格 §4，主验 E01–E06。[本地规格](../spec.md) · [原 Issue](../source/issue-20.md)
- **直接依赖**　[04 从密码主机经 A、B、C 登录 D](04-password-route.md) 提供经验证的路由/连接、逐跳错误及资源租约。
- **实施范围**　ForwardRules、ForwardRuns、监听器、隧道管理界面及 Automations 已有的长期重连计划。外部创建/改端点及固定端口授权由 08/09 联验。

当前实现可从以下位置查阅。[规则](../../../../../../../../plugins/ssh/src/engine/forward-rules.ts) · [运行实例](../../../../../../../../plugins/ssh/src/engine/forward-runs.ts) · [监听](../../../../../../../../plugins/ssh/src/engine/forward-listener.ts) · [配置界面](../../../../../../../../plugins/ssh/src/ui/ForwardingPanel.tsx)。

[复刻源码与绝对路径](../../feature_2026-11-30-program-workbench-wave/sources.md#ssh-工作台)

## 验收

- [x] Local、Remote、SOCKS5、HTTP CONNECT 在约定方向交换可核对的测试内容。对比监听成功与目的服务不可达。验证随机/固定端口、冲突、服务器拒绝、请求地址与服务端确认端口的显示。
- [x] 修改运行规则先停旧实例，再保存并显式重启。重复启动、重连和主动停止不留下重复监听。关闭无关 Tab 仍可传输，停止能收回在途连接与 Remote 监听。
- [x] 协议回归覆盖合法分包/合包、IPv4/IPv6/域名、不支持的方法、握手超时、缓冲上限与背压。长期计划在自动化中心可查看、修改、停用、删除。

## 验证入口

沿 [forwarding.engine](../../../../../../../../plugins/ssh/test/forwarding.engine.test.ts) 补定向验证，Lead 在 [forwarding.spec.ts](../../../../../../../../tests/e2e/ssh/forwarding.spec.ts) 与真实隔离拓扑记录监听、实传与停止结果。

[本票验收报告](../evidences/07-tunnel-rules.md)

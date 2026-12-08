# 06 Web/H5 首个可操作页面与授权事件分发

待实施。分别判断首次访问的装载成本和多人在线的事件分发成本，每个结论都能独立验收。

**直接依赖**　[01 基线与不变量](01-baseline-and-invariants.md) 提供冻结的夹具、真实入口、资源预算、正确性对照与采样规则。跨 Change 的实际写入归属见[协调约定](../coordination.md)。

**责任与边界**　Web 首访入口和 Kernel 事件分发由本票负责人分别管理。与 Host、插件启停、UI 契约对齐后再动共享边界。

**接手资料**　[行为规格](../spec.md) · [验证与计量](../validation.md) · [前次实验与边界](../source/assessment.md) · [全局变更协调](../coordination.md)

**实现与验证入口**　`apps/web/src/main.tsx`、`packages/workbench-app/src/workbench.tsx`、`packages/kernel/src/server/ws-workbench.ts`；`packages/kernel/test/public-workbench.test.ts`、`tests/e2e/workflows/web-share.spec.ts`。 启动时核对实际分支上的名称、调用方和已有覆盖。功能改动须同时验证真实使用入口与持久化副作用。

## 可观察的交付与验收

- [ ] 首访沿未登录、已有会话深链、登录后首个任务/编辑器、已暖回访分别采 HAR、解析/执行、首个可编辑时间和峰值。计入用户下一次点击时的加载，以当前候选构建实测决定是否调整依赖。
- [ ] 登录、过期、撤权、离线/重连、失败重试与窄屏输入仍通。对当前产品公开端点实测，并注明 Android/iOS 是否实机。桌面模块和已启用插件首次访问一同对照。
- [ ] 事件分别测试一组多人和多组多人。记录每事件的授权投影、成员访问、发送数与慢消费者行为；分组遍历以同样身份、顺序、epoch、断线回放、撤权、关闭释放为通过条件。
- [ ] 输出两行独立裁决。任一路都须看到代表性负载和业务收益才扩大实施；一种改善不能抵销另一种的回归。

实际执行后的正式结论归 `evidences/06-web-h5-and-event-delivery.md`，逐次样本、追踪及故障夹具置于项目根 `temp/dev/<本 Change 目录名>/`。记录实测与未验证范围。

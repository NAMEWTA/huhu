# 06 桌面目录可用、Web/H5 首访与授权事件

待实施。分别判断桌面首次进入知识库、Web/H5 首次可编辑和多会话分发的成本。每条路径独立验收。

**直接依赖**　[01 基线与不变量](01-baseline-and-invariants.md) 提供冻结的夹具、真实入口、资源预算、正确性对照与采样规则。跨 Change 的实际写入归属见[协调约定](../coordination.md)。

**责任与边界**　桌面与 Web 前端按宿主交接，公开 Host 和事件投影按 Engine、Kernel 的职责核对。01 只决定桌面诊断分支是否启动。

**接手资料**　[研究取舍](../breakthrough.md) · [12 月 12 日样本](../research/2026-12-12.md) · [行为规格](../spec.md) · [验收协议](../validation.md) · [交接表](../coordination.md)

**当前判断**　真实 LAN 样本登录前 HTTP 接收 4,854,533 B，单次登录页耗时 362.8 ms，缺资源分解。Web Key 会话上限每 Key 16、全局 256，不能按这个数推算在线事件连接。事件可被过滤，离线组可能仍保留回放。

**实现与验证入口**　`plugins/notes/src/ui/NotesModule.tsx`、`plugins/notes/src/ui/explorer/ResourceTree.tsx`、`apps/web/src/main.tsx`、`packages/workbench-app/src/workbench.tsx`、`apps/engine/src/public-host.ts`、`packages/kernel/src/server/public-workbench.ts`、`packages/kernel/src/server/ws-workbench.ts`。对照 `packages/kernel/test/public-workbench.test.ts`、`tests/e2e/workflows/web-host.spec.ts` 和 `tests/e2e/workflows/lan-client-baseline.spec.ts`。

## 可观察的交付与验收

- [ ] 按[工作台 16](../../feature_2026-12-12-workbench-ui-ux/tasks/16-web.md)同版本验证抽屉边界、反向打断与焦点。当前版与工作台 P7 在 820px 的预期不同，改变布局后重新配对，旧版原失败由[七项 01](../../process_2026-12-13-seven-integrated-verification/tasks/01-web.md)追溯。
- [ ] 仅在 01 证实前端阻塞时，对齐 `notes.list` 实发数、`vault.indexSnapshot`、`vault.list`、编辑器预载与刷新。比较先显示请求目录的方案，保留空目录、权限标记、分页、首搜与首编。若是 Engine 排队，转交 03，避免重复计入。
- [ ] Web 区分未登录、已登录直达、首个任务与编辑器、再访。以成品 HAR 和执行时间解释具体资源，含后续首次点击、保存、重试与峰值。实测登录、过期、撤权、深链、离线、草稿恢复、窄屏键盘与触摸。分别标出桌面、模拟和 Android/iOS 真机。
- [ ] 分开一个组多连接、多组、全部离线、高过滤率与慢消费者。记录授权组、事件连接、每事件投影、遍历、发送、重连及内存。若遍历主导，才比较仅按事件连接分组。禁止向终端连接广播。
- [ ] 核对桌面共享日志、身份隔离、序号、epoch、策略改变、Notes 启停、会话过期、回放前重验、超限重同步及关闭释放。逐分支给出采纳、保留或缺证理由。首访快不能抵销恢复或首次编辑的回归。

实际执行后的正式结论归 `evidences/06-web-h5-and-event-delivery.md`，逐次样本、追踪及故障夹具置于项目根 `temp/skills-hub/dev/2026-12-08-whole-system-performance/`。记录实测与未验证范围。

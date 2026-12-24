APPROVE

# A07 R1 顾问甲方案独立终审

`t1gq`（`codex-review-2`）按 `task07.md` 核对 `t1gq/report06.md`、`t1gr/report01.md` 的甲方案和 Lead 追加授权、`t1gn/task09.md` 与 `t1gn/report09.md`。比较 `ee445098e13e5046cd779270769f3da09393e3ae..72f390f90c3a1347f1be2d8adcc8219ee18a8320`。基准为直接父提交和合并基点，目标与 `feat/a07-tasks-conflict-drafts` 及实施者记录的提交树 `af2d074510713bc62c558a37fdfeafd6366fec41` 一致。行号均指目标提交。

**R1 关闭，R2、R3、R4 维持关闭。本轮未发现新增 Blocker、Major 或 Minor。** 上轮两个断点均已覆盖。任务页卸载后仍按当前桌面库判断切库请求，默认首页取得写入资格后可直接补写，无需打开任务页。

## 规格与行为核对

1. **库身份与退出保护。** `packages/workbench-app/src/workbench.tsx:148-162` 在同一 useInsertionEffect 内记录最近提交的作用域，并成对绑定和释放两项守卫。A 同路径失去 endpoint 时保留 A，路径更换后新树等待自己的首个 endpoint，Web 不绑定桌面库。`plugins/tasks/src/ui/task-drafts.ts:29-54,131-142` 在首条记录入队时登记唯一快速稿参与者，切库只查当前桌面库，关窗或未指定原因的销毁检查所有库，最后一条确认后注销。`TasksModule.tsx:100-111` 的全局回调只处理详情，活动页导航另查快速稿。
2. **首页补写与资格。** `packages/workbench-app/src/workbench.tsx:80-104,204-211,418-445` 在 EngineProvider 内复用插件列表与资料库查询。仅桌面、ready、查询成功、tasks 实际 active 且 readOnly 严格为 false 时挂载。等待激活、仅选择启用及列表错误均不满足。重连重置列表代次，普通刷新不重复启动。Safe 贡献的客户端判断及 Notes 的 DocumentSessionConnection 接入保持原状（第 267、420 行）。`plugins/tasks/src/ui/task-drafts.ts:144-180` 复核写能力，未知结果还要求读能力。合格时立即扫描本库各资源，仍失败才安排 3 秒重试，失权、解绑和结清停止重试。`TaskQuickAdd.tsx:34-43` 只订阅失败状态。
3. **晚到回执与幂等。** `plugins/tasks/src/ui/task-drafts.ts:10-38,71-142,149-179,197-209` 分别用作用域、连接和记录对象判断所有权，保留完整序列化值、修订、目标、attempt、清空值及首次幂等键。同库资源串行，出队、读取后及写回执到达时重新核对。旧工作不能释放新记录，接管早于旧请求结束时会再次唤醒。未知结果直接读取引擎，读取失败保留，值相同即结清，不同才以首次 idempotencyKey 重写。清空以 saved 为 false 确认，与 `plugins/tasks/src/engine/local-drafts.ts:60-70` 及 `packages/workbench/src/engine-client/client.ts:114-126` 一致。补写无建单、更新或提醒调用。

## 断言与反例

- `packages/workbench-app/test/workbench-plugin-filter.test.tsx:167-295,298-318` 使用真实 WorkbenchApp、EngineProvider、PluginFilter 和退出注册表。按库与资源分开存值，检查连接来源和令牌。A1 两版输入失败后保持同路径并置空端点，确认面板已卸载、切库和关窗均拒绝、3100 毫秒无旧连接补写，关闭资料库未调用宿主。
- 同文件第 319-353 行模拟已处于 B。B 不读写 A，关窗拒绝，先取得真实切库许可再换回 A2。全新首页无任务面板，插件列表待定时零写，放开后只推进短查询通知周期即收到最新完整值和原键。回执挂起仍双拒绝，成功后核对两库存值、双放行、无重复及零业务写入。第 354-405 行覆盖停用、等待激活、只读、撤销写能力、列表失败及恢复、普通刷新和同客户端重连。
- `plugins/tasks/test/tasks-module.test.tsx:2622-2706,2895-3109` 分离绑定、连接与面板，检查旧修订成功和失败、同修订不同 attempt、排队换代、迟到读写、读能力缺失、读失败、原键重写、已保存或已清空、多个资源及新旧反序卸载。第 265-276 行拆卸后复查退出许可。未发现通过直接调用补写函数或伪造退出结果绕过原问题的断言。

## 范围与验证边界

Windows 独立只读静态终审。执行 git status、rev-parse、merge-base、diff --stat、diff --name-status、diff --check、show、grep。7 文件，+750 / −167，仅任务 UI 4 文件、任务模块单测和追加授权的工作台接入与单测 2 文件。差异检查退出码 0。无旧调度入口、兼容别名、新增 TypeScript any 或 TODO。expect.any(String) 为测试匹配器。

实施者报告 5 个文件共 153 项通过，失败、跳过、仍在运行均为 0。终审未另跑单测、E2E、Electron、类型检查或构建。工作台用例以替身提供宿主、网络和分库存储。真实桌面断线、切库、首页落盘与关窗仍由 Lead 隔离验收。未落盘缓冲限于存活的渲染进程，不覆盖强杀或断电。未改源码、提交或派发。

## Lead 验收

- 清单决定：`done`（独立终审 `APPROVE`，顾问甲方案一次性彻底关闭 R1，R2/R3/R4 维持关闭；A07 已双亲合入整合分支 `feat/workbench-delivery-integration`，合并提交 `3c7e6e2ea7ac5c87c78fac087924073331384324`）。

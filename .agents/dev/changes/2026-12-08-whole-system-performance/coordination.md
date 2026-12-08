# 与现有 Change 的接口、归属和接续

本轮对照 `main@822c3fadb5665b83e06721da020d02dcaa35c6e0`。七成员父编排共 61 张票，盘点为 14 张已有完成证据、4 张代码已入待验、9 张部分完成、34 张未开始。七成员分别承担产品规格、共享文件交接、同一候选发布与归档。性能 Change 独立登记基线、候选及验收，提交文档即可开始归属核对、只读取样和隔离复测。已公开发行物为 2026-12-05 的 v0.0.3；压测需另记运行的确切提交与制品散列。[代码基线](https://github.com/NAMEWTA/huhu/commit/822c3fadb5665b83e06721da020d02dcaa35c6e0) · [父编排与 C01–C14 裁决](https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/.agents/dev/changes/2026-12-05-program-issues-21-24-25/program.md) · [公开发行物](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.3)

## 七成员的交接表

| 原工作及责任范围 | 性能候选的交集 | 接续和验收 |
|---|---|---|
| [#21 Web / H5 统一 Host](https://github.com/NAMEWTA/huhu/issues/21) | Web 入口、工作台装配、按凭证投影的 WebSocket 广播、深链及公开 Host。既有规划包含尚待完成的 Engine 接线 | 在原始回调隔离复现后，以 #21 当时实际接通的宿主核验。固定凭证组数/连接数与会话上限，验断线回放、撤权、序号、深链、断网和慢消费者。首访从进入页面测到首次可操作，登录后或冷打开模块的等待计入总账。共享入口交由现任写者接入 |
| [#24 统一 Automations](https://github.com/NAMEWTA/huhu/issues/24) | 共有心跳、到期查询、执行账本和 `boot.ts` 的分期接线 | 在原 schema 与既定调度所有权下量空闲 CPU、到期偏差和积压。预定动作及运行记录仍可从中心管理，保留睡眠跨期、时区、停用、取消、崩溃后副作用查证。动作执行时间与单句 SQL 分开。涉及心跳/数据库的改动先和所属分票交接 |
| [#25 插件默认启停](https://github.com/NAMEWTA/huhu/issues/25) | 启动、按需加载、插件关闭时的订阅或后台工作 | 成对样本固定 Vault 选择、插件 manifest、用户覆写和调用身份。分别验证全部可选功能关闭、代表性启用和重新启用的状态，覆盖页面、后台动作和外部能力。功能开启时测得的 A 须与同等功能开启的 B 比较 |
| [#27 任务分类与详情](https://github.com/NAMEWTA/huhu/issues/27) | `TasksService.list/read`、关系图边集、`TasksModule`、内联详情、草稿和评论 | 可先用同输入对照图算法。候选使用当前文件夹范围、过滤及约简后的场景，与列表和批选共用同一后代集合。验选中至高亮成帧、打开详情至可编辑及保存后另一端一致。保留标签、评论、编辑冲突和跨目录依赖。详情共享 UI 按父编排 C03 交接 |
| [#28 HomeCLI 单一 HC 终端](https://github.com/NAMEWTA/huhu/issues/28) | `packages/herdr-client` 解码、HomeCLI、自动化启动接口和桌面生命周期 | 首先记真实 HC 版本和帧长/每帧回调数。正常输出与人工碎片压力分列，核对数据、控制帧、顺序、信用、回放和退出。候选维持唯一 HC 会话后端；新增 PTY、减少输出或吞帧会使该候选失去验收资格 |
| [整体 UX 与 Apple 动效](../2026-12-06-whole-project-ux-and-apple-motion/spec.md) | 任务图主线程、切模块、共享工作台、渲染到可操作、H5 交互 | 复用已确认功能骨架和已定动效契约，沿用原大列表夹具、目标屏幕与不同动效偏好。正常模式前后保持同一效果与屏幕条件，减少动效另验。检查键盘焦点、输入、可中断交互、长任务与实际入帧 |
| [核心 UI 与插件前端契约](../2026-12-07-core-ui-plugin-contract/spec.md) | 控件/样式公开接口、专业图形适配、工作台导入边界和共享 E2E | 通用控件由核心拥有，任务图依所属插件的专业适配边界完成。复用 UI01–09 已定的导出、主题、焦点及校验；同一共享控件、规则或 E2E 由其现任写者接收测量与约束，统一写入一次 |

## 独立工作和历史结算

| 既有工作 | 本 Change 的接续方式 |
|---|---|
| [#29 原生 Pi Personal Bot](https://github.com/NAMEWTA/huhu/issues/29) | #29 依其独立目标，在既有全局工作的归档条件满足后重取当时的 main 并启动实施。本轮以已接通的 Engine/Web/CLI/MCP 为基线，使用可复核的多主体夹具；未来 Bot 的流量或性能不计入当前样本。两票各自记录验收，本轮可以在现有系统独立验证。[#29 启动条件](../2026-12-07-issue-29-personal-bot-pi-native/goal.md) |
| [已归档的全仓效率 Change](../../archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/evidences/21-integration.md) | 复用固定 Vault、交错启动与进程树 PSS 的口径，注明旧候选及旧版已实现的收益。候选 `7ce75818` 的 10k 索引可查时间 2,778.0 → 2,706.9 ms 属历史验收。受限搜索的单事务构建和任务解析去重已做，重测时以最新代码为 A。[历史搜索验收](../../archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/evidences/07-knowledge-search.md) · [历史任务验收](../../archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/evidences/11-tasks.md) |
| 已关闭的 [#13 全仓审计](https://github.com/NAMEWTA/huhu/issues/13)、[#15 旧父计划](https://github.com/NAMEWTA/huhu/issues/15) | 将已有测试与交付记录作为功能基线。当前性能票单独负责同预算下的可复现成本、候选反证、端到端净收益和无回归结论 |

## 执行顺序与唯一写者

1. **即可开展。** 使用固定提交取证、复核历史样本、建立独立夹具；核对任务图建表、受限搜索的语义与工作量、无回执路径的文件读取。运行重型验证时按根 AGENTS 的整机预算串行，不与父批次抢占同机验证名额。权限、输入、预期输出及资源口径保存在本 Change。
2. **按触点交接。** 决定写生产代码时，先读父编排最新版本并记录路径、当前写者、交接 SHA、原契约和验证责任。若其他成员正在写同一文件，性能侧先交复现和验收夹具，由该写者整合，或等该文件交接后再实施。例如 `boot.ts` 依 #24 → #21，Tasks 详情按 C03，工作台装配按 C05，公共 lint 与共享 E2E 按 C08/C14；这些依赖只约束对应触点。其余独立票仍可推进。[共享文件裁决与执行顺序](https://github.com/NAMEWTA/huhu/blob/822c3fadb5665b83e06721da020d02dcaa35c6e0/.agents/dev/changes/2026-12-05-program-issues-21-24-25/program.md#顺序与跨-change-写入归属)
3. **处理同向变更。** 任何新合入若改变被测路径、可见集合、计时边界、资源预算或测试夹具，就在最新可用提交重新核对并建立 A；原始样本仍以原 SHA 保存。如果宿主票已经消除了重复工作，以相同负载复验，记录由哪个提交完成；仅剩余差额计入本票。候选与邻近基线成对比较，避免把旧版与其他票的新功能差异归到本票。
4. **独立结算。** 对已落地的功能执行本轮不变量，仍在建设的宿主功能标出关联票、尚未覆盖的入口及补测条件。队列、资源和质量门槛按有效入口分别验证；使用其他 Change 的冻结制品时记清 SHA、平台与启用集合。各分票记录“采纳／无收益／回退／证据不足”及理由，本 Change 的归档与 Issue 关闭以自身证据链为准。

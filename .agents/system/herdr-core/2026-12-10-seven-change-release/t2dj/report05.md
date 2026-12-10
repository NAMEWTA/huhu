# task05 执行回执

执行者 t2dj，Lead t2dd，状态 done，供 Lead 验收。工作树 seven-ui，分支 batch/seven-plan-summary，基线 972c985e，提交 9efd14de6bbb0da92f3b4b3b34b14a611e540579。提交后工作树干净，git diff --check 通过。

## 服务与权限

- 工作台调用 automations.plans.summary，输入为空对象。输出由 @huhu/contracts 的 AutomationHomeSummarySchema 校验。enabled 统计可见且未退役的启用意图，blocked 统计同一可见集的受阻状态，next 为当前可自动调度的最早一条 AutomationPlanSummary 或 null。同一时刻以 planId 决定顺序。全局暂停保留计数并返回 next=null。
- PlanService 在同一读事务聚合，使用物理 Vault、owner、受委托来源、注册动作/定义版本、设备与连接、只读状态、目标撤权和领域可用性；选中后复用 plans.list/read 的行投影。授权限桌面与获邀 Web 工作台，经委托也须满足原有来源可见范围。索引和数据库格式无改动。
- 精确计数需要扫描可见计划记录。SQLite 流式聚合仅返回两个计数与一个候选身份，动态领域检查只对声明了 availability 的动作解码配置；只对选中计划按索引读取一个最近发生。首页不需要分页，不读取全部历史。
- AW6 在动作已卸载、可信插件诊断明确为 plugin-disabled、计划为 enabled 用户计划时，工作台按保存的动作权限显示和提交 pause。写入仍核对物理 Vault、owner、入口、修订及意图；保存同一 planId 的新修订，清空排期。恢复来源后保持 paused。缺失来源、依赖受阻、内置计划、外部调用、受委托入口和只读/异机没有得到这项额外授权。resume、runNow 权限未扩张。

## 定向单测

每次通过 /tmp/huhu-seven-run 12 pnpm exec vitest run 运行单个文件，四文件合计 33 项通过。

| 文件 | 通过数 | 观察 |
| --- | ---: | --- |
| plugins/automations/test/registry-plan-store.test.ts | 11 | 1,000 条真实计划行与跨来源实时可用性；返回计数、最早计划及其最新回执，记录到单条 LIMIT 1 发生查询。覆盖委托可见性、设备/连接/只读、明确停用与缺失来源、暂停同意图重放、意图冲突和旧修订拒绝。 |
| plugins/automations/test/plan-policy.test.ts | 18 | 对照桌面、Web、仅桌面动作、外部调用、受委托调用、只读、异机、内置定义及仅暂停权限。 |
| apps/engine/test/automation-home-summary.test.ts | 1 | 启动真实 Engine，创建专注计划、Tasks 任务及提醒。首页和目录一致，全局暂停清空 next。停用 Tasks 后用 Web 主体暂停原提醒，再启用后读取到持久化的新修订和 paused 状态。 |
| plugins/automations/test/plan-directory.test.ts | 3 | 移除旧模拟摘要后，现有目录与历史测试通过。 |

执行日志为 /tmp/t2dj05-{store-final,policy,engine-final,directory}.log。t2df 与 t2dr 已收到提交及契约。t2df 独立回告首页能力声明与插件清单已核对，实际组件接入真实聚合服务的单测 1/1 通过；此项未计入上述 33 项。

## 未运行验证

本票未运行桌面/Web Playwright、全仓类型检查、lint、构建、打包或全量套件。AW4/AW6 的 UI 旅程由 t2dr 编写、Lead 在整合候选执行。核心 boot 与受保护终端未改。

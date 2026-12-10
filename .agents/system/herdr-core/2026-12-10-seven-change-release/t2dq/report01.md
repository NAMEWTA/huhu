# #27 05 任务详情内联编辑

执行者 t2dq 已完成 task01.md。Lead 为同一默认 Core 的 t2dd。工作检出为 /home/wta/projects/huhu，提交为 `19b30ae6c508f2a2c3d48ef94e438c99f1a1907c`，可交 #21 09 接线。

## 行为与交接

- 可写详情直接提供标题、富文本正文、分类、标签、开始及截止日期；Agent 保留执行设置。详细创建使用完整输入。更新仅提交相对于原版本和 editHash 的规范化差量，现有缺失分类及未修改的执行设置均被保留。冲突展示最新值与本人改动，显式确认后重建基线。时间未确认、输入法合成、flush 或写入失败时保留草稿与位置。
- 同一详情参与工作台模块及窗口／Vault 离开检查。宽窄屏返回、切任务、外部打开任务、来源中心链接都在导航前处理草稿。选择继续编辑也保持原地址栏。T2 来源的同一 planId 改期只更新计划修订。
- #21 09 从 `@huhu/plugin-tasks/ui` 导入 `checkTaskDetailLeave(engine, request)` 和 `freezeTaskDetailDraft(engine)`。传入已挂载 Tasks 的同一 EngineClient 实例。壳的主动返回走离开检查；已确认失效时在卸载前同步调用冻结入口，返回 null 或 `{ taskId, expectedVersion, baseEditHash, patch, inFlight }`。冻结会阻止仍在 flush 的任务提交。若已发送写入，inFlight 提供 capability 和原 intentKey，服务端若已给出 operationId 也会提供；收到服务端 ID 前按 capability + intentKey 核实同一回执。Key/Vault 作用域保存、重登比较及恢复由 #21 09 接线。
- Modern Web Guidance 的表单、弹框与可访问性指南用于内联表单、离开三选、输入法确认及只读提交边界。

## 已运行

两份单测均在 `/tmp/huhu-seven-run 12` 串行锁下独立执行。

| 命令 | 结果 |
| --- | --- |
| `pnpm exec vitest run plugins/tasks/test/tasks-module.test.tsx` | 65/65 通过 |
| `pnpm exec vitest run plugins/tasks/test/task-reminder-plans.test.tsx` | 13/13 通过 |

覆盖缺失分类仅改标题、显式选根／新分类、原基线冲突核对、写失败重试、IME、富文本 flush 失败、模块与 Vault 离开、Agent 正文差量、冻结在途和待发送请求、两类只读的评论／状态／排期零写入。来源集成用例以 T2 和 plan-task-t2 验证 r1 → r2 及导航前后的任务版本、正文和浏览器查询参数。

## 待 Lead 验证

- 新增 Playwright 用例 `tests/e2e/workflows/tasks-layout.spec.ts -g 'T2 详情正文草稿跨来源改期保留，进入中心先处理草稿'`，同文件「多级分类与任务移动」覆盖真实分类保存。变更中一并更新已有详情 E2E 的定位器。E2E 与桌面／窄屏原型截图对照尚未运行。
- 按实施者职责，未运行全仓类型检查、lint、构建、打包或完整测试。未推送、发布、切分支或操作其他检出。

# 07 共享 E2E 交接

`b2b1352b` 已加入逐例 Vault 偏好、桌面与公开 Host 测试。2026-12-10 复核后，`331554000bbd2fba9eaa7ce89c98e64d28f7e1a8` 补齐停用时的只读计划时间、第二次恢复时的去重、两个工作台的开关与运行原因，以及新 Vault 的十一项自然默认。当前状态为测试规格已交接，候选运行待 Lead。[原票](../tasks/07-fixtures-and-e2e-regression.md)

## Lead 定向运行清单

从仓库根串行使用 `pnpm e2e <spec> -g '<筛选>'`，Playwright 单 worker。P40 需要真实 Chromium、CLI 制品、已接入公开 Host 的 Engine、可签发 Web 与工具 Key 的临时 Vault。浏览器缺失会跳过该例，验收须记录实际执行数。

| spec | 筛选 | 前提与通过判据 |
| --- | --- | --- |
| tests/e2e/workflows/automation-center.spec.ts | P36 来源停用期间零投递 | Tasks 与 Automations 自然开启。同一 Task 的已启用提醒先产生一次发生和对应通知，再更新到期时间；另建同时间的暂停提醒。关闭 Tasks 后核对同 ID、revision、用户预设时间、blocked/plugin-disabled 和空 nextAt；跨过实际到期时刻，两份历史及通知均无增量。恢复后跳过已过期的一次性触发。再为同一计划改期，在到期前再次停用并恢复，不重配即可按原时刻恰好收到一次通知。暂停计划全程无发生，内置扫描 ID 不变、数量为一。 |
| tests/e2e/workflows/web-share.spec.ts | P40 保持工具授权后停用插件 | 显式开启 inbox、mcp，保持同一授权策略、监听代次、工具 Key 与 SDK 连接。Desktop/Web/CLI/SDK 各成功写入一份带独立标记的文件；桌面详情关闭后两端详情收敛，CLI 与 SDK 目录不再列出该工具，四入口旧调用均被拒，文件字节不变。刷新两端、重启 Engine 后重读 Vault 与授权。 |
| tests/e2e/shell.spec.ts | P04 三个清单的首次扫描 | 三个已授信样例分别声明默认开、关、缺省。两次 inspect 后仅默认开样例留下一个激活标记。 |
| tests/e2e/shell.spec.ts | P38 全关后重新开启 | 第一库显式关闭十一项，延迟列表时只有宿主和卡片占位可用，发现页可见三个样例。开启 notes 后恢复入口。第二库无偏好，只有 tasks、notes、automations 运行。 |
| tests/e2e/shell.spec.ts | P39 插件开关与后台计数 | 从真实详情重复切换 Tasks，逐轮对照任务命令、页面、固定卡片、能力读与上述提醒回执。 |
| tests/e2e/shell.spec.ts | P42 旧 Vault 重开与恢复默认 | 三次普通/只读/普通重开，逐字节核对包、授权、业务和未识别偏好；手动关闭再恢复默认后重读新格式。 |
| tests/e2e/shell.spec.ts | P29 确认依赖与外部内容 | 临时外部包依赖 inbox。普通安装、过期预览、双向依赖取消/确认、重新信任摘要再次变动后，核对意图、实际运行、焦点与偏好。 |

[共享提醒辅助](../../../../../../../../tests/e2e/helpers/task-reminder-lifecycle.ts) · [自动化入口](../../../../../../../../tests/e2e/workflows/automation-center.spec.ts) · [公开 Host 四入口用例](../../../../../../../../tests/e2e/workflows/web-host.spec.ts) · [桌面用例](../../../../../../../../tests/e2e/shell.spec.ts)

## 夹具与下游写入顺序

`withPluginChoices` 在打开当前测试 Vault 前通过 `seedPluginPreferences` 创建格式版本 1 的显式覆盖。独立 SSH、综合工作流、Engine Web 分享测试使用这一格式。P42 独立保存旧字节用于拒读验证。C07 的两个 HomeCLI 漏启样本由 #28 07 连同运行环境测试改写。[启动辅助](../../../../../../../../tests/e2e/helpers/launch.ts) · [偏好辅助](../../../../../../../../apps/engine/test/fixtures/plugin-preferences.ts) · [编排约束](../../process_2026-12-05-program-issues-21-24-25/program.md)

- **#24 09** 接收 automation-center.spec.ts 与共享提醒辅助。须在 PlanService 调整后保留实际到点、发生和通知对应、暂停意图和内置扫描去重。
- **#21 03** 按 Lead 2026-12-10 明确的分工直接改名 web-share.spec.ts 为 web-host.spec.ts，保留 P40。**#21 10** 在最终 Host 上运行整体验收，核对旧工具引用、授权未改与四入口副作用。
- **#28 07** 接收 shell.spec.ts，再交 UX 更新最终界面定位。P39 与 P36 共用提醒辅助。

## 尚待验证

本票未运行 Playwright、Linux 视觉、CLI/MCP 实调用、构建及全量套件。上述断言与预期须在整合候选上实跑。P27 须另有真实两端的主题、密度、视口及焦点对照。历史组件或 Engine 单测不计入本票 E2E 运行数。

## 12 月 10 日 Linux Electron 开发走查

Lead 在 `e500985e` 桌面开发构建运行 shell 与 automation-center 的定向 Playwright 场景，均使用临时 Vault 和隔离 Secret Service。P04 首次扫描和 P29 依赖确认首次通过；P38 全关后重开、P42 只读旧 Vault 经夹具修正后通过。P36/P37 同一来源停用期间零投递、重开后恢复及独立暂停意图通过。[首次五例](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/plugin-shell.log) · [P38/P42 复验](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/plugin-shell-fixed.log) · [P36/P37 复验](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/plugin-reminder-fixed.log)

P39 已越过列表参数校验，首次开启 Tasks 时在真实命令面板找不到清单声明的 tasks.new，正补产品注册。P40 随 Web Host 接线后运行。发布候选上的全量测试与视觉走查仍待完成。

P39 的产品修复 `61de105b` 将清单中声明的 tasks.new 注册到工作台，并打开已有详细新建表单。用例随后修正已退场而仍可见的插件中心导航判定。最终以 `98221e20` 桌面构建和 `842ec64d` 的 spec 运行 P39，命令开关、焦点、卡片、任务能力与实际提醒投递链在 Linux Electron 上通过，1/1，40 秒。[产品交接](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dp/report03.md) · [最终复验](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-command-nav.log)

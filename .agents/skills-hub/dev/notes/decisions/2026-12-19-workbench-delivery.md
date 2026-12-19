# 从实机反馈到交付验收

2026-12-19。复核范围包括首轮七幅批注及[后续十二幅批注](../../archive/changes/implemented/feature_2026-12-19-workbench-actions/spec.md)、可确认属于本仓库的近期 Codex 会话、此前整理的[跨会话记录](../../archive/changes/implemented/process_2026-12-02-session-reflection/evidence.md)和下表所列实施证据。已排除其他仓库的会话和单纯的派工转述。未逐一复核其他机器上的原始历史。以下是项目约定，完整执行边界见[根指令](../../../../../AGENTS.md)。

同一对象的状态与操作按一行组织。图标对照可见的最终选择，排序要验证手柄、方向键、过滤和刷新。批注的直接删除仅适用于讨论线程，档案和文件仍按各自的删除流程处理。详见[设计规范](../context/design-system.md)。

## 已采纳

| 观察和证据 | 以后怎样做 | 如何判定完成 |
| --- | --- | --- |
| [七项实机反馈](../../archive/changes/implemented/feature_2026-12-19-explorer-launch/brief.md)同时要求直接替换实现和保留功能。正式版已发布。 | 分别列出要移除的旧实现和必须保留的用户操作。重命名时同时改调用方、测试和手册。 | 新入口能完成原任务，旧实现已退出。检查用户文件和外部工具配置未受损。 |
| [资料库调整](../../archive/changes/implemented/feature_2026-12-15-vault-workbench-feedback/retrospective.md)说明，按名称隐藏目录会误伤同名文件夹。操作指南也曾误把普通 `Archives/` 写成档案根。 | 用同名普通目录和受管记录做两份样本。路径按[档案契约](../../../../../packages/contracts/src/archives.ts)确定。 | 同时核对磁盘、文件树、命令面板和档案入口。修改模块目录后更新读写文档。 |
| [界面复盘](../../archive/changes/implemented/feature_2026-12-19-explorer-launch/retrospective.md)发现吸顶行重复、预览样式顺序错误，以及抽屉高度不足。 | 用真实工作台的加载顺序和相同数据复核。分别比较目录路径、可点击区域和可见内容。 | 清除筛选能恢复目录状态。键盘可操作行尾开关。收起的字段仍按选定程序提交。视觉检查见[设计系统](../context/design-system.md)。 |
| [整机性能报告](../../archive/changes/implemented/refactor_2026-12-08-whole-system-performance/evidence.md)中，混合校准最后一轮业务结果正确，但全部超过预定时间。 | 先定义正确性和截止条件，再固定输入、平台、冷暖状态和资源上限。记录实际完成的工作量。 | 只报告可复测的局部结果。没有达标的负载档位时不推算容量。 |
| [工作台整合复盘](../../archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/retrospective.md)发现跳过的用例、不同版本的复验及不同失败原因被混在一起。 | 按提交、平台、测试文件、完整用例名和首个失败断言核对。异步测试等待可观察的前置状态，保留真实提交、端口和回执断言。 | 首轮失败、修正及复跑可追溯。没有跑到的分支单列。参见[验收与发布](../errors/release-and-acceptance-pitfalls.md)。 |
| [发行记录](../../../ops/runs/2026-12-19-huhu-v0.0.11/summary.md)与后续主分支包含不同改动。 | 分别记录产品提交、标签解引用、发行、常规 CI 和发布后的变更。 | 下载链接和摘要对应同一标签。截图写清实际版本和宿主。打包后追加的修改不计入已发布制品。 |

## 本轮文档核验

- 用 [f4fd8c71f](https://github.com/NAMEWTA/huhu/tree/f4fd8c71f7b0a6770d70802245d11f3d4ccb604b) 的产品代码和本轮工作区手册验证。Windows 无头 Chromium 运行隔离的 Web 工作台，按标签过滤文件、从模板创建笔记并核对落盘路径。HomeCLI 界面使用真实组件和模拟目标，未启动用户的终端。截图见[工作台图解](../../../../../docs/workbench.md)。
- 新建可写测试库，按发行清单逐文件比较技能副本。源码 CLI 的 `--skill` 输出与操作指南及其参考手册一致。首次查询计划缺少 `limit`，补上分页参数后重跑列表、详情和触发历史，均成功。
- 安装[会后跟进](../../../../../skills/huhu-dev/assets/meeting-notes/)，通过 CLI 及本机 HTTP MCP 分别以原意图键重试。各入口的重复调用分别返回原笔记 ID。CLI 操作回执为 `completed`。停用后两个目录均撤下命令，原笔记保留。
- CLI 便捷命令、插件清单、默认启用集合及内置表单示例均通过定向验证。原始日志位于本机 `temp/skills-hub/dev/2026-12-19-huhu-docs/`。本轮没有重打发行包，已发布的离线手册不会随源码修改而改变。

## 未采纳

- 不把单次同意派发、推送或更新未发布标签的决定当作后续授权。历史资源快照也不能当作空闲名额。
- 不为展示效果把演示机器、账号、模型清单或测试条目数写成产品保证。保留原始批注及历史截图的时间含义。
- 不把仅凭重新运行消失的失败直接定性为环境噪声。需要可定位的首个差异或独立复现。

## 待核实

截至 2026-12-19 19:00（UTC+8），[正式发行](https://github.com/NAMEWTA/huhu/actions/runs/50469287497)成功。[标签常规 CI](https://github.com/NAMEWTA/huhu/actions/runs/50469287518) 的 Windows 单测进程报告更新超时，macOS 有两项失败。[后续分支 CI](https://github.com/NAMEWTA/huhu/actions/runs/50473404201) 的 Windows 和 Linux 已进入 E2E，macOS 在 SSH 路由修改后重查任务的用例中收到成功结果，断言期望 `VERSION_CONFLICT`。需单独核对该用例前置条件和实际结果，不能凭此断言推定产品根因。桌面与 Linux 实机对照以及新手册在下一版安装包中的验证，仍需按该版本实测。

# 行为规格

| 图 | 界面及操作 | 始终保留 |
| --- | --- | --- |
| 1 | 取消文件树顶部的部分统计。目录和文档、媒体、代码、压缩包等文件用低饱和底色区分。 | 图标、悬停、焦点、选中、右键、隐藏规则、底部文件总数和目录直属文件数。部分结果带加号。 |
| 2 | 在文件树底部单选属性标签，再选一次或点全部标签清除。只过滤文件。 | 非匹配目录、空目录、展开状态及真实文件操作。原有平铺标签视图从「标签列表」打开。 |
| 3 | 左侧选择程序，右侧配置。窄窗上下排列。可跨可用程序搜索模型。搜索框回车选中首项，空结果禁止提交。 | 本机、远端、工作树、分栏、Shell、模板、名称、环境、提示词、推理、快速模式、参数和设置。按程序区分草稿，提交只取当前表单有效值。 |
| 4 | 机器名、连接状态与新建操作同排，下方显示 Space 和会话。 | 折叠、未绑定、已隐藏、离线错误和实际会话数。 |
| 5 | 先给出计划名、状态、阻塞原因、排期、下次时间和来源。整分钟和整小时换算显示。固定字段按需展开。 | 触发记录、管理方式、人工整理条件、锁定原因、权限、修订校验和调度值。 |
| 6 | 插件列表开关与选择按钮独立。直接启停，写入期间防重复操作。 | 详情开关、授权确认、运行异常提示、只读和清单限制。 |
| 7 | 名称、模板和目录、正文、目标路径按顺序显示。输入扩展名后预览只补一次后缀。 | 空白、内置与自定义模板，追加正文、冲突错误和取消。 |

## 复用台账

- 文件树沿用 Huhu 的 Pierre 虚拟树、FileIcon 和 Open Knowledge [模型重置](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/components/FileTree.tsx)及[路径映射](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/components/file-tree-adapter.ts)。在转换为可见路径时过滤文件，保留完整的目录读取结果。补丁和重放基线随代码更新。
- HomeCLI 参考 Orca 的[创建菜单](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/tab-bar/create-menu/TabBarNewTabMenuContent.tsx)、[程序选择](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/agent/AgentPickerAgentRail.tsx)、[模型搜索和键盘操作](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/agent/AgentLaunchPickerPane.tsx)及[启动配置](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/agent/AgentLaunchSetupPanel.tsx)。适配 Huhu 的 FormDialog、RadioChoice、scoreText、能力探测与受控启动流程。未引入外部运行时。
- 计划、笔记和插件中心复用 Huhu 的 Disclosure、Field、Select、ChoiceSwitch 和原写入通道。

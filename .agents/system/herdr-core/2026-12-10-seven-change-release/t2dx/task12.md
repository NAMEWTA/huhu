# UI07 壳层、资料库菜单和通知动作

Lead t2dd，本机 Core 执行者 t2dx。工作目录 /home/wta/projects/huhu/.agents/dev/worktree/seven-homecli-environment。阅读本目录上级 topic.md、manifest.tsv、根 AGENTS.md，按票与 program.md 的冲突裁决执行。不得自行派发。从 50f2a0ab 之后当前集成继续，单写 packages/workbench/src/shell/{AppShell,VaultMenu,WindowTitleBar}.tsx、notifications/NotificationList.tsx、对应单测。完成剩余 rail item 与侧栏调整、资料库切换菜单、品牌首页、通知读回的公共控件契约。资料库用现有 ActionMenu，公共稳定 item 支持必要分组标题/可访问提示与既有定位，选中行动退出后一次结算；可以在 ActionMenu.tsx/对应 CSS 独写必要窄接口。分隔条用既有 AdjustableSeparator，先保证本次 pointercancel 回滚与 lostcapture/resize/keyboard 聚焦；保留真实点、键盘/触屏、无写重入与既有双稿/无稿切换路径，不删真业务断言。不改 shell.css，我按你回报的真实选择器删除原样式，必要业务布局另交小范围 shell 样式并和我协调。本票不改 ShellBars/命令面板/首页/设置/启动/主题。逐步交付，Lead 进行真实 E2E。

单写者仅处理上述范围。前端工作先执行 zh-modern-web-guidance 的 search 与 retrieve。仅按 Lead 的测试时段运行单个定向单测，其他验证交 Lead。写代码时仅在指定检出提交自己的文件，禁止推送、发布或操作其他检出。读取其他目录只用于核对。交付实际 SHA、修改、已测与缺口，在 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dx/report12.md 原子写入终稿，通过 hc send t2dd 回告；不自行领下一票。

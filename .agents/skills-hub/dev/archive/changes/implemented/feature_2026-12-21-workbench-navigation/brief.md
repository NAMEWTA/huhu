# 从上次工作继续

使用者希望下次启动直接回到资料库，切换功能时保留方位，把主要空间留给文档。依据[七张批注](source/annotations.md)和本轮全权设计、实施、归档、推送与补丁发布授权，使用 new-feature 和 debug 剧本。一个工作台体验 Change，间距缺陷共用同一成因，其余为新行为。

## 查证

Windows 独立检出 `temp/skills-hub/worktree/nav19`，分支 `feature/2026-12-21-workbench-navigation`，经 fetch 与 ls-remote 核对起点 `0435896014cab767023fe4b7bb66493c676133c8`，最新公开版 0.0.18。两个剧本检查均无缺失。Windows 不能创建技能符号链接，任务树以进程级 core.symlinks=false 检出。

- 桌面 main/index 的 startupVault 只读 HUHU_VAULT。普通启动 recent 初值为空，退出丢失。LaunchPage 把示例放在资料库卡片。
- 健康中心通知和服务端调用记录都把内容直接放在仅提供边框的 hu-panel-frame 中。shell-card-head 自带留白，相邻的筛选栏和说明没有。仅改标题无法修复。
- workbench.tsx 注册 gateway 的首项 mcp，插件又挂同一 GatewayModule。状态栏和插件中心也转回网关。只删标签会遗留可达的重复页。
- NotesModule 在 TabStrip 前始终插入 notes-kn-head，即使没有选区也占高。AppShell 在原 ModuleRail 之外另建带相同模块列表的 SlideDrawer。
- 以上均可在未改动的主线代码与批注间逐项对应。以隔离资料库复查实际操作，不读取或改写用户资料库。

## 交付线

先完成[规格](spec.md)、[取舍](decisions.md)、原型与逐项票据。串行验收、合入 main、核实归档及 v0.0.19 公开发行。范围不含重做工作台、改变网络授权、升级本机安装或改写旧版发布。

## 归档

2026-12-21 按 feature 归入 implemented。原目录 `.agents/skills-hub/dev/changes/2026-12-21-workbench-navigation`，最终目录 `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-21-workbench-navigation`。工作台改动合入 main 并公开发行 v0.0.19，范围与未覆盖项见[整体验收](evidence.md)。

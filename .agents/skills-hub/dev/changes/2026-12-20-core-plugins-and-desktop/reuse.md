# 复用检查

| 需求 | 仓库内采用的实现 | 选择依据 |
| --- | --- | --- |
| 通知 | WindowTitleBar、NotificationBell、window-chrome-native.ps1 | 同一个按钮处理键盘、触控和鼠标，原生脚本能区分 HTCLIENT 与 HTCAPTION |
| 文件变化 | VaultWatcher 与 @parcel/watcher 的 windows 后端 | 已安装依赖支持 ReadDirectoryChangesW，原事件队列、重订阅与降级可继续使用 |
| 排序 | plugin-order、PluginCenterModule 和现有排序手柄 | 本机按库持久化，键盘与筛选语义已经具备 |
| 内置插件 | plugins/notes、plugins/tasks、组合根、@huhu/ui、@huhu/workbench | 使用现有注册、能力与外观体系。共用规范化 JSON 实现，避免跨端加载 Node |
| 主题和字体 | packages/ui/src/styles/tokens.css、现有颜色、层级和引用检查 | 代码使用语义字号、继承字体和主题色。仅终端网格及文档排版保留各自用途 |

以上均可由仓库和已锁定依赖满足，没有引入新的外部参考项目。

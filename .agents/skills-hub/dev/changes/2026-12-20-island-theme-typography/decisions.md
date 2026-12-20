# 设计决策与复用

1. 继续使用已有 NotificationBell、NotificationList 和 SlideDrawer 的顶边锚点与焦点管理。沿用[首次交付原型](../../archive/changes/implemented/feature_2026-12-20-notification-island/prototype/index.html)的交互。删掉局部黑底、白字、薄荷绿与强制深色方案。
2. 四套主题已有 panel、chrome、accent-soft、accent-text、muted、danger 和 focus。背景是面板本色，标题使用同系渐变，强调色只标识未读、入口和前进操作。关闭与已读弱化。浅色与深色各自保持明度层次。
3. 复核项目主题生成器、编辑器映射与本地 Orca 的应用字体入口。沿用项目 Fontsource 分发方式，装入 Noto Sans SC 可变字体的 Unicode 分片，中英数字共用一个家族，移除各主题和插件对界面字体的选择。终端网格保留已有 JetBrains Mono 以满足等宽列坐标。
4. 按 Modern Web Guidance 核对 color-scheme、字体回退、动态字号、对话框、键盘、对比度和不同视口。桌面使用 Electron 的 Chromium，Web 沿用项目通用 CSS 范围。

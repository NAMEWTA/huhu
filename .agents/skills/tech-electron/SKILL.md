---
name: tech-electron
description: 开发和排查 Electron 主进程、BrowserWindow、preload、IPC、托盘退出、原生模块打包、跨平台桌面窗口（macOS/Windows/Linux）及发布更新通道。用于窗口销毁回调崩溃、退出被阻、Windows 白闪或崩溃后误退、macOS 毛玻璃失效/旧系统打不开/钥匙串无权限/Dock 闪烁、WSL 路径缺失、打包后找不到原生二进制及更新清单 404。目录名含 electron 时先确认进程确由 Electron 运行。
---

# Electron 进程、桌面平台集成与发布交付

读实际启动脚本、构建配置和分发包入口，找出谁创建 `BrowserWindow`、谁加载 preload、谁消费 IPC 以及原生模块打包方式。若历史遗留目录已改为无头后台服务而不再跑 Electron 窗口，勿在退役的窗口/preload 代码上修补。

## 按症状读取专项参考

| 遇到的现象 | 读取参考 | 优先取得的证据 |
| --- | --- | --- |
| `Object has been destroyed`、`Cannot create BrowserWindow before app is ready`、macOS 退不出或重启被拦、Windows 渲染崩溃后直接退出或白闪掉帧、macOS 毛玻璃变不透明或切空间、缩放后弹窗错位、主进程 4GB OOM | [窗口生命周期、IPC 与进程行为](references/window-ipc-and-lifecycle.md) | 进程/窗口事件时间线、平台、缩放因子与内存快照 |
| 开发正常但打包后 `esbuild`/`.node`/`.dylib` 加载失败、macOS 旧系统打不开或签名拦截、多架构 CI 产错架构包、官网/自动更新器 404 或发布闸门误报 | [原生打包、跨架构构建与发布通道](references/packaging-native-and-releases.md) | 实装包文件树、Mach-O 切片与 `minos`、CI 产物与公网 CDN `HEAD` |
| macOS 子进程找不到命令/触发 Dock 闪烁/后台会话读钥匙串报错 36、全屏后窗口缩不回、非激活浮窗与 `WKWebView` 首帧闪烁、TCC 权限与 AX 崩溃、Windows 找不到 WSL 目录或覆盖标题栏按钮 | [桌面 OS 集成（macOS / Windows / Linux）](references/os-desktop-integration.md) | `launchctl managername`、环境变量、窗口状态转换与系统路径枚举 |

## 排查与改动原则

1. **三端窗口与打包差异绝不能在单平台假设成立**：修复 Windows 白闪的 `show: false` + `<meta name="color-scheme">` 会直接摧毁 macOS 透明毛玻璃；macOS `window-all-closed` 不退出的习惯会掩盖 Windows 渲染崩溃恢复竞态。
2. **以真实分发成品和干净目标机为准**：`electron-vite dev` 通过、测试目录只有理想 `latest*.yml`、或开发机自带 PATH 与 8GB `NODE_OPTIONS` 均不能证明安装包正常。
3. **验证不越过既有权限边界**：签名、公证、向外部发布或改系统 TCC 权限仅在明确授权下操作；隔离测试优先用副本与本地代理/假源。

## 验收与交接

验收用多窗口覆盖：冷启未 ready 前触发建窗、异步请求中途关窗、渲染器崩溃恢复、带 `beforeunload` 页面与不可关闭浮窗时执行退出、缩放 `!= 1` 弹原生菜单、以及真实安装包冷启动最小读写。交回平台与版本、进程事件序、安装包验证结果及尚未实测的操作系统或架构。本技能不新建独立技术资料目录。

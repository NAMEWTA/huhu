# Electron 窗口生命周期、IPC 与进程行为

## 冷启动、销毁与退出边界

- **未 ready 即建窗**：顶层同步注册的 `ipcMain.handle`、`app.on('second-instance')`、协议链接与快捷键可能在 `app.whenReady()` 前触发并抛 `Cannot create BrowserWindow before app is ready`。所有建窗入口顶部 `await app.whenReady()` 或延迟到 ready 后注册。
- **`Object has been destroyed` 全路径防护**：已销毁的 `BrowserWindow` 在 JS 中仍为真值。在 `BrowserWindow.getAllWindows()` 遍历、`BrowserWindow.fromWebContents(event.sender)`、`second-instance` 及 `did-start-navigation`/`did-finish-load`/定时器内，必须同时检查 `win && !win.isDestroyed()` 与 `!win.webContents.isDestroyed()`，异步 `await` 返回后还需复核页面代次防止结果误投新导航或另一窗口。
- **macOS `Cmd+Q` 与系统重启被静默拦截**：macOS 上**只要任意一个 `BrowserWindow` 拒绝关闭，整个 `app.quit()` 就会静默取消**。两个常见元凶：
  1. `closable: false` 的辅助通知浮窗（以及退出期间被异步 `ensurePanel()` 重建的面板）；须在 `app.on('before-quit')` 置 `quitting = true`、取消定时器并显式 `.destroy()`，异步建窗前后都复查 `quitting`。
  2. `<webview>` 或内嵌网页里的 JS `beforeunload` 拦截器；在 `app.on('web-contents-created')` 中监听 `will-prevent-unload`，当确认主动退出时调 `e.preventDefault()`（Electron 该事件里 `preventDefault()` 的语义是**允许卸载**）。
- **Windows 渲染器崩溃恢复竞态**：`render-process-gone` 若延迟 2 秒重建窗口，Windows/Linux 上 `window-all-closed` 会在窗口数归零瞬间抢先触发 `app.quit()`（macOS 不会）。设 `pendingRendererRecovery` 阻断 `window-all-closed` 退出，并先建替换窗再销毁已崩窗保证窗口数不归零。
- **过度重启吞掉 Chromium GPU 自愈**：`child-process-gone` 回调对所有子进程执行 `app.relaunch() + app.exit(0)` 会把频繁且 Chromium 能自动恢复/降级软渲的 Windows GPU 驱动崩溃放大成整应用闪退；仅对不可恢复的 `Utility` 网络服务等做重启。
- **卡死 vs 崩溃**：JS 主线程死循环不会触发 `render-process-gone`，须监听 `BrowserWindow` 的 `unresponsive` / `responsive`，落盘 `app.getAppMetrics()` 并提供不丢草稿的「继续等待/重载」提示。
- **Linux 平铺窗口管理器（Hyprland/sway/i3/niri）**：隐藏自绘窗口按钮后，合成器快捷键关窗会走 `win.on('close')` 直接退出；非主动退出且有托盘时应 `event.preventDefault(); win.hide();`。

## 三端窗口视觉、拖放、缩放与焦点

- **Windows 白闪/掉帧 vs macOS 毛玻璃互毁**：
  - Windows DWM 上 `BrowserWindow({ backgroundColor })` 仅涂抹 HTML 加载前表面，CSS 就绪前默认白色 `<body>` 仍会闪白；且在 `show()` 后调 `maximize()` 会跳帧；`filter: blur()` 关键帧在 Windows ANGLE/D3D11 仅 5–15 FPS。Windows/Linux 应 `show: false`、`paintWhenInitiallyHidden: true`，在 `ready-to-show` 内先 `maximize()` 再 `show()`（配 `did-finish-load` 兜底），动效只用 `opacity`/`transform`。
  - **切勿照搬到 macOS 透明/毛玻璃窗口**：`<meta name="color-scheme">` 会令 Chromium 绘制不透明 UA 根画布，即使 CSS 设 `background: transparent` 也永久挡死底层 vibrancy/Liquid Glass；且 `show: false` 会让原生圆角视图挂接静默失败。必须按 `isMac` 分平台控制 `show` 且从透明窗 HTML 中移除 `<meta name="color-scheme">` 与不透明内联背景色。
- **macOS 空间劫持与 `roundedCorners: false`**：
  - 全局快捷键唤起窗口时直接 `show(); focus()` 会把用户强拽回窗口所在的 macOS 桌面空间；先 `setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })` 再显示，在 `once('blur')` 复原 `false`。
  - `roundedCorners: false` 仅创建时生效，且会导致 AppKit 静默忽略 `performMiniaturize:` 让默认 `{ role: 'minimize' }`（`Cmd+M`）失效；需自定义菜单显式调 `BrowserWindow.getFocusedWindow()?.minimize()`。动态圆角由透明窗内 CSS 负责，勿重建窗口。
- **拖拽区陷阱**：Chromium 忽略 `::before`/`::after` 伪元素上的 `-webkit-app-region: drag`，必须用真实 DOM 节点；反之把 `no-drag` 挂在 `flex-1` 外层容器上会偷走标题栏空白区拖拽，只挂在紧贴内容的按钮行上。
- **缩放下独立原生弹出窗口坐标错位**：`getBoundingClientRect()` 返回 CSS 像素，而 `BrowserWindow.getBounds()` 与屏幕工作区用原生 DIP；`webContents.getZoomFactor() !== 1` 时必须显式按缩放因子换算触发点、弹窗尺寸、箭头偏移，且计算阴影透明留白与父窗/屏幕夹紧边界（用原生 `BrowserWindow` bounds 验收，主窗截图合成不到未激活独立弹窗）。
- **macOS 托盘图标**：使用 `*Template.png` / `@2x` 并 `setTemplateImage(true)`，应用换图标 IPC 在 `darwin` 上跳过覆盖托盘；模板图只认 Alpha 通道，暗色菜单栏反色会把空心人脸剪影变“骷髅”，且 18pt 下细线条会糊成灰块，须在亮暗菜单栏实测。
- **快捷浮窗抢焦**：唤起前若不 `await` 前台应用探测就先 `win.show()`，窗口本身立刻成为前台应用把采集结果抹成自身；首次创建走 `ready-to-show` 路径也要先探测再显示；渲染器挂载用只读缓存 IPC，且过滤自身不要用 `/electron/i`（会误杀 VS Code/Slack/Discord 等所有 Electron 应用），改用精确 bundle ID 与 `pid`。
- **背景通知抑制粒度**：不要按「应用任意窗口有焦点」静默吞掉通知，应按「当前可见路由/会话是否正是通知对象」判断。

## 内存、代理、渲染源与隐身抓取

- **Electron 主进程 4GB V8 指针压缩硬顶**：Electron 编译 V8 默认开启指针压缩，主进程堆硬上限为 4096MB，**静默忽略 `--max-old-space-size=8192`**，且 `app.commandLine.appendSwitch('js-flags', ...)` 对主进程无效，开发脚本里的 `NODE_OPTIONS` 也不会进入打包成品。严禁在生产包默认开启 `v8.writeHeapSnapshot()`（STW 冻结 + 序列化瞬时内存翻倍直接把 4GB 堆打爆），改用低开销采样剖析器与流控限额。
- **渲染器相对路径与 `file://`**：打包后渲染器位于 `file://` 或独立端口，裸 `fetch('/api/...')` 会打错源，统一走已初始化 `baseURL` 的客户端；本地缓存图经受控本地 HTTP 路由提供而非直接暴露 `file://`；生产环境所有窗口设置 `devTools: !app.isPackaged`。
- **认证代理与隐身抓取**：
  - `BrowserWindow` 认证代理只设 `session.setProxy` 或 `onBeforeSendHeaders` 不够，需监听 `webContents.on('login')` 并**务必校验 `if (authInfo.isProxy)`** 再回传代理凭据（避免泄漏给普通网站 Basic Auth）。
  - 需避开无头检测又不抢焦点时，用屏外透明窗（`x: -99999, opacity: 0`）+ `showInactive()` + `setIgnoreMouseEvents(true)`，并共享 `session.defaultSession`；登录窗保持原生 Electron UA，伪造 Chrome UA 会因指纹矛盾被拦截。
- **基准测试陷阱**：被遮挡的 Electron 窗口 `document.visibilityState === 'hidden'` 会冻结 `rAF`，做离线性能基准需加 `--disable-backgrounding-occluded-windows --disable-renderer-backgrounding`。

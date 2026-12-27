# 桌面操作系统集成陷阱（macOS / Windows / Linux）

## macOS：会话、环境变量、窗口状态与 AppKit

- **GUI 启动丢用户 `PATH`**：从 Finder/Dock 启动的 macOS（及 Linux 桌面）应用不执行登录 shell 配置（`.zshrc`/`.bashrc`），`PATH` 仅含 `/usr/bin:/bin`，导致 `which` 和子进程调用 Homebrew、mise/nvm 或 `~/.local/bin` 工具失败。显式探测常用目录并用 `path.delimiter` 补全子进程 `PATH`；反之，在登录 shell（`bash -l`/`zsh -l`）启动子命令后，系统路径重排可能让全局旧版 CLI 盖过应用自带 CLI，需在登录后重绑包装目录顺序。
- **继承 `__CFBundleIdentifier` 致 Dock 图标规律闪烁**：macOS 桌面进程环境含 `__CFBundleIdentifier=<parent.id>`。`child_process.spawn` 默认继承它，每当定时派生 `/usr/bin/osascript` 或无 bundle 的 Swift 辅助程序，LaunchServices 都会将其记作父应用 `CHECKIN`，导致 Dock 图标周期性闪烁。派生辅助进程前务必 `delete env.__CFBundleIdentifier`；高频轮询改用单条常驻辅助进程（`NSApplication.shared.setActivationPolicy(.prohibited)`）经 stdin/stdout 通信。
- **`Background` launchd 会话读钥匙串报退出码 36**：若后台常驻守护进程先由 SSH（`sshd-session`）拉起，它及其子进程（含长期存活的旧终端托管进程）处于 macOS `Background` 会话而非 `Aqua`（`gui/<uid>`）。`id -un` 仍能成功，但读 Login Keychain 会报 `errSecInteractionNotAllowed`（退出码 36）。用 `/bin/launchctl managername` 比对桌面应用（`Aqua`）与守护进程，失配时单飞重启入 `gui/<uid>`，并检查仍挂在旧退役托管进程下的复用会话。
- **macOS 12 vs 13+ 系统设置深链**：macOS 13+ 隐私页 URL 为 `x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension?Privacy_*`，macOS 12 为 `x-apple.systempreferences:com.apple.preference.security?Privacy_*`，按主版本号分流。
- **AppKit 窗口全屏与多屏恢复陷阱**：
  - 退出全屏过渡期 `isFullScreen` 可能早于窗口缩回就变 `false`，此时保存 `getBounds()` 会把铺满工作区的尺寸当成普通尺寸存盘，下次恢复即被 AppKit 钳成 `isZoomed = true` 缩不回来，且自动隐藏菜单栏时顶部按钮被挡。
  - **做法**：普通矩形与放大/全屏状态分开记录；保存普通矩形时拒绝铺满工作区的尺寸；恢复时按与当前各屏 `visibleFrame` 的**最大交集**选屏（无交集回主屏居中，避免仅凭 100×50 角落交集让标题栏露在屏外），满屏异常记录退回默认居中比例；不在窗口尚未可见前调 `toggleFullScreen:`。
- **原生非激活浮窗与 `WKWebView` 细节**：
  - 不抢焦点的浮窗须用 `NSPanel` + `NSWindowStyleMaskNonactivatingPanel` + 默认 `ignoresMouseEvents = YES`，按指针位置切穿透；非激活 `WKWebView` 内 DOM `:hover`/`mouseleave` 不可靠，需由原生轮询驱动合成悬停状态；`binding.gyp` 显式链接 `-framework QuartzCore` 并统一跨语言高度/间距常量防重叠。
  - 勿让 `NSAnimationContext` 与 `WKWebView` CSS 同时做入退场动画（`alphaValue = 0` 下 WebKit 提前跑完关键帧，退场双重透明度叠加致文字先于毛玻璃消失），全部交 AppKit 单合成器驱动；复用共享 `WKWebsiteDataStore` 与常驻预热 `WKWebView`，显窗前用 `takeSnapshotWithConfiguration` 强制提交首帧再 `orderFrontRegardless`；初始主题变量直接烤进 HTML `<style>`（勿在 `loadHTMLString` 后立刻 `evaluateJavaScript` 竞态）；程序化播放音频设 `mediaTypesRequiringUserActionForPlayback = 0`；`NSVisualEffectView` 会忽略 `CALayer.backgroundFilters`，改选原生 `NSVisualEffectMaterial`。
- **TCC 权限、Accessibility 与 `CGEventTap` 规则**：
  - `AXIsProcessTrusted` 严格按可执行文件/bundle 独立授予，辅助进程有权限不代表主进程有权限；权限不足必须明确提示和日志，切勿静默返回。
  - 在后台线程对**自身进程 PID** 调 `AXUIElement` 会触发 AppKit 主线程检查并 `SIGQUIT` 崩溃；本进程 PID 派发回主线程（带超时），外部 PID 留在后台线程。
  - `kAXValueAttribute` 在富文本 Cocoa 控件（TextEdit RTF、Mail、Notes）中返回 `NSAttributedString` 而非 `String`，仅 `as? String` 会静默返回 `nil`。
  - `CGEvent.tapCreate` 在没有活跃 `CFRunLoop` 的线程上调用会间歇卡死高达 20 秒；应在带保活 `CFRunLoopSource` 的专用常驻线程内经 `CFRunLoopPerformBlock` + `CFRunLoopWakeUp` 执行全部 tap 操作。
  - Swift `DispatchQueue(label:)` 默认是**串行队列**；在其上派发长连接 Unix socket 读循环会让第一个客户端永久饿死后续客户端，须显式指定 `attributes: .concurrent`。
  - 无 RunLoop 进程调用 `CGDisplayBounds` 会永久缓存旧显示器拓扑；屏幕变更后用短生命周期探针进程复查，且缓存 `SCDisplay`/`SCStream` 须以 `(displayID, origin, size, isMainDisplay)` 为键。
  - **系统级 PTY 上限**：macOS 默认 `kern.tty.ptmx_max = 511`，数百个挂起终端会把全机 PTY 耗尽导致 `ENXIO`（os error 6）；长期空闲终端应监控 `/dev/ttys*` 预留余量并按 LRU 回收或替换成轻量占位进程。

## Windows：路径、WSL、Shell 与窗口控制区

- **文件选择器与 WSL / UNC 路径**：
  - 仅扫描 `A:\`–`Z:\` 盘符会彻底漏掉 WSL 发行版目录（`\\wsl.localhost\<Distro>\`）。
  - UNC 路径的根包含两段（`\\server\share\`），向上导航不能退到孤立 `\`；`C:work` 是相对当前盘目录的路径，绝不能静默当作绝对路径。
  - 对外壳虚拟命名空间 `\\wsl.localhost` 调 `os.Stat` 会失败，不能据此把末段误当文件名；更不要在 UI 线程或根目录列表预览时无条件 `stat` 所有 WSL 发行版或离线网络共享（会强行唤醒已停止的 WSL 发行版并阻塞界面）。先从注册信息枚举，用户主动进入时再在后台限时按需探测；无权访问或断网返回可恢复错误，禁止悄悄改选其他目录。
- **Shell 引用与命令拼接**：
  - POSIX 单引号、Git Bash 路径归一化、PowerShell（`& '...'` 调用符与 `''` 转义）与 `cmd.exe` 语法互不兼容；不要把用户路径拼成命令行交给 shell，优先 `execFile` / `spawn(..., { shell: false })` 传参数数组；Windows 必须走 `.cmd`（如 `npx.cmd`）时逐参校验并拒绝不可转义字符。
- **窗口覆盖层与进程识别**：
  - Windows/Linux 使用 `windowControlsOverlay` 时，所有顶栏与停靠栏变体都须按 `rem` 预留右上角原生窗口按钮空间防双关闭按钮重叠。
  - Windows 进程命令行不反映 Node 修改后的 `process.title`，识别子进程角色需解析 `node_modules` 或可执行文件路径。
  - Windows 上向系统默认打开器传空字符串 URL 会弹出资源管理器；打开外部链接前严格校验 `http:`/`https:` 协议白名单。

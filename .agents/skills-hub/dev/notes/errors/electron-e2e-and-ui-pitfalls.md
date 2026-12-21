# Electron e2e 与 UI 联动的重复陷阱

核对：2026-11-13，`tests/e2e/**`、`packages/workbench/src`，来源为 0.0.1 实施期间实际踩过的失败。2026-11-29 补入 issue-inventory 全量候选中的失败（`b423453d`）；2026-12-02 补入工作台第二波与 v0.0.1 全量 Linux E2E / 视觉验收中的失败（`10e28897` / `ff0d8ec3`）；2026-12-05 补入 Issue #22 设计系统最终候选全量中的失败（`55d4e8b6`）。

| 现象 | 原因 | 做法 |
| --- | --- | --- |
| 主题按钮提前转完或开启减少动效后图形仍在动 | 公用按钮样式覆盖了旋转时长，进行中的图形过渡仍可继续播放 | 在实际工作台检查计算时长与中间角度，动效中途切换偏好并检查 SVG 子树。减少动效时显式停止已有过渡。[日月按钮复验](../../archive/changes/implemented/feature_2026-12-20-theme-icon/evidences/01-toggle.md) |
| 文件树点标签后同一目录出现两行 | Pierre 同时渲染可见行和吸顶副本 | 按 `data-item-path` 去重后比较可见集合。操作和断言展开、计数时用 [treeFolder](../../../../../tests/e2e/helpers/tree.ts) 定位有 treeitem 角色的真实目录行。测试虚拟树不能靠 DOM 行数推算全库文件数。 |
| 窄屏组件预览里插件抽屉高度为零，实际工作台有两行 | 预览先载入了插件样式，改变了层叠顺序。抽屉内容还可能仅按子项的最小高度布局 | 按 `packages/workbench-app/src/workbench.tsx` 先加载 UI 样式入口和外壳，再加载插件。逐层量抽屉、目录和滑动面板的可用高度。触摸密度下检查靠后的开关无需滚动即可命中。 |
| Windows 测试弹窗抢占前台 | 无头浏览器设置不能约束 Electron 主窗口和系统对话框 | 从独立 Win32 桌面启动整个测试进程树，保持当前输入桌面不变。使用临时资料库和测试凭据。退出后检查子进程和桌面句柄。无法隔离的交互交给 CI 或另约实机验证。 |
| 功能栏、状态栏和内容上沿一起变大 | 混合设备同时报告主指针精细、辅助指针粗糙 | 按主指针和选定密度决定尺寸。同主题、字号、DPR、内容区宽高下，配对原型与实机截图，分别量命中框、SVG 和间距。触摸密度、窄屏和鼠标加触屏都要覆盖。[对照表](../../archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/evidences/17-integration.md) |
| 点 `main` 左上角点到了标签条 | 内容区顶部是标签栏 | 点内容区内的具体元素（如某个 tab），不要用坐标 |
| `expect.poll` 回调里抛错直接中止 | poll 不重试抛出的异常 | 回调内部吞掉错误返回 `undefined`，或用 `toPass` |
| 复选框/开关断言偶发失败 | 状态异步更新，`uncheck()` 会立刻校验 | 用 `click` 后再用 poll 断言 |
| `getByRole("option")` 命中 `<select>` 的 option | 原生 select 也暴露 option 角色 | 先限定到 `listbox` 再取选项 |
| 新增一类实体后列表仍是旧数据 | `entity.changed` 没发或 `ENTITY_CAPS` 未登记（staleTime 5 s） | 引擎发事件 + 在 `query.ts` 登记前缀 |
| AppShell 在没有 `EngineProvider` 时崩溃 | 启动页阶段外壳在 Provider 外渲染 | 用 `useOptionalEngine`，把需要引擎的逻辑放进只在 Provider 内渲染的子组件 |
| Windows CI 偶发：读 `gateways.json` 取 `.mcp.enabled` 抛错；监听器重命名用例超时 | 文件尚无 `mcp` 键；Windows 监听更慢 | 读取用 `?.`；Windows 放宽等待（10 s `until` + 30 s 用例超时） |
| 全量超时，单独重跑通过 | 单跑改变了机器负载、数据和前序状态，尚不能排除回归 | 保留首轮现场并复查同版、同顺序和相同负载。等待可观察的就绪信号。没有调用栈和页面快照时注明原因未明，分列首轮和重跑结果。 |
| 视觉尺寸调整后拖动、键盘或缩放用例失败 | 默认值、可用空间和上下限改变，一条操作路径里可能有多处旧预期 | 对照规格和实际宽度，核对初值、拖动增量、触底截断、键盘下一步及可访问值。分开验未触底和触底。跨 Web 和 Electron 搜索共享辅助函数及调用处的字面量，保留独立的设计预期。[侧栏实例](../../archive/changes/implemented/process_2026-12-13-program-system-alignment/verification-review.md) |
| 脚本批量改 JSX 后文件语法坏了 | 用子串（如 `) : null}`）切片会命中更深缩进的同样文本 | 改完必须读回/类型检查；重要尾部手工重写 |
| 性能用例 p95 在满载机器上超标 | 指标对负载敏感，CI 上已放宽 | 只在空闲机器上做正式测量并记录负载 |
| 全量跑时 Agent 历史用例超时，单独跑通过 | `openApp` 继承宿主真实 `~/.codex`（数 GB rollout）、`~/.claude`、`~/.pi`，全量负载下历史扫描超过断言等待 | 每个 worker 用空的原生历史目录，显式设置仍优先（`3a630037`） |
| 一个用例改了设备偏好，同 worker 后面的用例跟着失败 | 标签方向、布局等设备偏好落盘后不随用例复位 | 改偏好的用例在 `finally` 中清除（`445d3400`、`1d68abbe`）；排查时按失败顺序重放复现 |
| PTY 标记被提前匹配 | 标记同时出现在回显的命令行里 | 要求行首标记，并等待脚本写出的样本文件（`3a630037`） |
| 启用后立刻读「下次运行」拿到旧值 | 暂停态已显示起始日，启用后的新值异步刷新 | 先等「已启用」等状态文本，再读派生字段（`3827ea83`） |
| SSH 用例偶发报密钥无法解析 | ssh2 生成的加密 Ed25519 密钥偶发不可解析；序列化还会丢前导零 | 用例重生成密钥（`445d3400`）；产品修复见 [SSH](../context/ssh.md) |
| Linux Zsh 用例泄漏 `huhu-shell.*` 临时目录 | Ubuntu `/etc/zsh/zshrc` 的 compinit 在私有 ZDOTDIR 写 `.zcompdump`，逐个删文件后 `rmdir` 失败 | 退出时整体删除私有目录（`815253a1`） |
| 新增能力在清单里找不到 | 批量能力只注册在运行时，没写进静态 manifest | 新能力同时在插件静态清单声明（`47a88632`）；清单检查失败时先查这里 |
| 暂存态（`show: false`）Electron 窗口的终端换窗超时、`.xterm-rows` 为空 | Linux/Xvfb 对隐藏窗口暂停 `requestAnimationFrame`，`TerminalView` 等 `rAF(measure)` 才连 WS 导致不发 `claim-handoff` | 传入 `attachWhenHidden` 时在 `useEffect` 直接 `connect()`，收到控制权回执后再显示窗口、重新测量并聚焦（`10e28897`，H4.3） |
| 点 Radix `Popover` 菜单项打开另一个 `Popover`，新弹层瞬间消失 | 旧弹层关闭触发 `onCloseAutoFocus` 将焦点还给原触发按钮，触发新弹层的 `onFocusOutside` 立即关掉 | 用 `afterClose` ref 在 `onCloseAutoFocus` 里 `event.preventDefault()` 并 `queueMicrotask` 延后打开目标弹层（`packages/ui/src/components/motion.tsx`、`plugins/homecli/src/ui/WorkbenchMenu.tsx`，`10e28897`） |
| Linux `xvfb-run` 跑 E2E 读到宿主剪贴板或窗口尺寸异常 | 宿主 Wayland 环境变量 `WAYLAND_DISPLAY` 透传进 Electron，绕过 Xvfb 剪贴板与窗口管理 | Linux E2E 统一用 `env -u WAYLAND_DISPLAY XDG_SESSION_TYPE=x11 xvfb-run -a ...`（`safe-tags.spec.ts` 实测） |
| 管道模式拉起交互式 `zsh -li` 卡死且提示符泄漏到测试终端 | 未设置 `detached: true` 时 ZLE 附着到父进程 `/dev/tty` 而非读取管道 stdin | 非 Windows 平台以 `detached: true` 启动测试 shell 并在退出时按进程组清理（`10e28897`，H6.4） |
| Node 26 跑 Vitest jsdom 用例在 `window.localStorage` 处报错 | Node 26 内置实验性 WebStorage 与 jsdom 冲突 | 运行 Vitest 时加 `NODE_OPTIONS="--no-webstorage"` |
| Chromium 152 `appearance: base-select` 的布局或键盘断言失败 | flex/grid 子项把 `inline-flex` 块化成 `flex`、`margin-inline-start: auto` 在 `getComputedStyle` 中解析为像素、关闭态 `ArrowDown` 打开菜单而非直接改值 | 核对实际计算像素与交互状态；验证原生回退时显式注入 `appearance: auto` |
| Playwright 仅用 `testInfo` 时静态检查报错 | Playwright AST 拒绝 `(_fixtures, testInfo)`，oxlint 拒绝空解构 `({}, testInfo)` | 统一写成 `({ browserName: _browserName }, testInfo)` |
| 菜单项选中态或头像首字母污染无障碍名称（a11y 断言失败） | CSS `::before { content: "✓" }` 与未加 `aria-hidden` 的装饰字符被计入可访问名称 | 装饰性勾号与头像首字母用 `<span aria-hidden="true">`（`da0ac341`、`10e28897`） |
| 文件树里的某个文件 `toBeVisible` 找不到，截图里也没有 | 共享文件树（`@pierre/trees`）是虚拟滚动，只挂载视口内的行；目录排在文件前，根目录文件常在末尾 | 先把 `[data-file-tree-virtualized-scroll]` 滚到目标处，或用键盘 End 移动后再定位（`9046be45`、`homecli-machines.spec.ts`） |
| 窄窗或专注模式下找不到常驻图标栏，宽窗等不到工作台抽屉 | [导航断点](../../../../../packages/ui/src/components/SlideDrawer.tsx) 含 820 px。v0.0.19 起，有常驻栏时只展开原栏，其余情况才显示抽屉 | 跨尺寸用 [openModuleFromDrawer](../../../../../tests/e2e/helpers/workbench-navigation.ts) 判断入口。选中背景在分组的底片，分别检查底片和当前项的位置、文字和图标对比度 |
| 夹具换用私有 `XDG_RUNTIME_DIR` 后 Electron 报 `Failed to connect to Wayland display` 退出 | 宿主 Wayland 变量仍被继承，但私有 runtime 中没有 Wayland socket | 启动参数复用 `tests/e2e/helpers/launch.ts` 的 `isolatedRuntimeDisplayArgs`，改走 Xvfb 提供的 X11（`6195ace6`） |
| 刷新 Web 页面后终端无法输入 | 单写者规则：控制者离开时，等待中的观察者（如重新打开的桌面视图）会先接管 | 需要刷新后的页面拿回输入时，先关闭其他观察者视图；断言前想清楚谁排在接管队列的前面（`9046be45`） |

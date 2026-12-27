# Android 渲染、Window、布局与文本陷阱

## 旧版本 API 兼容与 `null` 强转闪退

- **空值 `checkcast` 触发 `NoClassDefFoundError`**：
  ```kotlin
  val shader = remember { if (Build.VERSION.SDK_INT >= 33) RuntimeShader(SRC) else null }
  ```
  因为 `remember` 擦除返回 `Any?`，Kotlin 编译器会在 `if` **外面**插入 `checkcast android/graphics/RuntimeShader`。在 Android 9–12（API 28–32）上即便值为 `null`，执行 `checkcast` 仍强制 ART 解析不存在的系统类并立刻崩溃！
- **正确做法**：把高版本系统类型封装到项目自有稳定包装类中（或提前分支不进入该 `remember`），让公共字段、返回值和 `remember` 泛型只出现 `minSdk` 已有的类型。
- **工程防线**：写字节码静态检查测试，对照 Android SDK 的 `api-versions.xml` 扫描编译后的 `remember`/泛型强转点，拦截所有高于 `minSdk` 的裸系统类引用；并在 `minSdk` 实机/模拟器上启用默认关闭的高版本开关做 R8 release 回归。

## 多 Window 弹层陷阱（60Hz 掉帧、字体缩放、返回键、状态栏）

每次打开独立 Android `Window`（`Dialog`、`Popup`、`ModalBottomSheet`）都会带来五类连锁问题：

1. **整应用掉回 60Hz 且卡顿 15–27ms**：`preferredDisplayModeId` 按 Window 生效，新建系统 Window 不仅需要 15–27ms 建立成本，`windowEnterAnimation` 还会把刷新率压回 60Hz 约 200ms；更隐蔽的是 `FrameMetrics` 统计不到 `Dialog`/`Popup` 窗口（需用 Perfetto `RenderRateFps` 观察）。
2. **`LocalDensity` 不跨 Window**：在根 Composable 覆盖 `LocalDensity` 调整应用内字号后，所有弹窗/菜单/底部弹层新建的 `ComposeView` 都会从系统 `Configuration` 重置 `LocalDensity`，导致设置项在弹窗里完全无效。
3. **返回键与状态栏失常**：`Popup(focusable = false)`（为避免收起键盘）不拦截系统返回键，需手动配 `BackHandler`；Material 弹层窗口会抢先注册 `OnBackPressedCallback` 吞掉内部多级导航返回；浅色模式下新开 `Dialog` 若未同步浅色状态栏标记，会把状态栏图标变成不可见的白色。
4. **退出弹簧拖尾阻塞触控**：底部弹层关闭动画若瞄准屏幕底边，弹簧渐近线会让不可见尾帧阻塞下方触控 320–500ms；目标应越过底边并在滚出视口即卸载。
5. **首帧空白**：新 Window 内用 `var shown by remember { mutableStateOf(false) }` + `LaunchedEffect` 触发入场会让首帧空白，应使用 `MutableTransitionState`。

**正确做法**：对高频菜单、长按菜单、提示框、底部弹层和看图器，优先改绘在页面自有窗口的顶层覆盖层（`PageLayer`）：
- 为底层静止页面启用硬件层缓存（实时视频页例外）避免双倍 RenderThread 绘制成本。
- 可点击遮罩（scrim）做弹层卡片的**同级兄弟**而非父容器，切入覆盖层前检查 `hasWindowFocus()`。
- 若仍存在独立 Window 覆盖层，在每个覆盖层内统一按**系统原始 `fontScale`** 乘以应用缩放因子（禁止累乘当前 `LocalDensity.fontScale`，否则嵌套指数放大）。

## 绘制、裁剪、模糊与安全区

- **`AndroidView` 无裁剪涂满全窗**：Compose 宿主可能提供未裁剪的 `Canvas`，在自定义 `View.onDraw` 里调用 `canvas.drawColor(bg)` 前必须先 `canvas.clipRect(0, 0, width, height)`，否则把顶栏与整窗涂抹掉。
- **Modifier 链顺序**：把 `.drawWithContent` 写在限高 `.layout` **之后**，绘制渐变遮罩看到的是未截断的完整子高度，底部渐变会被 `.clipToBounds()` 裁掉。须将 `.drawWithContent` 放在 `.layout` 之前。
- **键盘与导航栏底边距**：单独 `.imePadding()` 在键盘收起时漏掉导航栏，串联两者则在键盘弹起时双倍留白；统一用 `WindowInsets.ime.union(WindowInsets.navigationBars)`。
- **毛玻璃串层与半透明阴影发灰**：
  - 导航栈所有页面共享同一个 `HazeState` 时，上层毛玻璃会透出底层页面的模糊画面；每层导航页通过 `CompositionLocalProvider` 提供独立 `remember { HazeState() }`（保留外层 `null` 关闭语义）。
  - 在半透明图形下画柔和阴影前须 `canvas.save(); canvas.clipOutPath(path); ... canvas.restore()` 挖空内部防底色变脏；注意 Skia 高斯模糊 `sigma ≈ 0.577 × radius`，且在不支持 `RenderEffect` 的设备上叠多段纵向透明渐变兜底。

## 超长文本、Diff、断词与选区

- **262,142px `Constraints` 崩溃**：Compose `Constraints` 位域上限为 `262,142 px`。对包含超长单行（如压缩 JS/JSON，>12,600 字符）的内容套用 `IntrinsicSize.Max` 横向测量会直接抛 `IllegalArgumentException` 崩毁应用。务必对单行显示字符做截断上限（如 4,000 字符 + `…`）并共享同一横向 `ScrollState`。
- **单块巨大 `Text` vs 逐行 `Text`**：
  - 把 400KB 日志塞进 `LazyColumn` 的单个 `Text` 会彻底废掉懒加载（首帧冻结 250ms+）；把数千行放进非懒加载 `Column` 会直接 OOM 崩溃（192MB Java 堆在 8,000 行必崩）。
  - 拆成 1 行 1 个 `Text` 虽解首开，但快速滑动时逐行组合开销反而加倍；**按 8 行合并一个 `Text` 块**在首开与快滑间最优。
  - 等高终端/海量日志若需支持顶部追加历史且保持锚点稳定，可利用统一行高做自定义视口窗口化（仅组合可见区 ±160dp），每行预存行首 ANSI 样式状态支持随机访问，并赋予稳定行 ID。
  - **裁剪不等于跳过组合**：`clipToBounds` 只省绘制不省组合测量，需要按视口预算截断长预览时用 `SubcomposeLayout`（注意不能置于 `IntrinsicSize.Min` 内）。
- **`SelectionContainer` 跨块复制坑**：跨越多个 `Text` 复制时 Compose 不会自动插入换行且会把行号一并复制。用 `DisableSelection` 包裹行号，配合零宽哨兵与自定义剪贴板处理器还原真实换行；虚拟化列表的「全选」需覆写为复制完整文档。
- **断词与中日英行高**：
  - `Hyphens.Auto` 拒绝在含下划线标识符（`snake_case`）内部断词；用 `rememberTextMeasurer()` 对比单段在 `Hyphens.Auto` 与 `Hyphens.None` 下行尾位置确认合法连字符断点。
  - Android 默认不在普通连字符（`foo-bar`）后换行，仅在**显示层**替换 `(?<=\p{L})-(?=\p{L})` 为 `-\u200B`（绝不污染模型原串以免污染复制）。
  - 显式 `lineHeight` 配 `LineHeightStyle(Alignment.Center, Trim.Both)` 避免撑高单行，并在中英混排列表行上固定显式 `lineHeight`，防止 CJK 回退字体比拉丁字体高 ~1.7pt 破坏节奏。

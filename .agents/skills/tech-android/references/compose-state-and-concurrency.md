# Jetpack Compose 状态、快照并发与重组陷阱

## 后台线程创建 Compose 状态触发快照崩溃

- **现象**：主线程正在执行组合时随机闪退：
  `IllegalStateException: Reading a state that was created after the snapshot was taken or in a snapshot that has not yet been applied`
- **两类隐蔽根因**：
  1. **Kotlin `object` / 伴生对象 / 顶层单例首次被后台线程唤醒**：后台预解析、缓存预热首次访问某 `object` 时，在快照外创建其内部 `mutableStateOf`，缺失「初始可见」记录，并发主线程一读就崩。
  2. **Compose 库自身延迟初始化的状态**：例如 `EmojiCompatStatus.fontLoaded` 在进程首次量字（`Paragraph` / `AndroidParagraphIntrinsics`）时才创建 `mutableStateOf`。冷启动后后台线程先做预测量，就会替 Compose 建出比主线程当前帧更新的状态！
- **正确做法**：
  - 所有单例/伴生对象/文件顶层状态改用封装的 `sharedStateOf`：在独立 `MutableSnapshot` 内创建并立即 `apply()`，再配合源码扫描测试禁止单例直接写 `mutableStateOf`。
  - 后台线程凡触及任何 Compose 文本测量或段落构建的入口，统一包在「独立创建并提交 `MutableSnapshot`」的辅助函数内执行。
  - **测试反例**：验证测试若在重置状态时顺手于主线程把状态先建出来了，会让对照组不崩从而得出假通过；先确认不修必崩再测修复。

## 重组风暴与隐藏订阅

- **尾增量流式刷新重算整段对话**：`remember(messages)` 在每 33ms 仅更新最后一条回复时，仍会重算全表所有派生状态（行键、分组、折叠状态）。检测纯尾部变更（长度不变、前缀 `0..<last` 引用 `===` 相同、尾部 ID 与身份未变），前缀按引用复用，仅重算最后一个用户回合。
- **`LazyColumn` 内容 Lambda 隐含订阅**：`LazyColumn { ... }` 的 `content` lambda 运行在内部 `LazyListItemProvider` 的 `derivedStateOf` 里。在其中读取导航路径等易变状态，会在每次 push/pop 时让所有可见行强制重组两遍。在单栏手机上把宽屏才用的导航状态在 `LazyColumn` 外解析为 `null` 常量，不让其进入内容 lambda。
- **被导航栈覆盖的底层页面继续订阅与重绘**：
  - 压栈后的列表页仍在响应实时数据流并抢占前台帧预算，且保持 `alpha = 1` 会让 GPU 付双倍填充率。
  - 依导航栈激活态冻结底层页面数据消费，静止覆盖页设为 `alpha = 0`；在列表循环中严禁调用内部会读 Snapshot 状态或 `SharedPreferences` 的全局 getter，把循环不变量提到循环外并传对象重载替代 O(N²) 的按 ID 查表。
- **`derivedStateOf` 在父级同帧重组时挡不住大作用域**：把 `model.messages.size` 换成 `derivedStateOf`，只要父级同一帧也重组，大 Composable 仍会整块失效；用 `LaunchedEffect { snapshotFlow { ... }.distinctUntilChanged().collectLatest { ... } }` 隔离副作用触发，把状态读取下沉到极小叶子 Composable。
- **传新鲜集合与不稳定回调**：每次重组构造新 `List<MenuItem>` 传给大 Composable 会直接破坏跳过；改为通过 `rememberUpdatedState` 传稳定惰性 getter `() -> List<MenuItem>`，仅在菜单打开时求值。
- **Kotlin 局部函数引用 `::localFn` 陷阱**：`::localFn` 跨重组始终判定相等，即使捕获变量已变也会让 `rememberUpdatedState(::localFn)` 永久冻结在旧闭包上！改用普通 lambda 传递。
- **组成期读+写状态触发静默双重重组**：在组合体内边读边写 `SnapshotState` 会再排队一轮整页重组；无观察需求的读取使用 `Snapshot.withoutReadObservation`。
- **滚动期写状态与双帧绘制**：
  - 在 `Modifier.onGloballyPositioned` 内写 `mutableStateOf`，会在滚动每一帧触发可见行全量重组；改在 `onPlaced` 保存非状态 `LayoutCoordinates` 引用，按需读取。
  - 在组合体内读取 `LazyListState.isScrollInProgress` 会导致手指刚一触屏就整页重组。
  - **每步流式更新画两帧**：`AndroidComposeView` 内容尺寸重测但根大小不变时调 `invalidate()` 而非 `requestLayout()`，将测量推迟到 `dispatchDraw()` 期间，触发 `onDescendantInvalidated()` 迫使下一帧重画。同时用独立 `graphicsLayer` 隔离变化块、复用未变 AST 节点并对齐生产者与消费者刷新时钟。
- **高刷新率闲置动画**：`rememberInfiniteTransition` 与 `basicMarquee` 在 120Hz 屏上满帧重绘整屏；多个各自节流的微件还会错开 vsync 导致整体退化到 ~100fps。统一由共享同相时钟驱动，动画值只在 `graphicsLayer` / `drawBehind` 阶段读取，长标题跑马灯限圈静止。

## 副作用、协程与转场时序

- **`LaunchedEffect(key, boolean)` 同帧翻转永久停摆**：当布尔触发器在同一帧内完成 `true → false → true` 往返时，Compose 看到前后值相同不再重启效应，导致流式揭示停在半路且回合结束也不补全。改用单调递增整数计数作为 key，并在性能测试中始终断言最终可见字符完整度（卡死的流看起来极省 CPU）。
- **页面推入弹簧先于首帧组合启动**：在挂载重目标页的同一帧调用 `Animatable.animateTo`，首帧重组合耗时耗光弹簧前几十毫秒，页面一出现就瞬移到屏幕 1/3 处。在 `snapTo(0f)` 后先等两帧离屏 `withFrameNanos {}` 再启动弹簧；同时注意不要在阻塞首帧组合前就白等过长。
- **新行先画在输入框下再跳上来**：在 `LaunchedEffect` 中滚动到底部发生在布局之后，首帧会先露出被遮挡的新行。改在布局前的 `SideEffect` 调用 `requestScrollToItem`，并把底部动画占位计入贴底 inset 追踪。
- **导航返回丢失 `remember` 缓存**：纯文本解析、正则、语言检测放进 `remember` 会在返回重进时反复重算；将纯函数结果提升至进程级有界 LRU 缓存。
- **Kotlin `by` 接口委托盲区**：通过 `by delegate` 委托接口时，接口默认方法内部调用的是 `delegate` 的实现而非包装类覆写的同名方法；写基准延迟或拦截包装器时务必直接覆写入口方法。

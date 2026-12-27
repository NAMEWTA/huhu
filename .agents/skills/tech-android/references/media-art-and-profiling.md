# Android 媒体内存、ART 编译与性能取证

## 位图 OOM、EXIF 与解码性能

- **HWUI Canvas 100MB 位图硬上限**：直接对用户文件调 `BitmapFactory.decodeByteArray` 解码 48MP 照片会生成 ~195MB RGBA 位图，立即触发 `Canvas: trying to draw too large bitmap` 崩溃。**所有**图片预览入口（相册、文件预览、附件芯片、贴纸）必须走统一降采样通道，按目标视口尺寸解码，原字节落盘缓存（带 TTL）供 >2× 放大时按需重解。
- **缩略图与大图内存泄漏**：
  - 64dp 附件小图若背后解码整张 7.3MB 原图，内存浪费 16×；主线程做 Base64 编解码每次卡顿 75–82ms（仅求字节大小可用 Base64 长度公式 $O(1)$ 计算）。降采样前须核对是否有离线回退路径复用同一份字节。
  - 看图器翻页保留所有历史软件位图会暴涨数百 MB 并阻塞 RenderThread 上传；使用 `Bitmap.Config.HARDWARE` 省去上传拷贝，且勿把 `pointerInput` key 绑到解码后的 `bitmap`（重解时会打断正在进行的双指缩放）。
- **JPEG EXIF 方向与 `inSampleSize` 差异**：
  - `BitmapFactory` **完全忽略** JPEG EXIF 方向标签，导致竖拍照片躺倒；所有解码入口都须统一处理 8 种 EXIF 方向旋转/镜像。
  - Android JPEG 解码器的 `inSampleSize=2` 走 DCT 区域平均（画质好且省去大中间缓冲），而 PNG/WebP 走最近邻跳像素（锯齿明显）；仅对 JPEG 启用 `inSampleSize` 快速降采样。
- **`painterResource` / `drawable-nodpi` 反复主线程解码**：Compose `painterResource` / `imageResource` 只在当前组合存活期内缓存，`drawable-nodpi/` 又跳过密度缩放，每次进设置页或对话框都会在主线程重解 1024px PNG（4MB）。用进程级 `(resId, targetPx)` 缓存 + `inJustDecodeBounds` 计算 `inSampleSize` + 启动后台预解码。

## `WebView` 冷启首帧阻塞

- 进程内首次实例化 `WebView` 会在主线程同步执行 `WebViewChromium.init`（~59ms 含磁盘 I/O），严重拖慢首帧。
- **正确做法**：首帧用后台预解码的静态 WebP 占位；首帧提交后调用 `androidx.webkit` 的 `startUpWebView` 增量预热 Chromium（兼容旧版降级），再建 `WebView`；**严禁在 `onPageFinished` 就撤占位**（会出现白闪），须等页面绘制完成且 `WebView.postVisualStateCallback` 回调确认已上屏后再无缝切换；被覆盖页面不创建 `WebView`，不可见超宽限后卸载释放 45–58MB 进程内存（应用退后台时暂停卸载计时器）。

## ART 编译、Baseline Profile 与代码局部性

- **侧载/自更新 APK 永久停在解释执行**：非应用商店安装或应用内自更新的 APK 默认以 `status=verify` 安装，需等设备**闲置且充电**才跑后台 dexopt；高频更新用户长期跑在解释器+JIT 下，页面打开慢 2–3 倍。
  - **做法**：在 `app/src/main/baseline-prof.txt` 覆盖应用自身核心包；发版时随 APK 一起产出精确匹配的 `baselineProfiles/0/app-release.dm`（API 31+ 格式，注意 `baselineProfiles/1` 是 API 28–30 格式在 API 35 会报格式错误）；自更新器在 API 31+ 上下载 `.dm`（校验 ZIP 魔数 `PK\x03\x04` 与大小上限，失败降级不阻断）并与 APK 写入同一个 `PackageInstaller.Session` 命名为 `base.dm`，安装即达 `[status=speed-profile] [reason=install-dm]`。
- **两层 Profile + 方法级 R8 Startup Profile 消除代码页分散**：
  - 全量 `HSPL` 通配符会把所有冷热方法混排在 64KB 映射页里，拉高常驻代码 PSS 约 10–11MB。
  - 录制真实启动与日常路径生成**方法级** R8 Startup Profile（R8 拒绝通配符，纯类级几乎无效），令 R8 将热字节码聚进 `classes.dex`、冷代码移入 `classes2.dex`；Baseline Profile 采用两层标记（热方法标 `S`/`P`，兜底通配从 `HSPL` 降为 `HL` 仍全量 AOT 但不混入热页），并启用 `ignoreFromAllExternalDependencies` 防止三方库 Profile 污染热页。
- **AGP Release 压缩字体陷阱**：AGP 开启 release 资源压缩时可能忽略 `noCompress`，把字体重新压缩进包导致运行时解压进 Java 堆；发包后检查 APK 内字体存储方式。

## 测量与取证纪律

- **`am instrument` 禁用 AOT**：部分场景下运行 `am instrument` 会绕过 `base.odex` 以解释模式执行，切勿用其直接代替真实启动耗时；用真实 release/perf 包测冷启与 PSS，并通过 `dumpsys package dexopt` 核对编译状态。
- **可读的 Release 采样**：用加了 `-dontobfuscate` 的 release 副本跑 `simpleperf -e cpu-clock -g`，既保留 R8 优化又可读懂调用栈；在宿主机繁忙时优先看 CPU 采样占比而非单次墙钟时间。
- **排除测试环境偏差**：
  - 跑动画/帧率测试前检查模拟器 `settings get global animator_duration_scale`（为 `0` 时动画瞬结）。
  - 对比代码 PSS 时核对 `majflt`（冷/热页缓存可造成 14MB 虚假差异）。
  - 基准必须**交替 A/B 顺序跑至少 3 轮**（冷启动建议 18 次以上），单轮固定顺序会被宿主机负载误导；遇到带本地化表的单测失败，核对 JVM 默认语言（`-Duser.language=en`）。

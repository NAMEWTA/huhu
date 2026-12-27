---
name: tech-android
description: 开发和排查 Android 原生界面、Jetpack Compose 状态与快照并发、HWUI/Skia 渲染、Window 掉帧、大图内存、长文本/Diff 卡顿及 ART Baseline/Startup Profile 性能。用于低版本闪退、仅 R8 包失败、后台线程状态崩溃、弹层掉 60Hz、重组风暴或更新后变慢。区分 JVM 单测、设备测试与正式优化包证据。
---

# Android 兼容、Compose 渲染与 ART 性能

从 Gradle 模块、构建变体、合并后的 manifest 与设备信息确认执行路径，记录 `minSdk`、`compileSdk`、`targetSdk`、实测 API 级别、ABI、是否启用 R8/资源压缩及安装来源（商店包还是侧载/自更新 APK）。先在出问题的变体复现，再用带 `-dontobfuscate` 的 release/perf 副本缩小范围。

## 按症状读取专项参考

| 遇到的现象 | 读取参考 | 优先取得的证据 |
| --- | --- | --- |
| 后台预读触发 `Reading a state that was created after the snapshot` 闪退、流式输出写到一半停止、每次刷新或切页全屏重组、覆盖底层页面吃 CPU、每步更新画两帧 | [Compose 状态与快照并发](references/compose-state-and-concurrency.md) | `CompositionObserver` 失效图、后台线程栈与重组计数 |
| Android 9–12 开启可选特性 `NoClassDefFoundError`、弹层/菜单把全应用拖到 60Hz、调字号对弹层无效、超长行 `Constraints` 崩溃、400KB 日志或 Diff 卡死、CJK 行高不齐或玻璃串层 | [渲染、Window、布局与文本](references/rendering-windows-and-text.md) | R8 字节码反汇编、API 版本表、Perfetto `RenderRateFps` 与设备帧时间 |
| 打开大照片 `Canvas` 100MB 崩溃或竖图躺倒、翻图/缩略图内存暴涨、冷启首帧被 `WebView` 拖慢、自更新后全部解释运行且代码页分散 | [媒体内存、ART 编译与性能取证](references/media-art-and-profiling.md) | `simpleperf` 采样、PSS 内存、编译状态（`verify` vs `speed-profile`）与 A/B 帧日志 |

## 排查与改动原则

1. **高版本系统类不出现在公共返回类型**：即便分支里返回 `null`，Kotlin 泛型擦除后的 `checkcast` 也会在旧 API 上触发类解析崩溃；连同字段、缓存和 R8 输出一起核对。
2. **后台线程触碰 Compose 相关逻辑必须进已提交快照**：无论是业务 `object` 单例里的 `mutableStateOf`，还是 Compose 内部延迟初始化的 `EmojiCompatStatus.fontLoaded`，后台首触都会让并发主线程组合崩溃。
3. **验证环境与正式包一致**：`am instrument` 会在部分场景禁用 AOT `base.odex`，模拟器常默认关闭动画缩放（`animator_duration_scale = 0`），固定顺序跑 1 轮基准易被宿主机负载欺骗。性能结论必须基于交替多轮 A/B 与真实优化构建。

## 可重跑的验证

用 `adb devices -l` 选定获准测试设备，用 `adb -s "$SERIAL" shell getprop ro.build.version.sdk` 核对 API。按工程 wrapper 的 `tasks --all` 确认模块与变体；常规项目可执行 `./gradlew :app:testDebugUnitTest`（JVM 逻辑与字节码扫描）与 `./gradlew :app:connectedDebugAndroidTest`（真机/模拟器，Windows 用 `gradlew.bat`）。交回失败时序、对照设备 API、构建变体与未覆盖的环境。本技能不新建独立技术资料目录。

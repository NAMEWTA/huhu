# 05 Android 工程、扫码与按库配对

[行为规格](../spec.md) · [接入与复用](../design.md) · [顺序与测试口径](../plan.md)

范围为 R1/R4，手机建连。直接依赖为 [C5.01](01-relay-e2e-crypto-frames-multiplex-and-bbr-window.md)。界面按[原型走查记录](../prototype-review.md)中对应场景确认后落地。

## 文件与职责

新建 `apps/android/{settings.gradle.kts,build.gradle.kts,gradlew,gradlew.bat,gradle/wrapper/}` 与 `app/{build.gradle.kts,src/main/AndroidManifest.xml,src/main/res/}`。应用源根新增 `MainActivity.kt`、`pairing/{PairingLink,PairingStore,PairingScreen,Scanner,DeviceKeyStore}.kt`。提供 Compose 界面、手填、相机权限和扫码适配。记录 JDK、SDK、Gradle、Kotlin 配套版本及本地测试方式到 `apps/android/README.md`。

原型 `phonePanel` 的扫码、粘贴、核对、拒绝、重发和移除。只解析当前格式。只有经验证的批准才能替换同库绑定。扫码器、时钟和 Keystore 接口可替换，真实适配负责设备密钥及禁止备份。

## 验收

- [ ] 同机两库不覆盖，重复扫描不重复建项。相机拒绝可手输，过期、取消、拒绝、错误来源与存储失败不留半个绑定。列表和错误不出现秘密。
- [ ] 用受控网络、时钟和存储替身跑下列本地单测，Android 无真机或模拟器要求，保留未覆盖的系统集成风险。

拟新增或扩展的定向入口，分别执行。

- `./gradlew :app:testDebugUnitTest --tests "*.PairingLinkTest"`
- `./gradlew :app:testDebugUnitTest --tests "*.PairingStoreTest"`

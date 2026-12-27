# 原生模块打包、跨架构构建与发布通道

## ASAR 解包与原生二进制路径

- **操作系统无法执行或 `dlopen` 虚拟 `app.asar` 内的文件**：
  - 运行时调用的 CLI/编译器（如 `esbuild`、`@esbuild/*`）、原生扩展（`.node`）、SQLite 扩展（`.dylib`/`.so`/`.dll`）必须列入 `dependencies`（非 `devDependencies`）并在 `electron-builder` 的 `asarUnpack` 中显式解包，同时把 `playwright` 等无需打入主包的重依赖列入打包器 `external`。
  - **反例**：切 `esbuild-wasm` 并传 `wasmURL: 'file://...'` 绕过 `spawn ENOTDIR` 会失败，`wasmURL` 是浏览器专用 API。
- **开发态与打包态路径解析分叉**：
  - 经过 Vite/esbuild 打包后，开发态 `__dirname` 或 `import.meta.url` 指向 `out/main/` 而非源码根目录，打包态资产则在 `process.resourcesPath`（`Contents/Resources/` 或 `resources/`）与 `app.asar.unpacked/node_modules/`。
  - 按 `app.isPackaged` 分流：`process.resourcesPath` 用于打包态，开发态基于 `app.getAppPath()` 探测标志文件（如 `manifest.json`）。
  - 不要把需要用户手动在文件选择器中选取的解包资产放到 `~/.xxx` 隐藏点目录（Finder 与文件框默认隐藏）。
- **平台命名与 ABI 陷阱**：
  - npm 可选原生依赖使用 Node 的 `process.platform` / `process.arch`（`darwin-arm64`、`windows-x64`），不是 Rust/LLVM 的 `macos-aarch64`。
  - 打包目标内置 Node 版本与宿主机不同时，安装原生模块须传 `npm_config_target=<bundledNodeVersion>` 对齐 ABI。
  - macOS 本地编译 C++/ObjC++ 原生扩展遇到 CommandLineTools 与 Xcode SDK 头文件冲突时，使用 `env -u CPLUS_INCLUDE_PATH`。
- **macOS Hardened Runtime 与最低系统版本（`minos`）漂移**：
  - 签名后的 macOS 应用启用 Hardened Runtime 时，加载第三方 `.dylib`（如 SQLite 扩展）会因库校验失败，须在 `entitlements.mac.plist` 配置 `com.apple.security.cs.disable-library-validation`。
  - **`Info.plist` 的 `LSMinimumSystemVersion` 不会约束实际二进制要求**：新版 Go、Node、Bun 或 ONNX Runtime 会悄悄把 Mach-O 的 `LC_BUILD_VERSION` `minos` 抬高到 macOS 13+，导致旧系统双击无反应或 `dyld` 崩溃。
  - **门禁**：对最终 `.app` 内每一个启动期加载的 Mach-O 二进制用 `file`、`lipo -archs`、`otool -arch all -l`、`otool -L` 逐一核对切片与 `minos <= LSMinimumSystemVersion`；对确属可选的新系统能力（如仅 macOS 13+ 可用的本地 ML/截屏），在调用前按 Darwin 版本拦截降级，仅放行已登记的惰性二进制白名单。
  - 最终成品用 `codesign --verify --deep --strict --verbose=2 "$APP"` 与 `spctl --assess --type execute --verbose=4 "$APP"` 分别验证签名与分发评估（修改过包内容必须回到原签名流程）。

## CI 跨架构构建常见坑

- **多架构共享 pnpm 缓存污染原生包**：GitHub Actions `actions/cache` 的 `key` 与 `restore-keys` 必须包含 `${{ matrix.arch }}`，否则 macOS `arm64` 与 `x64` 会互装错误架构的原生扩展。
- **`electron-builder` 架构覆盖与清单冲突**：不要在 `electron-builder.yml` 写死 `arch: [x64, arm64]` 又在 CI 矩阵传 `--arch`；各架构产物下载到独立目录后再合并 `latest-mac.yml` 的 `files:` 列表，避免后者覆盖前者。
- **静默成功陷阱**：
  - `extraResources` 的空 `filter` 可能静默产出缺少二进制的安装包却返回退出码 0；加打包后文件清单与 `ELECTRON_RUN_AS_NODE=1` 最小可执行烟雾测试。
  - `pnpm publish` 执行的是 npm 发包命令而非 `package.json` 的 `"publish"` 脚本，调用脚本必须写 `pnpm run publish`。
  - `actions/checkout` 默认浅克隆（`fetch-depth: 1`）会导致 `git log prev..curr` 生成空变更日志，需要 `fetch-depth: 0` + `fetch-tags: true`。
  - CI 环境变量（如遥测 DSN）在用户端运行期为 `undefined`，须在构建期经 `define` 注入。
  - `--ignore-scripts` 会跳过 vendor 二进制下载，CI 要显式准备固定版本制品，切勿在测试里“缺少二进制就跳过断言”。

## 原子化发布通道与更新门禁

- **严禁清单先于二进制上线**：用 `xargs -P 4` 并发上传安装包和 `latest-*.yml` 时，只要某一架构 `.dmg` 上传失败而 `latest-mac.yml` 已落地，官网下载与自动更新就会立刻返回 404。禁止发布脚本里用 `cp ... || true` 或依赖不校验数量的 glob 上传器。
- **两阶段发布与公网验证**：
  1. **只扫描契约清单 `latest*.yml`**（宽泛 `*.yml` 会把 `electron-builder` 生成的 `builder-debug.yml` 误当更新源导致误拒）。
  2. 解析 YAML 时**严格限定在 `files:` 区块**（正则扫全文会误把 `releaseNotes:` 块标量里的 `- url:` 当成安装包），断言所有宣称制品本地存在且非空。
  3. **先传完所有二进制制品，全部成功后第二阶段再传 `latest*.yml`**。
  4. 上传后对公网 CDN 真实 URL 逐一发 `HEAD` 请求，校验 HTTP `200` 与 `Content-Length == 本地文件字节数`，同时核对 GitHub Release 附件字节数。
  5. 官网下载按钮提供无 JS 也可点击的静态兜底 `href`（不加 `pointer-events: none`），拉取多平台清单用 `Promise.allSettled` + 独立超时（如 8s）。
- **多平台错峰发布的版本闸门与重跑**：
  - macOS 构建常滞后 Windows/Linux 40–60 分钟；连续发版时断言 `liveVersion == expectedVersion` 会把慢腿误杀。改为**下界比较**：`liveVersion < expected` 失败，`liveVersion > expected` 记 notice 但仍 `HEAD` 校验全部宣称文件（跨平台用可移植 `awk` 数值比较，BSD/macOS 无 GNU `sort -V`）。
  - GitHub Actions「Re-run failed jobs」跑的是**旧提交的工作流 YAML**，不会吃到 `main` 上的热修；提供带 `source_run_id`/`ref`/`version` 的 `workflow_dispatch` 恢复入口。新发布门禁首轮先以 warning 试跑一版再转硬阻断。
- **LevelDB 本地存储迁移过滤**：从旧 Electron 迁移 LevelDB `LocalStorage` 时必须按自身源（origin）过滤，否则会把数千条第三方内嵌网页的键一并迁进用户配置（膨胀 4MB+ 拖慢每次保存）。

# UI09 AC3 原生 Linux 中文输入法验收入口

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release
- 执行者 — t2f6，Lead t2dd，派发单 [task03.md](task03.md)
- 交付 — done，代码已交回，双宿主批次中的本项为 Linux Electron，实跑待 Lead
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/seven-visual-matrix
- 提交 — fa610e5d5703166aa55bfd32a835c8d3f2ed8090，基线 ba578f239712f1b3cbb60a947e25d32f67a5b874

## 入口与前提

Lead 在已整合上述提交、已构建桌面应用且已安装锁定依赖的 Linux 候选根目录，按项目资源门槛安排一个独占 E2E 时段。运行：

```bash
tests/e2e/helpers/ui09-ime/run.sh --output="$PWD/temp/dev/2026-12-10-seven-release/ui09-native-ime-results"
```

入口查找候选根的 node_modules/.bin/playwright，并使用候选 apps/desktop。运行需要 Bash、Xvfb/xvfb-run、xauth、dbus-run-session、ibus/ibus-daemon、带 libpinyin 的 IBus 注册目录和 GSettings schema，以及 C 编译器、X11/XTest 开发头文件与链接库。私有 X 连接核验依赖 Linux /proc 和 Unix socket SO_PEERCRED。静态核对了本机的可执行文件、头文件、libXtst、IBus 注册文件和 GTK 3 IBus 模块，未启动服务。

## 取证

1. 本次新增 tests/e2e/workflows/ui09-native-ime.spec.ts 及其专属 helpers/ui09-ime/run.sh、keys.c。沿用 openApp、临时 Vault、engineReady、真实任务查询与已有 tasks.create 单次拒绝方式。已查现有 editor、inbox、task IME 夹具，CDP 或 DOM 合成事件无法作为本票的原生输入证据。
2. 启动器用空白继承环境配置单次 HOME、TMPDIR、四类 XDG 存储与运行时、独立 Xauthority、Xvfb、会话 D-Bus 及 IBus socket。窗口标识由 Electron 主进程提供；发每个按键前，X 客户端确认自己的服务器为本机 Xvfb、本次授权文件匹配，核对窗口 _NET_WM_PID 及键盘焦点归属。守卫失败则退出。未通过这些检查不会发键。
3. 默认任务插件在新 Vault 中打开。原生输入 nihao，经 Space 选择 libpinyin 的中文候选。表单只监听浏览器发出的 compositionstart/update/end，核对可信事件、中文提交文本、原稿值和创建请求/任务双零。之后独立按 Return 触发首次提交，拦截该请求一次，核对可见失败提示、原稿和空任务列表。重试期间暂缓第二次请求并再按 Return，放行后按实际任务 ID 核对 UI 行、唯一写入的标题和两次请求的同一 intentKey。
4. 正常完成时 Playwright 附件 linux-ibus-composition-and-retry.json 含输入法名、原生窗口身份、事件序列及数据、候选值、失败后草稿、创建请求和实际任务 ID。运行中断时只解释附件中已看到的事件。绕过脚本直接运行常规 E2E 将以说明跳过本例。保持既定手机真机豁免。

## 已核对与未运行

已按 zh-modern-web-guidance 执行 search/retrieve，查核真实输入法候选确认与普通提交分开观察的要求。git diff --cached --check 通过，提交后工作树干净。按本票只写不运行：未编译 keys.c，未启动测试、Electron、Xvfb、IBus 或 D-Bus，未产生实测附件。本报告不作候选通过结论。

## Lead 验收

# UI09 AC3 原生 Linux 中文输入法验收入口

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release
- 执行者 — t2f6，Lead t2dd，派发单 [task03.md](task03.md)
- 交付 — done，代码已交回，双宿主批次中的本项为 Linux Electron，Lead 第三轮定向实跑 1/1 通过
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/seven-visual-matrix
- 提交 — fa610e5d5703166aa55bfd32a835c8d3f2ed8090，基线 ba578f239712f1b3cbb60a947e25d32f67a5b874

## 入口与前提

Lead 在已整合上述提交、已构建桌面应用且已安装锁定依赖的 Linux 候选根目录，按项目资源门槛安排一个独占 E2E 时段。运行：

```bash
tests/e2e/helpers/ui09-ime/run.sh --output="$PWD/temp/dev/2026-12-10-seven-release/ui09-native-ime-results"
```

入口在切换 HOME 前记录实际 Node 路径，用它调用候选根的 node_modules/@playwright/test/cli.js，并使用候选 apps/desktop。运行需要 Bash、Xvfb/xvfb-run、xauth、dbus-run-session、ibus/ibus-daemon、带 libpinyin 的 IBus 注册目录和 GSettings schema、ImageMagick 的 import 命令以及 C 编译器、X11/XTest 开发头文件与链接库。私有 X 连接核验依赖 Linux /proc 和 Unix socket SO_PEERCRED。静态核对了本机的可执行文件、头文件、libXtst、IBus 注册文件和 GTK 3 IBus 模块，未启动服务。

## 取证

1. 本次新增 tests/e2e/workflows/ui09-native-ime.spec.ts 及其专属 helpers/ui09-ime/run.sh、keys.c。沿用 openApp、临时 Vault、engineReady、真实任务查询与已有 tasks.create 单次拒绝方式。已查现有 editor、inbox、task IME 夹具，CDP 或 DOM 合成事件无法作为本票的原生输入证据。
2. 启动器用空白继承环境配置单次 HOME、TMPDIR、四类 XDG 存储与运行时、独立 Xauthority、Xvfb、会话 D-Bus 及 IBus socket。窗口标识由 Electron 主进程提供；发每个按键前，X 客户端确认自己的服务器为本机 Xvfb、本次授权文件匹配，核对窗口 _NET_WM_PID 及键盘焦点归属。守卫失败则退出。未通过这些检查不会发键。
3. 默认任务插件在新 Vault 中打开。原生输入 nihao，经 Space 选择 libpinyin 的中文候选。表单只监听浏览器发出的 compositionstart/update/end，核对可信事件、中文提交文本、原稿值和创建请求/任务双零。之后独立按 Return 触发首次提交，拦截该请求一次，核对可见失败提示、原稿和空任务列表。重试期间暂缓第二次请求并再按 Return，放行后按实际任务 ID 核对 UI 行、唯一写入的标题和两次请求的同一 intentKey。
4. 正常完成时 Playwright 附件 linux-ibus-composition-and-retry.json 含输入法名、原生窗口身份、事件序列及数据、候选值、失败后草稿、创建请求和实际任务 ID。运行中断时只解释附件中已看到的事件。绕过脚本直接运行常规 E2E 将以说明跳过本例。保持既定手机真机豁免。

## 实施者静态核对

已按 zh-modern-web-guidance 执行 search/retrieve，查核真实输入法候选确认与普通提交分开观察的要求。git diff --cached --check 通过，提交后工作树干净。按本票只写不运行：未编译 keys.c，未启动测试、Electron、Xvfb、IBus 或 D-Bus，未产生实测附件。第三轮实测由 Lead 执行，结果见下节。

## Lead 验收

Lead 在 Linux Electron 上串行运行第三轮，1 个 worker、1/1 通过，总耗时 4.2 秒。事件记录中的桌面构建为 0.0.3（`ff291efefb369f6ddaedb032701e248b99ed684f`）。隔离 Node 与清理修复为 `d2781dc69`，IBus 布局与附件修复为 `273252cf2`。[第三轮运行日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui09-ime-third.log)

私有 libpinyin 确认“你好”后，创建请求和任务均为 0。首次提交失败后，草稿仍为“你好”，任务仍为 0。重试复用相同的 intentKey，共两次请求，最终仅创建任务 `task-mxhspswr0ya2`。原始事件中 compositionstart 和 compositionupdate 的 trusted 为 true，compositionend 携带“你好”，trusted 为 false。两份原件均已落盘。[候选窗口 PNG（1280 × 800）](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui09-ime-third-results/workflows-ui09-native-ime--5666b-tron-真实中文候选确认、创建失败保留原稿与单次重试/ibus-candidate.png) · [事件与重试 JSON](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui09-ime-third-results/workflows-ui09-native-ime--5666b-tron-真实中文候选确认、创建失败保留原稿与单次重试/linux-ibus-composition-and-retry.json)

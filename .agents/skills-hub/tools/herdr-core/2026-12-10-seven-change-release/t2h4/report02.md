# Linux GTK 启动早退 · t2h4 只读分析

建议 Lead 先用同一冻结发行物做普通用户桌面启动对照，比较 Ubuntu 26.04.1 与项目 CI 固定的 Ubuntu 22.04 x64。五项原始失败发生在业务操作之前，均有 GTK 图标警告、Electron 页面关闭和同秒内核异常。现有证据尚不能确定哪一个图标、哪个软件包或哪一行 Huhu 代码引发早退。当前没有足够依据修改产品。

分析对象为冻结 SHA `ccb57c2cbac41c29e41dbaa386468dbf2969d40a`，指定工作树 HEAD 为 `5e9415dcf9526f66b219fabe880ec6fb53f51126`。本票仅写本报告，无代码、测试或配置提交。

## 五项失败发生在哪里

下表时间为 2026-12-11 台北时间。日志中的五个 Electron 主进程均已启动 DevTools，Playwright 均已拿到窗口。五个 GTK 警告所在秒，内核都记录名为 `gly-hdl-loader` 的线程在 Electron 映射内发生同一偏移的 invalid-opcode trap。线程名、时间和偏移可用于识别同类事件。当前缺少符号化调用栈及明确的主进程退出状态，无法从这些记录判定具体调用者。

| 时间 | 冻结用例 | 最后可确认的业务位置 |
| --- | --- | --- |
| 17:15:33 | SSH 截图 s20-quick | 已取得窗口并设定视口，首次等待引擎就绪，尚未进入 SSH |
| 17:39:15 | 账本 L8 | 桌面首次等待引擎就绪，独立 Chromium 尚未启动 |
| 17:54:07 | 知识库 1280×800 / DPR 1.25 / dark 100% | 矩阵初始化首次等待引擎就绪 |
| 17:58:13 | 邮件 1280×800 / DPR 1.25 / light 100% | 同上 |
| 18:02:28 | 扩展与网关 820×600 / DPR 1 / light 200% | 同上 |

三项矩阵的指定主题、DPR 和字号均在第一次就绪检查之后设置。全量报告有 15 项意外失败，上表只解释有共同现场的 5 项。另有两条同线程名、不同信号的内核记录，时间落在通过的用例窗口内；仅按线程名统计会误判。

独立复跑用了原五个用例、单 worker，结果为 **5/5 通过，0 跳过，27.6 秒**。SSH、账本、知识库另有各 3/3 的定向复跑。原样本说明原生启动故障确实发生，后续样本说明相同业务路径也能成功。两批结果应分别保留。

## 启动路径与环境差异

- 主进程在 `apps/desktop/src/main/index.ts:342` 的 `whenReady` 中安装窗口外观及菜单，随后调用 `createWindow`。窗口使用仓库内的 `huhu-icon-512.png`、系统主题配色和 Linux 标题栏叠层；先隐藏，等 `ready-to-show` 后显示，并通过 `loadURL` 加载工作台。Linux 启动时清除应用菜单，原生弹出菜单由用户操作触发。GTK 警告写的是 *icon theme*，没有点名品牌 PNG。窗口的 `render-process-gone` 恢复页需要主进程存活。代码入口见 `index.ts:254`、`index.ts:323`、`window-chrome.ts` 和 `app-menu.ts`。[Electron 窗口生命周期](https://www.electronjs.org/docs/latest/api/browser-window)
- 原全量与独立复跑都经本批 `/tmp/huhu-seven-keyring`，使用临时 XDG runtime/config/data、独立 D-Bus、钥匙串和 Xvfb/X11。失败日志调用开发版 Electron 44.9.1，携带 Playwright 调试加载器。三个启动入口均显式传入关闭 Chromium 沙箱的测试参数，分别见 `tests/e2e/visual-audit.spec.ts:47`、`tests/e2e/workflows/ledger.spec.ts:62` 和 `tests/e2e/helpers/launch.ts:95`。该条件使已有的 5/5 不能替默认安全配置的发行物启动作证。
- 本机已安装 GTK 3.24.52、gdk-pixbuf 2.44.5、libglycin 与 glycin-loaders 2.1.1。GNOME 的发布记录表明这一代 gdk-pixbuf 在 Linux 默认使用 glycin 加载图像，发行版可选择构建选项。已下载的 Ubuntu 更新为 `2.1.5+ds-0ubuntu0.2`；随包变更记录涉及 JPEG 编辑等修订，没有指认本次 Electron 启动故障。现阶段只能把它列为独立环境比较项。[GNOME gdk-pixbuf 发布记录](https://github.com/GNOME/gdk-pixbuf/blob/master/NEWS)

## Lead 可执行的最小对照

1. **先测用户入口。** 使用冻结目录中已有可执行权限的 `desktop/HUHU-0.0.4-linux-x64.AppImage`，核对 `linux.sha256`。在原 Ubuntu 26.04.1 和已有、具备完整桌面会话的 Ubuntu 22.04 x64 环境，以普通用户从文件管理器直接打开同一份文件，沿用发行物及系统默认安全设置。两边使用相同内容的临时 Vault。README 的 Linux 用户入口见 `README.md:29`，CI 及发行矩阵见 `.github/workflows/ci.yml:17`、`.github/workflows/ci.yml:96`、`.github/workflows/release.yml:22`。22.04 桌面对照与 CI 采用相同发行版；CI 的显示及会话条件另行记录。
2. **按启动次数记录。** 可先各做 20 次独立冷启动进程，每次等上一个进程正常退出，再打开同一制品。判据为窗口可交互、测试 Vault 达到“引擎就绪”、打开一个模块并正常退出。记录每次开始时间、宿主和会话类型、制品摘要、进程与窗口结果，保留所有尝试。出现早退时对照本次 stderr 与同秒内核记录。若系统默认策略阻止程序启动，记录该前置阻塞并与 GTK 早退分开。小样本零失败只报告为该组合的观测结果。
3. **按结果收窄。** 若 26.04.1 默认桌面也出现同一信号，可在已具备发行版更新的独立 26.04 镜像中，用相同制品、会话和 Vault 再比较，同时记录 GTK、gdk-pixbuf、libglycin、loaders 的版本与其他镜像差异。若默认桌面正常而验收环境仍失败，则在同一机器、同一制品及默认安全设置下，将普通桌面与原生 X11/Xvfb 临时桌面会话作对照，先判断会话因素；开发运行器和产品制品继续分项。两条路径都可以使用现成环境，无需安装已下载的包。
4. **有产品侧复现才考虑改动。** 若普通用户入口重现，先将故障时点与主进程创建窗口、首次显示和引擎就绪对应。只有获得指向 Huhu 自有窗口图标初始化的证据，才值得单独对照品牌 PNG 的交付方式，例如同一已验证图片以 Electron 原生图像对象传给窗口，保持品牌图标及正常窗口行为。若调用只涉及 GTK 系统主题图标，则优先保留 Electron/发行版版本对照，现有证据不足以把品牌图标变更列为修复。

## 原件与未运行项

原件根目录为 `/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/`。

- `frozen-ccb57c2cbac41c29e41dbaa386468dbf2969d40a/` 中的 `journeys.json`、`e2e.log`（1474、1623、1677、1732、1923 行）、各失败的 `e2e-results/`、`artifact-commands`、`linux.sha256` 和 `appimage-native.log`。前三份内核摘录为 `s20-quick-kernel.log`、`ledger-l8-kernel.log`、`notes-matrix-native-kernel.log`。后两项可在本机已有内核日志中按上表时间复核，查询为 `journalctl -k --since '2026-12-11 17:58:00' --until '2026-12-11 18:02:35' -g gly-hdl-loader`。
- `diagnose-ccb57c2cb/native-selected/{selected.json,tests.txt,run.log,report.json}` 对应 5/5，`diagnose-ccb57c2cb/{s20-quick,ledger-l8,notes-matrix}/run.log` 对应三个各 3/3 的复跑。选取条件见 `diagnose-ccb57c2cb/classify-native.py`。更新来源与变更记录见 `diagnose-ccb57c2cb/ubuntu-glycin/apt-download.log` 和其下的 `root/usr/share/doc/glycin-loaders/changelog.Debian.gz`。
- **本票未运行**应用、E2E、单测、发行物或系统库对照。默认安全配置下的 26.04.1 与 22.04 冷启动结果、更新镜像的影响、具体图标及原生调用栈均待取证。未编写测试，未修改或安装系统软件。

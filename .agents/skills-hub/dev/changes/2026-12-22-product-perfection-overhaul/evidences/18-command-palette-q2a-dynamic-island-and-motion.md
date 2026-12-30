# A18 · 18 命令面板 Q2-A、通知灵动岛手势修正与 12 类裁剪微动效及 Wave 3 视觉实机复核 · 验证进展（未签收）

## 2026-12-30 01:40 · 顾问复核：E3 INP 瓶颈与剩余收口清单

核对本票当前唯一未勾项（12 类减动 + E3 对比 + Wave 3 Linux 真实桌面并排原型核对），关键定位如下：

1. **桌面 E3 INP（96–112 ms vs ≤ 35 ms）的头号瓶颈**：
   - `e13-422`/`e13-447`/`e13-464` 多轮正式采样均显示，桌面端 **6/6 轮最慢交互全部落在 `open-editor`**（点击事件同步处理 ~24 ms，加上首次挂载 Tiptap/ProseMirror 阻塞到下一帧提交达 96–112 ms）。
   - **更优解法**：点击文件树节点打开笔记时采用 `startTransition` 或两帧挂载（第 1 帧仅同步提交行选中态、标签切换与轻量占位/标题，第 2 帧再挂载 ProseMirror 编辑器实例），可把 `open-editor` 的 Event Timing INP 压低至 35 ms 以内；同时逐一排查 `palette-open`（33–51 ms）、`island-open`（34–71 ms）与 `menu-dispatch-open-dialog`（39–53 ms）的首帧同步布局/重排，使单项首次反馈收敛至 ≤ 16 ms。
2. **A13/E3 桌面常驻内存口径**：
   - Engine 单进程仅 ~197–210 MiB（远低于 600 MiB），当前 750–920 MiB 读数源于 Electron 多进程 `WorkingSetSize` 简单相加重复计入共享 DLL 页；后续 E3 终评应并列报告去重私有工作集（`PrivateWorkingSet` / `PrivatePageCount`）与原始相加口径。
3. **剩余未验清单**：12 类裁剪原语全员在系统/手动降动效下的完整矩阵核对、E3 完整 6 态空闲与交互终评、以及最终在 Linux 真实桌面按固定指纹 `32a9bf4d` 逐页并排截图核对。

## 2026-12-29 21:50 · 看板与目录单卡边光

Windows x64 D 盘独立桌面，`d87e2a6e8dc89a5d4e8cfcc4d55b23dec51e9cf3` 加 5 个文件，合并 `178a8a487be7ab0d0c09b60f0eb94b8536dd07cc`。按原票只为精细且可悬停的指针点亮一张卡。固定渐变在独立遮罩内平移，移入间隙熄灭。触摸、拖动、滚动、窗口与可视视口变化、编辑、强制色和减少动效均不保留旧坐标。

- `w796a-red`，旧产品预期 1 张，实际 2 张。`w796b-card` 触屏通过，结束编辑后悬停 1 败。`w796c-diag` 再现，最后一次指针移动后 0.6 ms 出现滚动，按设计清除了坐标。调整测试，完成滚动后再实测指针，按 `elementFromPoint` 确认卡片身份，单列主动滚动清除断言。
- `q796b` 沿用相同 4 个生产文件。逐文件 `node node_modules/vitest/vitest.mjs run <文件> --maxWorkers=1`，样式顺序 8、看板目录 11、排序 5、工作稿 13，37 过、0 败、0 跳过。`pnpm build` 和 `pnpm check:ok-css` 通过。`q796d` 对最终测试和生产差异检查格式、lint、规模、根 TypeScript，通过。`w796d-card` 2/2。
- `q796m` 预演树规模、样式与目录单测 19/19。`w796m-card` 执行 `pnpm e2e tests/e2e/workflows/u03-home.spec.ts --workers=1`，5 过、0 败、0 跳过、0 重试。包括快捷新建、取消、保存、编辑、触屏与单卡。JSON SHA-256 `09e7507ff9188bf7fbd62d9da8725ca64d43bd92917efd981058a0849140f396`。

`w796e-trace` 使用 U03 测试库和 `traceUxMotion` 在 1440 × 900 连续扫过两张卡，各发出 144 次鼠标移动，145 次帧回调，133 次命中，0 次同时亮两张。用渲染主线程相邻帧标记和首尾边界切片，分别合并脚本、预绘制与绘制、样式与布局的重叠区间，单位 ms。前置 31 个帧间隔中位数 16.6 和 16.7，约 60 Hz。单轮诊断不代表物理屏幕刷新率，不推断 120 Hz 或整轮 INP。

| 场景 | 脚本 p95 | 含预绘制的绘制 p95 | 样式与布局 p95 | 三类并集 p95 / 峰值 | Layout 次数 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 看板 | 0.886 | 1.532 | 0.202 | 2.357 / 14.161 | 0 |
| 目录 | 0.993 | 2.025 | 0.581 | 2.970 / 3.398 | 0 |

看板、目录原始跟踪 SHA-256 分别为 `2d30ec9e624332d1a291d22e5c97a8dc3a1dbff5f242fbb89c027682e14d6621`、`dfce40297ae9081c36b10c5e744b981d2d6b0238b35d59b27b6a239800dc066a`。保留本轮光效。完整 E3、120 Hz 和 Linux 桌面对照仍待验。

## 2026-12-29 21:33 · 邮件同步的计时、状态和窄屏回读

`903eaf6f96b7848cbf0e55bcf4bd4ee08191ed4a`。Windows x64 D 盘独立桌面，以 `5b2cf0d8a39f362486b25504bc256bb100d3781f` 加 11 个文件差异核对，最终格式化字节与提交一致。

- `w790-sync` 0 过 1 败。真实目录同步按钮从 74 增至 95 像素，收窄视口后 12 秒仍在转。改用固定图标位和账号共同的计时，避免换栏重挂重置。
- `q790d-red` 隐藏后再打开 1 败、7 未选。`w790d-red` 1 败，停转后没有可见进度。保留当前引擎每轮同步期限，按计划开始时间扣除已用时间，隐藏、减动和超过十秒时停转，保留忙态、静态文字和禁用。
- `q790f-red` 8 过 2 败。同账号下一轮不能继承旧期限，首次同步没有快照也不能同时显示等待。已覆盖首次等待、活动、历史、读取失败和两次计划的切换。
- `q790f` 按文件运行 `node node_modules/vitest/vitest.mjs run plugins/mail/test/<文件> --maxWorkers=1`，`motion-adoption.test.tsx` 10/10，`mail-module-architecture.test.ts` 2/2。格式、lint、源码规模、邮件和根 TypeScript、`pnpm build` 通过。
- `w790f-mail`，`pnpm e2e tests/e2e/workflows/mail-ux10.spec.ts --workers=1` 2 过、0 败、0 跳过、0 重试。实测 1,440 和 820 像素宽度，按 Enter 同步后在请求尚未返回时核对动画启动、停转、按钮宽度、文字、禁用及请求计数，再放行本机测试邮箱响应。另验高级设置与失败发送保留输入。JSON SHA-256 `5028b9bf8b43a6d2101ef76e6e8b6d09da0f5542df3526244208f04840e012a3`。按钮拦截只证明本次界面操作发出一次，不推断其他调用方的去重行为。

## 2026-12-29 21:04 · SSH 搜索在途隔离与分层退出

Windows x64，D 盘独立桌面。`q781-s0`、`q781-s1` 首次分别 3 败和 1 败，`w781-ssh` 2 败。第一次修正后 `q782-s0` 与 `q782-s1` 39/39，`w782-ssh` 2/2。独立审查指出旧面板取消会打断同一文件会话的新搜索，按钮按 Escape 先触发外层快捷键。

首轮实现重放新增反例。`q787-old0` 共享文件会话误取消，`q787-old1` 缺失搜索标识仍受理，`q787-old2` 9 败 1 过，`q787-old4` 终端按钮未拦住退出。`q787-old3` 外部调用 2 过。`w787-oldssh` 1 过 2 败，最大化终端“下一处”按 Escape 未清词，同一连接两次请求均无搜索编号。

`7fcd3fe37` 由 `b933a4e0a` 加 16 份受测文件合入 `aa2b01d7c`，两基线只差交付记录。每次搜索必须有新 UUID。工作台按文件会话与请求标识取消，外部调用同时复核主体、原连接和意图。迟到取消不拦住已释放槽位的下一次查询。首份目录未确认时禁止提交。焦点在表单内的按钮或开关时也先清词，关闭后才回焦。

- `pnpm exec vitest run <文件> --maxWorkers=1`，`q788-suite0` 至 `q788-suite5` 依次核对 `plugins/ssh/test/` 中的 `sftp.test.ts` 15、`workbench-baseline.test.ts` 7、`public-resources.engine.test.ts` 筛 `binds byte transfers to owned SFTP sessions` 2、`files-panel.test.tsx` 31、`files-panel-owner.test.ts` 1，以及 `packages/ui/test/terminal-view.test.tsx` 14。`q788-exposure` 在 `domain-exposure.engine.test.ts` 筛 `SSH Vault settings are individually authorized` 2。共 72 过、64 未选。`q788m-suite0` 与 `q788m-suite3` 在合并差异重跑 46/46。
- `pnpm e2e tests/e2e/workflows/ssh-workspaces.spec.ts -g '一个连接切换三种视图|H6.1 附属文件|A06 live SSH' --workers=1`，`w788-ssh` 和 `w788m-ssh` 各 3/3，均无重试。覆盖最大化、文件抽屉、回环 SFTP 两次搜索、新旧取消回执、改词重搜与独立双栏。报告摘要依次 `37781424f3936032eac72877eb6d57291b871ad38b5e8cf0b5dcab1ba72ed18d`、`0e8eabefeaacf34e288c9e24bc8ab386c78551283ffbad9535e0e4811289c6aa`。选词走合成键盘事件，真实输入法待验。
- 格式、lint、规模、UI 与 SSH 及根测试类型、`pnpm build` 和样式冲突检查通过。仍需邮件同步计时、单卡命中、E3、视觉与统一候选复核。

## 2026-12-29 20:22 · 复制反馈、提交宽度与勾选中断

`a42bf225b9728f0062ad91d327258c1405cd32d4`。基线 `0e39033ea394c810bf7bf786148ddb4c85757855`，Windows x64 独立桌面 D 盘。在本地先加用例后改产品，按 9 个文件的启动与结束 SHA-256 核对最终差异。

- `q779-tasks` 1 败 3 未选，切回标准时任务再次出现。`q779-refresh` 1 败 7 未选，隐藏页仍在转。先清除勾选标记，独立五秒撤销队列不变。刷新行在页面不可见、减动或当前图标等待达到十秒时保持静态忙态。
- `w779-motion` 两端各败一次。手动减动下复制仍指定 `opacity, translate`，重建按钮仍为 `hu-spinner-pulse`。改为默认静止，只在两种减动均关闭时开启动画。Web 通过模拟剪贴板写入合成资料库标识，暂停真实勾号过渡，再启用系统减动，断言无剩余动画。未操作系统剪贴板。
- `w779-mail` 一败。1,440 × 900，发件从 74 像素变到 95 像素。保存和发件使用现有按钮图标槽。挂起 `mail.outbox.submit`，核实原宽度、禁止重复提交、拒绝后输入保留，随后以本机回环邮箱复核失败收件人。送达须以投递结果为准。

`q780` 逐文件 `node node_modules/vitest/vitest.mjs run <文件> --maxWorkers=1`，任务卡片 4、邮件动效 8、动效变量 2、控件回执 14、附件和投递结果 18。46 过 0 败 0 跳过。格式、TS/TSX lint、规模、tasks、mail 和根测试类型、`pnpm build`、`pnpm check:ok-css` 通过。`pnpm e2e tests/e2e/workflows/<文件> --workers=1`，`ux-motion-foundation.spec.ts` 3/3，`mail-ux10.spec.ts` 2/2。JSON SHA-256 分别为 `961752eae8dbe831bce20a69bc252824968c59610a08ba1485b0306be0ba75ef`、`0f2701e1a406b50a648efe14281d2fa298933bd241a388aa06a9ab00b0f65be8`。

独立审查另查到同一目录同步还会驱动目录按钮及账号行，切换抽屉布局后图标可能重新计时。需用同步生命周期统一限制，另验窄屏、发送回焦、草稿回执、搜索和单卡聚光。十二类动效、E3 和原型复核仍未整体通过。

## 2026-12-29 · UX12 四个窗口同次整组回读

`e502fb93cf1da230a355a751852358f05613da04`，Windows x64 D 盘干净验收树，独立桌面。`w777-ux12`，`HUHU_UX_WALK=1`，`pnpm e2e tests/e2e/workflows/ux-module-inputs.spec.ts --forbid-only --workers=1 --reporter=list,json --trace off`。共 407.6 秒。整组入口 1 项和四种窗口各 10 项，合计 41 过、0 败、0 超时、0 跳过、0 重试。`w616-ux12` 的 30 过 2 败 9 跳和后续单跑均保留。

版本流程各例总时长为 `electron-1280` 15,570 ms、`web-820` 16,686 ms、`h5-320` 16,614 ms、`h5-390` 16,711 ms，包含导航与回读。390 像素用例本轮随整组通过。日志 SHA-256 `82d4d3bf782a9897894a54301fa1aef6c274617493b367a855df88ffdec50215`，JSON SHA-256 `2539fe7912f140fe6ddfec2bbfda5fff5009fbdc91e3d23739da94d0f346bfcf`。覆盖这个提交的输入走查，不替代三份 Change 的统一候选和性能验收。

## 2026-12-29 · F22 面板键盘回归

`24ad070ab`。使用 `bdc312bea` 受测产品，差异仅有整合记录与 `workbench-baseline.spec.ts`。Windows x64 D 盘独立桌面，`HUHU_U0_DESKTOP_APP` 指向本检出，`pnpm e2e tests/e2e/workflows/workbench-baseline.spec.ts -g F22 --workers=1`。`w747-red` 放开本机执行后，桌面和 Web 都在 Shift+Tab 期望回到背景按钮时失败。按 A18 的原生模态约定，`w748-f22` 核实关闭按钮和输入框的反向、正向循环，Esc 回焦，快速新建笔记不被覆盖，组合输入不执行命令，跳转后任务标签回焦，双宿主 1/1。保留 U0 构建目录要求，其余 Linux 专属用例未解禁。

`pnpm e2e tests/e2e/workflows/a18-command-palette.spec.ts --workers=1` 的桌面及 375px 触控 Web 2/2。两轮 0 失败、0 跳过。根测试类型与该文件格式、lint 通过。F22 报告 SHA-256 `1cf34eb3c45eff1ee7b4e6e7ac8f47cf77c573dddd60c38e8988c76bc5b051cd`。命令面板报告 `eebeb5f9a46ea4202f10fcd1cdbeffbfd3603f7693e3434d990000d81a262ad3`。未覆盖完整动效和 E3 性能门槛。

## 2026-12-29 · 41 个不同场景的回读

同一产品 `f1bb10b0f`，逐一按宿主和用例名匹配。`w616-ux12` 整组 30 过、2 败、9 跳过。`w617-ux12` 补过 5 项，`w618-ux12` 再补过 5 项。H5 390 的版本流程在 `w619-ux12` 等待变更列表失败，`w620-ux12` 原时限复验 1/1，详情及索引实读见 [B03](../../2026-12-22-git-graph-and-vault-files/evidences/03-working-tree.md)。共 41 个场景都有一次同版通过记录，不能计为单次整组通过。首败仍须纳入稳定性复查。交互动效分位和跨平台实机检查另验。

## 2026-12-29 · 手机 390 剩余六项复验

`f1bb10b0f`，Windows x64 独立桌面，同一套构建，另起合成库。`w618-ux12` 按 `-g "关键流程 h5-390 .*(mail|safe|homecli|ssh|automations|versioning)$"` 选中 `w617-ux12` 的两项失败和四项跳过。邮件、保险箱、HomeCLI、SSH、自动化通过，版本取消暂存未过。5 过、1 败、0 跳过。报告 SHA-256 `5892df4289db259b0b79a856800023f6a373b660467cef8e7fc88c12da738499`。各轮结果按宿主和用例名逐个对齐。此前 `w613-ux12` 的单独版本流程通过，不能据此抹去这次索引不一致。

## 2026-12-29 · 同版逐项复验 11 个未过或未执行场景

`f1bb10b0f`，相同脚本和独立桌面。`w617-ux12` 增加 `-g "关键流程 (web-820 .*homecli$|h5-390 )"`。逐项核对宿主和名称，恰好覆盖 `w616-ux12` 的两项失败和九项跳过。5 过、2 败、4 跳过。Web 820 HomeCLI、H5 390 首页、笔记、任务和账本通过。H5 390 邮箱保存后未见时间选择器。失败后重启宿主，在保险箱的 beforeAll 阶段 20 秒内仍未看到引擎就绪，未进入保险箱操作。剩余 HomeCLI、SSH、自动化和版本四项跳过。报告 SHA-256 `214d0c55c26f629380af92dfca24ee456af95379873607ba82c602f2fa2a6bc3`。

## 2026-12-29 · 同一构建下逐模块复验

`f1bb10b0f`。根构建、样式和独立 Web 构建通过后，干净 Windows x64 验收树，独立桌面、本机测试库。`w615-ux12` 在等待磁盘负载下降时没有启动 Playwright。`w616-ux12` 运行 `HUHU_UX_WALK=1` 的 `pnpm e2e tests/e2e/workflows/ux-module-inputs.spec.ts --forbid-only --workers=1 --reporter=list,json --trace off`。逐个对回 `w592-ux12` 的 41 个场景。无重试。不计为正式 E3 样本。

| 范围 | 通过 | 断言失败 | 超时 | 跳过 |
| --- | ---: | ---: | ---: | ---: |
| input | 1 | 0 | 0 | 0 |
| electron-1280 | 10 | 0 | 0 | 0 |
| web-820 | 9 | 1 | 0 | 0 |
| h5-320 | 10 | 0 | 0 | 0 |
| h5-390 | 0 | 1 | 0 | 9 |

第一项实际包含 4 种窗口 × 3 种输入（键盘、鼠标、触控）× 9 个模块。`inputs.jsonl` 回读 108 组完全匹配，每次页面宽度均等于可视宽度。输入记录 SHA-256 `040ce2c3330404c926eded1f6fd1285734cedcbc2373f86172808ab14ba6fff5`。本机原图 108 张。抽看桌面 1280 键盘版本页的文件历史与当前文件操作、Web 820 触控任务的分类和录入、H5 320 触控笔记抽屉及 H5 390 键盘 SSH 的焦点与新建入口。320 的文件资源管理器标题分两行，搜索、标签和底部操作仍在抽屉内。抽查不等于逐张签收或 Linux 实机并排验收。Playwright 报告 SHA-256 `708af5bf6b31046b8b7017470072f5934a1b01d3941ec1fb55545d5b5f2d6a39`。

整组 30 过、2 败、9 跳过。上轮的 18 个跳过项中 9 个已通过、9 个仍跳过。上轮 3 个失败项中 Web 820 的版本保存、H5 320 的首页均已通过。H5 390 在 beforeAll 的 20 秒内未见引擎就绪，首页未实际进入，此后的 9 条跳过。Web 820 的 HomeCLI 本次打开终端后 5 秒内没有读到测试进程的 `UX12_READY`，该项上轮可过。其余桌面、Web 820、H5 320 的版本流程均有唯一写入和库主回读。

## 2026-12-29 · UX12 触控、缩放与真实保存

`3387d8fc8` 上以 `HUHU_UX_WALK=1` 在 Windows 独立桌面、D 卷临时资料库执行 `pnpm e2e tests/e2e/workflows/ux-module-inputs.spec.ts --workers=1 --trace off`。`w592-ux12` 的 JSON SHA-256 为 `d00577fae2f48a0c0a3020eeaa9d14370762c884fdb62a68ff22e693cf6a01ac`。41 例中 20 过、3 败、18 跳过。108 个宿主、宽度、入口与输入方式组合均留有实测记录，文档水平溢出 0 个。此项不能替代后续业务操作。

- 桌面 1280 的十项业务走通。桌面与 Web 820 上 CrossfadeSwitch、SlideDrawer、MasterDetailPane 各有五次带内容的真实动效中断，缩放时均在 200 ms 的动画内约 150 ms 采到。没有调长动画。
- Web 820 走通首页及前八个业务模块。版本页的真实暂存、清空索引和选提交查看差异成功。保存命名版本后 5 秒内未出现选中行，保留现场，不重提写入。需要在检查点回执、查询刷新和当前选中项三个位置分别查证。
- H5 320 和 390 的两次独立宿主准备均未在 20 秒内到达引擎就绪，后续每组各 9 项跳过。需要复测真实首启和跳过项，不能按输入覆盖判通过。

## 2026-12-29 · 真实切换、缩放与追踪开销

`3d0d5ee79` 的 `w581-ux12` 中 Web 820 五次 Enter 送达时分别为 183.4、183.3、166.7、183.4、166.7 ms，均处于 200 ms 过渡内，焦点及选中一致。随后 1280 → 390 的 resize 在约 200.011 ms 才送达，未命中运行中的离场，失败。`w582-ux12` 单独跑版本历史、关闭 Playwright trace 录制，Web 820 的五次按键为 99.9–100.0 ms，resize 为 116.7 ms。触控 390 在进入中断步骤之前失败。未改变动画速度、观察阈值或发送事件方式。本次不能证明 INP 达标。

## 2026-12-29 · 连续按键落在动画之后

Windows 独立桌面 `928b027fa`，`w576-ux12` 的 Web 820 在 `interruptTabs` 第二次 Enter 处失败。第一次输入到达时为 133.39/200 ms，第二次观察动画已停，时间退到 0。Playwright 两个 press 起点相距约 254 ms，中间有读出、回收、选中断言、再次查找元素。失败早于后续的 resize。`w577-ux12` 原样单跑成功，五次均约 117/200 ms。`3d0d5ee79` 将连续采样保留在页面内，按次验证按键对应按钮既选中又有焦点，不重复观察同一动画。保留输入可信、内容非空、仍播放和 `95 ≤ time < duration` 条件。

`673bc5915` 在 E3 临时诊断驱动采集一次桌面整轮，16 个动作完成。打开笔记一次可信点击约 96 ms，开始处理前 9.4 ms、处理 20.9 ms、处理结束至 Event Timing 末端约 65.7 ms。首个可编辑正文反馈约 279 ms。主渲染线程首批 Paint 在点击处理开始后约 22 ms，未据此当成已经呈现。约 65 ms 处另有一次 31.8 ms 模块执行。未把单次跟踪计入 p95。

## 2026-12-29 · Windows 交互动效专项

`c9c7952d4`，Windows 独立桌面和 Web。`final488-e2e` 第 1401 项 `tests/e2e/motion-perf.spec.ts` 通过。图片往返、三标签切换、首页翻面与拖动、导航栏、通知岛共五条路径。每条 20 轮，各端各规模均完成 100/100，失败、跳过及超时均为 0。每条再核对系统降动效时的终态，20/20。表中两列最大值各自按五条路径取最大。

| 宿主 | 记录数 | 轮数 | 首反馈 p95 最大 ms | 慢帧占比最大 | 长任务数 |
| --- | ---: | ---: | ---: | ---: | ---: |
| electron | 3 | 100 | 50.3 | 0.16% | 0 |
| web | 3 | 100 | 50.4 | 0.00% | 0 |
| electron | 1000 | 100 | 49.9 | 0.16% | 0 |
| web | 1000 | 100 | 49.7 | 0.00% | 0 |

本项以首反馈 p95 不超过 100 ms、超过 33.4 ms 的帧少于 5%、超过 50 ms 的渲染长任务为零验收。单列的 GC 长任务也为零。此项未测 A01 的整轮 INP，也未覆盖手动降动效的全部原语。保留 E3 与原型核对要求。验收检出 `temp/skills-hub/dev/stage1-motion-perf/metrics.json` 的 SHA-256 为 `af0c0a66692fc6774c1197a005f427667b8e4e844f226755482306f5cead3b69`。

## 2026-12-28 · 已提交视图与首次可编辑

`a61ed78b0`。文件树重绘回归和最近一次挂起读取用例通过。下表是 Windows 本机 E3，组件提交次数减少没有使整轮 p95 达标。

独立桌面 Electron 和无头 Web，`node run.mjs --root <检出> --suite interactions --host <宿主> --case round --mode formal --runs 6 --power unknown --load busy --hz unknown`。L1，每端 6 轮、每轮 16 项全部成功。每轮 23 次可信输入，未丢样。无页面错误、清理错误或非回环请求。

整轮 INP，单位 ms。桌面 112, 96, 96, 96, 112, 80，p95 为 112。Web 64, 72, 56, 64, 64, 64，p95 为 72。均未达到 35 ms。桌面六轮最长事件都出现在打开笔记。单项首次反馈 p95 如下，最近秩，单位 ms。打开笔记统计至正文编辑器可编辑且显示正文，和整轮 INP 分列。

| 动作 | 桌面 | Web |
| --- | ---: | ---: |
| rail-expand | 21.2 | 15.8 |
| rail-collapse | 14.6 | 15.5 |
| switch-tasks | 21.3 | 23.1 |
| switch-settings | 20.0 | 26.4 |
| switch-home | 32.9 | 38.5 |
| palette-open | 51.6 | 42.7 |
| palette-search | 19.0 | 14.3 |
| palette-close | 16.6 | 17.1 |
| island-open | 37.3 | 68.5 |
| island-close | 10.5 | 17.6 |
| switch-notes | 14.8 | 18.4 |
| open-editor | 283.1 | 980.3 |
| menu-open | 31.4 | 36.9 |
| menu-dispatch-open-dialog | 39.4 | 50.5 |
| dialog-close | 12.2 | 14.4 |
| return-home | 19.8 | 29.4 |

本机 e13-464 的 interactions-round-l1 原始结果 SHA-256。桌面 `e24412c87eb9194e6dff6994e490968c3f6ae96d2f878bd420396e1b8528a8e8`，Web `a4c771394e52ceeba81d73f922fdaf01bd7dca4498c1b5a0cf8ebcce78f9ac11`。

## 2026-12-28 · 文件树菜单与已提交视图一致

`4f109b945`。动作回调变化不再让整个树重新提交。改为向当前树显式传菜单，去掉全局动作注册。只有视图提交才替换视图中的回调与路径判断。打开菜单时固定其有效性判断，收藏文字可变，结构变化后拒绝把旧动作交给同名新文件。仍授权的过期点击会提示重新打开菜单，旧会话失权后不向新会话投递。

Windows `b1c376ea1` 加测试增量。u461-red-tree 41 过、12 失败，u461-red-filetree 19 过、2 失败。旧实现缺少菜单快照接口，另有回调变化引起无关提交的反例。修改后单文件 Vitest 依次核对 resource-tree-events 53/53、notes-module-complete-owners 14/14、note-editor-menu-render 8/8、编辑器 file-tree-feedback 21/21。覆盖挂起的过滤或收藏、失权再授权、复制前后路径复核、目录事件、同名替换、已开菜单的 Enter 与重新打开。上游来源与类型核验见 [A14](14-single-graph-dual-entry-and-lazy-chunks.md)。这些用例未测首帧或 INP。

## 2026-12-28 · 真实编辑器和整轮交互

`878dec91a`，Windows x64 独立桌面与无头浏览器。`node run.mjs --root <检出> --suite interactions --host <宿主> --case round --mode formal --runs 6 --power unknown --load busy --hz unknown`，L1。桌面首批 e13-446 第一轮在 interaction-setup 准备阶段超时，该轮 16 个动作未运行。后 5 轮 80 个动作成功，INP 依次为 112, 96, 80, 96, 96 ms。六轮不齐，不取该批分位。

同提交、同驱动、原时限重新独立启动桌面六轮。e13-447 桌面和 e13-446 Web 分别 96/96 个动作通过，无失败、超时、跳过、页面异常、清理错误或非回环请求。每轮 23 次可信输入，0 丢样。INP 以 ms 计，保留原次序，分位取升序第 ceil(p × n) 项。

| 宿主 | 六轮 INP | p50 | p95 |
| --- | --- | ---: | ---: |
| 桌面 | 80, 80, 96, 80, 80, 96 | 80 | 96 |
| Web | 64, 56, 64, 56, 64, 48 | 56 | 64 |

各动作首次反馈 p95（ms）与整轮 INP 分列。首帧渲染定向改动未消除打开编辑器等动作的开销。两宿主 INP 均超 35 ms，多项反馈超 16 ms。真实界面分项、空闲及 Linux 截图仍分别核验。

| 动作 | 桌面 | Web |
| --- | ---: | ---: |
| rail-expand | 20.8 | 22.1 |
| rail-collapse | 15.2 | 15.3 |
| switch-tasks | 18.7 | 28.3 |
| switch-settings | 21.6 | 31.3 |
| switch-home | 31.9 | 35.5 |
| palette-open | 36.0 | 41.6 |
| palette-search | 10.8 | 11.8 |
| palette-close | 17.1 | 16.2 |
| island-open | 44.0 | 80.1 |
| island-close | 14.5 | 14.1 |
| switch-notes | 14.2 | 17.0 |
| open-editor | 266.6 | 812.4 |
| menu-open | 38.7 | 40.4 |
| menu-dispatch-open-dialog | 43.6 | 51.2 |
| dialog-close | 10.1 | 11.8 |
| return-home | 17.8 | 34.9 |

原始结果在本机 e13-w27/results，各批次 result.json 摘要如下。

- e13-446-desktop-interactions-round-l1 的 SHA-256 为 `242fd24d2250513432c15616873a8798634fb7ff32e427b3510a29917ed1e1c4`。
- e13-447-desktop-interactions-round-l1 的 SHA-256 为 `22aaa7e0b882ad10ed3bfa7e8879264629ce7544bd2250a8398bec0b1dfa1abc`。
- e13-446-web-interactions-round-l1 的 SHA-256 为 `b727fb87e2a301b9d220799a00d72b158fc194924598ab304962dbe516edb96a`。

## 2026-12-28 · 双端六轮完成与命令面板回读

`5e9ab9a83714a2cab8985d7018a8073eb5966dae`，Windows x64 独立桌面和无头浏览器。`pnpm e2e tests/e2e/workflows/a18-command-palette.spec.ts --workers=1`，桌面和 375 px 触控 Web 都完成真实标签、最近访问和待办定位，无跳过或重试。

| 批次 | 通过 | 失败 | 超时 | JSON 的 SHA-256 |
| --- | ---: | ---: | ---: | --- |
| w422-palette | 2 | 0 | 0 | `08b92700dbb41bd8c63e08b4dcfd7b0ce80a84a57fe09ed383688ddfc55fa973` |

E13 的 L1 正式 interactions / round，各宿主独立启动 6 轮，供电和刷新率未知，系统忙。各 96 过、0 败、0 超时、0 跳过，每轮 23 次可信输入，无丢样、页面异常、外网请求或清理错误。每项首次反馈以 ms 计，6 个样本的 p95 取最大值。上轮桌面第 6 轮准备超时本次未复现。

| 动作 | 桌面反馈 p95 | Web 反馈 p95 |
| --- | ---: | ---: |
| rail-expand | 21.2 | 15.2 |
| rail-collapse | 14.3 | 16.7 |
| switch-tasks | 22.5 | 22.6 |
| switch-settings | 22.4 | 18.3 |
| switch-home | 26.4 | 34.7 |
| palette-open | 33.7 | 29.9 |
| palette-search | 13.3 | 13.0 |
| palette-close | 16.6 | 14.9 |
| island-open | 34.8 | 71.9 |
| island-close | 28.8 | 13.7 |
| switch-notes | 14.5 | 15.0 |
| open-editor | 248.0 | 531.5 |
| menu-open | 20.9 | 22.8 |
| menu-dispatch-open-dialog | 43.5 | 34.9 |
| dialog-close | 9.4 | 13.9 |
| return-home | 24.8 | 19.8 |

- e13-422-desktop-interactions-round-l1，六轮 INP 96、80、80、96、80、96 ms，报告 SHA-256 `a982bd5698682463460eb4717774fe5d3ec7f40b1ba07faef832ea7125708251`。
- e13-422-web-interactions-round-l1，六轮 INP 40、48、40、40、56、48 ms，报告 SHA-256 `45113c9528f267197b24792b843aa5cdf42266cd6baea54988784c0649daf72d`。

桌面每轮最长事件均在打开编辑器，整轮 INP p95 为 96 ms。Web 最长事件分布在返回首页 2 轮、菜单打开对话框 1 轮、命令面板 2 轮、打开编辑器 1 轮，INP p95 为 56 ms。两端均超过 35 ms，多项首次反馈超过 16 ms。尚缺同候选六态空闲和完整视觉验收。

## 2026-12-28 · 扩展命令消失后的键盘定位

`297d488e1`。选中最后一条扩展命令后停用该扩展，界面已将选中行限制到还在显示的最后一项。向上键曾从失效的原下标计算，再次停在“邮件”。现从可见下标上移到“工作台”，活动项、读屏指向和 Enter 提示一致。

Windows x64 独立桌面，`720f96686` 加本次差异。`node node_modules/vitest/vitest.mjs run packages/workbench/test/command-palette-search.test.tsx --maxWorkers=1`。u417-pal-red 先筛选“扩展命令等待”，1 败、25 未选。u420-palette 全文件 26 过、0 败、0 跳过。客户端相关的 25 个文件定向格式与静态检查退出码均为 0。

## 2026-12-28 · 同构建六轮命令与导航

Windows x64，`b8359cfe240e3b187da552f3faedbae6ab313356`，桌面独立、Web 无头。e13-w27，`interactions`、`round`、L1，各 6 轮，设备刷新率与供电未知，系统繁忙。每个成功轮 16 个动作，23 次可信输入，均无丢样、页面异常和非回环请求。单位 ms。

| 动作 | 桌面成功 5 轮的最大值 | Web 6 轮 p95 |
| --- | ---: | ---: |
| rail-expand | 20.3 | 16.1 |
| rail-collapse | 14.1 | 14.8 |
| switch-tasks | 16.7 | 22.7 |
| switch-settings | 18.0 | 17.0 |
| switch-home | 22.6 | 33.1 |
| palette-open | 33.5 | 30.8 |
| palette-search | 13.4 | 13.8 |
| palette-close | 13.9 | 16.0 |
| island-open | 28.3 | 77.6 |
| island-close | 15.4 | 15.2 |
| switch-notes | 13.5 | 16.4 |
| open-editor | 236.1 | 764.8 |
| menu-open | 27.9 | 24.5 |
| menu-dispatch-open-dialog | 46.5 | 32.0 |
| dialog-close | 12.6 | 10.1 |
| return-home | 18.0 | 20.3 |

桌面 5 过、0 败、1 超时。第 6 轮停在 `interaction-setup`，连清理共 159588.5 ms，尚未进入动作序列，16 项缺前置。其余 80 项成功。5 个 INP 分别 80、96、80、96、80，最慢输入都在打开编辑器。未形成完整桌面 p95。Web 6 过、0 败、0 超时，共 96 个动作，INP 为 40、40、40、40、40、48，p95 为 48，超过 35。最长交互有 4 轮落在打开命令面板、2 轮落在切回首页。多项首次反馈超过 16。编辑器须正文匹配且可编辑才计时结束，不能把骨架出现算作命中。仪器观察口径与单次按键到 DOM 的 E2 分列。

- e13-413-desktop-interactions-round-l1 `2b05fbb22142011828cbeef1863c3588c24f3aee74007eadca0a4e2791b9a1fd`
- e13-413-web-interactions-round-l1 `b973de6213596fb6830f2bdc16da0dae36006486389d5fc21b525c71034ac978`

## 2026-12-28 · 两端首次反馈

Windows 独立桌面 `aadc16aa4`，E3 interactions、round，L1，每端 1 轮。桌面及独立 Web 各 16/16 成功，可信输入各 23 次，无丢样。计时从该项输入到驱动确认的反馈，单位 ms。

| 操作 | 桌面 | Web |
| --- | ---: | ---: |
| rail-expand | 11.6 | 14.6 |
| rail-collapse | 11.2 | 14.6 |
| switch-tasks | 18.3 | 18.2 |
| switch-settings | 22.5 | 17.0 |
| switch-home | 63.6 | 31.1 |
| palette-open | 36.8 | 32.3 |
| palette-search | 13.6 | 12.9 |
| palette-close | 5.7 | 10.8 |
| island-open | 30.5 | 61.6 |
| island-close | 11.0 | 13.3 |
| switch-notes | 17.7 | 14.8 |
| open-editor | 262.4 | 732.0 |
| menu-open | 30.2 | 20.2 |
| menu-dispatch-open-dialog | 35.4 | 53.0 |
| dialog-close | 10.1 | 17.1 |
| return-home | 21.7 | 24.2 |

整轮 INP 分别为 112 和 64 ms，均超过 35 ms，未形成跨轮 p95。桌面最长事件来自打开编辑器，事件处理为 24.1 ms。Web 最长事件来自菜单进入对话框，处理为 46.3 ms。两者的触发到可见反馈与 Event Timing 不能混用。独立桌面、未清系统缓存，负载共享，电源与刷新率未知。两份 result.json 的 SHA-256 如下。

- desktop `7c9f38a6e48d8213094f5c54970574a94153f47f7c15f92984610dadede6ad5f`
- web `fad0e833f136cb279ecd115616d98b51ef8955694595070eff523a8cb27135dd`

## 2026-12-28 · 空扩展命令与选择保持

独立审查指出插件无命令时，空响应也会使面板再次排序。首个夹具未启用 demo 插件，未实际调用提供方。启用后 u331-palette-red 复现多调用一次 rankItems。修复 `b5b0397ed` 使无结果的响应清空旧扩展项，初始空列表不再触发多余排序。有结果及重输查询仍按原逻辑更新。Windows 工作树对应差异，格式和 lint 通过，逐文件 Vitest 运行 command-palette-search.test.tsx 26/26 通过，无跳过。实机交互预算另验。

## 2026-12-28 · 首页返回与正文首次交互

回读 `5185096e6` 的 interactions 单轮。open-editor 的桌面和 Web 点击处理分别用时 23.8、27.9 ms，事件时长 96、40 ms。304.3、416.6 ms 则包含等待真实文档可编辑及正文出现的时间。不能由事件时长推出数据层时差。恢复首页的点击处理分别为 18.3、29.3 ms。

Windows 主检出 `d8fa61d70` 叠加 dashboard-session 差异。新用例复现无草稿、无写入、无阶段时一次清空也会发布新快照。保留访问代次复核和访问重置，只在编辑状态双方都为空时保持快照引用。逐文件执行 Vitest，dashboard-session 2/2、dashboard-draft 13/13。已打开但未改动的草稿仍可关闭，旧代次不能确认写入，暂停核对时不能被重置。未由通知数推断 INP。

## 2026-12-28 · 两端输入样本

Windows 独立桌面 `5185096e6`，E1–E3 交互脚本桌面与 Web 分别一轮，均 16/16 成功，可信输入各 23 次。反馈超过 16 ms 的分别为 8 项和 10 项。编辑器首开 304.3 与 416.6 ms，菜单转对话框 37.5 与 31.4 ms。该轮 INP 96 与 48 ms，超过 35 ms。记录原始单轮，不能当作 p95。

## 2026-12-28 · 图片返回后切页

首败在小资料库 Web 预热阶段。图片详情已返回目录，同路径重订阅再次打开图片，遮住切页入口。`d52def818` 保留当前查看器意图。Windows 独立桌面，干净检出 `f1f3213a43d676204f2933f6568cd5ced279e18b`。用 Playwright 单 worker 运行 `tests/e2e/motion-perf.spec.ts` 的 mo11，1/1 通过，失败、跳过及超时均为 0。每组含五条旅程各 20 次，表中两项取该组五条旅程各自指标的最大值。60 Hz，慢帧界线 33.4 ms。

| 资料库记录数 | 宿主 | 次数 | 首反馈 P95 上界 ms | 慢帧占比上界 | 总帧数 | 长任务数 |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 3 | Electron | 100 | 50.3 | 0% | 3434 | 0 |
| 3 | Web | 100 | 50.6 | 0% | 3443 | 0 |
| 1000 | Electron | 100 | 49.8 | 0% | 3433 | 0 |
| 1000 | Web | 100 | 49.7 | 0.1613% | 3439 | 0 |

这是 mo11 的 100 ms、5% 和零长任务门槛。原票 E3 的 INP、空闲资源、完整波次及跨宿主视觉核对继续单列。

原票：[同名任务](../tasks/18-command-palette-q2a-dynamic-island-and-motion.md)。

## 对象、范围与结论（历史冻结，不是最终交付）
- 历史实际验证对象：[f542 原源](https://github.com/NAMEWTA/huhu/commit/f542d45abaeb841534f616477c29c57863d7afee)，树 b690f79159814b741abc3f073c3fa6f392d8cd60。本报告只描述真实取得的受限范围或缺口；**本票未整体验收**，不是 A24、main 推送或发布回执。
- 下一冻结对象：[5ebc 候选](https://github.com/NAMEWTA/huhu/commit/5ebc8c50607fd9fdb75e03ff228a1d50f9712ed8)，树 ec3dd3c2d7b25b2f9f569b384818638ea6441c73。后续新增分支在此的祖先关系仅证明合入；本文未取得此SHA下一轮官方终态，不把 f542 的回执套给它。
- 原39票矩阵 f017accd2d12dbe210552377aa1c625097774428 的历史状态：implementation incomplete（非当前已通过）。原要求：四前缀CommandPalette，通知抽屉真实手势、减少动效12类、E3。
- 当前具体收口：f542 含实际动态岛顶层把手实现，#483 两个原选择 Grip 单测通过，只说明54px把手、实际胶囊边界；其余原型视觉/菜单/焦点/宿主与E3不签。新菜单 dialog 叶见后续5ebc祖先。

## 实际来源与分支边界
- 实际本机 remote-tracking fix/a18-island-handle-and-origin-20261225 → [7ea8d639f024b8ac2bee7c3bb7dc46bb88207eac](https://github.com/NAMEWTA/huhu/commit/7ea8d639f024b8ac2bee7c3bb7dc46bb88207eac)；tree 5adc60cabe22798d513149577340330ed39b7a5c；Git原始父链顺序 786ca3fb78b6d896b6bfad941f4728aa1c050ddd；f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [786ca3fb78b6](https://github.com/NAMEWTA/huhu/commit/786ca3fb78b6d896b6bfad941f4728aa1c050ddd) 的普通测试登记：packages/ui/test/slide-drawer.test.tsx；登记不代表执行。
- 实际本机 remote-tracking fix/a18-menu-dialog-dispatch-20261225 → [482d294c559abac364b8a6398883b223d47e2ef3](https://github.com/NAMEWTA/huhu/commit/482d294c559abac364b8a6398883b223d47e2ef3)；tree 0e366df98946be93adf0fce45532834fa5d419ff；Git原始父链顺序 a0a52eea445a15b802e59823b6a918aad5ec1e82；非 f542 祖先，5ebc 祖先。仅来源身份，不是独立远端或验收证明。
  - 叶/直接前置提交 [a0a52eea445a](https://github.com/NAMEWTA/huhu/commit/a0a52eea445a15b802e59823b6a918aad5ec1e82) 的普通测试登记：packages/ui/test/anchored-popover.test.tsx, packages/ui/test/dialog-motion.test.tsx；登记不代表执行。

## 已执行与未执行的真实入口
- [官方 Linux #483](https://github.com/NAMEWTA/huhu/actions/runs/51720414022)，QA 526486dd5745cb92e7d181973c7b38085b427cd8，真产品 f542，官方 incomplete，原件 SHA256 d15b6da2ecc35f58d3183fd08853a2c730bbb8708137b6015bc9c3f232a43b9d。下列真实 scoped 记录不等价整票：
  - unit-drawer-grip：passed；total=2，passed=2，failed=0，skippedOrOther=0；packages/ui/test/slide-drawer.test.tsx（源码 SHA256 109dd58973e03bdd5ad88f13f725e6446686f841454db48a89410b5857f50cb2）；另 19 个原登记未选中/未执行。

## 后续真实验收与限制
- 原入口索引（历史矩阵 f017accd2d12，必须按当前源确认）：packages/workbench/test/command-palette-search.test.tsx；现有motion-perf及原通知/command普通入口。
- 原后续缺口（历史记录，不替代已知新事实）：先补入口与真实交互，之后单次 E3；与B08工具栏共享。
- 结构报告、分支祖先、[skip ci]、单次旧宿/普通单测 scoped pass 均不代替全部原验收。须同一新候选真实覆盖原成功、失败、退出、权限/副作用及资源限制，才可逐票签；此处不写总 Change 根 evidence.md、不宣称 main 或发布完成。

## 2026-12-27 · Windows 进程恢复、来源和界面复验

`0690ece67` 真实交互 7/7，含桌面和触控 Web 的命令定位、通知手势与刷新、减动设置和任务提示。见主题、弹层和动效 10 文件合计 234/234。

## 2026-12-27 · 11:07 原生标题栏、崩溃恢复和检索停放

命令与通知检索 24、快捷键 2、通知意图 3 项通过。比对双端 375px 实机与桌面和本轮通知及降动效 4 项。E3 单轮 88/40 ms 仍超过原目标。

## 2026-12-27 · 11:31 计划导航、文档时间线与双仓库回程

四前缀、输入法、旧响应和撤权由面板定向覆盖。另核对双端实际输入、IME 与焦点、邮件输入与离开后让位。保留动效与性能独立结论。

## 2026-12-27 · 18:09 · 末行提醒、编辑器回焦和批注路由

b8f099d28 经 5c00656c8 合入。连接、路径和会话代次隔离回调，菜单与弹窗改用已提交的动作，保留原文、撤权、选区和端口。旧实现中菜单切到弹窗再关闭，子树渲染四次，挂起草稿也会拿到新回调。单测与构建10/10。Windows 首轮实机文件树八组通过，三条笔记旅程两过一败。新建后可编辑的正文未获焦点。独立审查还发现重命名挂起时旧批注提前指向新文件。回归与焦点时序保留了两类反例。

双端固定轮次与d3ba3add8探针摘要相同。Windows 独立桌面，忙机，电源和刷新率未知。桌面和 Web 每端一轮、16 步、23 次可信输入，全成功。首次反馈超过 16 ms 的步骤分别有 11 和 7 个，打开编辑器分别 296.6 和 383.6 ms，菜单转弹窗 34.9 和 32.6 ms。单轮 INP 为 96 和 40 ms，均超过 35 ms。样本不能证明提速或整轮 p95 达标，后续修复未计入这次测量。

三次请求均早于原生弹窗解除模态，早了 90、108 和 55 ms。44a06c05a 经 bee0697fb 合入，等 open 移除并确认正文获得焦点。新建操作检查实际表单关闭，保留正文焦点断言。10 项通过，行数 859 超过 856。981d7e0bc 经 b21f263db 合入，批注、页面和文档列表使用同一批已提交路径和保存回调。单测 7 过 1 败，挂起期路径已正确，测试尚未等到 React 恢复新稿。6f7bd658f 经 ccebc2cfd 合入，等待渲染及恢复，聚焦和取消观察放入现有新建操作模块。18 项、行数、类型与双构建通过。Windows 独立桌面新建、撤销、菜单、批注、只读、切库等 10/10。原时序复测3/3，均在解除模态后请求正文焦点。

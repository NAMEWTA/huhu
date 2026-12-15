# V01 · Web 1280 动效与收件箱选择

[原票](../tasks/01-web.md) · [判据](../spec.md) · [同窗复核](02-traces.md)

## 2026-12-13 改前现场

主检出 `429675fd3cbb01436078e01055377609d304f8d3`。最早需比较的本轮失败来自 `temp/dev/2026-12-10-seven-release/frozen-6b67391ec0b2f0e5eae0bcd9c9f880b23fbcb10d/`。保留原始目录。对其中的命令、状态、逐动作表、负载和各轮日志、指标建立了 33 条 SHA-256 记录，见本机 `temp/dev/2026-12-13-seven-integrated-verification/tasks/01-web/original-6b67391ec/sha256`。用 `sha256sum -c` 复查。产品、脚本和用例差异保存在 `temp/dev/2026-12-13-program-system-alignment/integration/start-429675fd3/prechange.diff`。其中涉及行分组、收件和任务详情控件，需重测。

- 首轮 60 Hz 的 Web 1280 共 22 行主题与动作汇总。浅色收件缩窄 14.2%，暗色三次关闭分别 22%、22%、30%，暗色收件缩窄 21.4%。首轮非 GC 长任务共 6 次，分布在浅色收件 1、暗色打开 0 和 1 分别 1 和 3、暗色关闭 1 共 1。数据来自 `motion-actions.tsv`，慢帧比例保留一位小数。
- `artifact-status.tsv` 中 quiet5、stable5、steady5、normal5 四次独立重测均退出 1。steady5 在 [预选断言](../../../../../../../../tests/e2e/helpers/ux-motion-journeys.ts#L479)期望“UX12 收件 0”，14 次读取仍为“UX12 收件 1”。这发生于分栏预选后、获取项目 1 点击坐标之前。该轮不能替代完整测量。仅凭标题不能判断事件实际命中或提交顺序。

尚未核实新构建的完整行为、帧预算及产品原因。原始样本不计入本候选验收。

## 2026-12-13 改前产品复测

按原票命令，使用 P01 同一构建、隔离 Secret Service 和 Xvfb，以有头独立 Chromium 运行 `UX12 Web 1280`。本机 `temp/dev/2026-12-13-seven-integrated-verification/tasks/01-web/web-429675fd3/` 的 run.log 记录失败 1/1。暗色 inbox-open-while-resizing 窗内及含边界两项均为 9.8901%，不满足严格小于 5% 的要求。预选和缩窄标题本次未报错。任务详情首轮最差动作本次未触发失败，不能据此消除旧问题。保留 metrics 下两主题的原件，待核完整试次、长任务与跨界帧。

[V02 复算原件](02-traces.md)里 quiet5、stable5、normal5 各 22 组，分别 6、3、7 组预算失败，均退出 1。steady5 缺完整测量，`steady5.err` 与预选断言对应，退出 1，未拼接补齐。开工版 `start.json` 有 22 组共 440 条样本，0 组缺失。各组反馈与显式呈现 P95 的最大值分别为 48.9、78.122 ms。GC 与非 GC 长任务均为 0。暗色收件缩窄仍超限，20 次均无跨输入慢帧。

## 2026-12-13 选择诊断

[诊断入口及历史时间线](../../../../../../tools/herdr-core/2026-12-13-alignment/t2s3/report01.md)记录 steady5 的 pointerdown、pointerup 与 click 同一节点，节点 ID 无法直接映射记录，之前一次 scrollend 的容器不明。尚无法确认是否被行内滑动保护拦截。

恢复 `429675fd3` 制品并核对散列后，在 `selection-a/` 串行运行 `pnpm e2e tests/e2e/workflows/inbox-selection-resize.spec.ts -g 'V01 Web 1280' --workers=1 --retries=0`，1/1 通过。原件 `results/*/inbox-selection.jsonl` 共 45 条。两主题各预热 1 次、正式 20 次，核对双向切换、活动层与选中 ID、键盘焦点、路由、缩至 390 和恢复，以及桌面读回和持久版本。未复现旧标题失败。该轮包含探针，不能用于慢帧预算。

`464da142e` 在小于 820px 的阅读布局中跳过被完全遮住且无焦点的虚拟行，保留拖动、回弹及进退场。`master-1` 单测 22/22，`inbox-1` 17/17，`build-464da142e` 成功，`selection-464da` 双主题诊断 1/1 通过，含缩窄后 Escape 返回原按钮并再次点开。此轮未集成 U02 外壳。

### Windows 12 月 14 日

主检出 0fcd5f466 的基线构建通过，Electron 44.9.1，Chromium 152.0.7977.167。安装、构建和日志在 `temp/skills-hub/dev/2026-12-13-program-system-alignment/integration/windows-1214/` 的 electron-install、playwright-install、baseline-build 和 baseline-build-host。以下原件在本票 tasks/01-web 的临时目录。

win-0fcd5f4 首次 UX12 Web 1280 在启动 Host 前因 settings-unavailable 失败，未取得帧率。win-host-red 在空 Vault 初次读配置时复现。Windows 的 path.relative 返回反斜杠，Vault 路径守卫只接收正斜杠。39247e266 在运行目录调用方转换分隔符，保留目录、根绑定与权限校验。win-host-r1 在 packages/kernel/test/public-host-config.test.ts 通过 12 项，Unix 目录权限一项跳过。重建通过，win-39247e2 重新按原命令启动 60 Hz 前台 Chromium 采样。

win-39247e2 已完整测到明暗各四组，每个任务动作 20 次。失败原件 metrics/、run.log、results/、summarize.cjs 和 summary.csv 均保留。浅色任务关闭 0–2 各 3/40、2/40、5/40，暗色各 1/40、2/40、0/41。严格 <5% 未过的是浅色三组和暗色第 2 组。含跨边界统计相同，各组非 GC 长任务均为 0，收件宽度打断两次选择没有报错。浅色关闭平均每次 2 个 Layout，合计用时 12.81、12.36、15.06 ms，首次打开平均 4.92 ms。首个关闭样本在 click 内 6.925 ms 的 Layout 后，又在 click 外执行 4.551 ms Layout。同一帧涉及详情移除与列表恢复宽度，尚待对照实验。Electron 与 Playwright Web 具体版本见原件，主检出尚无 U05 与外壳的新改动。

### Windows 关闭焦点试验

核对 win-39247e2 里浅色关闭的第一个 trace，详情有焦点的控件随分隔条卸载，列表扩展前后均发生布局。试验在宽屏卸载前先把焦点交还列表，下一帧只在原目标失效等情况下重新定位。保留最近邻和移动可见区域的逻辑。工作台 05-tasks/win-focus 在 bdffb2fb4e8fd6966de5d393f6ccc3cc2ff7d69b 加试验改动下命中宽屏关闭和窄容器返回两项，均通过，81 项未选。实际帧率等待复测。

### Windows 焦点调整后首次试验

620535ef8 构建。原件 tasks/01-web/win-focus-620535e 搜索时新旧层均含“任务 998”，准备阶段即失败。按现有活动层及 search / next 页确认后，win-focus-r2-620535e 在首次点开任务时未观察到终态。保留最后帧 last.jpg，标题已出现，尚不能确认两个编辑器。补上仅超时读取的状态记录。win-focus-diag-620535e 浅色任务三个开启动作慢帧率 1.92%、1.56%、1.73%，关闭 2.5%、0%、2.5%，关闭逐次平均布局 7.24、7.28、8.34 ms，六动作均无非 GC 长任务。退出等待 Electron close 超过 30 秒，没生成账本和暗色完整样本，整轮失败。另保留旅程原异常并等到账本导航就绪再选入口，继续核实。未以单主题、单次数据宣告达标。

### Windows 60 Hz · 任务详情

win-focus-b846a12 的 light-task-detail-filmstrip 中，标题反馈 39 ms，超时仍缺两个大模块下载完成事件。4d272f79478d16db0296b1aab830f57bfabcf4d0 的 win-preload-4d272f794 构建成功，首次标题反馈 47 ms，2,228,258 B 资源在输入后 3821 ms 才完成，随后 154 ms 主线程任务，4 s 时编辑器组合选择器未成立。P06 试验无获益，撤销预载。下一步单独测量 Playwright 留存 trace 对同源下载的影响，保留 Chromium 原始 trace 和逐帧证据，时间、样本、可信输入和可写终态不变。

### Windows 主进程与 Engine 分离诊断

更正上一轮的跟踪假设。该 spec 已设 trace off，win-cdp-4b4d3be4c 属于同配置复现，富文本完成约 3956 ms，仍超时。win-host-5fb5fc24d 的临时诊断见 source.ts 和 metrics/host.cpuprofile，Electron 主进程 6673 ms 中约 6549 ms 空闲。win-engine-5fb5fc24d 在一次性开发构建启动文件临时加入本地 CPU 采样，见 probe.js、cpu-01 至 18、engine-before.js。结束后恢复且核对构建文件 SHA256 一致。cpu-05 的 29132 ms 中约 9274 ms 在 vault.indexSnapshot handler 的 allowPath，19073 ms 在两层结果投影的 allowPath。06–08 也有相同调用链。含路径解析、实时读取和普通文档 YAML 判断。保留各层授权与实时核查。

该次浅色任务详情 6 组样本的慢帧 0–0.21%，非 GC 长任务均 0。此为插桩定位，不能判通过。metrics.runtime.journeyFailure 记录流水入口和收起导航同时可见造成双匹配，关闭另报 30 s 超时。采样结束后测试 Chromium 已退出，隔离 Electron 窗口仍在，关闭该实例后完成收集，见 stop.txt。

### Windows 首开复测

5b41be61a 的 win-refs-5b41be61a 浅色六组慢帧 0、非 GC 长任务 0。进入账本后 30 s 内未出现 1000 笔，现场为正在读取资金账户。原始 light-task-detail.trace.json 中 112 次 POST 有 108 次 ResourceFinish 标记失败，另一次未结束。待核对请求名、取消和排队。

## 引擎排队复核 · 交回待验

[原票](../tasks/01-web.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1dg/report04.md)

2026-12-14。已核对派遣与回执。顾问回执只读，优先验证在途索引读取是否随详情卸载重复发起。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

## 引用索引在途复用 · 交回待验

[原票](../tasks/01-web.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1dh/report05.md)

2026-12-14。已核对派遣、提交范围和 git show --check。f03707e9ce88bb11a8ef441281565c8faba48f90 将引用读取延至编辑器就绪，同工作台保留在途请求，撤权、换连接及关闭时失效。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

### 引用定向复核

merge-wiki9 树 db748067e1d3936c6dac84b5d82dd8a6af117db6，task-references 5/5，tasks-module 84/84，tasks tsc 退出 0。包含取消、跨连接及同库隔离、查询移除和权限失效。尚需实际计时。

### Windows 真实全程，过预算

产品 f321d8e06，构建和用例采集时已提交文档 c0b47056c。tasks/01-web/win-refs-r2-f321d8e06，UX12 Web 1280，60 Hz，headed，单 worker 零重试。trace 由采样器保留，明暗两主题任务首次编辑、账本、收件宽度打断均跑到末尾，动效断言失败。

任务浅色开启慢帧约 1.54、1.54、1.94%，关闭 20、17.5、22.5%。深色开启约 1.48、1.82、4.10%，关闭 35、30、22.5%。收件改宽为 14.15%、15.24%。账本取消 6.82%、8.18%，暗色打开 7.14%。暗色账本打开和收件改宽各有 4、3 个非 GC 长任务。浅色 close-0 第 11 次输入跨界 38.41 ms，输入后约 21.5 ms 开始根布局，耗时 11.32 ms。尚未证明根因。原预算保留，不能将此前诊断浅色和本轮暗色拼接。

### H5 390 同次构建

win-h5-f321d8e06，c0b47056c，Windows 有头 Chromium 158，390×844、DPR 2、粗指针、触控、无悬停、完整动效、单 worker 零重试，1/1。明暗两主题共 16 组，收件详情打开和返回各三行、账本弹窗打开及取消。浅色慢帧均 0，深色第三次返回 0.562%，账本打开 0.697%，其余为 0。非 GC 长任务均 0。H5 仿真结果单列。

## 已展开菜单与撤权 · 交回待验

[原票](../tasks/01-web.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1dp/report01.md)

2026-12-14。已核对派遣、提交范围和 git show --check。5d97039e4285784cddc31c0a27a8e4cd112f06f9 更新已打开的 @ 菜单，并在选择前再核候选。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

### 已展开菜单及宽屏复测

merge-wiki10b，独立检出树 5ad98851393a26b0cd81c3d042c1e1dff17d3b8d。9 个文件格式通过，task-references 5/5，compact-agent-highlight 3/3，Editor（含 vendor、host 类型）与 Tasks 类型通过，编辑器 harness 构建通过。真实 Electron 的 sp6.spec.ts 紧凑编辑器用例 1/1，首次索引到达无需改输入，撤权后清空菜单，旧行不能插入，当前候选仍能插入。

win-quiet-ff0e2da7b 只代表另一次同条件采样，期间有代码编辑。任务开关各组慢帧在 0–2.5%，所有组非 GC 长任务 0。浅色账本打开 5.018%、取消 6.787%，深色取消 5.455%，收件打断两主题分别 11.11%、12.62%，均未达标。浅色账本取消样本 1 关窗时 UpdateLayoutTree 涉及 1184 个元素，25.7 ms，随后另 823 个元素 9.5 ms。收件样本 1 改宽后的整页布局 819/819 个对象 18.1 ms，紧接另一次 13.3 ms。

fcc486a8f 收窄表格虚拟窗口、推迟窄屏被遮列表的排版。shared-layout 10/10。win-ui-fcc486a8f 在任务 998 查询仍显示加载中时 5 秒超时，尚无动效样本。win-table-fcc486a8f 表格 199/200/201 在 60 秒超时，未得页面快照。期间 D 盘持续繁忙，不能归因于单一改动。

### fcc486a8f 同版再次执行

win-ui-r2-fcc486a8f，明暗真实路径均结束。账本弹窗开启、取消慢帧分别为 1.80/1.82% 和 3.23/3.14%，均过门槛。收件宽度打断 6.25%、7.21%，浅色有一次脚本或渲染长任务，仍失败。深色任务关闭第三行 5%，等于上限仍失败。win-table-r2-fcc486a8f 暴露混合指针行高冲突，见 [U01](../../feature_2026-12-12-workbench-ui-ux/evidences/01-controls.md)。

### Windows 任务冷开与静态脚本

win-ui-0adf9d232 的浅色收件改宽 3.65%，关闭任务 5%、10%、10%。暗色预热 task-detail-open-0 有标题反馈但未可编辑。filmstrip 的 rich-CU6Ce9FY.js 资源未命中缓存，2,176,517 字节耗时 3820 ms。1ef7293d5 只对 Vite 带 8 字符哈希的公开 JS 和 CSS 的 200 响应设置私有长缓存。入口仍明确 no-store。主树 integration/windows-1214/cache-red 原缺头失败，cache-green 1/1，包含 GET、HEAD、无哈希与 404。

### Windows 1ef7293d5 全路径

原件 win-cache-1ef7293d5/metrics/web-1280-1797254504782-32356。独立有头 Chromium，60 Hz 两主题，任务、收件、账本各千条，Playwright 零重试 1/1。22 组 440 条，全组明示呈现及有界帧观察各 20/20，最大业务反馈 P95 33.50 ms，呈现 P95 48.636 ms。含边界最高慢帧占比 1.4852%，非 GC 长任务 0。暗色预热 rich 脚本 ResourceFinish 编码传输 0，解码 2,176,517 字节。不能据单轮把所有差异归功于缓存。

win-select-1ef7293d5 用同一构建单跑 inbox-selection-resize，1/1。预选 0、切 1、100 ms 后缩窄、逆向切换与内容断言通过。此前的首轮、各次加载与动态超标仍保留。

### H5 复验

同 1ef7293d5 构建，win-cache-h5-1ef7293d5，1/1。两主题 16 组 320 次，最大业务反馈 P95 50.40 ms，最大呈现 P95 65.362 ms，有界帧窗口各 20/20，含边界慢帧率最高 0.561%。

### 7ea92b923 · Windows 60 Hz 最终主组

原件在联合目录 `freeze-7ea92b923/23-motion`。build-info 的 commit 与实测 SHA 7ea92b923acc4dd895a240937350f053749bccd3 一致。按用户要求切换测试宿主到单独的非输入 Win32 桌面，不切换实际用户桌面。以桌面名称保护启动，运行中按测试进程抽样确认窗口只在指定桌面。1920×1080，60 Hz，单 worker，retries 为 0，关闭 Playwright 外层 trace，采样器保留自身 CDP trace、filmstrip、停顿及边界。结果只代表该控制环境。命令、运行时版本、fixtures、各次轨迹和聚合值见 argv、display、metrics/*/metrics.json。8 项全部通过，21.3 分钟。各动作各主题均 20 次。下表时间为各组 P95 最大值，毫秒，含边界慢帧为组内最高百分比。

| 路径 | 组 | 样本 | 反馈 | 呈现 | Event Timing | 含边界慢帧 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Electron 任务详情 | 12 | 240 | 22.9 | 40.255 | 40.179 | 0.216% |
| 账本 | 16 | 320 | 42.2 | 64.056 | 63.398 | 0.198% |
| 完成任务 | 2 | 40 | 19.8 | 31.719 | 31.679 | 0 |
| 命令与抽屉 | 8 | 160 | 34.2 | 48.302 | 31.835 | 0 |
| 100 ms 逆向 | 4 | 80 | 34 | 48.698 | 32.098 | 0 |
| 减少动效 | 4 | 80 | 34 | 48.692 | 31.938 | 0 |
| 独立 Web 1280 | 22 | 440 | 33.7 | 48.549 | 46.516 | 0.227% |
| H5 390 | 16 | 320 | 50.9 | 65.465 | 48.786 | 0.279% |

五秒后退场另有明暗各 20 个窗口，191 / 192 帧，时长 P95 为 169.831 / 172.302 ms，慢帧、超界间隙与长任务均为 0。未测 120 Hz 或真实手机。

24-motion-extra 3/3 通过。三模块交叉渐变打断 40 次、账本真实拖拽 40 次、图片头图滚动 80 次，反馈 / 呈现 P95 最高分别为 15.3 / 31.441、33.5 / 48.223、35.4 / 65.443 ms。滚动未计为点击 Event Timing。两套合计 92 组 1,840 次，1,840 个有界窗口，GC 与非 GC 长任务均为 0。窗口内慢帧率和含边界比率在汇总表精度下一致。P06 另在 25-p06 的两种视口核实回环首次访问、编辑、保存与回访，2/2。

# UX12 动效改动前的任务详情基线

桌面开发构建 `f6c41e2213d5184ffde6c3c3710c52e98e49eabc`，测量代码 `bc1883294873e423c934466a774f6988a1b3b0d3`。临时 Vault 的 Tasks、Inbox、Ledger 服务各读回 1,000 条记录。Linux Electron 窗口为 1280×800，在 Apple 浅色和深色下各预热一次，再取前三条任务逐条打开和关闭，各测 20 次。渲染器在空闲前台采样为 59.88Hz（中位帧间隔 16.7ms）。

| 主题 | 打开前三行的首个可见反馈 P95（ms） | 关闭对应详情的 P95（ms） |
| --- | --- | --- |
| Apple 浅色 | 369、370、364 | 344、335、332 |
| Apple 深色 | 424、430、438 | 407、395、409 |

6 组操作在两套主题下均超出 100ms。这里的时刻来自可信指针输入和渲染器首次观察到的可见业务状态。旧探针在输入后的第一帧才开始统计帧间隔，所以本轮的慢帧比例不足以作验收结论。后续使用 `3acfbbbc` 对相同轨迹重算，240 个窗口均关联到了 Chromium 的呈现事件。12 组输入到呈现的 P95 为 349.192–454.651ms，修正帧边界后，打开详情的慢帧比例为 100%，关闭详情约为 48.8%–52.5%。本轮未采到 120Hz。[复算结果](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux12-before-f6c41e22/trace-reanalysis.json)

浅色首行打开时，20 次输入到状态稳定的窗口内，主渲染线程的样式树更新耗时中位数为 220ms，Layout 为 22ms。基线列表挂载了 1,000 个任务行。UX06 和 UI03 可在同条件测量列表渲染与详情切换。随后在同一桌面进程对首行做了 A/B/A 诊断，每种条件预热一次再取四组。为离屏行启用浏览器布局延迟后，打开从 353–412ms 降至 117–127ms，关闭从 314–337ms 降至 88–91ms。移除实验样式后打开回到 343–354ms，关闭回到 302–309ms。这是临时样式实验；发行门槛仍按 UX12 的完整协议复验。[A/B/A 脚本](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-row-layout-probe.spec.ts) · [数据](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-row-probe.log)

[夹具与操作](../../../../../../../../tests/e2e/workflows/ux-motion-budget.spec.ts) · [运行日志](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux12-before-theme.log) · [指标及每个窗口的轨迹索引](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux12-before-f6c41e22/electron-baseline-1796897754444-366740/metrics.json)

## 首次离屏布局调整后的同口径复测

桌面构建 `a113f68f`，同样的 1,000 × 3 夹具、两种主题和 240 次实际输入。240 个输入窗口均取得相邻渲染帧，236 个取得可关联的显式呈现事件。下表的呈现 P95 仅取各组可关联样本。

| 主题及动作 | 呈现样本 | 呈现 P95（ms） | 业务反馈 P95（ms） | 超过 33.4ms 的帧间隔 |
| --- | ---: | ---: | ---: | ---: |
| light / task-detail-open-0 | 19/20 | 561.1 | 457.1 | 100.0% |
| light / task-detail-close-0 | 18/20 | 467.5 | 286.3 | 56.1% |
| light / task-detail-open-1 | 20/20 | 651.8 | 576.1 | 100.0% |
| light / task-detail-close-1 | 20/20 | 500.7 | 407.8 | 59.5% |
| light / task-detail-open-2 | 19/20 | 879.4 | 533.5 | 100.0% |
| light / task-detail-close-2 | 20/20 | 415.6 | 339.9 | 58.5% |
| dark / task-detail-open-0 | 20/20 | 204.6 | 184.5 | 97.6% |
| dark / task-detail-close-0 | 20/20 | 145.9 | 123.9 | 50.0% |
| dark / task-detail-open-1 | 20/20 | 196.7 | 178.6 | 100.0% |
| dark / task-detail-close-1 | 20/20 | 151.9 | 126.4 | 48.8% |
| dark / task-detail-open-2 | 20/20 | 199.6 | 182.3 | 100.0% |
| dark / task-detail-close-2 | 20/20 | 148.6 | 122.9 | 50.0% |

两种主题均未达到预算。采样结束后，专用 Electron 出现「无法确认退出」原生对话框。Lead 核对隔离 X 显示器与所属进程后结束该测试实例，保留全部原始轨迹与指标。后续复验从 `app.quit()` 请求正常退出并等候回执。[指标及原始轨迹索引](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-list-a113-metrics/electron-baseline-1796899921485-488673/metrics.json) · [本轮日志](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-list-a113-perf.log)

## 按行隔离详情选择后的复测

`ae21e4b3` 包含行渲染优化 `657bcbfb`。原 240 次可信输入全部关联到显式呈现。浅色/深色打开的 P95 为 120.4、127.0、123.4 ms / 117.6、124.4、142.4 ms，关闭为 95.8、89.0、93.1 ms / 88.7、85.2、82.2 ms。关闭已低于 100 ms，打开仍超标。各组慢帧 50–70%，存在非 GC 长任务。测试请求应用正常退出并完成清理。[每次采样及原始轨迹索引](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-rows-memo-metrics/electron-baseline-1796900738603-505468/metrics.json) · [预算判定](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-rows-memo-perf.log)

同一制品单跑千行长列表，三种密度下的真实滚动、Tab 越过首屏、尾项详情返回焦点、批选行位置均通过。该用例采集 Chromium 可访问性树；真实读屏器未在该运行中使用。[Linux Electron 旅程](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-long-list.log)

## 分栏宽度与账本改前样本

稳定继承宽度的 `a106b206` 让 240 次输入全部观测到显式呈现。两主题打开详情的 P95 为 100.086–112.232ms，关闭为 70.590–95.714ms，仍有 50–58% 的慢帧和主线程长任务。将布局延迟上移至整行的 `f3332c28` 未见进一步改善，经 `9b399004` 撤下。在该整行实验制品上，三密度键盘和滚动回归通过。[宽度样本](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-width-metrics/electron-baseline-1796901074591-513484/metrics.json) · [整行样本](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-row-shell-metrics/electron-baseline-1796901345237-518898/metrics.json) · [整行键盘与滚动](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-row-shell-keys.log)

账本在 UX10 开工前用相同的三类千条夹具和 20 次协议采样。浅/深色弹窗及筛选浮层的实际窗口均无慢帧。流水图表下钻打开慢帧为 7.5% / 7.1%，关闭为 48.8% / 50%。这四组没有非 GC 长任务。各组成功关联的呈现数见指标文件。[账本原始指标](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ledger-before-ux10-metrics/electron-ledger-1796901238954-516702/metrics.json)

开发候选 `2cfe2d39` 的千条任务列表共取得 240/240 个 Chromium 实际呈现样本。浅色打开 P95 为 122.525–158.589ms，深色为 110.307–119.890ms；两主题慢帧占比 48.78%–65%。将评论编辑器延迟到可见时初始化仍未达到预算，已交回 Tasks 实施者。[候选采样](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-detail-2cfe-metrics/electron-baseline-1796902126917-534642/metrics.json)

生产开发制品 `78866761` 在 Apple 浅深两种主题、每个动作 20 次的同协议下，打开三条任务详情的实际呈现 P95 为 88.109–96.661ms，关闭为 60.074–65.717ms，240 次全部匹配显式呈现。12 组慢帧比例均为 50%，开与关分别记录 120 项和 1 项非 GC 长任务。[对照指标](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/wave5-ux12-control-metrics/electron-baseline-1796903270849-568979/metrics.json)

独立窗口化实验 `1329d504` 在三种密度下实际完成滚轮、跨首屏键盘焦点及批选。相同的 240 次操作中，打开 120/120、关闭 118/120 匹配显式呈现。打开 P95 为 77.264–85.683ms，关闭为 53.099–62.007ms。12 组仍各有 50% 慢帧，非 GC 长任务仍为开 120、关 1。实验保留于本地分支，生产继续使用完整行列表。AX 节点检查仅覆盖 Chromium 可访问性树。[实验指标](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/next-window-metrics/electron-baseline-1796903784377-576166/metrics.json) · [三密度旅程与预算结果](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/next-window.log)

## 虚拟 120Hz 前台采样与独立交互

`6658fd8d` 使用隔离的 Mutter 1920×1080@120 虚拟输出。探针先观测到原生窗口隐藏时 500ms 内无渲染帧，显示窗口后实测中位节拍 8.3ms。Huhu Apple 浅深色各完成 120 次可信输入，两主题中位节拍均为 8.3ms，240 次全部匹配 Chromium 显式呈现。打开详情的呈现 P95 为 91.039–97.656ms，关闭为 67.033–69.043ms。超过 8.3ms 的帧占各组 90–100%，打开共 120 个非 GC 长任务，关闭共 3 个。本项是 Linux 虚拟显示输出采样。[显示模式](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/virtual120-shown-display.txt) · [窗口与节拍](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/virtual120-visibility.log) · [两主题原始指标](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/virtual120-shown-metrics/electron-baseline-1796905911911-636026/metrics.json)

`59aa55fe` 的账本卡片拖拽以真实指针重排，浅深色各 20 次，实际呈现分别匹配 19/20 与 20/20，P95 分别为 19.525ms 与 19.893ms，长任务为零。三模块在两次切换中途继续响应输入，浅深各 20/20 次匹配实际呈现，慢帧分别为 11.15% 与 10.80%，非 GC 长任务分别为 4 与 9，未达预算。[拖拽样本](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux12-extra-desktop-metrics/electron-sortable-1796905681490-626729/metrics.json) · [连续切换样本](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux12-extra-desktop-metrics/electron-module-interruption-1796905614135-625150/metrics.json)

## 长列表分组与原生键盘复核

`a74be033` 将长组的原生任务行分批保留。两轮各取 240 次打开与关闭，均 240/240 匹配显式呈现。构建 `760caa60` 打开 P95 为 74.525–81.145ms，关闭为 48.216–54.640ms。构建 `204f6755` 打开为 75.246–80.760ms，关闭为 50.608–55.315ms。每轮打开的 120 个窗口均有非 GC 长任务，关闭为零。慢帧比例仍超过 5%。原生三密度滚动、Tab 与 Shift+Tab 跨首屏、回焦、批选和 AX 节点验证通过。[首次实测](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/grouped-rows-metrics/electron-baseline-1796906691082-654913/metrics.json) · [重复实测](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/grouped-repeat-metrics/electron-baseline-1796906989436-664546/metrics.json) · [键盘与列表](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/grouped-rows.log)

`1d9732ce` 另复用原列表快照和焦点节点。233/240 个输入关联到显式呈现。打开 P95 为 69.467–77.433ms，关闭为 47.038–49.854ms，打开各组仍有 16–20 个非 GC 长任务。该次三密度交互再次通过。[实际呈现与缺失样本](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-return-snapshot-metrics/electron-baseline-1796907657375-685119/metrics.json) · [交互结果](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-return-snapshot.log)

知识库图片头图在浅深色下分别用实际滚轮折叠与恢复，各动作 20 次，共 80 次。首个业务反馈 rAF P95 为 33.5–33.8ms，慢帧和非 GC 长任务均为零。滚轮窗口按实际业务帧计算。[图片头图指标](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux12-image-retry-metrics/electron-image-header-1796906119111-640189/metrics.json)

构建 `ead3e4c0` 将选择变化的重算限制在旧、新选中行所在批次。浅深色共 240/240 次匹配呈现，打开 P95 为 66.32–73.40ms，关闭为 45.58–50.87ms。慢帧比例为 25–35%，共 67 个打开长任务，关闭长任务为零。三密度列表交互通过，性能门槛仍未通过。[同轴采样](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/next-row-select-metrics/electron-baseline-1796909113364-735863/metrics.json) · [验收与长列表结果](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/next-row-select.log)

构建 `1f8305bf` 将正文编辑器的命令端口改为稳定引用。浅色 120/120、深色 113/120 次操作关联到显式呈现。观测到的开详情 P95 为 66.842–72.984ms，关详情为 45.763–52.738ms，慢帧比例 28.75–45%，打开有 76 个非 GC 长任务。三密度交互通过。[原采样](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-editor-ref-metrics/electron-baseline-1796909801720-761970/metrics.json) · [预算与三密度](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/task-editor-ref.log)

构建 `3047d0ae` 的浅深色任务完成预览各 20/20 次呈现，P95 为 25.385/25.832ms，5 秒撤销与离场完成。命令面板打开 P95 为 19.122/18.973ms，抽屉中途反向为 20.684/20.638ms，均各 20/20。上述六组慢帧和非 GC 长任务均为零。[任务完成](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui07-shell-motion-metrics/electron-task-completion-1796910193869-771966/metrics.json) · [面板与抽屉](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui07-shell-motion-metrics/electron-shell-1796910627958-771966/metrics.json) · [桌面日志](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ui07-shell-motion.log)

## 12 月 10 日详情样式诊断

保持千行真实 DOM，依次采原实现、稳定根节点兄弟元素的诊断版、恢复原实现。打开中位数分别为 68.5、76.9、74.9 ms，关闭为 33.4、31.8、31.2 ms。该修改未改善打开耗时，保留现有实现。此轮为定位实验，正式性能预算仍待通过。[三轮原始窗口](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/detail-tooltip-probe/test.log)。

## 12 月 10 日集成复验

以同一 1,000 行夹具实测在主从两列增加 CSS containment。三组各去掉一次预热后采 9 次打开/关闭，前后分栏尺寸一致。开详情延迟中位约 91、86、71ms，关闭约 37、38、35ms。还原原实现后更快，未采用该改动。正式慢帧与长任务门槛仍待通过。[同一进程 A/B/A 原始值](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/detail-layout-contain/test.log)

## 编辑器样式表生命周期对照

千行生产夹具在同一进程分别采用原行为、保留同一份 Tiptap 默认样式表、恢复原行为，各采 9 组。打开中位数依次为 75.0、63.7、70.9 ms，关闭为 31.2、27.0、31.1 ms。DOM 观察记录了原行为在编辑器最后卸载时删除样式、首次挂载时再添加，中央一轮仅添加一次。该实验验证了重复样式更新的成本，正式门槛仍以 240 个窗口的采样为准。[原始窗口与 DOM 观察](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/editor-stylesheet-lifetime/test.log)

## 保留编辑器样式表后的完整采样

开发构建 `8213f4cf3` 采集原千条夹具的 240 个窗口。打开有 118/120 个显式呈现，分组 P95 为 63.29–69.89 ms，非 GC 长任务由前次 76 个降至 18 个，慢帧率仍为 38.75%–47.5%。关闭有 117/120 个显式呈现，分组 P95 为 39.77–46.68 ms，非 GC 长任务为零，各组慢帧率 0–2.5%。三种密度的滚动、键盘与批选通过，打开详情仍未通过预算。[原始指标](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/editor-sheet-metrics/electron-baseline-1796917096778-881631/metrics.json) · [实际运行](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/editor-sheet.log)

2026-12-11，`a9f60d22b` 将 Next 列表的详情选择订阅缩到实际相关的批次。相同 240 个开合窗口中，打开的非 GC 长任务从 18 个降至 10 个，关闭仍为 0。打开有 120/120 个显式呈现，六组 P95 为 60.295–67.760 ms，但慢帧率仍为 35.0%–45.0%；关闭有 118/120 个显式呈现。三种密度的真实滚动、键盘与批选通过。另行诊断的固定列表宽度改变了签收布局，仅用于估算布局成本。[原始指标](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/chain-context-metrics/electron-baseline-1796918259881-1057423/metrics.json) · [临时几何对照](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/row-scroll-layout/test.log)

## 12 月 11 日编辑器与日期控件对照

仅用于定位的同一进程对照中，完整详情、略去两组日期、略去两份富文本、同时略去两类、恢复完整布局的打开中位数分别为 68.4、55.2、48.9、33.2、68.7 ms，每种状态取预热后 9 次。正式采样保留全部控件。[对照原件](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/detail-component-cost/test.log)

下表每行是原夹具浅深色各 120 次操作。打开与关闭均按六组列出慢帧率的范围。输入至首个业务反馈的 P95 与 Chromium 实际呈现指标分别存于原件中。修改语言激活的实验已撤回。后两行均未通过预算。

| 开发构建 | 打开非 GC 长任务 | 打开慢帧率 | 关闭非 GC 长任务 | 关闭慢帧率 | 原件 |
| --- | ---: | ---: | ---: | ---: | --- |
| `d479f9271` 语言目录 | 46 | 35.0–42.0% | 0 | 2.5–10.0% | [metrics.json](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/active-locale-metrics/electron-baseline-1796919599820-1181151/metrics.json) |
| `1f881f12e` 日期分隔符 | 18 | 35.0–44.4% | 0 | 0–5.0% | [metrics.json](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/literal-date-metrics/electron-baseline-1796920215539-1261954/metrics.json) |
| `ba499e57d` 共享 Markdown 转换器 | 71 | 36.25–41.25% | 0 | 4.88–17.5% | [metrics.json](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/clipboard-singleton-metrics/electron-baseline-1796920580902-1273336/metrics.json) |

构建 `16da5788a` 的独立 Chromium 在 390×844 触屏仿真完成 1,000 条夹具的浅深色收件详情及账本开关，两主题均通过。1280×800 的账本筛选浮层两主题均为零慢帧；新建记账打开约有 7.1% 慢帧。任务打开六组为 51.25%–53.75%，共 60 个非 GC 长任务，收件详情跨断点两组为 31.56% 和 22.91%。每个动作各 20 次；测试代码 `200e1f1a5` 保留采样窗口与门槛，修正了旧收件顺序和重复范围定位。[两端结果](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux12-inbox-active.log) · [逐窗口指标与 trace](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ux12-inbox-active-metrics/)

同一开发构建中，单独改变 Next 的 DOM 行数、保留 1,000 个真实业务条目与完整详情，在 1,000 行、首批 24 行、恢复 1,000 行时，打开详情中位为 69.2、48.5、66.6 ms；关闭为 29.7、17.7、29.1 ms。每段各 9 个预热后样本。第二段属于诊断制品，尚需完整键盘、滚动和无障碍旅程检验真正的窗口化实现。[诊断结果](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/offscreen-row-render-cost/test.log)

在 `efd376305` 的 Electron 构建中，任务列表首次打开详情可让 React 中断渲染，已经打开的草稿沿原切换路径核对。原夹具 240/240 次均关联到 Chromium 显式呈现，开关均为零个非 GC 长任务。打开六组首个业务反馈 P95 为 86.4–102.8ms，慢帧占 21.05%–30.34%。关闭六组慢帧为 0–5%。正式预算仍有差距。[运行日志](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/detail-transition.log) · [原始指标及 trace](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/detail-transition-metrics/)

## Linux Electron 可编辑详情与真实退场

`c747a016c` 在明暗两组各 20 次采样中通过账本表单、筛选菜单与图表下钻的打开和关闭。首个业务反馈 P95 为 10.8–48.9ms；最慢一组的慢帧占 0.38%，12 组均无非 GC 长任务。取消表单和关闭浮层还核对原控件返焦、表面完全离场。[原始指标](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ledger-exit-e2e-metrics/) · [运行日志](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/ledger-exit-e2e.log)

在同一制品上，`9f06a2eb2` 把任务详情自身的淡入、原任务正文和评论的可输入状态都纳入结算。明暗各 120 次中，打开六组首个业务反馈 P95 为 92.1–117ms、慢帧 7.87%–10.05%，浅色第一组有一次非 GC 长任务。关闭六组 P95 为 30.4–31.8ms、慢帧 0–2.5%，无非 GC 长任务。千条任务三种密度的原生滚动、跨组键盘、批选与尾行返焦已通过。[完整窗口和 trace](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/detail-editable-full-metrics/) · [三密度键盘旅程](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/next-virtual-keyboard.log)

使用真实正文及评论编辑器，16 次首次访问与 16 次重访按 ABBA 次序对照缓存属性扫描。两个编辑管理器的完整扫描次数各由 20 降到 2；首次访问的反馈中位数由 66.05 升至 90.60ms，再次访问由 56.50 升至 61.50ms。产品沿用原编辑器实现。[运行记录与样本附件](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/compact-attributes-visits.json)

开发构建 `cf6be96a9` 在点击后先挂载正文编辑和草稿守卫，日期与评论随后参与同一详情提交过程。使用相同的完整淡入和可输入判据，打开六组反馈 P95 为 73.4–81.5ms，慢帧 4.35%–4.74%，非 GC 长任务为零。关闭六组均无非 GC 长任务，其中三组各 40 帧有 2 个慢帧（5.00%，门槛为严格低于 5%）。[同夹具指标](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/detail-primary-metrics/)

## Linux Electron 千条任务和连续导航

开发制品 `cc9044e9c` 在 60Hz 下完成原夹具 240 次任务详情开关。六组打开的反馈 P95 为 59.0–61.3ms，六组关闭为 21.7–23.2ms；各组慢帧为 0–2.50%，非 GC 长任务均为零。详情仍完成正文和评论可编辑、入场动画与焦点核对。三种密度分别通过真实滚轮、跨组 Tab、选择和尾行返焦。三模块中途打断的浅深色 P95 为 26.4/24.3ms，慢帧 1.74/0.88%，无非 GC 长任务。[性能与轨迹](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/next-groups-small-metrics/) · [键盘与辅助功能树](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/next-groups-small-ax.json) · [连续切换](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/virtual-inbox-module-metrics/)

另在 Mutter 1920×1080@120 虚拟显示输出上测得六组打开反馈 P95 为 41.8–51.9ms，六组关闭为 19.5–23.2ms，各组超过 8.3ms 的帧占 50.0–57.19%，非 GC 长任务均为零。[显示模式](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/primary-120-display.txt) · [120Hz 原始指标](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/primary-120-metrics/)

# Task11 · 三模块打断的慢帧归因

候选 `c747a016c7fd2a46b91a5fed0c87718956d8337c` 的慢帧仍超出 <5% 门槛。两个主题共 59 个慢帧，40 个与任务→收件箱的 click 重叠，19 个与收件箱→账本的 click 重叠。每个主题切入收件箱的 20 次操作全部命中慢帧。浅色、深色在该 click 内的第一次同步布局中位分别为 18.27、16.73 ms，其余布局合计中位分别为 0.11、0.10 ms。优先定位使这次文档布局发生在 click 内的读写顺序。

## 同口径对照

Linux Electron 44.9.1、Chromium 152、1280×800、鼠标。三模块各 1000 条，预访问后各主题 20 轮。依据 `tests/e2e/workflows/ux-motion-extra.spec.ts`，三次 click 依次进入任务、收件箱和账本。对照及候选各只有一组运行。

|制品与主题|慢帧/总数|慢帧占比|跨任务 / 收件箱 / 账本 click 的慢帧数|最慢窗口 ms|
|---|---:|---:|---:|---:|
|e00c92e34 浅|29/508|5.71%|0 / 19 / 10|47.116|
|e00c92e34 深|32/512|6.25%|0 / 20 / 12|48.928|
|c747a016c 浅|29/518|5.60%|0 / 20 / 9|61.789|
|c747a016c 深|30/514|5.84%|0 / 20 / 10|46.815|

四组非 GC 长任务均为 0。候选浅、深主题首个任务反馈 P95 为 27.1、25.5 ms，首个匹配呈现 P95 为 51.925、50.527 ms。两主题各轮的慢帧归属均唯一。固定面板定位后，浅色慢帧分子仍为 29，深色少 2 个；这组对照不能证明该项带来稳定改善。

|切换目的地|候选浅色 click / 内含 Layout 总时长中位 ms|候选深色 click / 内含 Layout 总时长中位 ms|对照浅 / 深 Layout 总时长中位 ms|
|---|---:|---:|---:|
|任务|19.49 / 14.17|18.18 / 12.83|12.90 / 13.35|
|收件箱|26.65 / 18.40|26.17 / 16.84|18.25 / 18.39|
|账本|20.03 / 10.28|20.01 / 10.20|10.34 / 11.15|

## 最慢窗口与代码定位

- 浅色第 16 轮，从可信输入后约 67.07 ms 起，连续两个 Render 起点相距 61.789 ms。此间主线程 RunTask 重叠时长合计 52.03 ms，Layout 21.21 ms、UpdateLayoutTree 2.53 ms、PrePaint 4.04 ms、Paint 0.41 ms。
- 深色第 7 轮，从输入后约 31.27 ms 起，间隔 46.815 ms。RunTask 合计 40.43 ms，Layout 16.02 ms、UpdateLayoutTree 0.91 ms、PrePaint 2.62 ms。该间隔内无主线程 Paint。以上时长按窗口截取，同名嵌套 Paint 取并集，RunTask 包含其中若干阶段，不应相加。
- 候选浅色首轮的第二次 click 在 +5.13 ms 开始 18.949 ms 的 Layout，根为 #document，dirtyObjects=13、totalObjects=3087。+25.07 ms 再次 Layout 为 0.110 ms，随后 +25.36、+25.41 ms 出现两个交叉淡变面板的新动画记录。totalObjects 是该次记录的布局树规模，不能当作全部重新布局的节点数。布局次数本身也不能换算成 React 提交次数。
- `AppShell.tsx` 图标栏先读按钮矩形，再调用 openModule。已访问的 Tasks、Inbox 复用面板；Ledger 走 Active 的挂载路径。`CrossfadeSwitch.tsx` 在 DOM 已更新的 layout effect 内读取上次动画参与者的 opacity/transform，取消旧动画，zoom 再读取根矩形。公共 CSS 用 content-visibility:hidden 隐藏保留面板；工作台的绝对定位已在本基线。轨迹定位到 React 事件处理期间的同步 Layout，缺少 Layout 的 JS 发起栈及子树耗时，无法区分退出 Tasks 和进入 Inbox 各贡献多少，也无法把首次布局唯一归到某个 API。仅缓存 zoom 矩形仍有中断时当前样式读取，且收件箱本身需要布局才能绘制。
- 能区分这些解释的下一条证据是为第二次 click 采一次带 Forced Reflow JS 调用栈的诊断 trace，并在相同几何和数据量下对齐面板状态提交、首次 Layout 与首个 Render。正式预算仍沿用原驱动。

## 复核与交付

原始指标与正式 trace 均在 `/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/` 下的 `win-module-control-metrics/electron-module-interruption-1796923497522-1355079/` 及 `win-module-single-metrics/electron-module-interruption-1796923619680-1358520/`。取各目录 metrics.json 及浅深色非 filmstrip trace，以每轮 :input / :settled 标记固定同一 pid/tid，依 ux-motion-trace.ts 取输入前最后一个 Render 起点和至 settled 的所有不同 Render 起点。逐项核对全部 80 轮的间隔与 frameWindow.gapsMs 完全相同，再将 >33.4 ms 的窗口与三段 click EventDispatch 按时间交集关联。

独立分支 `batch/seven-t2f5-module-frames` 指向上述候选，工作树干净；task10 的分支保留。本票交付已有轨迹诊断，无新增产品提交。未运行单测、构建、E2E 或新的性能采集；帧预算尚未通过。

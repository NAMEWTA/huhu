# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2s3
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2s3/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2s3/report01.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-13-seven-integrated-verification/evidences/01-web.md
- 执行结果 — done

## 成果与运行指针

工作目录 `/home/wta/projects/huhu`。开工基线 `429675fd3cbb01436078e01055377609d304f8d3`，执行时主检出 `main@c7c9813e7f0bef78c4ffaa98d560f607449a9ef9`。用 `hostname`、`HC_TERMINAL_ID`、`hc server status`、`hc ls --all` 核对 wta-ubuntu 默认 Core 0.1.22、ID bf341a064d4a7cf3ad684180ce76bddb 和清单活动行。仅新增以下两份源码，未提交。产品、原型、测量脚本和门槛、历史原件、业务报告均未改动。

- `tests/e2e/workflows/inbox-selection-resize.spec.ts` 复用 UX12 真实临时 Vault、三类各 1,000 条、私有 Web 会话和独立有头 Chromium。每主题首轮 0 → 1，再以同方向连续两轮和换向组合覆盖 20 轮，浅色结束保留 1 的深链，暗色重载后从账本重入。原 ID 定位预选并断言标题后，才取第二行中心坐标，沿用原采样器与可信鼠标输入，约 100 ms 时从 1280 × 800 切至 390 × 844，再恢复。核对活动层、标题正文、可访问名称、位置、选中、焦点、路由及动画中断。每主题结束或中途断言失败后用桌面端 inbox.list 读回两项，与夹具内容和磁盘文件版本核对。
- `tests/e2e/helpers/inbox-selection-probe.ts` 记录捕获阶段事件目标及同坐标命中、行序、滚动、点击取消与冒泡、选中和焦点变化、详情图层、视口及时间。按轮写入 `--output` 下用例目录内的 `inbox-selection.jsonl`，失败先记录现场再恢复。仅保留样例标识、序号、状态和数值，不保存正文、访问链接、凭据或截图。窄屏失败时主列表 inert，名称匹配为假需结合布局判断。诊断额外读取 DOM，不能计入 UX12 性能样本。

用 `git diff`、`git show`、`git diff --no-index /dev/null <新增文件>`、`rg` 与 `sed` 回读实现、断言、差异和原件。参照现有 inbox-ux08、inbox-long-list、sampleWidthInterruption 和本地 React Aria usePress 测试。已在 /tmp 执行 Modern Web Guidance 的 search 与 retrieve，依据指引分开核对名称、焦点、可见性和输入反馈。

### 观察和可证伪定位

1. 旧 `temp/dev/2026-12-10-seven-release/frozen-6b67391ec0b2f0e5eae0bcd9c9f880b23fbcb10d/` 内 steady5-web.log 及 steady5-60-metrics 下暗色收件预热 filmstrip 显示起始路由已指向 1。预选时 EventTiming 交互 3743 的 pointerdown、pointerup 和 click 同为节点 3790，HitTest 为 (146, 706) 的 STRONG。此时尚未计算第二次点击坐标。旧 trace 缺少该节点到记录 ID 的映射，无法认定点错行或选中被覆盖。
2. 点击前约 16.8 ms 有 scrollend，滚动对象未知。两版 `packages/ui/src/components/SwipeActionRow.tsx` 的 guardClick 均会拦截已展开行或本行滚动后 120 ms 内的指针点击。若目标及命中均为 0，检查同一行 scroller 的时间、swipeOpen、prevented、bubbled。未取消且正常冒泡可排除该拦截。若目标偏离，查坐标与行位置变化。若先提交 0 又恢复 1，查 useWebSelection 的恢复与路由顺序。若选中与路径正确但详情错误，对比 active、leaving 与持久读回。服务按新到旧排序，界面反转，两项 1、0 对应第 999、1000 行，不能按列表首两行定位。
3. `temp/dev/2026-12-13-seven-integrated-verification/tasks/01-web/web-429675fd3/metrics/` 的暗色收件 20 窗共 182 帧，18 帧超限，边界超限 0，两个比例均 9.8901%，非 GC 长任务 0。未发现该比例的算术错误。建议在原 trace 按 trial 对齐慢帧和实际 resize 前后的样式重算及布局，分开核对输入前跨界帧。此项与旧预选失败的因果关系未证实。

### Lead 串行复验

在匹配的桌面和 Web 构建、隔离 Secret Service、前台有头显示及资源门槛满足后，从仓库根执行。每次使用新目录，分别留存日志和资源采样。首条执行 V01 Web 1280 收件预选、反向切换与 100ms 缩窄打断，第二条另跑原组。

```bash
root="$PWD/temp/dev/2026-12-13-seven-integrated-verification/tasks/01-web"
run=$(mktemp -d "$root/selection.XXXXXXXX")
pnpm e2e tests/e2e/workflows/inbox-selection-resize.spec.ts -g 'V01 Web 1280' --workers=1 --retries=0 --output="$run/results" >"$run/run.log" 2>&1

run=$(mktemp -d "$root/web.XXXXXXXX")
HUHU_UX12_MOTION=1 HUHU_UX12_OUTPUT="$run/metrics" pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts -g 'UX12 Web 1280' --workers=1 --retries=0 --output="$run/results" >"$run/run.log" 2>&1
```

### 未运行的验证

Lead 独占验证名额。未运行单测、E2E、工程检查、构建、安装或服务器。此次只新增浏览器回归与观测代码，无独立业务单测。当前无新运行原件，旧故障能否复现、根因、焦点交接和帧预算均待 Lead 验证。上述只读观察随本回执交回。

## 阻碍与接续

无。按派发范围完成源码交付，业务验收由 Lead 续写。

## Lead 验收

已核对真实定位和断言先后、同坐标命中与持久回读，接收诊断源码。由 Lead 调用并核实结果，见 [V01](../../../../dev/changes/2026-12-13-seven-integrated-verification/evidences/01-web.md)。

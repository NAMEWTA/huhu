# UX12 模块切换与收件箱跨断点诊断

两条独立诊断均由 Lead 在验证锁内完成，2/2 通过，耗时 29.4 秒。新 trace 将两个场景共有的同步布局定位到 `packages/ui/src/components/CrossfadeSwitch.tsx` 的 `sample()`。Lead 已确认正式三模块预算在 `57816c42` 达标，独立 Web 1280 在 `146fc5710` 达标，H5 在 `57816c42` 达标。按本轮最新约定交回归因，未提交产品修改。

## 诊断入口与复跑

入口和启动脚本在主检出的 `temp/dev/2026-12-10-seven-release/diagnose-ccb57c2cb/`。复用正式千条夹具、导航路径、真实指针输入、动效中断断言和跨断点旅程。每条路径只取浅色三轮。下列命令各自创建新输出目录，须在 Lead 验证时段内运行。

```bash
# 串行采集两条路径
bash /home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/diagnose-ccb57c2cb/run-route-stack.sh

# 只采独立 Web 的收件箱跨断点
bash /home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/diagnose-ccb57c2cb/run-route-stack.sh -g 'UX12 stack width$'
```

- 入口 `route-stack-probe.spec.ts`，SHA-256 为 `b735afab36cddaa831eb2a9a54c1082ed8f2e3d159795334bb4e908f13acf7ef`。
- 本轮输出为同目录 `route-stack.tK9bl4oR/{module,width}/`，运行日志为 `route-stack.log`。两处 build.json 均确认实际桌面制品 SHA 为 `57816c42cecd3262f5faa58adb4c40af8f326bee`。独立 Web 另存实际加载的浏览器脚本。本检出 HEAD 为 `9621a62ff6a2294be8b6cf434f95109352e63bfe`，工作树干净。
- 两条路径均核验任务、收件箱、账本各 1,000 条。module 三轮各点击任务、收件箱、账本，六次后继点击全部命中上一次动效。width 三轮均从 1280×800 切至 390×844，调整发生在指针输入后约 108–110 ms，三次当时都有动画在运行。

## 从 trace 定位到源码

以各目录 actions.json 的 samples.mark 对应 trace.json 的 `:input` 与 `:settled`，只取同 pid、tid 窗内的 `Layout`、`UpdateLayoutTree`。从 `args.beginData.stackTrace` 读取首帧和调用者。按 scriptId 在 actions.json 的 assets 字典查找脚本，将栈给出的一基行列定位到同目录保存的运行时源码。脚本取自 CDP Debugger.getScriptSource，已逐个复核 SHA-256。用调用表达式及相邻代码匹配仓库命名函数，Web 压缩文件按换行符 LF 分行。

| 窗口及原函数 | 实际加载的脚本与行列 | 三轮窗内观察 |
| --- | --- | --- |
| Electron，中断时读取离场面板当前 opacity、transform | `src-Bm0XtmW2.js:27431:12`，调用者第 27438 行 `sample(outgoing)` | 8 次 Layout，合计 156.12 ms，最大 44.81 ms。相同函数采进场面板的 3 次共 0.57 ms。 |
| Electron，换算 zoom 动画相对于工作区的原点 | 同一脚本第 27447 行 `rootRef.current?.getBoundingClientRect()` | 9 次 Layout，合计 40.64 ms，最大 13.75 ms。该读取在取消旧动画之后。 |
| Web，收件箱详情交叉渐变的同一 `sample(outgoing)` | `src-CxnOjroh.js:75:7796`；调用者第 75 行第 7885 列 | 每轮 1 次 Layout，合计 42.37 ms，最大 16.12 ms。另有 3 次未带 JS 发起栈的 Layout，共 36.41 ms，不能归到这个函数。 |
| Web，跨断点将焦点交给详情 | `src-CxnOjroh.js:76:102342` 的原生 focus 包装，调用者 `:82:222122` 对应 `MasterDetailPane.tsx` 的 `focusDetail()` | focus 包装栈首共出现 9 次 UpdateLayoutTree，合计 36.19 ms；其中含详情焦点移交。带 `focusDetail` 调用者的 3 次 Layout 共 1.46 ms。 |

stack、invalidationTracking、V8 CPU profile 均只在诊断 CDP 会话启用。module 采样窗记录到 1,209 个 LayoutInvalidationTracking 事件，width 为 2,572 个；失效通知次数不能当作布局次数。诊断探针自身的 eval/frame 也会读取几何，上表单独按产品发起栈计数。

## 验证与剩余风险

入口已通过 Node 语法、本地导入解析和 Bash 语法检查。正式预算的通过结论及对应 SHA 由 Lead 提供。开启堆栈、失效跟踪和 CPU 采样会改变时序，三轮的累计耗时仅用于定位。该归因说明中断时读取动画状态可能触发同步布局，未能追溯证明旧冻结候选的 11 个长任务逐个来自同一函数。跨断点的原生焦点移交仍有样式成本，应在未来回归时结合返回焦点与键盘路径一起核对。

本轮未运行产品单测、修改后的预算、构建或全仓检查。未更改正式计时、阈值、产品交互、旧证据及既有回执。

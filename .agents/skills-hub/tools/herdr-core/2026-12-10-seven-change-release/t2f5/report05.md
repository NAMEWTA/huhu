# UX12 首次挂载的根节点样式失效

t2f5 交回 t2dd。新分支 batch/seven-selector-invalidation 以 6ec0d5951 为基线，头提交 57e0672438496169dee46ea1f14b134096698dcc（含 7d331560c）。唯一交付文件为 apps/desktop/test/probes/task-detail-selector-experiment.mjs，独立诊断。生产实现、正式交互与预算均沿用基线。本次处理既有采样并核对提交差异，未运行新实验、测试或构建。

## 归因与时间轴

读取主检出 temp/dev/2026-12-10-seven-release/invalidation-after-editor 的 build.json、actions.json、trace.json、selectors.txt 和 whole.cpuprofile。采样构建为 ff291efef。首个可信 pointerdown 的 trace 时间戳为 98400701490 µs，首次反馈 +278 ms，探针终态 +283.4 ms。

1. 在 +595.663 ms，Chromium 记下 createLintTooltip → view → updatePluginViews → updateStateInner → createView → mount 的调用链。packages/editor/src/vendor/open-knowledge/app/src/editor/extensions/markdown-lint-decorations.ts 中的 document.body.appendChild(tooltip) 把初始隐藏的 lint tooltip 放到应用根的后面。nodeId 2079 的 DIV#root 失去 :last-child 与 :only-child。只有前者的集合 0x2ae408005380 包含 span/button/p/td；另一集合只标记自身。
2. 同一渲染线程的后续 UpdateLayoutTree 中，同一 #root、同一集合出现 Element has pending invalidation list。+609.764 至 +734.599 ms 内，Invalidation set matched tagName 共 12,126 条：7,060 个 span、5,062 个 button、4 个 p。数字是匹配事件，不是不同元素数。整个 trace 另外有 78 条其他集合的 tagName 匹配。窗口内的 :has、data-selected、data-detail 和 INPUT name 等调度有其他集合 ID。
3. span 记录列出的候选正好是 packages/workbench/src/shell/shell.css 的 .shell-recent-note > div:last-child > span 与同式末尾的 span:last-child，以及 plugins/notes/src/ui/notes.css 的 .notes-document-status .row:last-child > span。button 记录指向 .notes-document-status > .row:last-child > button:first-child 和 OK 作用域的 :last-child[data-selected=true] button 工具类；p 记录指向两个 .callout-body > :last-child … p:last-child 变体。这些标签出现在千条 Tasks 行的后代，即触发 Blink 的候选筛选；无需假设实际存在 Notes 或 Shell 的样式匹配。
4. UpdateLayoutTree 为 140.751 ms（报告 elementCount=752），外层 DOMObserver.observer 为 141.400 ms。相邻 CPU 样本也在 eq → flush → DOMObserver.observer，说明挂载调度与同步刷新的调用点不同。这份开失效追踪的样本不能用来估算正常生产 CPU 节省。
5. 当前六个 input→feedback 窗口的 tagName 匹配数全部为零。旧 detail-layout-invalidation（84ae889e）相同 12,126 条曾落入 open-1；editor-sheet-profile 的六个窗口也均为零。旧 detail-tooltip-probe 对固定根兄弟位置的普通开合取中位数，A/B/A 为 68.5/76.9/74.9 ms，未观察到改善。只比较整份 trace 的总数会混淆首次编辑器挂载与暖开。当前证据不足以为正式慢帧预算改动产品。

## 单一可证伪实验

同一个生产构建、同一千条夹具、每臂冷启动新进程。两臂保留 tooltip 正常创建与 #root 子序变化，仅处理上述三条 span 选择器末端。对照写回原 selectorText；处理臂将末端 span 替换为页面不存在的诊断类。两臂均核实三个选择器存在且没有实际命中元素、根在首开前是 :last-child，并在启动 trace 前等待两个 rAF。原采样器和真实操作逐字复用。若前提不成立，探针会停止并报告。

在包含交付脚本的整合检出根运行准备命令（以下路径按主检出）：

```sh
case_root=temp/dev/2026-12-10-seven-release
probe=apps/desktop/test/probes/task-detail-selector-experiment.mjs
node "$probe" "$case_root/invalidation-after-editor" "$case_root/root-span-ab"
```

Lead 在原受控桌面环境中沿用同一启动包装，使用 "$case_root/root-span-ab/playwright.config.ts" 和原有单 worker。两臂依次设置 HUHU_SELECTOR_ARM=control 与 HUHU_SELECTOR_ARM=span；HUHU_CPU_DIR 分别指向已建的独立绝对输出目录。两臂分别以 node "$probe" --summary "$HUHU_CPU_DIR" 汇总。若需要重复，交替控制和处理顺序，每次重启应用。输出含 selector-arm.json、原 trace 与 CPU profile。

预期两臂都发生 createLintTooltip 对 #root 的 last-child 调度；在同帧同线程同集合的 pending list 与 UpdateLayoutTree 内，处理臂应消除对应 span 标签匹配，button/p 数量仍同量级。若同一触发下 span 保持约七千，则这三条规则不足以解释该扇出；若没有同一调度，样本不可用于此项比较。只有机制成立且常规独立计时也支持，才有依据考虑产品变更。

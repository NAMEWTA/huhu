# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2s9
- task — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2s9/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2s9/report03.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-12-workbench-ui-ux/evidences/01-controls.md（Lead 维护）
- 执行结果 — done

## 成果与运行指针

在 /home/wta/projects/huhu 只读独审，wta-ubuntu 默认 Core，HC_TERMINAL_ID=t2s9。观察随本回执交回。按 dev-review 分轴，依据 U01、J15–20、design §06.3、P7、组合计划及 P03 原票。反例均为静态推导，未实跑。

- U01 用 git -C .agents/dev/worktree/alignment-ui diff --cached、show :路径、grep --cached。HEAD 429675fd3cbb01436078e01055377609d304f8d3，48 文件，+2343/−1579，前后 diff SHA-256 均为 f2030e52af78c25c97288c4c3de0d471bbc4871bc2cb8c9ec285e257becb33de。排除未暂存 U02、U09。主题表待 Lead 生成，未列缺陷。在 /tmp 用 modern-web-guidance search 查键盘控件和锚定菜单，retrieve menu,context-menu,viewport-aware-dropdowns,accessibility 核对焦点和逐层关闭。
- P03 用 git show 213f6ede7 及 git show 213f6ede7:路径。比较 f31bb59254b0aca4a347e27ec5a4c65b272507a6 到 213f6ede74abbae601d07d1e68139dd91820b175，仅 4 文件。

### U01 规格轴 · 建议修正后验收

1. 中，J15 窄栏返回丢失节点。packages/ui/src/components/commit-graph-model.ts:40–43 对非空列表直接接受 requested。CommitGraph.tsx:95–99、165–172、206–220、328–333、353 跳父提交不扩展历史。在线性 101 提交库选第 100 行，进入其父，再按 Esc。详情可以读到第 101 个对象，表中却没有该行，焦点回第 100 行或列表，所有按钮 aria-pressed 都为 false。建议先加载到目标，超上限或对象不可用时明确提示并恢复最后可见节点。tests/e2e/agents/u01-commit-graph.spec.ts:54–64 只有四行，父节点都在列表内。
2. 中，默认预览显式选文件后未锁定提交。CommitGraph.tsx:152–158、193、304、347–353 在宽栏直接选 HEAD A 的第二文件，只保存 file.commit=A，顶层 commit 仍空。新提交 B 到达后刷新，选择重算为 B，A 的文件被忽略，预览变为 B 的首文件。建议选路径时同时保存当前提交，补受控重挂和刷新测试。packages/ui/test/commit-graph-selection.test.tsx:50–115 用非受控组件，刷新时 HEAD 不变。
3. 中，逐层 Esc 有焦点留在父层的例外。AnchoredPopover.tsx:207–210、224–240 按事件目标识别内层，父层先注册 document 捕获监听。先打开父菜单，再从其内部触发 autoFocus={false} 的子弹层，焦点仍在父菜单触发器。Esc 的 closest 命中父层自身，父层先 dismiss 并 stopImmediatePropagation。建议按当前打开的后代层决定处理顺序。在 packages/ui/test/anchored-popover.test.tsx:75–109 补此变体。此为公共组件组合反例，未确认现有页面实际嵌套。
4. 低，J15 提示契约有缺口。packages/ui/src/git-history/read.ts:140–147 在 canRead 拒绝时返回 unavailable，GitFileComparison.tsx:6、30 只能显示版本不可用。用已知提交和拒读路径直接请求 file 可与对象缺失对照。commit 列表已有受保护汇总，commit-graph-selection.test.tsx:117–126 手工注入 restricted 不能证明读取层能给出这一状态。建议在不回显路径或探测对象存在性的前提下统一拒读提示，并补读取层断言。

### U01 规范轴 · 权限边界保留，接入和性能待验

- read.ts:67–100、103–125、134–160 检查改名两端后才计数，按完整引用或对象读，逐侧检查 blob 权限。commit-graph.test.ts:105–107 有旧名拒读及序列化排除断言。CommitGraph.tsx:13–32 同时检查请求、加载器与中止状态。未发现新增写操作或直接绕过 canRead。
- 接入风险。CommitGraph.tsx:133–153 的 scopeKey 可省，索引中的 plugins/homecli/src/ui/WorkbenchChanges.tsx:38–53 和 plugins/versioning/src/ui/sync/SyncPage.tsx:111–138 均未传。保留受控选择并更换同名同路径、不同修订的仓库时，组件可能向新加载器重发旧 OID。更换加载器能隔离响应，不能重置同 scope 的选择。交 U09/U14 在真实入口验证稳定身份、重连及切回，不能据此认定泄露或评价未暂存代码。
- 性能风险，未量测。CommitGraphTable.tsx:48–50、80–82、103–151 每次拖动更新上层宽度，全部行重渲染并重算 graphPaths。read.ts:135 的 numstat 在路径截断前就由 Git 计算。建议用千行多分支拖动及大文件提交测帧耗时和 Git 输出，再决定是否隔离行渲染或合并拖动更新。
- P7 静态对应见 styles/tokens.css:33–43、128–157 的 30/28/24 与触摸 44，controls.tsx:75–114、styles/components/tabs.css:296–360 的实宽底片及减动，AppearancePage.tsx:51–146 的模式、主题、密度、恢复和撤销。t3-ui-02-appearance.spec.ts:195–228 比较预览与当前令牌，两者同时配错仍可能通过。u01-commit-graph.spec.ts:24、42–53 绑定入口与明暗并注入宽度，不能证明两入口各自明暗、真实检查器扩展及还原。需按 P7 独立色表核实实际按钮、危险项、悬停按压、对比度、长文和粗指针邻区。

### P03 规格轴 · 未发现阻断项

packages/vault/src/watch/watcher.ts:237–244 只在自写回显判断前短路。receipts.ts:46–71 无记录或全过期时跳过读，仍有候选时读后重新核时并按版本只消耗一次。同路径错版后再来正确版本，前者送达且后者仍能匹配。9999ms 有效、10000ms 消费时过期，后者不能吞事件。读取失败仍返回 false。临时路径、删除、改名、快照流程未改。

### P03 规范轴 · 未发现新增违规

沿用原回执表和时钟，无新缓存与兼容分支。packages/vault/test/operations.test.ts:232–241 覆盖跨时限，watcher.test.ts:7–10、35–44 对 2 MiB 空回执轮询检查创建事件及指定路径的 node:fs 命名 readFileSync 调用。若改用另一读取接口，该断言无法反映实际字节量。有效候选仍需同步读及哈希，增加一次 some 扫描。只能推断空回执路径省去此次回读，启动索引、全链路耗时和系统 I/O 收益均无本轮实测依据。

## 阻碍与接续

独审无阻碍。建议 Lead 将 U01 反例交实施者复核。未改源码、原型、业务验收或清单。

### 未运行的验证及 Lead 命令

Lead 独占验证名额，本轮未运行单测、E2E、生成、构建、类型检查、性能测量或截图。以下按资源门槛逐项串行执行，每个文件单独调用。

- UI 整合检出先 pnpm gen:themes。用 pnpm exec vitest run <文件> 逐一运行 packages/ui/test/ 下的 commit-graph.test.ts、commit-graph-selection.test.tsx、anchored-popover.test.tsx、dialog-motion.test.tsx、theme.test.ts 及 packages/workbench/test/appearance-density.test.tsx。
- pnpm e2e tests/e2e/agents/u01-commit-graph.spec.ts -g 'U01'。再用 pnpm e2e tests/e2e/workflows/<文件> 逐一运行 t3-ui-01-controls.spec.ts、t3-ui-02-appearance.spec.ts、ui09-focus-token.spec.ts、ui09-touch-targets.spec.ts、ux-overlays.spec.ts、ux-motion-foundation.spec.ts，重点复核九点命中、系统明暗、键盘底片、二级 Esc 和途中减动。
- P03 用 pnpm exec vitest run <文件> 逐一运行 packages/vault/test/ 下 operations.test.ts、watcher.test.ts、watch-receipts-perf.test.ts。按原票配对时 B 侧示例为 HUHU_WATCH_RECEIPTS_PERF=1 HUHU_WATCH_PAIR=AB-01-2 pnpm exec vitest run packages/vault/test/watch-receipts-perf.test.ts，须与相同输入 A 侧对照。

## Lead 验收


已读两轴审查。W01 以外的 U01 图谱定位、文件选中、Esc 和权限区分列为修正项，P03 需补活跃回执的反向耗时复查。见 [U01](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/01-controls.md)。

# 紧凑编辑器首次与重复装配的属性扫描

分支 `batch/seven-compact-cold`，从接票时主检出头 `5e487a6b9` 建立。提交 `0fdb420f85c0d8bc60ffeb22b14711f831f9c9d9`，仅新增 packages/editor/test/probes/compact-attributes.config.ts 与 compact-attributes.probe.ts。当前交付为独立诊断入口，性能收益待测。

## 已有证据

主检出 temp/dev/2026-12-10-seven-release/detail-component-cost/test.log 同尺寸、同一千条库，各组九个记录。完整对照开/关中位 68.4/27.3 ms，移去富文本的旧诊断为 48.9/22.6 ms，恢复完整对照为 68.7/26.4 ms。这里计入挂载、宿主请求、样式和布局，不能将近 20 ms 全归给 Tiptap 构造。

对 detail-cpu/open-{0..6}.cpuprofile 逐样本沿父链匹配 get nodeViews → get attributes → getAttributesFromExtensions，同一栈每个 timeDelta 只计一次。open-1 至 open-6 分别为 7.33、5.99、5.51、4.73、7.14、4.79 ms。open-0 在这条栈上没有采样。旧记录循环同三条任务，边界从点击前到双 RAF 后，不能直接推算新对象或 240 窗口的收益。对照 detail-cpu-aligned 的整程与 input→feedback 汇总，另有宿主读目录与 JSON Response、React 及布局工作。先前的剪贴板转换器共享、语言激活和资料库索引实验也已核对。

本机实包 build-info 的 commit 为 efd37630530b04e4b3de71954db59ad5ed2298d6。其 out/renderer/assets/dist-BZdYqsXd.js 中，nodeViews 对每个带 addNodeView 的扩展读取 this.attributes，再按扩展名筛选。每次读取都对整份已解析扩展表执行 getAttributesFromExtensions。正文与评论各自有编辑器、Y.Doc、撤销历史和宿主端口。前面的重复扫描发生于建立每个新视图时，可以在不同任务首次打开时独立观察。扩展属性来自回调，可能携带编辑器局部选项或存储；本票没有把它们提升为进程共享缓存。

## 同进程单差

探针从真实正文的 ProseMirror DOM 取得绑定的 ExtensionManager 原型。A 按原算法逐次读取；B 仅在一次 nodeViews getter 调用期间复用本次第一次读取的结果，返回或抛错立即丢弃。原节点视图、渲染器、Yjs、日期、输入端口和关闭流程照常工作。每次打开分别验证正文与评论的 manager 确实执行装配，保存 getter 次数、属性读取需求数、实际扫描数和详情开关反馈毫秒数。热身只用 17 个不同任务中的第一个 ID；随后 16 个其他 ID 首开按 ABBA 分配，各 ID 再开时交换条件。这里的首开指进程内首次打开该任务。结束后各模式另走一次正文保存并从 tasks.read 回读、评论提交与关闭重开回读。挂钩在 finally 中恢复。没有跨组件停放编辑器，也未修改生产实现。

Lead 在含本提交的检出使用现有已构建 unpackaged desktop，按现有 Linux 桌面显示环境串行运行。用新目录接收附件。

```sh
HUHU_UX12_DESKTOP_APP=/home/wta/projects/huhu/apps/desktop pnpm exec playwright test --config packages/editor/test/probes/compact-attributes.config.ts --output "$candidate_dir/compact-attributes"
```

查看 compact-attributes JSON 附件的 build、32 条 visit/id/reuse 与双 manager 计数。先确认保存、评论回读和扫描计数断言通过；分首开与重开分别比较对照及复用耗时，并检查相同 ID 反转条件的方向。这里的反馈时间使用既有 clickMotion 详情壳门槛，随后单独等待两个 contenteditable 和回读端口，附件中的 openMs 不能当作首次可输入时间。若计数下降而反馈时间没有稳定改进，仅能确认重复计算存在。

## 检查与未运行项

Modern Web Guidance 已完成 search/retrieve。已核对实际编译物的 getter、真实 DOM editor 属性、按任务打开的日期/富文本入口和正文保存回调。oxfmt --check 与 git diff --cached --check 通过。未运行 E2E、定向单测、构建、类型检查或 240 窗口；该探针尚无运行结果。提交后工作区干净。

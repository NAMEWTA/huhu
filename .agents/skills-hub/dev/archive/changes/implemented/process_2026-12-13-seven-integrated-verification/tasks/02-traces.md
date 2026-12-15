# 02 同窗成本与实包重现

**[已保全原件，复测中](../evidences/02-traces.md)。** 旧 trace 复算和实包准备可独立进行。对比当前 Web 窗口需要 [01](01-web.md) 的完整场景和原件。Lead 按[规格](../spec.md)为两类检查分别安排时段，不与其他验证重叠。

## 同条件的布局与样式成本

- [x] 回读 `temp/skills-hub/dev/2026-12-10-seven-release/frozen-4dd548fe348335774c415177152b738d995b0886/motion-metrics/` 与复核前 `6b67391ec` 对应目录。以[比较脚本](../../../../../../../../scripts/ux-motion-compare.mjs)运行 `node scripts/ux-motion-compare.mjs --recompute <本轮指标目录>`。传入单次含 `metrics.json` 的目录或同轮父目录。保留不完整、重复、缺标记和断言失败，不能混入重试轮。
- [ ] 使用 `node scripts/ux-motion-compare.mjs <对照指标目录> <候选指标目录>` 比较相同场景、主题、动作、阶段和条件。脚本分别汇总布局和样式耗时，次数另从每个窗口的 `traceWork.layoutCount`、`styleCount` 核算。双目录比较时区分读取失败、不可比（1）与成本增加（2）。输出差异与原因，旧 `f6c41e22` 仅部分任务可追。新版交互变化时另取等价对照，不把测量口径变化计成改善。

## Linux 实包 SSH 工作区

- [x] 原包 package 首轮在[代次 1](../../../../../../../../tests/e2e/packaged/packaged.spec.ts)等待超时。一次补跑漏传提供程序参数，纠正后同包两轮各 6/6。回读三类日志，保留首次失败及参数错误，不累加重复成功。
- [ ] 按[隔离包装器](../../../../../../../../scripts/accept-linux-candidate.sh)在干净候选检出执行 `bash scripts/accept-linux-candidate.sh package <AppImage路径> <包SHA256> <完整提交> <固定Codex路径>`，核对包和程序摘要。用 package 模式全部六项，另一个 ssh 模式不能替代。对照创建回执、工作区 ID、代次、刷新、导航完成、实际按钮与进入会话的结果。记录冷启动和复验差异，不用扩大超时掩盖问题。只用隔离测试凭据，不留秘密。

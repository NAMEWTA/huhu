# 七项遗留验证的判据

[原批结论](../../archive/changes/implemented/process_2026-12-05-program-issues-21-24-25/evidence.md) · [原测量协议](../../archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/guide.md) · [联验与条件跳过清单](../2026-12-13-program-system-alignment/validation.md)

历史原件位于 `temp/skills-hub/dev/2026-12-10-seven-release/frozen-6b67391ec0b2f0e5eae0bcd9c9f880b23fbcb10d/`。优先回读 `review-index.md`、`artifact-commands`、`artifact-status.tsv`、`motion-actions.tsv`、`motion.log`、`motion-load.log` 和 `regression-note.md`。各轮分别登记提交、构建、显示模式、压力、样本及中止原因。原件不在本机时按提交与摘要找回，缺口单列。

1. **交互和性能。** 按[现行采样器](../../../../../tests/e2e/helpers/ux-motion-evidence.ts)在有头独立 Chromium 跑 Web 1280 全组。任务、收件箱、账本各 1,000 条，明暗两主题，每旅程预热一次，每动作 20 次不同 trial。动画与可信输入顺序正确，rAF 业务反馈、输入至显式反馈呈现 P95 均 ≤100 ms，显式呈现和有界帧窗口各 20/20，支持 Event Timing 时也须满足预算。入口与适用的延迟退场分开，60 Hz 窗内及含边界的 >33.4 ms 帧占比均严格 <5%，非 GC 长任务为 0。GC、缺帧及 120 Hz 超过 8.3 ms 的分布另列。缺样、混拼或诊断轮不能签收。
2. **结果正确。** 分开识别任务详情打开、关闭、收件箱预选和缩窄中的异常。点击对象、选中 ID、焦点、在场详情与持久读回一致。保留首次失败、尝试与反证。版本改变后按[工作台 J06、J07、J17–J20](../2026-12-12-workbench-ui-ux/spec.md)的确认范围核对完整动作和逆向路径，首次反馈预算不限制动画完整时长。H5 390 单独取证。
3. **可比成本与实包。** 对可匹配窗口分别报样式重算与布局的次数和耗时，含总量、中位数、P95、上升与缺失。缺标记或条件变化列为不可比。AppImage 首次 SSH 工作区等待超时须解释创建、代次和显示顺序，等价重试成功仍保留首轮失败。未能定位则记录未决及下一项可验证假设。
4. **同一候选。** 回查旧全量、专项、失败和条件跳过。Lead 在包含修复的最终组合版本集中执行公共套件，另做独立规格与规范复核。上批接受的自动操作加逐项读图、A01 第二台实体电脑及 G05 移动真机豁免只说明上批范围。按[本批测试范围](../2026-12-13-program-system-alignment/validation.md#本批测试范围)只在当前宿主机验证，无法执行的设备和平台项目单列，不阻塞本批。本票不作发行放行，Wiki 分发检查仍按其 S8 F 执行。

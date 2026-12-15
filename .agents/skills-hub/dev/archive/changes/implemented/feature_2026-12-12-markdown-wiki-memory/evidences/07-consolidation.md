# 07 范围归档与重试

Windows，2026-12-14。原件在 `temp/skills-hub/dev/2026-12-12-markdown-wiki-memory/tasks/07-consolidation/`。当前分支 alignment/wiki。首轮代码在 0dbb5fae0，子批续租和最终消费在 47028ab34。前序实验包含未提交源码，见各子目录的 head 和 changes，定向结果不能直接算作合并候选证据。

| 原件 | 结果 |
| --- | --- |
| win-delay | 归档时间线 1/1。自动检查满 24 小时、同名两机、只准手动的来源、时间回拨、局部消费、重开后不重复。 |
| win-policy | 3/8。4 项 Windows 磁盘持久化超过默认 5 秒，新增用例发现同一句在不同有效期重叠时也被当成争议。 |
| win-policy-r1 | 7/8。已隔离候选与确认状态，两份内容相同的事实不会只因日期不同成为冲突。三日预算等待仍超过 20 秒。 |
| win-policy-r2 | 8/8。三日循环实耗 21.58 秒，使用 durableWait(12_000) 功能上限。所有虚拟时间和额度断言保持不变。 |
| win-engine 与 win-engine-r1 | 真实调度和隔离模型超过原 25 秒限制，改用 Windows 持久化功能等待后 1/1，用时 35.83 秒。 |
| win-advance | 1/1。第一次扣费、续租、耗尽预算、重开和下一个 UTC 日继续。只在最终成功时发布消费，清除暂存，拒绝重领。 |
| win-two-steps | 1/1。同一引擎用例改成每批 1 项，核对两次模型请求共 100 token 后一次提交、替代仍需审核和取消反思。 |

还需联合核对两份 Markdown 导航、批次遇到新输入和来源变化时的恢复、用户编辑、索引重建与真实入口。未签收。

## Windows 导航与消费

757129f94 复用 UI 已交付的路由名称。f7aa7883b 将已复核记忆修订的摘要、归档进度和目录发布放在同一次提交，目录只读入同范围可核验的生效记忆，锁定或被改动的文件继续受版本检查保护。已有人工覆盖的目录不替换。win-nav 1/1 覆盖连续手动整理、两次请求后复跑零请求、当前目录仅列生效记忆、人工决定后切换引用。win-nav-archive 1/1 复验跨机器计数、局部消费和重开。win-nav-policy 9/9。win-nav-ts 到 ts3 分别保留旧路由、引用品牌类型与调用方参数不符等失败。win-nav-ts4 对 Notes 的 tsc --noEmit 通过，范围不含整仓。

2026-12-14。f7aa7883b 的 [独立复核](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d9/report01.md) 提出重试清单、超过 16 个引用、导航冲突和取消次数的静态缺口，待用例核实及修复。

win-nav-guard 在限制等价合并前须核实所有证据后重跑原引擎用例，通过 1/1，用时 52.09 秒。

## Windows · 续批、取消与导航

48a08dd6e，tasks/07-consolidation/win-archive-r1，knowledge-maintenance.test.ts 10/10。覆盖已过期租约、领取与恢复、失败三次、跨日等待、连续取消不计失败、最终发布和核心页人工编辑。工作清单随领取提交，重开依当前授权、原输入指纹及记忆修订还原。逐条验证引用，模型调用前再查租约到期。遇到需要更新的导航与当前编辑冲突时停止发布。晚到输入与同发生回执恢复仍须 W08 端到端调度验证。

### Windows 整合回查 · 2026-12-15

knowledge-maintenance 10/10，knowledge-maintenance.engine 1/1，knowledge-jobs.engine 3/3。memory-maintenance 三项中双门槛自动归档在 F5 失败，F6 复验通过。核对手工与计划入口时保留相同的发生标识。

按[联合异常账](../../process_2026-12-13-seven-integrated-verification/evidences/03-acceptance.md)追到 integration/windows-1214/freeze-92ea5b2a9/08-audit/results.json 的文件和 refs，以及 mapping/rows.json 的完整标题、首次结果与复测。跨构建只沿用未受后续改动影响的断言。
